import 'server-only';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {verifyContinuityEvent,verifiedPrior,stableAgentIdentity,INSTITUTIONAL_AGENT_SCOPE} from './agentContinuity';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';
import {listBoundedCognitiveMissions} from './missionCatalog';
import {SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY} from './convergedRegistry';
import {projectCognitivePassport} from './cognitivePassportRegistry';
import {projectExecutionAttempt,projectExecutionRecordFromEvent} from './executionRecords';
import {scheduledEgressEnabled} from '@/core/continuity/scheduledEgressGuard';

export const DAILY_AGENT_COVERAGE='SFI-DAILY-AGENT-COVERAGE-1.0';
const LOGBOOK='institution:daily-agent-coverage',EVENT='SFI_DAILY_AGENT_COVERAGE_CHECKED';
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const time=(v:unknown)=>parseExplicitUtcInstant(v)?.canonical??null;
const micros=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:null;
const receiptId=(day:string)=>'SFI-DAILY-AGENT-COVERAGE:'+day;
const SELECT='event_id,event_name,logbook_id,epistemic_class,schema_version,source,actor_id,confidence,payload,checksum,lineage,uncertainty,hash_prev,hash_self,occurred_at,created_at';
const hashVerified=verifyContinuityEvent;
function eventSummary(v:Row|null){return v?{at:time(v.occurred_at),recordedAt:time(v.created_at),eventHash:hash(v.hash_self),receiptState:hashVerified(v)?'HASH_VERIFIED_PERSISTED':'PERSISTED_HASH_NOT_VERIFIED',eventName:v.event_name}:null;}
/** Role and observation-time boundaries precede any activity attribution.
 * A tenant-owned receipt may be valid but its project is not implied by owner,
 * role, title or source ID. The institutional stable identity alone supports SFI. */
function eventClockWithinWindow(v:Row,asOf:string){
 const occurred=micros(v.occurred_at),available=micros(v.created_at),cutoff=micros(asOf);
 return occurred!==null&&available!==null&&cutoff!==null&&occurred<=available&&available<=cutoff;
}
function roleEventWithinWindow(v:Row,agentId:string,eventName:string,asOf:string){
 return v.event_name===eventName&&row(v.source).sourceId===agentId&&eventClockWithinWindow(v,asOf);
}
function exactEventOrder(a:Row,b:Row){
 const am=micros(a.occurred_at)!,bm=micros(b.occurred_at)!;
 if(am!==bm)return am>bm?-1:1;
 const ac=micros(a.created_at)!,bc=micros(b.created_at)!;
 return ac===bc?String(a.event_id??'').localeCompare(String(b.event_id??'')):ac>bc?-1:1;
}
/** Queue state read after the assessment cutoff cannot be treated as its
 * historical revision. Missing/invalid clocks are not unbounded expiry. */
