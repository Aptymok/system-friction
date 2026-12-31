import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDailyAgentRole,runDailyAgentCoverage,readDailyAgentCoverage,readJrCoordinationAssessment} from './dailyAgentCoverage';
import {SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY} from './convergedRegistry';
const common={executions:[],skips:[],jobs:[],readsComplete:true,queueComplete:true,mode:'NORMAL',queueEnabled:true,egressEnabled:true,asOf:'2026-12-26T12:00:00.000Z',activeCaseCount:3,caseInventoryComplete:true,caseCandidates:[{kinds:['SOURCE','OBSERVATION','UNRESOLVED_QUESTION']}]};
test('TEST all canonical roles are checked independently, no unauthorized execution or invented success',()=>{
 const roles=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>projectDailyAgentRole({...common,agentId:a.id}));assert.equal(roles.length,SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length);assert.ok(roles.every(r=>r.assessment==='CHECKED_NOT_EXECUTED'&&!r.executedToday&&r.lastExecution===null&&r.caseClosureAuthority===false));const e=roles.find(r=>r.agentId==='evidence_hunter')!;assert.equal(e.roleState,'NO_AUTHORIZED_ASSIGNMENT_OBSERVED');assert.ok(e.prerequisite);assert.ok(e.assignmentCandidate.purpose);
});
test('TEST only actual due queue items are marked due and paused/restricted/truncated are explicit',()=>{
 const job={status:'QUEUED',available_at:'2026-12-26T11:00:00Z',created_at:'2026-12-26T09:00:00Z',updated_at:'2026-12-26T10:00:00Z',expires_at:null,cancel_requested_at:null,lease_until:null,attempts:0,max_attempts:2};const role=projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job]});assert.equal(role.roleState,'AUTHORIZED_QUEUE_WORK_DUE');assert.equal(role.dueAuthorizedJobs,1);assert.equal(role.executedToday,false);assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],queueComplete:false}).roleState,'READ_INCOMPLETE');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],mode:'EMERGENCY_HALT'}).roleState,'PAUSED_BY_CONTINUITY');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],egressEnabled:false}).roleState,'SCHEDULED_EGRESS_RESTRICTED');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[{...job,cancel_requested_at:'2026-12-26T10:00:00Z'}]}).dueAuthorizedJobs,0);
});
test('TEST one daily aggregate receipt, retry does not generate another assessment or dispatch',async()=>{
 const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';let written:any=null,reads=0;const db={from(table:string){let exact=false;const q:any={select:()=>q,eq:(k:string)=>{if(k==='event_id')exact=true;return q},order:()=>q,limit:()=>q,is:()=>q,in:()=>q,lte:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:exact&&written?dailyReceiptFromAppend(written):null,error:null}),then:(resolve:(v:unknown)=>unknown)=>{reads++;return Promise.resolve({data:[],count:0,error:null}).then(resolve)}};return q;}};
 try{const deps={db:db as never,append:async(v:any)=>{written=v;return {ok:true,data:dailyReceiptFromAppend(v)} as any}};const first=await runDailyAgentCoverage({now:common.asOf},deps);assert.equal(first.recorded,true);assert.equal(written.payload.checkedRoleCount,SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length);assert.equal(written.payload.actualDispatches,0);assert.equal(written.payload.jr.bridgeState,'CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED');const before=reads;const repeat=await runDailyAgentCoverage({now:common.asOf},deps);assert.equal(repeat.state,'DAILY_CHECK_ALREADY_RECORDED');assert.equal(reads,before);}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}
});

