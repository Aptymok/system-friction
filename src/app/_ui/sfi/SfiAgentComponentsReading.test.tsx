import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AgentComponentsContent,acceptAgentComponentsRead} from './SfiAgentComponentsReading';

test('rejects failed and mismatched authenticated responses',()=>{
 assert.equal(acceptAgentComponentsRead({ok:true,owner:'other',agents:[],components:[]},'owner'),null);
 assert.equal(acceptAgentComponentsRead({ok:false,owner:'owner',agents:[],components:[]},'owner'),null);
});
test('displays declarations and missing records without manufacturing activity or seals',()=>{
 const html=renderToStaticMarkup(createElement(AgentComponentsContent,{data:{
   owner:'owner',generatedAt:'2026-12-26T16:00:00Z',scope:'INSTITUTIONAL_SYSTEM',daily:{status:'NOT_RECORDED',day:null,checkedAt:null,recordedAt:null,receiptHash:null,registeredRoleCount:null,checkedRoleCount:null,executedTodayCount:null},historyState:'AVAILABLE',historyLimit:200,
   agents:[{id:'test',name:'Test agent',namespace:'cognitive_runtime',purpose:'Inspect evidence',lifecycle:'GATED',executorBound:true,approvalRequired:true,simulationAllowed:false,authority:'READ',skills:['review'],permissions:['source'],duties:[],records:[]}],
   components:[{id:'test-component',label:'Test component',state:'READY',observed:false,blockerCount:0}]
 }}));
 assert.match(html,/Agents/);assert.match(html,/Institutional components/);assert.match(html,/NOT RECORDED/);assert.match(html,/NOT SEALED/);assert.match(html,/GATED/);assert.match(html,/Inspect evidence/);assert.doesNotMatch(html,/OPERATIONAL/);
});
test('daily checker distinguishes checked role from actual execution and reports JR bridge',()=>{
 const data={
  owner:'owner',generatedAt:'2026-12-26T16:00:00Z',scope:'INSTITUTIONAL_SYSTEM',historyState:'AVAILABLE',historyLimit:200,
  daily:{status:'VERIFIED_DAILY_CHECK',day:'2026-12-25',checkedAt:'2026-12-25T16:00:00Z',recordedAt:'2026-12-25T16:00:01Z',receiptHash:'fixture-daily-hash',registeredRoleCount:1,checkedRoleCount:1,executedTodayCount:0},
  agents:[{id:'test',name:'Test agent',namespace:'cognitive_runtime',purpose:'Inspect evidence',lifecycle:'GATED',executorBound:true,approvalRequired:true,simulationAllowed:false,authority:'READ',skills:['review'],permissions:['source'],duties:[],records:[],daily:{checkedAt:'2026-12-25T16:00:00Z',roleState:'NO_AUTHORIZED_ASSIGNMENT_OBSERVED',executedToday:false,lastExecutionAt:'2026-12-24T12:00:00Z',receiptState:'HASH_VERIFIED_PERSISTED',lastSuccessfulAttemptAt:null,lastSkippedAt:null,lastFailedExecutionAt:null,dueJobs:0,activeJobs:0,assignmentStatus:'NO_MATCHING_CASE_INPUTS_IN_BOUNDED_READ',prerequisite:'fixture prerequisite',expectedDeliverable:'fixture deliverable',next:'fixture next'}}],
  components:[{id:'jr',label:'JR (Junior) · Scientific field coordinator',state:'READY',observed:true,blockerCount:1,latestReceipt:{occurredAt:'2026-12-25T07:00:00Z',eventHash:null,receiptState:'PERSISTED_HASH_NOT_VERIFIED',nodes:4,edges:2,observationRequests:1,identicalPendingRequests:1,scientificMethodReceipts:0,methodLabDispatchReceipts:0,contrastedReturns:0,bridgeState:'CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED',blocker:'fixture blockage',next:'fixture next',voiceCapability:'CONVERSATIONAL_INSTITUTIONAL_VOICE_NOT_VERIFIED',source:'DAILY_CHECK'}}]
 } as const;
 const html=renderToStaticMarkup(createElement(AgentComponentsContent,{data:data as never}));
 assert.match(html,/2026-12-25/);assert.match(html,/NO AUTHORIZED ASSIGNMENT OBSERVED/);
 assert.match(html,/NOT OBSERVED in bounded read/);assert.match(html,/JR \(Junior\)/);
 assert.match(html,/CASE TENANT OWNER AUTHORITY BINDING NOT ESTABLISHED/);
 assert.match(html,/CONVERSATIONAL INSTITUTIONAL VOICE NOT VERIFIED/);
 assert.match(html,/DAILY CHECK/);assert.match(html,/Method Lab dispatch receipts/);
});

