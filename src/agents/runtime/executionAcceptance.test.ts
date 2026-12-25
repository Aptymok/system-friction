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