function jobClockState(j:Row,asOf:string){
 const created=micros(j.created_at),updated=micros(j.updated_at),cutoff=micros(asOf);
 if(created===null||updated===null||cutoff===null||created>updated||updated>cutoff)return 'UNVERIFIED' as const;
 const expiry=j.expires_at===null?null:micros(j.expires_at);
 const cancel=j.cancel_requested_at===null?null:micros(j.cancel_requested_at);
 if((j.expires_at!==null&&expiry===null)||(j.cancel_requested_at!==null&&cancel===null)||cancel!==null&&(cancel<created||cancel>updated))return 'UNVERIFIED' as const;
 if(!['QUEUED','RUNNING'].includes(String(j.status)))return ['COMPLETED','BLOCKED','CANCELLED','FAILED','EXPIRED'].includes(String(j.status))?'TERMINAL' as const:'UNVERIFIED' as const;
 if(j.status==='RUNNING'&&(typeof j.worker_id!=='string'||j.worker_id.trim().length<3||typeof j.lease_token!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(j.lease_token)))return 'UNVERIFIED' as const;
 const at=micros(j.status==='RUNNING'?j.lease_until:j.available_at);
 if(at===null||typeof j.attempts!=='number'||!Number.isSafeInteger(j.attempts)||j.attempts<0||typeof j.max_attempts!=='number'||!Number.isSafeInteger(j.max_attempts)||j.max_attempts<1||j.attempts>j.max_attempts)return 'UNVERIFIED' as const;
 if(j.status==='RUNNING'&&j.attempts<1)return 'UNVERIFIED' as const;
 if(cancel!==null||expiry!==null&&expiry<=cutoff)return 'INELIGIBLE' as const;
 if(j.attempts>=j.max_attempts&&(j.status==='QUEUED'||at<=cutoff))return 'INELIGIBLE' as const;
 return at<=cutoff?'DUE' as const:'WAITING_OR_RUNNING' as const;
}
function roleEventProject(v:Row,agentId:string,asOf:string){
 const c=row(row(v.payload).continuity);
 const institutional=c.scopeKind==='INSTITUTIONAL_SYSTEM'&&verifiedPrior(v,stableAgentIdentity(INSTITUTIONAL_AGENT_SCOPE,agentId),agentId,asOf)!==null;
 return institutional?{project:'SFI' as const,projectClassification:'VERIFIED_INSTITUTIONAL_SCOPE' as const}:{project:null,projectClassification:'UNCLASSIFIED' as const};
}
function roleEventSummary(v:Row|null,agentId:string,asOf:string){
 const record=v&&hashVerified(v)?projectExecutionRecordFromEvent(v):null;
 return v?{...eventSummary(v),...roleEventProject(v,agentId,asOf),attempt:record?.attempt??null,acceptance:record?.acceptance.status??null}:null;
}
const disposition=(v:Row)=>hashVerified(v)?projectExecutionAttempt(row(v.payload),true).disposition:'UNKNOWN';
/** Registry coverage is not an execution receipt or permission grant. The only
 * dispatchable work is a previously admitted, fenced C07 queue job. */
