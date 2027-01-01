import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRadarCommercialDraft} from './commercialService';

const demand='The agency seeks an operational assessment and research synthesis of its published workflow.';
const sourceUrl='https://example.gov/notice';
const need={title:'Operational assessment',demand,dueDate:'2027-01-15',sourceUrl,organization:'Example agency',evidenceState:'OFFICIAL_NOTICE'};
const source={id:'source-one',run_id:'run-one',url:sourceUrl,title:need.title,snippet:need.organization+' '+demand,retrieved_at:'2027-01-01T00:00:00Z',source_type:'official'};
const input={projectId:'project-one',reportId:'report-one',runId:'run-one',offerId:'SFI-DR01',asOf:'2027-01-01T18:00:00Z',source,need};

test('current retained primary notice produces only a scoped, unpriced private draft plan',()=>{
  const result=buildRadarCommercialDraft(input);
  assert.equal(result.ok,true,JSON.stringify(result));
  if(!result.ok)return;
  assert.equal(result.proposal.priceAmount,null);
  assert.equal(result.proposal.confidence,0);
  assert.equal(result.origin.sourceId,source.id);
  assert.equal(result.origin.projectId,input.projectId);
  assert.match(result.proposal.assumptions.join(' '),/not a confirmed customer/);
  const newer=buildRadarCommercialDraft({...input,runId:'run-two',reportId:'report-two',source:{...source,id:'source-two',run_id:'run-two'}});
  assert.ok(newer.ok);
  if(newer.ok){assert.equal(newer.proposalId,result.proposalId);assert.equal(newer.opportunityId,result.opportunityId);}
});

test('expired participation or a news report cannot become a commercial draft',()=>{
  const expiredDemand='Applicants must contact the agency by December 15, 2026 to participate. '+demand;
  const expired=buildRadarCommercialDraft({...input,need:{...need,demand:expiredDemand},source:{...source,snippet:expiredDemand}});
  assert.equal(expired.ok,false);
  if(!expired.ok)assert.equal(expired.qualification,'PARTICIPATION_DATE_ELAPSED');
  assert.equal(buildRadarCommercialDraft({...input,need:{...need,evidenceState:'REPORTED_SIGNAL'}}).ok,false);
});

test('cross-run source, unsupported offer, altered demand and stale retrieval are not admitted',()=>{
  assert.equal(buildRadarCommercialDraft({...input,source:{...source,run_id:'unrelated'}}).ok,false);
  assert.equal(buildRadarCommercialDraft({...input,offerId:'SFI-AI01'}).ok,false);
  assert.equal(buildRadarCommercialDraft({...input,need:{...need,demand:demand+' Extra unsupported statement.'}}).ok,false);
  assert.equal(buildRadarCommercialDraft({...input,source:{...source,retrieved_at:'2026-12-01T00:00:00Z'}}).ok,false);
});

import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { operateCommercialRadarDraft, runBoundedCommercialRadarDraft } from './commercialService';