import {createHash} from 'node:crypto';
import {canonicalizeEventPayload} from '../../../packages/events/src/schema';
import {hashEpistemicEvent} from '@/memory/events/eventStore';
import {CONTINUITY_CONTRACT,stableAgentIdentity} from './agentContinuity';
const roleId='evidence_hunter';
const institutionalScope={kind:'INSTITUTIONAL_SYSTEM',namespace:'SFI_INSTITUTIONAL_RUNTIME',ownerId:'sfi_institutional_cycle'} as const;
const ownerScope={kind:'TENANT_OWNER',tenantId:'fixture-tenant',ownerId:'fixture-owner'} as const;
function receiptFixture(id:string,scope:typeof institutionalScope|typeof ownerScope,at:string,created=at,agentId=roleId,extra:Record<string,unknown>={}){
 const payload={executionId:'execution:'+id,continuity:{contract:CONTINUITY_CONTRACT,scopeKind:scope.kind,identity:stableAgentIdentity(scope,agentId),receiptEventId:id,executionId:'execution:'+id},...extra};
 const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(payload))).digest('hex');
 const e={eventId:id,eventName:'SFI_AGENT_EXECUTED',logbookId:'test-only',schemaVersion:'test-only',epistemicClass:'observed' as const,confidence:1,source:{sourceId:agentId,sourceType:'runtime'},payload,checksum,lineage:[],occurredAt:at,hashPrev:null};
 return {event_id:id,event_name:e.eventName,logbook_id:e.logbookId,schema_version:e.schemaVersion,epistemic_class:e.epistemicClass,confidence:1,source:e.source,payload,checksum,lineage:[],occurred_at:at,created_at:created,hash_prev:null,hash_self:hashEpistemicEvent(e)};
}
test('daily coverage classifies only hash verified institutional continuity as SFI, never a tenant owner by default',()=>{
 const a=receiptFixture('a',institutionalScope,'2026-12-26T10:00:00.000Z');
 const b=receiptFixture('b',ownerScope,'2026-12-26T11:00:00.000Z');
 const r=projectDailyAgentRole({...common,agentId:roleId,executions:[b,a]});
 assert.equal(r.executedToday,true);assert.equal(r.institutionalExecutedToday,true);assert.equal(r.unclassifiedExecutedToday,true);
 assert.equal(r.lastExecution?.project,null);assert.equal(r.lastExecution?.projectClassification,'UNCLASSIFIED');
 const i=projectDailyAgentRole({...common,agentId:roleId,executions:[a]});
 assert.equal(i.lastExecution?.project,'SFI');assert.equal(i.institutionalExecutedToday,true);assert.equal(i.unclassifiedExecutedToday,false);
});
test('future or wrong-role receipts cannot count toward daily coverage despite a valid internal hash',()=>{
 const a=receiptFixture('future',institutionalScope,'2026-12-26T13:00:00.000Z');
 const b=receiptFixture('future-created',institutionalScope,'2026-12-26T10:00:00.000Z','2026-12-26T13:00:00.000Z');
 const c=receiptFixture('different-role',institutionalScope,'2026-12-26T10:00:00.000Z',undefined,'field_observer');
 const r=projectDailyAgentRole({...common,agentId:roleId,executions:[a,b,c]});
 assert.equal(r.executedToday,false);assert.equal(r.institutionalExecutedToday,false);assert.equal(r.unclassifiedExecutedToday,false);assert.equal(r.lastExecution,null);
 assert.equal(r.boundedHistory.excludedScopeOrTime,3);assert.equal(r.roleState,'READ_INCOMPLETE');
});
test('daily receipt ID and UTC day agree for offset inputs; invalid or sub-millisecond timestamps never write',async()=>{
 const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';let written:any=null,reads=0;
 const db={from(table:string){reads++;const q:any={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,is:()=>q,in:()=>q,lte:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:[],count:0,error:null}).then(resolve)};return q;}};
 try{
  const deps={db:db as never,append:async(v:any)=>{written=v;return {ok:true,data:dailyReceiptFromAppend(v)} as any}};
  for(const now of ['nonsense','2026-12-26T23:30:00.000001-06:00']){
   const result=await runDailyAgentCoverage({now},deps);
   assert.equal(result.recorded,false);assert.equal(result.state,'DAILY_CHECK_TIME_INVALID');assert.equal(reads,0);
  }
  const result=await runDailyAgentCoverage({now:'2026-12-25T23:30:00-06:00'},deps);
  assert.equal(result.recorded,true);assert.equal(written.payload.day,'2026-12-26');assert.equal(written.eventId,'SFI-DAILY-AGENT-COVERAGE:2026-12-26');assert.equal(written.occurredAt,'2026-12-26T05:30:00.000Z');
 }finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}
});

