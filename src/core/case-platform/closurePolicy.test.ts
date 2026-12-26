import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCaseInactivity } from './closurePolicy';

test('alerts after two distinct reviews and never closes for missing evidence', () => {
  const review = (cycleId: string) => ({ cycleId, result: 'unchanged' as const });
  assert.equal(evaluateCaseInactivity([review('a'), review('a'), review('b')]).action, 'alert');
  assert.equal(evaluateCaseInactivity([review('a'), review('b'), review('c')]).action, 'alert');
});

test('failed review cannot advance the counter and new work resets it', () => {
  const history = [{ cycleId: 'a', result: 'unchanged' as const }, { cycleId: 'b', result: 'unchanged' as const }];
  assert.deepEqual(evaluateCaseInactivity([...history, { cycleId: 'c', result: 'blocked' }]), { inactiveCycles: 2, threshold: 3, action: 'blocked' });
  assert.equal(evaluateCaseInactivity([...history, { cycleId: 'd', result: 'progress' }]).inactiveCycles, 0);
});

test('case membership requires an active project with an explicit attractor in the same tenant',async()=>{
 const {resolveCaseProjectAssignment,requireCaseAttractorProject}=await import('./caseProjectAssignment');
 const project={id:'project',tenantId:'tenant',status:'ACTIVE',attractorRefId:'declared-attr'};
 assert.deepEqual(resolveCaseProjectAssignment('tenant','project',project),{tenantId:'tenant',projectId:'project'});
 assert.equal(requireCaseAttractorProject(project,'tenant').id,'project');
 assert.throws(()=>requireCaseAttractorProject(null,'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject(project,'other'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject({...project,attractorRefId:null},'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>resolveCaseProjectAssignment('tenant','project',{...project,attractorRefId:null}),/ATTRACTOR_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject({...project,status:'CLOSED'},'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
});

test('database membership guard rejects orphan, cross-tenant and client-side silent reassignment',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const {readFileSync}=await import('node:fs');
 const db=new PGlite();
 try{
  const t1='11111111-1111-4111-8111-111111111111',t2='22222222-2222-4222-8222-222222222222',p='33333333-3333-4333-8333-333333333333',c='44444444-4444-4444-8444-444444444444',p2='55555555-5555-4555-8555-555555555555',next='66666666-6666-4666-8666-666666666666';
  await db.exec(`create table sfi_projects(id uuid primary key,tenant_id uuid not null,project_key text not null,status text not null,attractor_ref jsonb);create table sfi_cases(id uuid primary key,tenant_id uuid not null,project_id uuid references sfi_projects(id),deleted_at timestamptz);create role authenticated;grant usage on schema public to authenticated;grant all on sfi_projects,sfi_cases to authenticated;insert into sfi_projects values ('${p}','${t1}','sfi','ACTIVE','{"id":"SFI-INSTITUTIONAL-ATTRACTOR-001"}'),('${p2}','${t1}','other','ACTIVE','{"id":"ATTRACTOR:other"}');insert into sfi_cases values ('${c}','${t1}','${p}',null);`);
  await db.exec(readFileSync('supabase/migrations/20261226012200_case_attractor_membership_guard.sql','utf8'));
  for(const sql of [
   `insert into sfi_cases values ('${next}','${t1}',null,null)`,
   `insert into sfi_cases values ('${next}','${t2}','${p}',null)`,
   `insert into sfi_projects values ('${next}','${t1}','bad','ACTIVE',null)`,
   `update sfi_projects set attractor_ref='{"id":"replacement"}' where id='${p}'`,
  ])await assert.rejects(()=>db.exec(sql));
  await db.exec('set role authenticated');
  await assert.rejects(()=>db.exec(`update sfi_cases set project_id='${p2}' where id='${c}'`),/REASSIGNMENT_REQUIRES_GOVERNED_HISTORY/);
  await assert.rejects(()=>db.exec(`insert into sfi_projects values ('${next}','${t1}','fake','ACTIVE','{"id":"SFI-INSTITUTIONAL-ATTRACTOR-001"}')`),/DECLARATION_REQUIRED/);
  await db.exec(`insert into sfi_projects values ('${next}','${t1}','valid','ACTIVE','{"id":"ATTRACTOR:valid"}');insert into sfi_cases values ('77777777-7777-4777-8777-777777777777','${t1}','${next}',null)`);
  assert.equal((await db.query<{n:number}>('select count(*)::int n from sfi_cases')).rows[0].n,2);
 }finally{await db.close()}
});

test('field relations require both authorized cases or exact typed world context refs',async()=>{
 const {projectRecordedCaseFieldRelations}=await import('./caseProjectAssignment');
 const rows=[
  {case_id:'c1',object_kind:'RECORD',canonical_ref:{id:'cross'},contract:'SFI-CROSS-CASE-SOURCE-REFERENCE-1.0',referencedCaseId:'c2'},
  {case_id:'c1',object_kind:'RECORD',canonical_ref:{id:'private'},contract:'SFI-CROSS-CASE-SOURCE-REFERENCE-1.0',referencedCaseId:'hidden'},
  {case_id:'c2',object_kind:'SOURCE',canonical_ref:{id:'source'},worldDomain:'BIO',source_refs:[{id:'canonical_who'}]},
  {case_id:'c1',object_kind:'SOURCE',canonical_ref:{id:'UNKNOWN'},worldDomain:'fake'},
  {case_id:'hidden',object_kind:'OBSERVATION',canonical_ref:{id:'hidden'},worldDomain:'BIO'},
  {case_id:'c1',object_kind:'HYPOTHESIS',canonical_ref:{id:'hyp'},worldDomain:'BIO'},
 ];
 const result=projectRecordedCaseFieldRelations(rows,['c1','c2'],['BIO','TECH'] as const,[{sourceId:'canonical_who',domain:'BIO'}]);
 assert.equal(result.caseConnections.length,1);assert.equal(result.caseConnections[0].targetCaseId,'c2');
 assert.equal(result.caseWorldContexts.length,2);assert(result.caseWorldContexts.every(x=>x.caseId==='c2'&&x.domain==='BIO'&&x.label.includes('not case effect')));
 assert.equal(projectRecordedCaseFieldRelations([],['c1'],['BIO'] as const,[]).caseWorldContexts.length,0);
});

test('scope-domain placement accepts only admin-declared current case-bound records and never measured impact',async()=>{
 const {projectDeclaredScopeContexts}=await import('./caseProjectAssignment');
 const good={id:'audit',case_id:'c1',actor_id:null,action:'CASE_WORLD_CONTEXT_DECLARED',context:{contract:'SFI-CASE-WORLD-CONTEXT-DECLARATION-1.0',epistemicClass:'DECLARED'},after_state:{boundaryId:'b1',worldContexts:[{basis:'DECLARED_SCOPE',domain:'TECH',reason:'Documented software scope'}]}};
 const out=projectDeclaredScopeContexts([good,{...good,id:'forged',actor_id:'user'},{...good,id:'wrong',after_state:{...good.after_state,boundaryId:'wrong'}},{...good,id:'hidden',case_id:'c2'}],new Map([['c1','b1']]),['TECH','BIO'] as const);
 assert.equal(out.length,1);assert.equal(out[0].domain,'TECH');assert.equal(out[0].basis,'DECLARED_SCOPE');assert(out[0].label.includes('no measured effect'));assert.equal(out[0].recordRef,'case-audit:audit');
});
