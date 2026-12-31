import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveExecutionWorkState, projectExecutionRecordFromEvent} from './executionRecords';
import {captureAcceptanceInput} from './executionAcceptanceInput';
import type {KernelContext} from './kernelContext';

function recorded(payload:Record<string,unknown>={}) {
 const result=projectExecutionRecordFromEvent({event_id:'event',event_name:'SFI_AGENT_EXECUTED',occurred_at:'2026-12-24T17:00:00Z',source:{sourceId:'field_observer'},hash_self:'a'.repeat(64),payload:{executionId:'ex',aiGovernance:{disposition:'ALLOW_INTERNAL'},...payload}});
 assert(result);return result;
}
test('recorded execution without purpose is not accepted or complete',()=>{
 const r=recorded({evidenceBefore:10,evidenceAfter:11});
 assert.equal(r.executed,true);
 assert.equal(r.acceptance.status,'NOT_ACCEPTED');
 assert(r.acceptance.gaps.includes('PURPOSE_MISSING'));
 assert(r.acceptance.gaps.includes('INPUT_EVIDENCE_NOT_RECONSTRUCTABLE'));
 assert.equal(deriveExecutionWorkState(r),'WAITING_EVIDENCE');
});
test('failed model or deterministic work is not labelled complete by a persisted execution event',()=>{
 const r=recorded({purpose:'Read an evidence record',llmError:'provider failed'});
 assert.equal(deriveExecutionWorkState(r),'FAILED');
});
test('input references and declared terms never replace independent acceptance',()=>{
 const r=recorded({purpose:'Check an evidence record',requestedBy:'requester',acceptanceInput:{purpose:'Check an evidence record',requestedBy:'requester',inputEvidence:[{id:'source',sha256:'b'.repeat(64)}],inputEvidenceCount:1,recordedAt:'2026-12-24T16:59:00Z',timeRange:{from:'2026-12-24T16:00:00Z',to:'2026-12-24T17:00:00Z',timezone:'UTC'},expectedReturn:'Readable comparison',minimumReturn:'At least one corroborated observation',hypothesis:'Claim survives examination',contrast:'Independent source'},metadata:{agentInsight:{epistemicClass:'INFERENCE',summary:'Observed a recorded claim'}}});
 assert.equal(r.acceptance.status,'REVIEW_REQUIRED');
 assert.equal(deriveExecutionWorkState(r),'WAITING_RETURN');
});

function context():KernelContext{return {cycleId:'cycle',logbookId:'logbook',currentEvent:'event',evidence:[{id:'one',source:'fixture',confidence:0.5,payload:{z:1,a:'private text'}}],hypotheses:[],contradictions:[],simulations:[],predictions:[],risks:[],opportunities:[],metadata:{}};}
test('capture preserves actual before-execution purpose and input digest without raw source payload',()=>{
 const c=context(); c.metadata.objective='Analyze the supplied source';c.metadata.actorId='requester';
 const before=captureAcceptanceInput(c,Date.parse('2026-12-24T16:59:00Z'));
 c.metadata.objective='Different objective';c.evidence[0].payload={z:2};
 assert.equal(before.purpose,'Analyze the supplied source');assert.equal(before.requestedBy,'requester');
 assert.notEqual(before.inputEvidence[0].sha256,captureAcceptanceInput(c,Date.parse('2026-12-24T17:00:00Z')).inputEvidence[0].sha256);
 assert(!JSON.stringify(before).includes('private text'));
});
test('capture never supplies generic purpose, actor or return contract',()=>{
 const v=captureAcceptanceInput(context(),Date.parse('2026-12-24T16:59:00Z'));
 assert.equal(v.purpose,null);assert.equal(v.requestedBy,null);assert.equal(v.minimumReturn,null);
});

test('recorded augmentation failure and degradation remain visible without thrown errors',()=>{
 for(const [augmentation,work] of [['FAILED','FAILED'],['DEGRADED','DEGRADED'],['NOT_AVAILABLE','DEGRADED']] as const){
   const r=recorded({llmAugmentationRequested:true,llmAugmentationStatus:augmentation,deterministicError:null,llmError:null});
   assert.equal(r.executed,true);
   assert.equal(r.attempt.deterministic,'ATTEMPT_RECORDED_NO_DETERMINISTIC_ERROR');
   assert.equal(r.attempt.augmentationStatus,augmentation);
   assert.equal(r.acceptance.status,'NOT_ACCEPTED');
   assert.equal(deriveExecutionWorkState(r),work);
 }
});
test('deterministic-only and complete augmentation are distinct; unknown and missing output are not clean attempts',()=>{
 const only=recorded({llmAugmentationRequested:false,llmAugmentationStatus:'NOT_REQUESTED'});
 const complete=recorded({llmAugmentationRequested:true,llmAugmentationStatus:'COMPLETE',metadata:{agentInsight:{epistemicClass:'INFERENCE',status:'COMPLETE',summary:'bounded interpretation'}}});
 const missing=recorded({llmAugmentationRequested:true,llmAugmentationStatus:'COMPLETE',metadata:{agentInsight:{epistemicClass:'INFERENCE',status:'COMPLETE'}}});
 assert.equal(only.attempt.disposition,'CLEAN_RECORDED_ATTEMPT');
 assert.equal(only.attempt.augmentationStatus,'NOT_REQUESTED');
 assert.equal(complete.attempt.disposition,'CLEAN_RECORDED_ATTEMPT');
 assert.equal(missing.attempt.readableInference,false);
 assert.equal(missing.attempt.disposition,'DEGRADED');
 assert.equal(deriveExecutionWorkState(missing),'DEGRADED');
 assert.equal(recorded().attempt.disposition,'UNKNOWN');
});
test('contradictory receipt or runtime error does not become a clean attempt',()=>{
 const conflict=recorded({llmAugmentationRequested:false,llmAugmentationStatus:'COMPLETE',metadata:{agentInsight:{epistemicClass:'INFERENCE',status:'COMPLETE',summary:'bounded interpretation'}}});
 assert.equal(conflict.attempt.augmentationStatus,'CONFLICTED');
 assert.equal(deriveExecutionWorkState(conflict),'DEGRADED');
 const runtime=recorded({runtimeError:'runtime failure',llmAugmentationRequested:false,llmAugmentationStatus:'NOT_REQUESTED'});
 assert.equal(deriveExecutionWorkState(runtime),'FAILED');
 assert.equal(runtime.attempt.disposition,'FAILED');
});
test('skipped receipt with preflight error is not evidence the deterministic executor ran or failed',async()=>{
 const {projectExecutionAttempt}=await import('./executionRecords');
 const skipped=projectExecutionAttempt({deterministicError:'governance preflight blocked',llmAugmentationRequested:false,llmAugmentationStatus:'NOT_REQUESTED'},false);
 assert.equal(skipped.deterministic,'NO_EXECUTED_RECEIPT');
 assert.equal(skipped.deterministicErrorRecorded,true);
 assert.equal(skipped.disposition,'FAILED');
 const noError=projectExecutionAttempt({},false);
 assert.equal(noError.deterministic,'NO_EXECUTED_RECEIPT');assert.equal(noError.deterministicErrorRecorded,false);
 const failed=projectExecutionAttempt({deterministicError:'executor error'},true);
 assert.equal(failed.deterministic,'FAILED');assert.equal(failed.deterministicErrorRecorded,true);
});