const jobBase={status:'QUEUED',created_at:'2026-12-26T10:00:00Z',updated_at:'2026-12-26T11:00:00Z',available_at:'2026-12-26T12:00:00.000001Z',expires_at:null,cancel_requested_at:null,lease_until:null,attempts:0,max_attempts:2};
test('exact due and expiry clocks preserve offset and microsecond ordering; expired and exhausted rows not active',()=>{
 const project=(jobs:any[],asOf=common.asOf)=>projectDailyAgentRole({...common,agentId:roleId,jobs,asOf});
 assert.equal(project([jobBase]).dueAuthorizedJobs,0);assert.equal(project([jobBase]).activeAuthorizedJobs,1);
 assert.equal(project([{...jobBase,available_at:'2026-12-26T06:00:00-06:00'}]).dueAuthorizedJobs,1);
 assert.equal(project([{...jobBase,available_at:'2026-12-26T12:00:00.000002Z'}],'2026-12-26T06:00:00.000003-06:00').dueAuthorizedJobs,1);
 assert.equal(project([{...jobBase,available_at:'2026-12-26T11:00:00Z',expires_at:'2026-12-26T12:00:00.000001Z'}]).dueAuthorizedJobs,1);
 assert.equal(project([{...jobBase,available_at:'2026-12-26T11:00:00Z',expires_at:'2026-12-26T06:00:00-06:00'}]).activeAuthorizedJobs,0);
 assert.equal(project([{...jobBase,available_at:'2026-12-26T11:00:00Z',attempts:2}]).dueAuthorizedJobs,0);
 assert.equal(project([{...jobBase,status:'RUNNING',attempts:2,worker_id:'fixture-worker',lease_token:'00000000-0000-4000-8000-000000000001',lease_until:'2026-12-26T12:00:00.000001Z'}]).activeAuthorizedJobs,1);
 assert.equal(project([{...jobBase,status:'RUNNING',attempts:2,worker_id:'fixture-worker',lease_token:'00000000-0000-4000-8000-000000000001',lease_until:'2026-12-26T12:00:00.000000Z'}]).activeAuthorizedJobs,0);
});
test('invalid or post-cutoff queue state is incomplete, never due or falsely absent; receipt clocks cannot run backward',()=>{
 const malformed=[{...jobBase,expires_at:'2026-02-30T12:00:00Z'},{...jobBase,updated_at:'2026-12-26T12:00:00.000001Z'},{...jobBase,available_at:'2026-12-26T11:00:00'},{...jobBase,created_at:'2026-12-26T11:00:00.000001Z',updated_at:'2026-12-26T11:00:00Z'}];
 for(const j of malformed){const r=projectDailyAgentRole({...common,agentId:roleId,jobs:[j]});assert.equal(r.roleState,'READ_INCOMPLETE');assert.equal(r.dueAuthorizedJobs,0);assert.equal(r.activeAuthorizedJobs,0);}
 const reversed=receiptFixture('reversed',institutionalScope,'2026-12-26T11:00:00.000Z','2026-12-26T10:00:00.000Z');const r=projectDailyAgentRole({...common,agentId:roleId,executions:[reversed]});assert.equal(r.executedToday,false);assert.equal(r.lastExecution,null);assert.equal(r.roleState,'READ_INCOMPLETE');
});
test('daily receipt and exact project classification do not accept a truncated history as complete',()=>{const receipts=Array.from({length:12},(_,i)=>receiptFixture(`post-${i}`,institutionalScope,'2026-12-26T13:00:00.000Z'));const r=projectDailyAgentRole({...common,agentId:roleId,executions:receipts});assert.equal(r.roleState,'READ_INCOMPLETE');assert.equal(r.executedToday,false);assert.equal(r.boundedHistory.absenceNotEstablished,true);});