export function projectDailyAgentRole(input:{agentId:string;executions:Row[];skips:Row[];jobs:Row[];readsComplete:boolean;queueComplete:boolean;mode:string;queueEnabled:boolean;egressEnabled:boolean;asOf:string;activeCaseCount:number|null;caseCandidates?:readonly {kinds:string[]}[];caseInventoryComplete?:boolean}){
 const agent=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.find(a=>a.id===input.agentId)!;
 const mission=listBoundedCognitiveMissions().find(m=>m.agentId===agent.id)!;
 const passport=projectCognitivePassport(agent);
 const executions=input.executions.filter(v=>roleEventWithinWindow(v,agent.id,'SFI_AGENT_EXECUTED',input.asOf)).sort(exactEventOrder);
 const skips=input.skips.filter(v=>roleEventWithinWindow(v,agent.id,'SFI_AGENT_SKIPPED',input.asOf)).sort(exactEventOrder);
 const execution=executions[0]??null,skip=skips[0]??null;
 const success=executions.find(v=>disposition(v)==='CLEAN_RECORDED_ATTEMPT')??null,failedExecution=executions.find(v=>disposition(v)==='FAILED')??null,degradedExecution=executions.find(v=>disposition(v)==='DEGRADED')??null;
 const cutoffDay=parseExplicitUtcInstant(input.asOf)?.canonical.slice(0,10)??null;
 const today=executions.filter(v=>hashVerified(v)&&cutoffDay!==null&&parseExplicitUtcInstant(v.occurred_at)?.canonical.slice(0,10)===cutoffDay);
 const institutionalExecutedToday=today.some(v=>roleEventProject(v,agent.id,input.asOf).project==='SFI');
 const unclassifiedExecutedToday=today.some(v=>roleEventProject(v,agent.id,input.asOf).project===null);
 const jobStates=input.jobs.map(job=>({job,state:jobClockState(job,input.asOf)}));
 const invalidJobs=jobStates.filter(j=>j.state==='UNVERIFIED').length;
 const failedJob=jobStates.filter(j=>j.state==='TERMINAL'&&(j.job.status==='FAILED'||j.job.status==='EXPIRED')).map(j=>j.job).sort((a,b)=>micros(a.updated_at)!>micros(b.updated_at)!?-1:micros(a.updated_at)!<micros(b.updated_at)!?1:0)[0]??null;
 const active=jobStates.filter(j=>j.state==='DUE'||j.state==='WAITING_OR_RUNNING');
 const due=jobStates.filter(j=>j.state==='DUE');
 const roleHistoryComplete=input.readsComplete&&input.executions.length<12&&input.skips.length<12&&micros(input.asOf)!==null&&executions.length===input.executions.length&&skips.length===input.skips.length&&executions.every(hashVerified)&&skips.every(hashVerified);
 const queueHistoryComplete=input.queueComplete&&input.jobs.length<30&&invalidJobs===0&&micros(input.asOf)!==null;
 const requiredKinds=passport.input.requiredEvidenceClasses.map(v=>v==='SOURCE_CANDIDATE'?'SOURCE':v);
 const candidateCount=mission.inputKinds.includes('CASE')?input.caseCandidates?.filter(c=>requiredKinds.every(k=>c.kinds.includes(k))&&c.kinds.length>0).length??0:0;
 const readinessState=!mission.executorBound?'EXECUTOR_NOT_BOUND':input.mode==='EMERGENCY_HALT'?'PAUSED_BY_CONTINUITY':!input.egressEnabled?'SCHEDULED_EGRESS_RESTRICTED':!input.queueEnabled?'QUEUE_DISABLED':mission.humanApprovalRequired?'HUMAN_APPROVAL_REQUIRED':!queueHistoryComplete?'QUEUE_READ_INCOMPLETE':due.length?'AUTHORIZED_QUEUE_WORK_DUE':active.length?'AUTHORIZED_QUEUE_WORK_WAITING_OR_RUNNING':'NO_AUTHORIZED_ASSIGNMENT_OBSERVED';
 // Retain the legacy aggregate status for compatibility. The new readiness
 // dimension does not infer a work/authority block from capped history alone.
 const state=!roleHistoryComplete||!queueHistoryComplete?'READ_INCOMPLETE':readinessState;
 return {agentId:agent.id,name:agent.name,checkedAt:input.asOf,assessment:'CHECKED_NOT_EXECUTED',roleState:state,readinessState,attemptProjection:'SFI-ATTEMPT-OBSERVATION-1.0',executorBound:mission.executorBound,authority:passport.authority,simulationAllowed:mission.simulationAllowed,missionId:mission.missionId,requiredInputs:passport.input.required,requiredEvidenceClasses:passport.input.requiredEvidenceClasses,prerequisite:mission.prerequisite,expectedDeliverable:mission.deliverable,permittedTargets:mission.inputKinds,declaredTools:passport.tools.allowedToolClasses,sourceTables:mission.sourceTables,
  lastExecution:roleEventSummary(execution,agent.id,input.asOf),lastSuccessfulAttempt:roleEventSummary(success,agent.id,input.asOf),lastSkipped:roleEventSummary(skip,agent.id,input.asOf),lastFailedExecution:roleEventSummary(failedExecution,agent.id,input.asOf),lastDegradedExecution:roleEventSummary(degradedExecution,agent.id,input.asOf),lastFailedQueueJob:failedJob?{at:time(failedJob.updated_at),code:typeof failedJob.last_error_code==='string'&&/^[A-Z0-9_:-]{1,100}$/.test(failedJob.last_error_code)?failedJob.last_error_code:'FAILURE_RECORDED',state:failedJob.status}:null,
  executedToday:today.length>0,institutionalExecutedToday,unclassifiedExecutedToday,projectAttributionBoundary:'SFI_ONLY_WHEN_INSTITUTIONAL_IDENTITY_AND_HASH_VERIFIED; OTHER_PROJECTS_UNCLASSIFIED',dueAuthorizedJobs:due.length,activeAuthorizedJobs:active.length,activeCaseCount:input.activeCaseCount,assignmentCandidate:{status:!input.caseInventoryComplete?'CASE_INPUT_INVENTORY_INCOMPLETE':candidateCount?'RECORDED_INPUT_CANDIDATE_REQUIRES_PREREQUISITE_AND_OWNER_AUTHORITY':'NO_MATCHING_CASE_INPUTS_IN_BOUNDED_READ',count:candidateCount,scope:'AUTHORIZED_EXISTING_CASE_ONLY; NO CASE IDS OR RAW CONTENT IN AGGREGATE',purpose:mission.objective,requiredEvidenceClasses:passport.input.requiredEvidenceClasses,prerequisite:mission.prerequisite,next:'Review specific inputs, exact case revision, admissibility, and owner WRITE using existing C07 mission admission; no autonomous grant.',directExecutorState:'READY_BUT_NO_AUTHORIZED_NO_COST_EXECUTOR_IF_PREREQUISITES_PASS',readinessBoundary:'Presence of recorded object kinds is a candidate, not proof of admissible evidence or readiness.',institutionalRuntimeBoundary:'Existing institutional cycle sets LLM augmentation true and materializes memory/attractor/PPOI; not invoked by this no-cost assessment.'},
  next:readinessState==='AUTHORIZED_QUEUE_WORK_DUE'?'Existing bounded heartbeat queue worker must claim and revalidate lease, revision, quota and actor WRITE.':readinessState==='NO_AUTHORIZED_ASSIGNMENT_OBSERVED'?'Evaluate this mission prerequisite against a real authorized case/RETURN/Method Lab object; do not manufacture a task. No system actor impersonation.':readinessState,
  boundedHistory:{executedRead:input.executions.length,skippedRead:input.skips.length,queueRead:input.jobs.length,executionHistoryComplete:roleHistoryComplete,queueHistoryComplete,excludedUnverifiedQueueClock:invalidJobs,excludedScopeOrTime:input.executions.length+input.skips.length-executions.length-skips.length,absenceNotEstablished:true},externalReturnObserved:false,caseClosureAuthority:false};
}
/** A stored ID is not a verified daily assessment. Check the aggregate
 * predicate as well as its exact hash-bound clock and role coverage. */
