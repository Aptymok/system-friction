import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MIHM_PHI_REGISTRY,
  getMihmPhiDefinition,
  normalizePpoiComposite,
  resolveCanonicalPhiSymbol,
  resolveLegacyPhiSf,
  validateMihmPhiRegistry,
} from './phiContract';

test('MIHM exposes one typed Phi for each method and dimension', () => {
  const definitions = Object.values(MIHM_PHI_REGISTRY);
  assert.equal(definitions.length, 5);
  assert.equal(new Set(definitions.map((item) => item.methodId)).size, 5);
  assert.equal(new Set(definitions.map((item) => item.dimension)).size, 5);
  assert.deepEqual(validateMihmPhiRegistry(), []);
});

test('institutional Phi is reserved to SFI institutional method', () => {
  const definition = getMihmPhiDefinition('PHI_SFI');
  assert.equal(definition.methodId, 'SFI_INSTITUTIONAL');
  assert.equal(definition.semanticRole, 'INSTITUTIONAL_HOMEOSTASIS');
});

test('unambiguous legacy symbols resolve without remaining canonical', () => {
  assert.equal(resolveCanonicalPhiSymbol('PHI_PERSONAL'), 'PHI_H');
  assert.equal(resolveCanonicalPhiSymbol('PHI_SYSTEMIC'), 'PHI_S');
  assert.equal(resolveCanonicalPhiSymbol('PHI_PHENOMENOLOGICAL'), 'PHI_F');
  assert.equal(resolveCanonicalPhiSymbol('PHI_WORLD'), 'PHI_W');
});

test('legacy PHI_SF requires object context', () => {
  assert.equal(resolveLegacyPhiSf('ASSET_OR_BOUNDED_SYSTEM'), 'PHI_S');
  assert.equal(resolveLegacyPhiSf('SFI_INSTITUTION'), 'PHI_SFI');
});

test('PPOI composite is normalized from 0-5 to Phi F 0-1', () => {
  assert.equal(normalizePpoiComposite(0), 0);
  assert.equal(normalizePpoiComposite(2.5), 0.5);
  assert.equal(normalizePpoiComposite(5), 1);
  assert.equal(normalizePpoiComposite(8), 1);
});

// Integration regressions for O06: all references point to existing owners.
import { MIHM_METHOD_REGISTRY } from './methodologyRegistry';
import { resolveMihmMethod } from './methodSelectionResolver';
import type { MihmMethodSelectionInput } from './methodSelectionContract';
import { readInstitutionalMethodInventory, resolveUniversalMethodReferences } from '../../core/institutional/resolvedDevelopmentRegistry';
import { resolveRootCaseMethodology } from './rootCaseMethodology';
import { mophToInstrumentState } from './adapters/mophInstrumentAdapter';

test('the five instrument definitions inherit version and formula from the single Phi authority',()=>{
  for(const method of Object.values(MIHM_METHOD_REGISTRY)){
    const phi=getMihmPhiDefinition(method.homeostaticSymbol);
    assert.equal(method.id,phi.methodId);
    assert.equal(method.dimension,phi.dimension);
    assert.equal(method.formulaVersion,phi.formulaVersion);
    assert.equal(method.formulaAuthority,phi.formulaAuthority);
  }
  const session=mophToInstrumentState({sessionId:'fixture-session',ihg:.6,nti:.2,ldi:.4,go:.5,epsilon:.1});
  assert.ok(session.homeostaticState);
  assert.equal(session.homeostaticState.formulaVersion,MIHM_METHOD_REGISTRY.MOP_H.formulaVersion);
  assert.equal(session.homeostaticState.symbol,'PHI_H');
});