function dailyReceipt(payloadUpdate:Record<string,unknown>={},occurredAt='2026-12-26T11:00:00.000Z',createdAt='2026-12-26T11:00:00.000001Z',eventId='SFI-DAILY-AGENT-COVERAGE:2026-12-26'){
 const roles=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>projectDailyAgentRole({...common,asOf:occurredAt,agentId:a.id}));const payload={contract:'SFI-DAILY-AGENT-COVERAGE-1.0',day:'2026-12-26',checkedAt:occurredAt,checkedRoleCount:roles.length,registeredRoleCount:roles.length,executedTodayCount:0,institutionalExecutedTodayCount:0,unclassifiedExecutedTodayCount:0,roles,actualDispatches:0,additionalModelCalls:0,effect:'ASSESSMENT_ONLY_NO_NEW_ASSIGNMENTS_OR_CLOSURE',...payloadUpdate};const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(payload))).digest('hex');
 const e={eventId,eventName:'SFI_DAILY_AGENT_COVERAGE_CHECKED',logbookId:'institution:daily-agent-coverage',schemaVersion:'test-only',epistemicClass:'derived' as const,confidence:0,source:{sourceId:'sfi_daily_agent_coverage',sourceType:'registry_liveness_check'},payload,checksum,lineage:[],occurredAt,hashPrev:null};return {event_id:eventId,event_name:e.eventName,logbook_id:e.logbookId,schema_version:e.schemaVersion,epistemic_class:e.epistemicClass,confidence:0,source:e.source,actor_id:null,payload,checksum,lineage:[],occurred_at:occurredAt,created_at:createdAt,hash_prev:null,hash_self:hashEpistemicEvent(e)};
}
test('daily aggregate read requires exact hash-bound UTC day, ID, checkedAt and recording cutoff',async()=>{
 const project=async(v:unknown)=>{const db={from:()=>{const q:any={select:()=>q,eq:()=>q,lte:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:v,error:null})};return q;}};return readDailyAgentCoverage({asOf:common.asOf},{db:db as never});};
 const good=await project(dailyReceipt());assert.equal(good.status,'VERIFIED_DAILY_CHECK');
 for(const bad of [dailyReceipt({checkedAt:'2026-12-26T11:00:00.000001Z'}),dailyReceipt({day:'2026-12-25'}),dailyReceipt({},undefined,'2026-12-26T12:00:00.000001Z'),dailyReceipt({},undefined,'2026-12-26T10:59:59Z'),dailyReceipt({},undefined,undefined,'different-id'),dailyReceipt({actualDispatches:1}),dailyReceipt({checkedRoleCount:1}),dailyReceipt({executedTodayCount:1}),dailyReceipt({roles:[]})]){const r=await project(bad);assert.equal(r.status,'RECEIPT_VERIFICATION_FAILED');assert.equal(r.receipt,null);}
});