function validDailyAggregate(p:Row,checkedAt:bigint){
 const roles=Array.isArray(p.roles)?p.roles.map(row):[];
 const ids=new Set<string>(SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>a.id));
 return p.checkedRoleCount===ids.size&&p.registeredRoleCount===ids.size&&roles.length===ids.size&&new Set(roles.map(r=>r.agentId)).size===ids.size
  &&roles.every(r=>typeof r.agentId==='string'&&ids.has(r.agentId)&&r.assessment==='CHECKED_NOT_EXECUTED'&&micros(r.checkedAt)===checkedAt&&r.caseClosureAuthority===false&&r.externalReturnObserved===false&&typeof r.executedToday==='boolean'&&typeof r.institutionalExecutedToday==='boolean'&&typeof r.unclassifiedExecutedToday==='boolean'&&r.executedToday===(r.institutionalExecutedToday||r.unclassifiedExecutedToday))
  &&p.executedTodayCount===roles.filter(r=>r.executedToday).length&&p.institutionalExecutedTodayCount===roles.filter(r=>r.institutionalExecutedToday).length&&p.unclassifiedExecutedTodayCount===roles.filter(r=>r.unclassifiedExecutedToday).length
  &&p.actualDispatches===0&&p.additionalModelCalls===0&&p.effect==='ASSESSMENT_ONLY_NO_NEW_ASSIGNMENTS_OR_CLOSURE';
}
function verifiedDailyReceipt(v:Row,asOf:string,expectedDay?:string){
 const p=row(v.payload),occurred=parseExplicitUtcInstant(v.occurred_at),day=occurred?.canonical.slice(0,10),source=row(v.source);
 return !!occurred&&!!day&&(!expectedDay||day===expectedDay)&&hashVerified(v)&&eventClockWithinWindow(v,asOf)&&v.event_name===EVENT&&v.logbook_id===LOGBOOK&&v.epistemic_class==='derived'&&v.confidence===0&&source.sourceId==='sfi_daily_agent_coverage'&&source.sourceType==='registry_liveness_check'&&v.actor_id===null&&p.contract===DAILY_AGENT_COVERAGE&&p.day===day&&v.event_id===receiptId(day)&&micros(p.checkedAt)===occurred.microseconds&&validDailyAggregate(p,occurred.microseconds);
}
export async function readDailyAgentCoverage(input:{asOf?:string}={},deps:{db?:ReturnType<typeof createServiceSupabaseClient>}={}){
 const serverNow=new Date().toISOString(),asOf=input.asOf??serverNow,cutoff=micros(asOf),serverCutoff=micros(serverNow);
 if(cutoff===null||serverCutoff===null||cutoff>serverCutoff)return {status:'READ_UNAVAILABLE',receipt:null};
 const db=deps.db??createServiceSupabaseClient();const result=await db.from('epistemic_events').select(SELECT).eq('logbook_id',LOGBOOK).eq('event_name',EVENT).lte('occurred_at',asOf).lte('created_at',asOf).order('sequence',{ascending:false}).limit(1).maybeSingle();
 if(result.error)return {status:'READ_UNAVAILABLE',receipt:null};const v=row(result.data);if(!result.data)return {status:'NOT_RECORDED',receipt:null};
 const p=row(v.payload);if(!verifiedDailyReceipt(v,asOf))return {status:'RECEIPT_VERIFICATION_FAILED',receipt:null};
 return {status:'VERIFIED_DAILY_CHECK',receipt:{...p,receiptHash:v.hash_self,recordedAt:v.created_at}};
}
export async function runDailyAgentCoverage(input:{now?:string}={},deps:{db?:ReturnType<typeof createServiceSupabaseClient>;append?:typeof appendEpistemicEvent}={}){
 const serverNow=new Date().toISOString(),parsedNow=parseExplicitUtcInstant(input.now??serverNow),serverCutoff=micros(serverNow);
 // Event hash writer uses UTC millisecond timestamps. Reject unsupported
 // precision rather than silently truncating it; derive the ID and cutoff
 // from exactly the same normalized UTC instant.
 if(parsedNow===null||serverCutoff===null||parsedNow.microseconds>serverCutoff||parsedNow.microseconds%1000n!==0n)return {ok:false,state:'DAILY_CHECK_TIME_INVALID',recorded:false};
 const now=new Date(Number(parsedNow.microseconds/1000n)).toISOString(),day=now.slice(0,10),id=receiptId(day);
 const db=deps.db??createServiceSupabaseClient();
 // Never route to another provider or bypass general scheduled egress authority.
 if(!scheduledEgressEnabled())return {ok:true,state:'SCHEDULED_EGRESS_RESTRICTED',recorded:false};
 const prior=await db.from('epistemic_events').select(SELECT).eq('event_id',id).maybeSingle();if(prior.error)return {ok:false,state:'DAILY_CHECK_IDENTITY_UNAVAILABLE',recorded:false};if(prior.data)return verifiedDailyReceipt(row(prior.data),new Date().toISOString(),day)?{ok:true,state:'DAILY_CHECK_ALREADY_RECORDED',recorded:false}:{ok:false,state:'DAILY_CHECK_RECEIPT_VERIFICATION_FAILED',recorded:false};
 const modeRead=await db.from('sfi_continuity_state').select('mode').eq('id','institution').maybeSingle();if(modeRead.error||!modeRead.data)return {ok:false,state:'CONTINUITY_AUTHORITY_UNAVAILABLE',recorded:false};
 const mode=String(modeRead.data.mode);if(mode==='EMERGENCY_HALT')return {ok:true,state:'PAUSED_BY_CONTINUITY',recorded:false};
 const queueEnabled=process.env.SFI_C07_MISSION_QUEUE_ENABLED==='true';
 const activeCases=await db.from('sfi_cases').select('id',{head:true,count:'exact'}).is('deleted_at',null).in('status',['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE']);
 const boundedCases=await db.from('sfi_cases').select('id,tenant_id').is('deleted_at',null).in('status',['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE']).limit(50);
 const caseRows=(boundedCases.data??[]) as Row[],caseIds=caseRows.map(c=>String(c.id));
 const objects=caseIds.length?await db.from('sfi_case_objects').select('case_id,tenant_id,object_kind').in('case_id',caseIds).limit(500):{data:[],error:null};
 const caseCandidates=caseRows.map(c=>({kinds:[...new Set(((objects.data??[]) as Row[]).filter(o=>o.case_id===c.id&&o.tenant_id===c.tenant_id).map(o=>String(o.object_kind)))]}));
 const caseInventoryComplete=!boundedCases.error&&!objects.error&&caseRows.length<50&&(objects.data??[]).length<500;
 const roles=[];
 // A bounded per-role read avoids the global recent-events window that hides
 // stale roles behind busy ones. No raw case contents, actor IDs or payloads
 // enter the aggregate receipt. Each batch is sequential, no model calls.
 for(const agent of SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY){
  const [execs,skips,jobs]=await Promise.all([
   db.from('epistemic_events').select(SELECT).eq('source->>sourceId',agent.id).eq('event_name','SFI_AGENT_EXECUTED').lte('occurred_at',now).lte('created_at',now).order('occurred_at',{ascending:false}).order('created_at',{ascending:false}).order('event_id',{ascending:true}).limit(12),
   db.from('epistemic_events').select(SELECT).eq('source->>sourceId',agent.id).eq('event_name','SFI_AGENT_SKIPPED').lte('occurred_at',now).lte('created_at',now).order('occurred_at',{ascending:false}).order('created_at',{ascending:false}).order('event_id',{ascending:true}).limit(12),
   db.from('sfi_c07_mission_jobs').select('status,available_at,lease_until,expires_at,cancel_requested_at,created_at,updated_at,attempts,max_attempts,worker_id,lease_token,last_error_code').eq('agent_id',agent.id).order('updated_at',{ascending:false}).limit(30),
  ]);
  roles.push(projectDailyAgentRole({agentId:agent.id,executions:(execs.data??[]) as Row[],skips:(skips.data??[]) as Row[],jobs:(jobs.data??[]) as Row[],readsComplete:!execs.error&&!skips.error&&(execs.data??[]).length<12&&(skips.data??[]).length<12,queueComplete:!jobs.error&&(jobs.data??[]).length<30,mode,queueEnabled,egressEnabled:true,asOf:now,activeCaseCount:activeCases.error?null:activeCases.count??null,caseCandidates,caseInventoryComplete}));
 }
 const jr=await readJrCoordinationAssessment(db,now);
 const payload={contract:DAILY_AGENT_COVERAGE,day,jr,checkedAt:now,assessmentClockBoundary:'checkedAt is the input evaluation cutoff, not receipt persistence or execution. Current bounded case inventory is a candidate read, not proven historical revision.',checkedRoleCount:roles.length,registeredRoleCount:SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length,executedTodayCount:roles.filter(r=>r.executedToday).length,institutionalExecutedTodayCount:roles.filter(r=>r.institutionalExecutedToday).length,unclassifiedExecutedTodayCount:roles.filter(r=>r.unclassifiedExecutedToday).length,projectCountBoundary:'ROLE_COUNTS_MAY_OVERLAP; NOT PROJECT ACL OR INDEPENDENT WORK ACCEPTANCE',roles,actualDispatches:0,additionalModelCalls:0,effect:'ASSESSMENT_ONLY_NO_NEW_ASSIGNMENTS_OR_CLOSURE'};
 const appended=await (deps.append??appendEpistemicEvent)({eventId:id,eventName:EVENT,logbookId:LOGBOOK,epistemicClass:'derived',confidence:0,occurredAt:now,payload,source:{sourceId:'sfi_daily_agent_coverage',sourceType:'registry_liveness_check'},uncertainty:'Bounded history; checked is not executed, successful attempt not accepted result. SFI requires verified institutional identity; other receipts remain project-unclassified. Project role counts may overlap. No external RETURN inferred.'});
 let committed=appended.ok?row(appended.data):{};
 if(!verifiedDailyReceipt(committed,new Date().toISOString(),day)){
  const readback=await db.from('epistemic_events').select(SELECT).eq('event_id',id).maybeSingle();
  if(readback.error||!readback.data)return {ok:false,state:'DAILY_CHECK_RECEIPT_FAILED',recorded:false};
  committed=row(readback.data);
  if(!verifiedDailyReceipt(committed,new Date().toISOString(),day))return {ok:false,state:'DAILY_CHECK_RECEIPT_VERIFICATION_FAILED',recorded:false};
 }
 if(!appended.ok||micros(committed.occurred_at)!==parsedNow.microseconds)return {ok:true,state:'DAILY_CHECK_ALREADY_RECORDED',recorded:false};

 return {ok:true,state:'DAILY_CHECK_RECORDED',recorded:true,checkedRoleCount:roles.length,executedTodayCount:payload.executedTodayCount,receiptId:id};
}

