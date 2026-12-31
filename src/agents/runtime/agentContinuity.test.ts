import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonicalizeEventPayload} from '../../../packages/events/src/schema';
import {hashEpistemicEvent} from '@/memory/events/eventStore';
import {agentScope,establishTenantAgentScope,establishInstitutionalAgentScope,prepareAgentContinuity,stableAgentIdentity,verifiedPrior, type ContinuityReaderWriter} from './agentContinuity';
import {createKernelContext} from './createKernelContext';
import {mergeCheckpointContext,checkpointContextProjection} from './cognitiveCycle';
const now=Date.parse('2026-12-26T12:00:00Z');
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(v))).digest('hex');
function fixture(cycle='cycle-1',owner='owner-1',tenant='tenant-1'){
 const c=createKernelContext(cycle,'log:'+cycle,'SFI_TASK_REQUESTED');c.taskId='task:'+cycle;c.metadata={actorId:'worker',executionOwnerId:owner,tenantId:tenant};return establishTenantAgentScope(c,{tenantId:tenant,ownerId:owner});
}
// Isolated deterministic storage fixture: uses actual canonical event hash, not a production write.
function ledger(){
 const rows=new Map<string,any>();let seq=0;
 function write(x:any){
   if(rows.has(x.eventId))return {ok:false};
   const material={eventId:x.eventId,eventName:x.eventName,logbookId:x.logbookId,epistemicClass:x.epistemicClass??'observed',confidence:1,payload:x.payload,source:x.source,occurredAt:x.occurredAt,schemaVersion:'test-only',checksum:hash(x.payload),lineage:x.lineage??[],hashPrev:null};
   rows.set(x.eventId,{event_id:x.eventId,event_name:x.eventName,logbook_id:x.logbookId,epistemic_class:material.epistemicClass,confidence:1,payload:x.payload,source:x.source,occurred_at:x.occurredAt,created_at:x.occurredAt,schema_version:'test-only',checksum:material.checksum,lineage:material.lineage,hash_prev:null,hash_self:hashEpistemicEvent(material),sequence:++seq});
   return {ok:true,data:{event_id:x.eventId}};
 }
 const store:ContinuityReaderWriter={get:async id=>rows.get(id)??null,prior:async(id,cutoff)=>[...rows.values()].reverse().find(e=>e.payload.continuity?.identity===id&&e.event_name==='SFI_AGENT_EXECUTED'&&e.created_at<=cutoff)??null,claim:async x=>write(x)};
 return {rows,store,write};
}
test('scoped identities persist across cycles, model/provider changes and segregate owners and tenants',async()=>{
 const l=ledger();const a=await prepareAgentContinuity('field_observer',fixture(),now,l.store);assert.ok(a);
 const next=fixture('cycle-2');next.metadata.llmRuntime={provider:'different-provider',model:'different-model'};
 const b=await prepareAgentContinuity('field_observer',next,now+1000,l.store);assert.ok(b);
 assert.equal(a.identity,b.identity);assert.notEqual(a.executionId,b.executionId);assert.notEqual(a.invocationId,b.invocationId);
 assert.notEqual(a.identity,stableAgentIdentity(agentScope(fixture('cycle-3','other'))!,'field_observer'));
 assert.notEqual(a.identity,stableAgentIdentity(agentScope(fixture('cycle-3','owner-1','other'))!,'field_observer'));
});
test('same-cycle claim cannot execute twice including lost terminal acknowledgement',async()=>{
 const l=ledger();await prepareAgentContinuity('field_observer',fixture(),now,l.store);
 await assert.rejects(prepareAgentContinuity('field_observer',fixture(),now+1000,l.store),/ALREADY_CLAIMED/);
});
test('readback links an actual canonical fixture receipt and verifies availability and tamper rejection',async()=>{
 const l=ledger();const a=await prepareAgentContinuity('field_observer',fixture(),now,l.store);assert.ok(a);
 l.write({eventId:a.receiptEventId,eventName:'SFI_AGENT_EXECUTED',logbookId:'log:cycle-1',source:{sourceId:'field_observer',sourceType:'runtime'},occurredAt:new Date(now+1000).toISOString(),lineage:[a.claimEventId],payload:{executionId:a.executionId,continuity:a}});
 const r=l.rows.get(a.receiptEventId);assert.equal(verifiedPrior(r,a.identity,'field_observer',new Date(now).toISOString()),null);
 const b=await prepareAgentContinuity('field_observer',fixture('cycle-2'),now+2000,l.store);assert.ok(b);assert.equal(b.predecessor?.eventId,a.receiptEventId);
 r.payload={...r.payload,extra:'tampered'};assert.equal(verifiedPrior(r,a.identity,'field_observer',new Date(now+3000).toISOString()),null);
 await assert.rejects(prepareAgentContinuity('field_observer',fixture('cycle-3'),now+3000,l.store),/PREDECESSOR_UNVERIFIED/);
});
test('untrusted metadata cannot establish institutional scope and trusted marker never serializes',async()=>{
 const c=createKernelContext('x','institutional-cycle:x','SFI_INSTITUTIONAL_CYCLE');c.metadata={institutionalScope:true,autonomousInstitutionalCycle:true};
 assert.equal(agentScope(c),null);assert.equal(await prepareAgentContinuity('field_observer',c,now),null);
 const trusted=establishInstitutionalAgentScope(c);assert.equal(agentScope(trusted)?.kind,'INSTITUTIONAL_SYSTEM');
 assert.equal(agentScope(JSON.parse(JSON.stringify(trusted))),null);
 assert.equal(agentScope({...trusted})?.kind,'INSTITUTIONAL_SYSTEM');
});
test('checkpoint cannot inherit cross-owner or cross-tenant context; same-scope retains authority',()=>{
 const c=fixture();const stored=JSON.parse(JSON.stringify(checkpointContextProjection(c)));
 assert.equal(mergeCheckpointContext(c,stored).metadata.executionOwnerId,'owner-1');
 assert.throws(()=>mergeCheckpointContext(fixture('cycle-1','other'),stored),/SCOPE_MISMATCH/);
 assert.throws(()=>mergeCheckpointContext(fixture('cycle-1','owner-1','other'),stored),/SCOPE_MISMATCH/);
});
test('registered real field observer emits scoped receipt and journal; duplicate cannot execute',async()=>{
 const {runCognitiveAgent}=await import('./runtimeAgentExecutor');
 const l=ledger(),c=fixture();
 c.metadata.llmAugmentation=false;
 const result=await runCognitiveAgent('field_observer',c,{nowMs:()=>now,continuityStore:l.store,recordExecutionEvent:async(agentId,eventType,payload,continuity)=>{
   assert.ok(continuity);
   const date=new Date(now+10).toISOString();
   const persisted=l.write({eventId:continuity.receiptEventId,eventName:eventType,logbookId:c.logbookId,source:{sourceId:agentId,sourceType:'runtime'},occurredAt:date,lineage:[continuity.claimEventId],payload});
   assert.equal(persisted.ok,true);
   return {id:continuity.receiptEventId,eventType,agentId,payload,createdAt:date};
 }});
 assert.equal(result.executed,true);
 const receipt=l.rows.get(result.receipt!.eventId);
 assert.equal(receipt.payload.journal.reflectionStatus,'NOT_RECORDED');
 assert.equal(receipt.payload.journal.curiosityQuestion,null);
 assert.equal(receipt.payload.continuity.identity,stableAgentIdentity(agentScope(c)!,'field_observer'));
 await assert.rejects(runCognitiveAgent('field_observer',fixture(),{nowMs:()=>now+20,continuityStore:l.store}),/ALREADY_CLAIMED/);
});
test('claim failure never calls executor; simultaneous fixture invocation has one acknowledged claim',async()=>{
 const {runCognitiveAgent}=await import('./runtimeAgentExecutor');
 const l=ledger(),s={...l.store,claim:async()=>({ok:false})};
 let called=false;
 await assert.rejects(runCognitiveAgent('field_observer',fixture(),{nowMs:()=>now,continuityStore:s,executeAgent:(_a,c)=>{called=true;return c}}),/CLAIM_NOT_ACKNOWLEDGED/);
 assert.equal(called,false);
 const race=await Promise.allSettled([prepareAgentContinuity('field_observer',fixture(),now,l.store),prepareAgentContinuity('field_observer',fixture(),now,l.store)]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
});
test('tenant metadata alone cannot create scope, and exact authorized broker revisions distinguish legitimate invocations',async()=>{
 const untrusted=createKernelContext('c','log','SFI_TASK_REQUESTED');untrusted.metadata={tenantId:'victim',actorId:'victim',executionOwnerId:'victim'};
 assert.equal(agentScope(untrusted),null);
 const a=fixture();a.metadata.executionRequestSource='CAPABILITY_BROKER';a.metadata.executionId='authorized-request-a';a.metadata.capabilityBroker={requestId:'authorized-request-a'};
 const l=ledger(),first=await prepareAgentContinuity('field_observer',a,now,l.store);assert.ok(first);assert.equal(first.executionId,'authorized-request-a');
 a.metadata.executionId='authorized-request-b';a.metadata.capabilityBroker={requestId:'authorized-request-b'};
 const second=await prepareAgentContinuity('field_observer',a,now+1,l.store);assert.ok(second);assert.notEqual(first.invocationId,second.invocationId);assert.equal(second.identity,first.identity);
});
test('sub-millisecond later availability cannot appear at cutoff',async()=>{
 const l=ledger();const a=await prepareAgentContinuity('field_observer',fixture(),now,l.store);assert.ok(a);
 l.write({eventId:a.receiptEventId,eventName:'SFI_AGENT_EXECUTED',logbookId:'log:cycle-1',source:{sourceId:'field_observer',sourceType:'runtime'},occurredAt:'2026-12-26T12:00:00.000Z',lineage:[a.claimEventId],payload:{executionId:a.executionId,continuity:a}});
 const r=l.rows.get(a.receiptEventId);r.created_at='2026-12-26T12:00:00.000001+00:00';r.occurred_at='2026-12-26T12:00:00+00:00';
 assert.equal(verifiedPrior(r,a.identity,'field_observer','2026-12-26T12:00:00.000Z'),null);
 assert.ok(verifiedPrior(r,a.identity,'field_observer','2026-12-26T12:00:00.000001Z'));
});
test('explicit model question schema never infers questions from missing evidence; malformed optional output remains absent',async()=>{
 const {parseInsight}=await import('@/integrations/ai/agentLlmClient');
 const base={summary:'test summary',observations:[],hypotheses:[],contradictions:[],rivalCauses:[],systemicMechanism:null,missingEvidence:['Need data'],recommendations:[],interventions:[],confidence:20};
 assert.equal(parseInsight(JSON.stringify(base))?.curiosityQuestion,null);
 assert.equal(parseInsight(JSON.stringify({...base,curiosityQuestion:'fake'}))?.curiosityQuestion,null);
 assert.deepEqual(parseInsight(JSON.stringify({...base,curiosityQuestion:{question:'What is the measurement window?',purpose:'bound scope',uncertainty:'missing timing',evidenceRefs:[]}}))?.curiosityQuestion,{question:'What is the measurement window?',purpose:'bound scope',uncertainty:'missing timing',evidenceRefs:[]});
});
test('ROOT response service accepts exact verified institutional question only, preserves different answers and dedups replay',async()=>{
 const {appendInstitutionalQuestionAnswer,projectVerifiedInstitutionalQuestion,projectVerifiedAnswer}=await import('./agentQuestionResponse');
 const l=ledger(),c=establishInstitutionalAgentScope(createKernelContext('x','institutional-cycle:x','SFI_INSTITUTIONAL_CYCLE'));
 const a=await prepareAgentContinuity('field_observer',c,now,l.store);assert.ok(a);
 l.write({eventId:a.receiptEventId,eventName:'SFI_AGENT_EXECUTED',logbookId:c.logbookId,source:{sourceId:'field_observer',sourceType:'runtime'},occurredAt:new Date(now+1000).toISOString(),lineage:[a.claimEventId],payload:{executionId:a.executionId,cycleId:c.cycleId,continuity:a,llmAugmentationStatus:'COMPLETE',metadata:{agentInsight:{status:'COMPLETE',agentId:'field_observer',curiosityQuestion:{question:'Test-only question?',purpose:'test fixture',uncertainty:'test',evidenceRefs:[]}}},journal:{contract:'SFI-AGENT-OPERATIONAL-JOURNAL-1.0',curiosityQuestion:{question:'Test-only question?',purpose:'test fixture',uncertainty:'test',evidenceRefs:[]}}}});
 assert.ok(projectVerifiedInstitutionalQuestion(l.rows.get(a.receiptEventId)));
 const io={get:l.store.get,append:async(x:any)=>l.write(x)};
 const req={questionEventId:a.receiptEventId,actorId:'authenticated-root-fixture',answer:'English answer.',language:'en' as const};
 const first=await appendInstitutionalQuestionAnswer(req,io);assert.equal(first.duplicate,false);
 const answer=await projectVerifiedAnswer(l.rows.get(first.eventId),a.identity,new Date(Date.now()+1000).toISOString(),io.get);assert.ok(answer);assert.equal(answer.answer,req.answer);
 assert.equal(await projectVerifiedAnswer(l.rows.get(first.eventId),'other-identity',new Date(Date.now()+1000).toISOString(),io.get),null);
 assert.equal(await projectVerifiedAnswer(l.rows.get(first.eventId),a.identity,new Date(now).toISOString(),io.get),null);
 const originalAnswer=l.rows.get(first.eventId),questionRow=l.rows.get(a.receiptEventId),claimRow=l.rows.get(a.claimEventId);
 const originalSeq=originalAnswer.sequence;originalAnswer.sequence=questionRow.sequence;assert.equal(await projectVerifiedAnswer(originalAnswer,a.identity,new Date(Date.now()+1000).toISOString(),io.get),null);originalAnswer.sequence=originalSeq;
 const oldClaimAvailability=claimRow.created_at;claimRow.created_at=new Date(now+2000).toISOString();assert.equal(await projectVerifiedAnswer(originalAnswer,a.identity,new Date(Date.now()+1000).toISOString(),io.get),null);claimRow.created_at=oldClaimAvailability;
 const oldAnswerAvailability=originalAnswer.created_at;originalAnswer.created_at=new Date(now).toISOString();assert.equal(await projectVerifiedAnswer(originalAnswer,a.identity,new Date(Date.now()+1000).toISOString(),io.get),null);originalAnswer.created_at=oldAnswerAvailability;
 const same=await appendInstitutionalQuestionAnswer(req,io);assert.equal(same.duplicate,true);assert.equal(first.eventId,same.eventId);
 const revised=await appendInstitutionalQuestionAnswer({...req,answer:'Revised answer.'},io);assert.notEqual(first.eventId,revised.eventId);
 await assert.rejects(appendInstitutionalQuestionAnswer({...req,questionEventId:'unknown'},io),/NOT_VERIFIED/);
 await assert.rejects(appendInstitutionalQuestionAnswer({...req,actorId:'field_observer'},io),/NOT_DISTINCT/);
 const t=await prepareAgentContinuity('field_observer',fixture(),now,l.store);assert.ok(t);
 l.write({eventId:t.receiptEventId,eventName:'SFI_AGENT_EXECUTED',logbookId:'log:cycle-1',source:{sourceId:'field_observer',sourceType:'runtime'},occurredAt:new Date(now+1000).toISOString(),payload:{executionId:t.executionId,cycleId:'cycle-1',continuity:t,llmAugmentationStatus:'COMPLETE',metadata:{agentInsight:{status:'COMPLETE',agentId:'field_observer',curiosityQuestion:{question:'Test-only question?',purpose:'test fixture',uncertainty:'test',evidenceRefs:[]}}},journal:{contract:'SFI-AGENT-OPERATIONAL-JOURNAL-1.0',curiosityQuestion:{question:'Test-only question?',purpose:'test fixture',uncertainty:'test',evidenceRefs:[]}}}});
 await assert.rejects(appendInstitutionalQuestionAnswer({...req,questionEventId:t.receiptEventId},io),/NOT_VERIFIED/);
});
test('next same persistent institutional role receives bounded prior declaration, another role does not',async()=>{
 const {runCognitiveAgent}=await import('./runtimeAgentExecutor');
 const l=ledger(),c=establishInstitutionalAgentScope(createKernelContext('next','institutional-cycle:next','SFI_INSTITUTIONAL_CYCLE'));
 c.metadata.llmAugmentation=false;
 const identity=stableAgentIdentity(agentScope(c)!,'field_observer');
 const reader=async (request:{identity:string})=>request.identity===identity?[{eventId:'verified-fixture-answer',questionEventId:'fixture-question',agentIdentity:identity,answer:'Declared response',language:'en' as const,occurredAt:new Date(now-1000).toISOString(),availableAt:new Date(now-1000).toISOString(),boundary:'DECLARED_ACTOR_RESPONSE_NOT_EVIDENCE_OR_AUTHORITY' as const}]:[];
 const writer:NonNullable<import('./runtimeAgentExecutor').RuntimeAgentExecutorDependencies['recordExecutionEvent']>=async(agentId,eventType,payload,cont)=>{
   assert.ok(cont);const time=new Date(now+10).toISOString();
   l.write({eventId:cont.receiptEventId,eventName:eventType,logbookId:c.logbookId,source:{sourceId:agentId,sourceType:'runtime'},occurredAt:time,lineage:[cont.claimEventId],payload});
   return {id:cont.receiptEventId,eventType,agentId,payload,createdAt:time};
 };
 const first=await runCognitiveAgent('field_observer',c,{nowMs:()=>now,continuityStore:l.store,readFounderAnswers:reader,recordExecutionEvent:writer});
 assert.deepEqual(l.rows.get(first.receipt!.eventId).payload.journal.founderResponseRefs,['verified-fixture-answer']);
 assert.equal(checkpointContextProjection(first.context).metadata.agentFounderResponses,null);
 const second=await runCognitiveAgent('risk_agent',first.context,{nowMs:()=>now+100,continuityStore:l.store,readFounderAnswers:reader,recordExecutionEvent:writer});
 assert.deepEqual(l.rows.get(second.receipt!.eventId).payload.journal.founderResponseRefs,[]);
});

test('verified completed-run revision permits a genuinely new round but cannot replay an interrupted invocation',async()=>{
 const {bindAgentRunRevision,agentRunRevision}=await import('./agentContinuity');
 const l=ledger(),first=bindAgentRunRevision(fixture(),'completed-run-1');
 const a=await prepareAgentContinuity('field_observer',first,now,l.store);assert.ok(a);
 assert.equal(a.runRevision,'completed-run-1');
 const claim=l.rows.get(a.claimEventId);assert(claim.lineage.includes('completed-run-1'));
 const retry=bindAgentRunRevision(fixture(),'completed-run-1');
 const checkpoint=JSON.parse(JSON.stringify(checkpointContextProjection(first)));
 assert.equal(agentRunRevision(mergeCheckpointContext(retry,checkpoint)),'completed-run-1');
 await assert.rejects(prepareAgentContinuity('field_observer',mergeCheckpointContext(retry,checkpoint),now+1,l.store),/ALREADY_CLAIMED/);
 const next=bindAgentRunRevision(fixture(),'completed-run-2');
 const b=await prepareAgentContinuity('field_observer',next,now+2,l.store);assert.ok(b);
 assert.equal(a.identity,b.identity);assert.notEqual(a.invocationId,b.invocationId);
 assert.throws(()=>mergeCheckpointContext(next,checkpoint),/RUN_REVISION_MISMATCH/);
 const oldCheckpoint=JSON.parse(JSON.stringify(checkpointContextProjection(fixture())));
 assert.equal(agentRunRevision(mergeCheckpointContext(next,oldCheckpoint)),null);
 const untrusted=fixture();untrusted.metadata.agentRunRevision='forged';
 assert.equal(agentRunRevision(untrusted),null);
});