// Transport only: all lifecycle reads and writes execute against the
// existing SQL schema in a disposable database, not a production mock.
function sqlTransport(db:PGlite){
  const json=new Set(['primary_contact','payload','deliverables','assumptions','exclusions','snapshot']);
  const uuidArrays=new Set(['source_evidence_ids','evidence_ids','source_action_proposal_ids']);
  return {from(table:string){
    let operation='select', fields='*',values:Record<string,unknown>={},limit=1000,single=false;
    const filters:[string,unknown][]=[];const inclusions:[string,unknown[]][]=[];
    const quote=(key:string)=>'"'+key+'"';
    const q:any={
      select:(select='*')=>{fields=select;return q;},
      eq:(key:string,value:unknown)=>{filters.push([key,value]);return q;},
      in:(key:string,values:unknown[])=>{inclusions.push([key,values]);return q;},
      limit:(n:number)=>{limit=n;return q;},
      maybeSingle:()=>{single=true;return q;},
      single:()=>{single=true;return q;},
      insert:(row:Record<string,unknown>)=>{operation='insert';values=row;return q;},
      update:(row:Record<string,unknown>)=>{operation='update';values=row;return q;},
      delete:()=>{operation='delete';return q;},
      then:(resolve:(r:unknown)=>unknown,reject:(e:unknown)=>unknown)=>{
        const args:unknown[]=[];
        const param=(key:string,value:unknown)=>{
          args.push(json.has(key)?JSON.stringify(value):uuidArrays.has(key)?'{'+(value as string[]).join(',')+'}':value);
          return '$'+args.length+(json.has(key)?'::jsonb':uuidArrays.has(key)?'::uuid[]':'');
        };
        let sql='';
        const from=' from '+quote(table);
        const projection=fields==='*'?'*':fields.split(',').map(f=>quote(f.trim())).join(',');
        if(operation==='select')sql='select '+projection+from;
        if(operation==='insert'){
          const entries=Object.entries(values);
          sql='insert into '+quote(table)+' ('+entries.map(([k])=>quote(k)).join(',')+') values ('+entries.map(([k,v])=>param(k,v)).join(',')+')';
        }
        if(operation==='update')sql='update '+quote(table)+' set '+Object.entries(values).map(([k,v])=>quote(k)+'='+param(k,v)).join(',');
        if(operation==='delete')sql='delete'+from;
        const constraints=[...filters.map(([k,v])=>quote(k)+'='+param(k,v)),...inclusions.map(([k,v])=>quote(k)+' in ('+v.map(x=>param(k,x)).join(',')+')')];
        if(constraints.length)sql+=' where '+constraints.join(' and ');
        if(operation==='select')sql+=' limit '+limit;
        else sql+=' returning '+projection;
        return db.query(sql,args).then(r=>{const rows=r.rows.map(v=>Object.fromEntries(Object.entries(v as Record<string,unknown>).map(([k,x])=>[k,x instanceof Date?x.toISOString():x])));return {data:single?rows[0]??null:rows,error:null};},e=>({data:null,error:{message:String(e)}})).then(resolve,reject);
      }
    };
    return q;
  }};
}
test('isolated SQL: project membership, exact fingerprint, canonical draft writes and replay are enforced',async()=>{
  const db=new PGlite();
  try{
    await db.exec('create role anon; create role authenticated; create role service_role; create table action_proposals(id uuid primary key); create table sfi_tenants(id uuid primary key,status text); create table sfi_projects(id uuid primary key,tenant_id uuid,status text,attractor_ref jsonb,project_key text); create table sfi_continuity_state(id text primary key,mode text); create table sfi_tenant_members(tenant_id uuid,user_id uuid,role text,status text);');
    await db.exec(readFileSync('supabase/migrations/20260802144500_root_commercial_proposals.sql','utf8'));
    await db.exec(readFileSync('supabase/migrations/20260802161000_autonomous_prospect_radar.sql','utf8'));
    const projectId=randomUUID(),tenantId=randomUUID(),actorId=randomUUID(),runId=randomUUID(),reportId=randomUUID(),sourceId=randomUUID();
    const now=new Date().toISOString(),future=new Date(Date.now()+86400000*3).toISOString().slice(0,10);
    await db.query('insert into sfi_tenants values ($1,$2)',[tenantId,'ACTIVE']);
    await db.query('insert into sfi_projects values($1,$2,$3,$4::jsonb,$5)',[projectId,tenantId,'ACTIVE',JSON.stringify({id:'SFI-INSTITUTIONAL-ATTRACTOR-001'}),'sfi-institution']);
    await db.query("insert into sfi_continuity_state values('institution','NORMAL')");
    await db.query('insert into sfi_tenant_members values($1,$2,$3,$4)',[tenantId,actorId,'OWNER','ACTIVE']);
    await db.query('insert into prospect_research_runs(id,status,created_by) values($1,$2,$3)',[runId,'completed',actorId]);
    await db.query('insert into prospect_research_sources(id,run_id,source_key,url,title,snippet,retrieved_at,source_type) values($1,$2,$3,$4,$5,$6,$7,$8)',[sourceId,runId,'official-one',sourceUrl,need.title,source.snippet,now,'official']);
    await db.query('insert into prospect_opportunity_reports(id,run_id,company_name,pain_statement,proposal_document,payload) values($1,$2,$3,$4,$4,$5::jsonb)',[reportId,runId,need.organization,demand,JSON.stringify({externalNeeds:[{...need,dueDate:future}]})]);
    const api=sqlTransport(db) as any;
    const req={projectId,reportId,sourceUrl,offerId:'SFI-DR01',mode:'prepare'};
    const count=async(table:string)=>Number((await db.query<{n:number}>('select count(*)::int as n from '+table)).rows[0].n);
    assert.equal((await operateCommercialRadarDraft(req,randomUUID(),api)).ok,false);
    const prepared=await operateCommercialRadarDraft(req,actorId,api);
    assert.ok(prepared.ok&&'plan' in prepared,JSON.stringify(prepared));
    if(!prepared.ok||!('plan' in prepared)||!prepared.plan)return;
    assert.equal(await count('commercial_clients'),0);
    const wrong=await operateCommercialRadarDraft({...req,mode:'persist',expectedFingerprint:'wrong'},actorId,api);
    assert.equal(wrong.ok,false);
    assert.equal(await count('commercial_proposals'),0);
    const commit={...req,mode:'persist',expectedFingerprint:prepared.plan.origin.fingerprint};
    const created=await operateCommercialRadarDraft(commit,actorId,api);
    assert.equal(created.ok,true,JSON.stringify(created));
    assert.equal(await count('commercial_clients'),1);
    assert.equal(await count('commercial_opportunities'),1);
    assert.equal(await count('commercial_proposals'),1);
    assert.equal(await count('commercial_proposal_versions'),1);
    assert.equal(await count('commercial_proposal_events'),3);
    const row=(await db.query('select status,price_amount,approved_at,sent_at,accepted_at from commercial_proposals')).rows[0];
    assert.deepEqual(row,{status:'draft',price_amount:null,approved_at:null,sent_at:null,accepted_at:null});
    const repeat=await operateCommercialRadarDraft(commit,actorId,api);
    assert.ok(repeat.ok&&'state' in repeat&&repeat.state==='PRIVATE_DRAFT_ALREADY_RECORDED',JSON.stringify(repeat));
    assert.equal(await count('commercial_proposals'),1);
    assert.equal(await count('commercial_proposal_events'),3);
    const scheduled=await runBoundedCommercialRadarDraft(runId,actorId,api);
    assert.ok(scheduled.ok&&'state' in scheduled&&scheduled.state==='PRIVATE_DRAFT_ALREADY_RECORDED',JSON.stringify(scheduled));
    await db.query("update sfi_continuity_state set mode='EMERGENCY_HALT' where id='institution'");
    const halted=await runBoundedCommercialRadarDraft(runId,actorId,api);
    assert.ok(!halted.ok&&'state' in halted&&halted.state==='COMMERCIAL_DRAFT_AUTHORITY_DEFERRED');
    assert.equal(await count('commercial_proposals'),1);
    assert.equal(await count('commercial_proposal_events'),3);
  }finally{await db.close();}
});
