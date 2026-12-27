import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDailyAgentRole,runDailyAgentCoverage} from './dailyAgentCoverage';
import {SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY} from './convergedRegistry';
const common={executions:[],skips:[],jobs:[],readsComplete:true,queueComplete:true,mode:'NORMAL',queueEnabled:true,egressEnabled:true,asOf:'2026-12-26T12:00:00.000Z',activeCaseCount:3,caseInventoryComplete:true,caseCandidates:[{kinds:['SOURCE','OBSERVATION','UNRESOLVED_QUESTION']}]};
test('TEST all canonical roles are checked independently, no unauthorized execution or invented success',()=>{
 const roles=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>projectDailyAgentRole({...common,agentId:a.id}));assert.equal(roles.length,SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length);assert.ok(roles.every(r=>r.assessment==='CHECKED_NOT_EXECUTED'&&!r.executedToday&&r.lastExecution===null&&r.caseClosureAuthority===false));const e=roles.find(r=>r.agentId==='evidence_hunter')!;assert.equal(e.roleState,'NO_AUTHORIZED_ASSIGNMENT_OBSERVED');assert.ok(e.prerequisite);assert.ok(e.assignmentCandidate.purpose);
});
test('TEST only actual due queue items are marked due and paused/restricted/truncated are explicit',()=>{
 const job={status:'QUEUED',available_at:'2026-12-26T11:00:00Z'};const role=projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job]});assert.equal(role.roleState,'AUTHORIZED_QUEUE_WORK_DUE');assert.equal(role.dueAuthorizedJobs,1);assert.equal(role.executedToday,false);assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],queueComplete:false}).roleState,'READ_INCOMPLETE');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],mode:'EMERGENCY_HALT'}).roleState,'PAUSED_BY_CONTINUITY');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[job],egressEnabled:false}).roleState,'SCHEDULED_EGRESS_RESTRICTED');assert.equal(projectDailyAgentRole({...common,agentId:'evidence_hunter',jobs:[{...job,cancel_requested_at:'2026-12-26T10:00:00Z'}]}).dueAuthorizedJobs,0);
});
test('TEST one daily aggregate receipt, retry does not generate another assessment or dispatch',async()=>{
 const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';let written:any=null,reads=0;const db={from(table:string){let exact=false;const q:any={select:()=>q,eq:(k:string)=>{if(k==='event_id')exact=true;return q},order:()=>q,limit:()=>q,is:()=>q,in:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:exact&&written?{event_id:written.eventId}:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>{reads++;return Promise.resolve({data:[],count:0,error:null}).then(resolve)}};return q;}};
 try{const deps={db:db as never,append:async(v:any)=>{written=v;return {ok:true,data:{event_id:v.eventId}} as any}};const first=await runDailyAgentCoverage({now:common.asOf},deps);assert.equal(first.recorded,true);assert.equal(written.payload.checkedRoleCount,SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length);assert.equal(written.payload.actualDispatches,0);assert.equal(written.payload.jr.bridgeState,'CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED');const before=reads;const repeat=await runDailyAgentCoverage({now:common.asOf},deps);assert.equal(repeat.state,'DAILY_CHECK_ALREADY_RECORDED');assert.equal(reads,before);}finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}
});

import {createHash} from 'node:crypto';
import {canonicalizeEventPayload} from '../../../packages/events/src/schema';
import {hashEpistemicEvent} from '@/memory/events/eventStore';
import {CONTINUITY_CONTRACT,stableAgentIdentity} from './agentContinuity';
const roleId='evidence_hunter';
const institutionalScope={kind:'INSTITUTIONAL_SYSTEM',namespace:'SFI_INSTITUTIONAL_RUNTIME',ownerId:'sfi_institutional_cycle'} as const;
const ownerScope={kind:'TENANT_OWNER',tenantId:'fixture-tenant',ownerId:'fixture-owner'} as const;
function receiptFixture(id:string,scope:typeof institutionalScope|typeof ownerScope,at:string,created=at,agentId=roleId){
 const payload={executionId:'execution:'+id,continuity:{contract:CONTINUITY_CONTRACT,scopeKind:scope.kind,identity:stableAgentIdentity(scope,agentId),receiptEventId:id,executionId:'execution:'+id}};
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
 assert.equal(r.boundedHistory.excludedScopeOrTime,3);
});
test('daily receipt ID and UTC day agree for offset inputs; invalid or sub-millisecond timestamps never write',async()=>{
 const old=process.env.SFI_SCHEDULED_EGRESS_MODE;process.env.SFI_SCHEDULED_EGRESS_MODE='enabled';let written:any=null,reads=0;
 const db={from(table:string){reads++;const q:any={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,is:()=>q,in:()=>q,maybeSingle:async()=>({data:table==='sfi_continuity_state'?{mode:'NORMAL'}:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:[],count:0,error:null}).then(resolve)};return q;}};
 try{
  const deps={db:db as never,append:async(v:any)=>{written=v;return {ok:true,data:{event_id:v.eventId}} as any}};
  for(const now of ['nonsense','2026-12-26T23:30:00.000001-06:00']){
   const result=await runDailyAgentCoverage({now},deps);
   assert.equal(result.recorded,false);assert.equal(result.state,'DAILY_CHECK_TIME_INVALID');assert.equal(reads,0);
  }
  const result=await runDailyAgentCoverage({now:'2026-12-26T23:30:00-06:00'},deps);
  assert.equal(result.recorded,true);assert.equal(written.payload.day,'2026-12-27');assert.equal(written.eventId,'SFI-DAILY-AGENT-COVERAGE:2026-12-27');assert.equal(written.occurredAt,'2026-12-27T05:30:00.000Z');
 }finally{if(old===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=old;}
});