test('O06 inventory preserves every existing development and protocol; aliases do not confer execution',()=>{
  const inventory=readInstitutionalMethodInventory();
  assert.equal(inventory.developments.length,45);
  assert.equal(new Set(inventory.developments.map(x=>x.id)).size,45);
  assert.equal(inventory.mihm.length,5);assert.equal(inventory.phiSymbols.length,5);
  assert.equal(inventory.lab.length,6);assert.equal(inventory.mops.length,3);
  assert.equal(inventory.additionalRefs.length,9);assert.equal(inventory.realityPassportStages.length,14);
  assert.ok(inventory.developments.every(x=>x.runtimeReturn==='NOT_OBSERVED_IN_THIS_PROJECTION'));
  for(const instrument of [...inventory.developments,...inventory.mihm,...inventory.lab,...inventory.mops,...inventory.additionalRefs]){
    assert.equal((instrument as any).identificationAdmission.status,'UNASSESSED_IN_INVENTORY');
    assert.equal((instrument as any).identificationAdmission.requiredForEmpiricalClaims,true);
    assert.equal((instrument as any).identificationAdmission.empiricalCalibrationVerified,false);
  }
  const refs=resolveUniversalMethodReferences(['WVS','WSV','WORLD_VECTOR','I²E','PRM','MIHM-T','MOP_H','MOP_S','FAD','REALITY_CHAIN','REALITY_PASSPORT','nonexistent']);
  assert.deepEqual(refs.slice(0,3).map(x=>x.developmentId),['worldspect','worldspect','worldspect']);
  assert.equal(refs[3].referenceId,'i2e');assert.equal(refs[3].developmentId,null);
  assert.equal(refs[4].status,'SOURCE_REFERENCE_NOT_EXECUTION');
  assert.equal(refs[7].status,'RESEARCH_OR_GENEALOGY_NOT_EXECUTION');
  assert.equal(refs[8].status,'RESEARCH_OR_GENEALOGY_NOT_EXECUTION');
  assert.equal(refs[9].referenceId,'reality-chain');assert.equal(refs[10].referenceId,'reality-passport');
  assert.equal(refs[11].status,'UNREGISTERED_REFERENCE');
});

const asInput=(overrides:Partial<MihmMethodSelectionInput>={}):MihmMethodSelectionInput=>({
  subject:'ARTIFACT',temporalScope:'POINT_IN_TIME',subjectId:'artifact:1',evidenceModalities:['AUDIO'],...overrides,
});
test('method resolution respects object and temporal domains, and never equates selection with execution',()=>{
  const selected=resolveMihmMethod(asInput());
  assert.equal(selected.status,'READY');assert.equal(selected.primary?.methodId,'SCOREFRICTION');
  assert.equal(selected.executionBoundary,'SELECTION_ONLY_NOT_AUTHORIZATION_OR_RETURN');
  for(const temporalScope of ['UNKNOWN','SESSION','CURRENT_WORLD_STATE'] as const){
    const result=resolveMihmMethod(asInput({temporalScope}));
    assert.equal(result.status,'BLOCKED');
  }
  assert.equal(resolveMihmMethod(asInput({isSfiInternal:true})).status,'BLOCKED');
  const personal=resolveMihmMethod(asInput({subject:'PERSON',temporalScope:'SESSION',sessionId:null}));
  assert.equal(personal.status,'BLOCKED');assert.equal(personal.primary?.objectId,null);
  assert.equal(resolveMihmMethod(asInput({subject:'PERSON',temporalScope:'SESSION',sessionId:'session:1'})).status,'READY');
  assert.equal(resolveMihmMethod(asInput({subject:'PERSON',temporalScope:'LONGITUDINAL',sessionId:'session:1'})).status,'BLOCKED');
  assert.equal(resolveMihmMethod(asInput({subject:'WORLD_CONTEXT',temporalScope:'CURRENT_WORLD_STATE',evidenceModalities:['UNKNOWN']})).status,'BLOCKED');
});

test('longitudinal artifact needs a real declared container, while bounded support keeps artifact identity',()=>{
  const missing=resolveMihmMethod(asInput({temporalScope:'LONGITUDINAL'}));
  assert.equal(missing.primary?.methodId,'PPOI');assert.equal(missing.primary?.objectId,null);
  assert.equal(missing.status,'BLOCKED');
  const linked=resolveMihmMethod(asInput({temporalScope:'LONGITUDINAL',caseId:'case:1'}));
  assert.equal(linked.primary?.objectId,'case:1');assert.equal(linked.status,'READY');
  assert.equal(linked.supporting.find(x=>x.methodId==='SCOREFRICTION')?.objectId,'artifact:1');
  const organization=resolveMihmMethod(asInput({subject:'ORGANIZATION',temporalScope:'LONGITUDINAL',subjectId:'org:1'}));
  assert.equal(organization.primary?.methodId,'PPOI');
  assert.equal(organization.supporting.some(x=>x.methodId==='SCOREFRICTION'),false);
  assert.equal(resolveRootCaseMethodology({title:'unidentified case'}).resolution.status,'BLOCKED');
});

