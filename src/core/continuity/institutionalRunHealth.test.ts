import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduledInstitutionalSlots, readInstitutionalRunHealth, projectCognitiveHealth, institutionalHealthFromChecks } from './institutionalRunHealth';
const cutoff='2026-12-31T07:15:39.499232Z';
const row=(day:string,status='EVIDENCE_PENDING')=>({id:day,role:'institutional_cycle',trigger:'scheduled',status,started_at:day+'T07:35:14.453Z',finished_at:day+'T07:35:38.017Z',created_at:day+'T07:35:38.234606Z',limitations:[...Array(7).fill('baseline'),'cprt_b_gap:missing','memory_truncated']});
test('07:15 observes earlier due day; 07:45 includes current scheduled day',()=>{
 assert.deepEqual(scheduledInstitutionalSlots(cutoff),['2026-12-30T07:35:00.000Z','2026-12-29T07:35:00.000Z']);
 assert.equal(scheduledInstitutionalSlots('2026-12-31T07:45:00Z')[0],'2026-12-31T07:35:00.000Z');
});
test('two actual-shape day receipts distinguish ongoing evidence from transport',async()=>{
 const result=await readInstitutionalRunHealth(cutoff,async slot=>({data:[row(slot.slice(0,10))],error:null}));
 assert.equal(result.condition,'PERSISTENT_EVIDENCE_PENDING');assert.equal(result.latest?.additionalLimitationCount,2);
 const projected=projectCognitiveHealth('OPERATIONAL',result);
 assert.equal(projected.status,'DEGRADED');assert.equal(projected.transportStatus,'OPERATIONAL');assert.equal(projected.outcomeEscalation,true);
 assert.equal(projectCognitiveHealth('FAILED',result).status,'FAILED');
 assert.equal(projectCognitiveHealth('BLOCKED',result).status,'BLOCKED');
});
test('closed, missing, errors and same-day conflicts stay distinct',async()=>{
 const closed=await readInstitutionalRunHealth(cutoff,async slot=>({data:[row(slot.slice(0,10),'CLOSED')],error:null}));
 assert.equal(closed.condition,'CLOSED');assert.equal(projectCognitiveHealth('OPERATIONAL',closed).status,'OPERATIONAL');
 const missing=await readInstitutionalRunHealth(cutoff,async()=>({data:[],error:null}));
 assert.equal(missing.condition,'NOT_OBSERVED');assert.equal(projectCognitiveHealth('OPERATIONAL',missing).status,'DEGRADED');
 const unavailable=await readInstitutionalRunHealth(cutoff,async()=>({data:null,error:new Error('private')}));
 assert.equal(unavailable.condition,'READ_UNAVAILABLE');assert.doesNotMatch(JSON.stringify(unavailable),/private/);
 const inconsistent=await readInstitutionalRunHealth(cutoff,async slot=>({data:[row(slot.slice(0,10)),row(slot.slice(0,10),'CLOSED')],error:null}));
 assert.equal(inconsistent.condition,'AMBIGUOUS_RECEIPTS');
});
test('latest check only; old heartbeat does not become current proof',()=>{
 assert.equal(institutionalHealthFromChecks([{capability_id:'cognitive_runtime',details:{}},{capability_id:'cognitive_runtime',details:{institutionalCycleOutcome:{condition:'CLOSED'}}}],'SUPABASE'),null);
 assert.equal(institutionalHealthFromChecks([{capability_id:'cognitive_runtime',details:{institutionalCycleOutcome:{condition:'CLOSED'}}}],'NEON'),null);
});
test('query adapter filters exact primary role, scheduled trigger, availability, and bounded slot',async()=>{
 const {readScheduledInstitutionalHealth}=await import('./institutionalRunHealth');
 const calls: Array<{method:string;args:unknown[]}[]>=[];
 const db={from:(name:string)=>{
   const ops: Array<{method:string;args:unknown[]}>=[{method:'from',args:[name]}];calls.push(ops);
   const b:any={};
   for(const method of ['select','eq','gte','lt','lte','order','limit'])b[method]=(...args:unknown[])=>{ops.push({method,args});return b;};
   b.abortSignal=()=>Promise.resolve({data:[],error:null});
   return b;
 }};
 await readScheduledInstitutionalHealth(db as any,cutoff);
 assert.equal(calls.length,2);
 for(const ops of calls){
  assert.deepEqual(ops[0],{method:'from',args:['sfi_cognitive_twin_runs']});
  assert.ok(ops.some(o=>o.method==='eq'&&o.args.join() === 'role,institutional_cycle'));
  assert.ok(ops.some(o=>o.method==='eq'&&o.args.join() === 'input_snapshot->>trigger,scheduled'));
  assert.ok(ops.some(o=>o.method==='lte'&&o.args.join() === 'created_at,'+cutoff));
  assert.ok(ops.some(o=>o.method==='limit'&&o.args[0]===2));
  assert.doesNotMatch(String(ops.find(o=>o.method==='select')?.args),/output_envelope/);
 }
});
test('no prior read proof means no recurrence claim; future-created invalid',async()=>{
 const result=await readInstitutionalRunHealth(cutoff,async slot=>slot.startsWith('2026-12-30')?{data:[row('2026-12-30')],error:null}:{data:null,error:'unavailable'});
 assert.equal(result.condition,'EVIDENCE_PENDING');assert.equal(result.previousObservation,'READ_UNAVAILABLE');
 const invalid=await readInstitutionalRunHealth(cutoff,async slot=>({data:[{...row(slot.slice(0,10)),created_at:'2026-12-31T07:15:39.499233Z'}],error:null}));
 assert.equal(invalid.condition,'AMBIGUOUS_RECEIPTS');
});