test('the actual agent panel discloses unavailable signed lifecycle and all contract stages without implying a completed record',()=>{
 const data={owner:'owner',generatedAt:'2026-12-26T16:00:00Z',scope:'INSTITUTIONAL_SYSTEM',historyState:'AVAILABLE',historyLimit:200,
 daily:{status:'NOT_RECORDED'},agents:[{id:'agent1',name:'Agent',namespace:'cognitive_runtime',purpose:'Inspect evidence',lifecycle:'GATED',executorBound:true,approvalRequired:true,simulationAllowed:false,authority:'READ',skills:[],permissions:[],duties:[],records:[]}],components:[]};
 const html=renderToStaticMarkup(createElement(AgentComponentsContent,{data:data as never}));
 assert.match(html,/Signed execution lifecycle · verified read unavailable/);
 for(const stage of ['REQUESTED','T0','ATTEMPT','T1','RETURN','INDEPENDENT REVIEW'])assert.match(html,new RegExp(stage));
 assert.match(html,/No signed lifecycle counts or completion are inferred/);
 assert.doesNotMatch(html,/T0 VERIFIED|T1 VERIFIED|RETURN VERIFIED/);
});
test('legacy terminal records remain visible but cannot turn into verified signed stages',()=>{
 const data={owner:'owner',generatedAt:'2026-12-26T16:00:00Z',scope:'INSTITUTIONAL_SYSTEM',historyState:'AVAILABLE',historyLimit:200,
 daily:{status:'NOT_RECORDED'},agents:[{id:'agent1',name:'Agent',namespace:'cognitive_runtime',purpose:'Inspect evidence',lifecycle:'GATED',executorBound:true,approvalRequired:true,simulationAllowed:false,authority:'READ',skills:[],permissions:[],duties:[],records:[{eventId:'legacy-id',eventName:'SFI_AGENT_EXECUTED',occurredAt:'2026-12-26T12:00:00Z',purpose:'Legacy task',acceptance:'REVIEW_REQUIRED',continuityStatus:'RESUMED',reflectionStatus:'NOT_RECORDED',revisionStatus:'NOT_RECORDED',summary:'Legacy summary',missingEvidence:[],alternatives:[],project:'SFI',integrityStatus:'INTERNAL_HASH_VERIFIED',evidenceReviewStatus:'NOT_OBSERVED',hash:'recorded-legacy-hash',questionRecorded:false}]}],components:[]};
 const html=renderToStaticMarkup(createElement(AgentComponentsContent,{data:data as never}));
 assert.match(html,/legacy-id/);assert.match(html,/recorded-legacy-hash/);assert.match(html,/Legacy task/);
 assert.match(html,/Existing terminal history is legacy for this reading/);
 assert.match(html,/NOT ESTABLISHED IN THIS READ/);assert.doesNotMatch(html,/T0 VERIFIED|T1 VERIFIED|RETURN VERIFIED/);
});

test('the real agent panel separates receipt history, approval, augmentation and acceptance; legacy success is not certified',()=>{
 const daily={checkedAt:'2026-12-31T00:00:00Z',roleState:'READ_INCOMPLETE',readinessState:'HUMAN_APPROVAL_REQUIRED',attemptProjection:'SFI-ATTEMPT-OBSERVATION-1.0',executionHistoryComplete:false,queueHistoryComplete:true,executedToday:true,lastExecutionAt:'2026-12-30T07:35:00Z',receiptState:'HASH_VERIFIED_PERSISTED',latestAttempt:{deterministic:'ATTEMPT_RECORDED_NO_DETERMINISTIC_ERROR',deterministicErrorRecorded:false,augmentationRequested:true,augmentationStatus:'FAILED',readableInference:false,disposition:'FAILED'},latestAcceptance:'NOT_ACCEPTED',lastSuccessfulAttemptAt:null,lastSkippedAt:null,lastFailedExecutionAt:'2026-12-30T07:35:00Z',lastDegradedExecutionAt:'2026-12-29T07:35:00Z',dueJobs:0,activeJobs:0,assignmentStatus:'NOT_RECORDED',prerequisite:null,expectedDeliverable:null,next:null};
 const agent={id:'agent1',name:'Agent',namespace:'cognitive_runtime',purpose:'Inspect evidence',lifecycle:'GATED',executorBound:true,approvalRequired:true,simulationAllowed:false,authority:'READ',skills:[],permissions:[],duties:[],records:[],daily};
 const data={owner:'owner',generatedAt:'2026-12-31T00:00:00Z',scope:'INSTITUTIONAL_SYSTEM',historyState:'AVAILABLE',historyLimit:200,daily:{status:'VERIFIED_DAILY_CHECK'},agents:[agent],components:[]};
 const html=renderToStaticMarkup(createElement(AgentComponentsContent,{data:data as never}));
 for(const label of ['Assignment readiness','HUMAN APPROVAL REQUIRED','Execution history coverage','INCOMPLETE','Latest augmentation status','FAILED','NOT ACCEPTED','Latest degraded attempt','2026-12-29T07:35:00Z'])assert.match(html,new RegExp(label));
 const legacy=renderToStaticMarkup(createElement(AgentComponentsContent,{data:{...data,agents:[{...agent,daily:{...daily,attemptProjection:undefined,lastSuccessfulAttemptAt:'OLD_UNQUALIFIED_SUCCESS'}}]} as never}));
 assert.doesNotMatch(legacy,/OLD_UNQUALIFIED_SUCCESS/);assert.match(legacy,/LEGACY PROJECTION/);
});