test('future requested check clock must not perform reads or writes',async()=>{let reads=0,writes=0;const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';try{const future=new Date(Date.now()+60_000).toISOString();const db={from:()=>{reads++;const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{event_id:'future'},error:null})};return q;}};const r=await runDailyAgentCoverage({now:future},{db:db as never,append:async()=>{writes++;throw Error('not allowed');}});assert.equal(r.state,'DAILY_CHECK_TIME_INVALID');assert.equal(reads,0);assert.equal(writes,0);}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}});
test('prior hash-invalid or identity-only marker must not be accepted as a recorded assessment',async()=>{const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';try{const db={from:()=>{const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{event_id:'SFI-DAILY-AGENT-COVERAGE:2026-12-26'},error:null})};return q;}};const r=await runDailyAgentCoverage({now:common.asOf},{db:db as never,append:async()=>{throw Error('not allowed');}});assert.equal(r.ok,false);assert.equal(r.state,'DAILY_CHECK_RECEIPT_VERIFICATION_FAILED');assert.equal(r.recorded,false);}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}});
test('RUNNING lease without worker fence and cancellation before creation remain unverified',()=>{for(const j of [{...jobBase,status:'RUNNING',attempts:1,lease_until:'2026-12-26T12:01:00Z'},{...jobBase,cancel_requested_at:'2026-12-26T09:59:59Z'}]){const r=projectDailyAgentRole({...common,agentId:roleId,jobs:[j]});assert.equal(r.roleState,'READ_INCOMPLETE');assert.equal(r.dueAuthorizedJobs,0);assert.equal(r.activeAuthorizedJobs,0);}});

test('JR invalid cycle hash does not expose its embedded graph/RETURN counts',async()=>{const v={event_id:'bad-jr',event_name:'SFI_JR_FIELD_CYCLE_COMPLETED',occurred_at:'2026-12-26T11:00:00Z',created_at:'2026-12-26T11:00:01Z',hash_self:'a'.repeat(64),payload:{observed:{nodes:99,edges:100},returnReconciliation:{contrasted:9},activeObservationRequests:[{reason:'IDENTICAL_OBSERVATION_REQUEST_ALREADY_OPEN'}]}};const db={from:()=>{let name='';const q:any={select:()=>q,eq:(_k:string,n:string)=>{name=n;return q;},lte:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:v,error:null}),then:(resolve:any)=>Promise.resolve({count:0,error:null}).then(resolve)};return q;}};const r=await readJrCoordinationAssessment(db as never,common.asOf);assert.equal(r.status,'RECEIPT_HASH_UNVERIFIED');assert.equal(r.graphNodes,null);assert.equal(r.graphEdges,null);assert.equal(r.latestCycleReconciledReturns,null);assert.equal(r.latestCycleIdenticalOpenRequests,null);});

test('race receipt must pass full hash, identity, clocks and role aggregate rather than occupied ID alone',async()=>{const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';try{let attempted=0;const db={from(table:string){let exact=false;const q:any={select:()=>q,eq:(k:string)=>{if(k==='event_id')exact=true;return q},order:()=>q,limit:()=>q,is:()=>q,in:()=>q,lte:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:exact&&attempted?{event_id:'SFI-DAILY-AGENT-COVERAGE:2026-12-26'}:null,error:null}),then:(resolve:any)=>Promise.resolve({data:[],count:0,error:null}).then(resolve)};return q;}};const r=await runDailyAgentCoverage({now:common.asOf},{db:db as never,append:async()=>{attempted++;return {ok:false,error:'simulated_conflict'} as any;}});assert.equal(attempted,1);assert.equal(r.ok,false);assert.equal(r.state,'DAILY_CHECK_RECEIPT_VERIFICATION_FAILED');assert.equal(r.recorded,false);}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}});

function dailyReceiptFromAppend(v:any){const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(v.payload))).digest('hex');const e={eventId:v.eventId,eventName:v.eventName,logbookId:v.logbookId,schemaVersion:'test-only',epistemicClass:v.epistemicClass,confidence:v.confidence,source:v.source,payload:v.payload,checksum,lineage:[],uncertainty:v.uncertainty,occurredAt:v.occurredAt,hashPrev:null};return {event_id:e.eventId,event_name:e.eventName,logbook_id:e.logbookId,schema_version:e.schemaVersion,epistemic_class:e.epistemicClass,confidence:e.confidence,source:e.source,actor_id:null,payload:e.payload,checksum,lineage:[],uncertainty:e.uncertainty,occurred_at:e.occurredAt,created_at:new Date(new Date(e.occurredAt).getTime()+1).toISOString(),hash_prev:null,hash_self:hashEpistemicEvent(e)};}

test('valid race receipt can be created after the evaluated input cutoff but not after the actual server clock',async()=>{const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';try{for(const future of [false,true]){let persisted:any=null;const db={from(table:string){let exact=false;const q:any={select:()=>q,eq:(k:string)=>{if(k==='event_id')exact=true;return q},order:()=>q,limit:()=>q,is:()=>q,in:()=>q,lte:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:exact?persisted:null,error:null}),then:(resolve:any)=>Promise.resolve({data:[],count:0,error:null}).then(resolve)};return q;}};const r=await runDailyAgentCoverage({now:common.asOf},{db:db as never,append:async(v:any)=>{persisted=dailyReceiptFromAppend(v);if(future)persisted.created_at=new Date(Date.now()+60_000).toISOString();return {ok:false,error:'simulated_conflict'} as any;}});assert.equal(r.ok,!future);assert.equal(r.state,future?'DAILY_CHECK_RECEIPT_VERIFICATION_FAILED':'DAILY_CHECK_ALREADY_RECORDED');assert.equal(r.recorded,false);}}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}});

test('daily receipt distinguishes explicit failed/degraded augmentation, clean deterministic attempt and unknown legacy',()=>{
 const make=(id:string,at:string,extra:Record<string,unknown>)=>receiptFixture(id,institutionalScope,at,at,roleId,extra);
 const receipts=[
   make('failed','2026-12-26T11:04:00.000Z',{llmAugmentationRequested:true,llmAugmentationStatus:'FAILED',llmError:null}),
   make('degraded','2026-12-26T11:03:00.000Z',{llmAugmentationRequested:true,llmAugmentationStatus:'DEGRADED'}),
   make('legacy','2026-12-26T11:02:00.000Z',{}),
   make('clean','2026-12-26T11:01:00.000Z',{llmAugmentationRequested:false,llmAugmentationStatus:'NOT_REQUESTED'}),
 ];
 const role=projectDailyAgentRole({...common,agentId:roleId,executions:receipts});
 assert.equal(role.lastExecution?.attempt?.augmentationStatus,'FAILED');
 assert.equal(role.lastFailedExecution?.at,'2026-12-26T11:04:00.000000Z');
 assert.equal(role.lastDegradedExecution?.at,'2026-12-26T11:03:00.000000Z');
 assert.equal(role.lastSuccessfulAttempt?.at,'2026-12-26T11:01:00.000000Z');
 assert.equal(role.lastSuccessfulAttempt?.attempt?.augmentationStatus,'NOT_REQUESTED');
 assert.equal(role.lastExecution?.acceptance,'NOT_ACCEPTED');
 assert.equal(role.externalReturnObserved,false);
});
test('bounded execution history is not an authority/assignment gate; queue completeness stays fail closed',()=>{
 const agentId='project_execution_manager';
 const receipts=Array.from({length:12},(_,i)=>receiptFixture('history:'+i,institutionalScope,'2026-12-25T11:00:00.000Z',undefined,agentId));
 const role=projectDailyAgentRole({...common,agentId,executions:receipts});
 assert.equal(role.roleState,'READ_INCOMPLETE');
 assert.equal(role.readinessState,'HUMAN_APPROVAL_REQUIRED');
 assert.equal(role.boundedHistory.executionHistoryComplete,false);
 assert.equal(role.boundedHistory.queueHistoryComplete,true);
 const job={status:'QUEUED',available_at:'2026-12-26T11:00:00Z',created_at:'2026-12-26T09:00:00Z',updated_at:'2026-12-26T10:00:00Z',expires_at:null,cancel_requested_at:null,lease_until:null,attempts:0,max_attempts:2};
 const bounded=projectDailyAgentRole({...common,agentId:roleId,executions:[],readsComplete:false,jobs:[job]});
 assert.equal(bounded.readinessState,'AUTHORIZED_QUEUE_WORK_DUE');
 const unknownQueue=projectDailyAgentRole({...common,agentId:roleId,jobs:[job],queueComplete:false});
 assert.equal(unknownQueue.readinessState,'QUEUE_READ_INCOMPLETE');
});