// Exercise the actual existing ROOT handler, selector and owned-session store
// against the repository's PostgreSQL migrations in an isolated database.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import * as selectionContract from './methodSelectionContract';
import * as selectionResolver from './methodSelectionResolver';
import * as developmentRegistry from '../../core/institutional/resolvedDevelopmentRegistry';

test('ROOT method selection persists one dossier and can resolve a real consented session without inventing one',async()=>{
  const db=new PGlite({extensions:{pgcrypto}});
  const owner=randomUUID(),other=randomUUID();
  let writes=0;
  try{
    await db.exec(readFileSync('supabase/migrations/20260811205500_sfi_operating_cycles.sql','utf8'));
    const core=readFileSync('supabase/migrations/20260610000100_sfi_final_convergence_core.sql','utf8');
    const start=core.indexOf('create table if not exists sfi_moph_sessions (');
    assert.ok(start>=0);await db.exec(core.slice(start,core.indexOf('\n);',start)+3));
    const dbClient={from(table:string){
      assert.ok(['sfi_operating_cycles','sfi_moph_sessions'].includes(table));
      let data:Record<string,unknown>|null=null,action='read',one=false;
      const filters:Array<[string,unknown]>=[]; const q:any={
        select:()=>q,insert:(v:Record<string,unknown>)=>{data=v;action='insert';return q;},
        update:(v:Record<string,unknown>)=>{data=v;action='update';return q;},
        eq:(key:string,value:unknown)=>{filters.push([key,value]);return q;},
        single:()=>{one=true;return q;},maybeSingle:()=>{one=true;return q;},
        then:(done:(v:unknown)=>unknown,fail:(e:unknown)=>unknown)=>{
          const fields=Object.keys(data??{}),values=Object.values(data??{}).map(v=>typeof v==='object'&&v!==null?JSON.stringify(v):v);
          const where=filters.map(([key,value])=>{values.push(value as any);return '"'+key+'"=$'+values.length;}).join(' and ');
          const sql=action==='insert'?'insert into '+table+' ('+fields.join(',')+') values ('+fields.map((_,i)=>'$'+(i+1)).join(',')+') returning *'
            : action==='update'?'update '+table+' set '+fields.map((key,i)=>key+'=$'+(i+1)).join(',')+' where '+where+' returning *'
            :'select * from '+table+(where?' where '+where:'');
          if(action!=='read')writes++;
          return db.query(sql,values).then(r=>({data:one?r.rows[0]??null:r.rows,error:null}), e=>({data:null,error:{message:String(e)}})).then(done,fail);
        },
      };return q;
    }};
    function load(file:string,imports:Record<string,unknown>){
      const compiled=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      const exports:Record<string,any>={};
      vm.runInNewContext(compiled,{exports,crypto:{randomUUID},require:(id:string)=>{
        if(Object.hasOwn(imports,id))return imports[id];
        return new Proxy({}, {get:()=>()=>{throw new Error('Unexpected dependency '+id);}});
      }});
      return exports;
    }
    const sessions=load('src/methods/moph/session-store.ts',{'@/integrations/supabase/server':{createServiceSupabaseClient:()=>dbClient}});
    const root=load('src/app/api/pipeline/cycles/route.ts',{
      'next/server':{NextResponse:{json:(body:unknown,options:{status?:number}={})=>({body,status:options.status??200})}},
      '@/root/server':{requireRootActor:async()=>({ok:true,ctx:{user:{id:owner},service:dbClient}}),auditRootAction:async()=>({ok:true})},
      '@/methods/mihm/methodSelectionResolver':selectionResolver,
      '@/methods/mihm/methodSelectionContract':selectionContract,
      '@/methods/moph/session-store':sessions,
    });
    const request=(body:Record<string,unknown>,method='POST')=>new Request('https://test.invalid',{method,body:JSON.stringify(body)});
    const initial=await root.POST(request({title:'Test dossier',question:'How does this session change?',subject:'PERSON',temporalScope:'SESSION'}));
    assert.equal(initial.status,201);assert.equal(initial.body.cycle.status,'OPEN');assert.equal(initial.body.method.primary.objectId,null);
    assert.equal(writes,1,'selection and dossier are one write');
    const id=initial.body.cycle.id;
    const bypass=await root.PATCH(request({id,status:'METHOD_SELECTED'},'PATCH'));
    assert.equal(bypass.status,409);assert.equal(writes,1);
    await db.query('insert into sfi_moph_sessions(session_key,account_id,consent_state) values ($1,$2,$3),($4,$5,$6),($7,$8,$9)',[
      owner+':owned',owner,'account_persisted',other+':foreign',other,'account_persisted',owner+':unconsented',owner,'local_only',
    ]);
    for(const sessionId of [id,'foreign','unconsented']){
      const attempted=await root.PATCH(request({id,resolveMethod:true,sessionId},'PATCH'));
      assert.equal(attempted.body.cycle.status,'OPEN');assert.equal(attempted.body.cycle.method_resolution.primary.objectId,null);
    }
    const corrected=await root.PATCH(request({id,resolveMethod:true,sessionId:'owned'},'PATCH'));
    assert.equal(corrected.status,200);assert.equal(corrected.body.cycle.id,id);
    assert.equal(corrected.body.cycle.status,'METHOD_SELECTED');
    assert.equal(corrected.body.cycle.method_resolution.primary.objectId,'owned');
    assert.equal(corrected.body.cycle.metadata.sessionVerification,'PERSISTED_OWNED_CONSENTED');
    const stored=await db.query<{id:string;status:string;method_resolution:any}>('select id,status,method_resolution from sfi_operating_cycles');
    assert.equal(stored.rows.length,1);assert.equal(stored.rows[0].id,id);assert.equal(stored.rows[0].method_resolution.primary.objectId,'owned');

    const gateway=load('src/core/cycle/universalSignalCycle.ts',{
      'crypto':{randomUUID},
      '@/core/operational/common':{sha256:(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')},
      '@/core/institutional/resolvedDevelopmentRegistry':developmentRegistry,
      '@/methods/mihm/methodSelectionResolver':selectionResolver,
      '@/methods/mihm/methodSelectionContract':selectionContract,
      '@/agents/runtime/convergedRegistry':{SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY:[]},
    });
    const plan=gateway.describeUniversalSignalContract({signal:{kind:'person',name:'test'},context:{temporalScope:'SESSION'}}).methodPlan;
    assert.equal(plan.instrumentSelection.status,'BLOCKED');assert.equal(plan.methods.includes('MOP_H'),false);
    assert.equal(gateway.describeUniversalSignalContract({signal:{kind:'audio',name:'test'},context:{temporalScope:'POINT_IN_TIME'}}).methodPlan.instrumentSelection.primary.methodId,'SCOREFRICTION');
    const longitudinal=gateway.describeUniversalSignalContract({signal:{kind:'audio',name:'test'},context:{temporalScope:'LONGITUDINAL',caseId:'case:1'}}).methodPlan;
    assert.equal(longitudinal.instrumentSelection.status,'READY');assert.equal(longitudinal.methods.includes('PPOI'),true);
    assert.equal(longitudinal.methodReferences.find((x:any)=>x.method==='FAD').status,'RESEARCH_OR_GENEALOGY_NOT_EXECUTION');
  }finally{await db.close();}
});

test('all five registered instruments expose explicit measurement and independent contrast requirements without certifying validity',()=>{
  for(const method of Object.values(MIHM_METHOD_REGISTRY)){
    const p=(method as any).measurementPlan;
    assert.equal(p.scientificStatus,'REQUIRES_INDEPENDENT_VALIDATION');
    assert.equal(typeof p.identifiability,'string');assert(p.identifiability.length>10);
    for(const key of ['measurand','reference','control','errorPolicy','abstention'])assert.ok(p[key]?.trim(),method.id+':'+key);
  }
  const selected=resolveMihmMethod(asInput());
  assert.deepEqual((selected.primary as any).measurementPlan,(MIHM_METHOD_REGISTRY.SCOREFRICTION as any).measurementPlan);
  const inventory=readInstitutionalMethodInventory();
  assert.equal((inventory.mihm.find(x=>x.id==='WORLD_VECTOR') as any).measurementPlan.scientificStatus,'REQUIRES_INDEPENDENT_VALIDATION');
});