/** JR is an existing coordination component, not a twenty-second agent or an
 * observed conversational voice. Its node-level requests have no canonical
 * case/tenant/owner authority binding in the request contract. */
export async function readJrCoordinationAssessment(db=createServiceSupabaseClient(),asOf=new Date().toISOString()){
 const [cycle,requests,methods,dispatches]=await Promise.all([
 db.from('epistemic_events').select(SELECT).eq('event_name','SFI_JR_FIELD_CYCLE_COMPLETED').lte('occurred_at',asOf).lte('created_at',asOf).order('occurred_at',{ascending:false}).limit(1).maybeSingle(),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_JR_ACTIVE_OBSERVATION_REQUESTED').lte('occurred_at',asOf).lte('created_at',asOf),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_FIELD_SCIENTIFIC_METHODS_EXECUTED').lte('occurred_at',asOf).lte('created_at',asOf),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_JR_METHOD_LAB_DISPATCH_COMPLETED').lte('occurred_at',asOf).lte('created_at',asOf),
 ]);
 const latest=row(cycle.data),clockVerified=eventClockWithinWindow(latest,asOf),receiptVerified=clockVerified&&latest.event_name==='SFI_JR_FIELD_CYCLE_COMPLETED'&&hashVerified(latest),p=receiptVerified?row(latest.payload):{},observed=row(p.observed),returns=row(p.returnReconciliation),cycleRequests=Array.isArray(p.activeObservationRequests)?p.activeObservationRequests.map(row):[];
 return {component:'JR',status:cycle.error?'READ_UNAVAILABLE':cycle.data?(!clockVerified?'RECEIPT_CLOCK_UNVERIFIED':receiptVerified?'COORDINATION_RECEIPT_OBSERVED':'RECEIPT_HASH_UNVERIFIED'):'NO_CYCLE_RECEIPT_OBSERVED',lastCycle:eventSummary(cycle.data&&clockVerified?latest:null),graphNodes:typeof observed.nodes==='number'?observed.nodes:null,graphEdges:typeof observed.edges==='number'?observed.edges:null,recordedObservationRequestCount:requests.error?null:requests.count??null,latestCycleIdenticalOpenRequests:!receiptVerified?null:cycleRequests.filter(r=>r.reason==='IDENTICAL_OBSERVATION_REQUEST_ALREADY_OPEN').length,scientificMethodReceiptCount:methods.error?null:methods.count??null,methodLabDispatchReceiptCount:dispatches.error?null:dispatches.count??null,latestCycleReconciledReturns:typeof returns.contrasted==='number'?returns.contrasted:null,bridgeState:'CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED',blocker:'JR requests carry nodeId, evidenceRefs and historyEventIds, but no explicit case/tenant/owner authorization required by Case Platform/C07. Do not infer a case from a graph ID or issue broad external queries.',next:'Resolve exact canonical node-to-case binding and authorized mission inputs before dispatch; preserve the existing request and stopping condition.',voiceCapability:'CONVERSATIONAL_INSTITUTIONAL_VOICE_NOT_VERIFIED',countsBoundary:'Receipt counts bounded by observed/recorded cutoff; not verified executions, current open inventory, proof of absence or external RETURN.'};
}
