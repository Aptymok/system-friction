import 'server-only';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
import {appendEpistemicEvent} from '@/memory/events/eventStore';
import {verifyContinuityEvent,verifiedPrior,stableAgentIdentity,INSTITUTIONAL_AGENT_SCOPE} from './agentContinuity';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';
import {listBoundedCognitiveMissions} from './missionCatalog';
import {SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY} from './convergedRegistry';
import {projectCognitivePassport} from './cognitivePassportRegistry';
import {scheduledEgressEnabled} from '@/core/continuity/scheduledEgressGuard';

export const DAILY_AGENT_COVERAGE='SFI-DAILY-AGENT-COVERAGE-1.0';
const LOGBOOK='institution:daily-agent-coverage',EVENT='SFI_DAILY_AGENT_COVERAGE_CHECKED';
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const time=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:null;
const receiptId=(day:string)=>'SFI-DAILY-AGENT-COVERAGE:'+day;
const SELECT='event_id,event_name,logbook_id,epistemic_class,schema_version,source,actor_id,confidence,payload,checksum,lineage,uncertainty,hash_prev,hash_self,occurred_at,created_at';
const hashVerified=verifyContinuityEvent;
function eventSummary(v:Row|null){return v?{at:time(v.occurred_at),eventHash:hash(v.hash_self),receiptState:hashVerified(v)?'HASH_VERIFIED_PERSISTED':'PERSISTED_HASH_NOT_VERIFIED',eventName:v.event_name}:null;}
/** Role and observation-time boundaries precede any activity attribution.
 * A tenant-owned receipt may be valid but its project is not implied by owner,
 * role, title or source ID. The institutional stable identity alone supports SFI. */
function roleEventWithinWindow(v:Row,agentId:string,eventName:string,asOf:string){
 const occurred=parseExplicitUtcInstant(v.occurred_at),available=parseExplicitUtcInstant(v.created_at),cutoff=parseExplicitUtcInstant(asOf);
 return v.event_name===eventName&&row(v.source).sourceId===agentId&&occurred!==null&&available!==null&&cutoff!==null&&occurred.microseconds<=cutoff.microseconds&&available.microseconds<=cutoff.microseconds;
}
function roleEventProject(v:Row,agentId:string,asOf:string){
 const c=row(row(v.payload).continuity);
 const institutional=c.scopeKind==='INSTITUTIONAL_SYSTEM'&&verifiedPrior(v,stableAgentIdentity(INSTITUTIONAL_AGENT_SCOPE,agentId),agentId,asOf)!==null;
 return institutional?{project:'SFI' as const,projectClassification:'VERIFIED_INSTITUTIONAL_SCOPE' as const}:{project:null,projectClassification:'UNCLASSIFIED' as const};
}
function roleEventSummary(v:Row|null,agentId:string,asOf:string){
 return v?{...eventSummary(v),...roleEventProject(v,agentId,asOf)}:null;
}
const failed=(v:Row)=>{const p=row(v.payload);return Boolean(p.deterministicError||p.llmError||p.runtimeError);};
/** Registry coverage is not an execution receipt or permission grant. The only
 * dispatchable work is a previously admitted, fenced C07 queue job. */
export function projectDailyAgentRole(input:{agentId:string;executions:Row[];skips:Row[];jobs:Row[];readsComplete:boolean;queueComplete:boolean;mode:string;queueEnabled:boolean;egressEnabled:boolean;asOf:string;activeCaseCount:number|null;caseCandidates?:readonly {kinds:string[]}[];caseInventoryComplete?:boolean}){
 const agent=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.find(a=>a.id===input.agentId)!;
 const mission=listBoundedCognitiveMissions().find(m=>m.agentId===agent.id)!;
 const passport=projectCognitivePassport(agent);
 const executions=input.executions.filter(v=>roleEventWithinWindow(v,agent.id,'SFI_AGENT_EXECUTED',input.asOf));
 const skips=input.skips.filter(v=>roleEventWithinWindow(v,agent.id,'SFI_AGENT_SKIPPED',input.asOf));
 const execution=executions[0]??null,skip=skips[0]??null;
 const success=executions.find(v=>!failed(v)&&hashVerified(v))??null,failedExecution=executions.find(failed)??null;
 const cutoffDay=parseExplicitUtcInstant(input.asOf)?.canonical.slice(0,10)??null;
 const today=executions.filter(v=>hashVerified(v)&&cutoffDay!==null&&parseExplicitUtcInstant(v.occurred_at)?.canonical.slice(0,10)===cutoffDay);
 const institutionalExecutedToday=today.some(v=>roleEventProject(v,agent.id,input.asOf).project==='SFI');
 const unclassifiedExecutedToday=today.some(v=>roleEventProject(v,agent.id,input.asOf).project===null);
 const failedJob=input.jobs.find(j=>j.status==='FAILED'||j.status==='EXPIRED')??null;
 const active=input.jobs.filter(j=>['QUEUED','RUNNING'].includes(String(j.status))&&!j.cancel_requested_at);
 const due=active.filter(j=>{const expiry=time(j.expires_at);if(expiry&&expiry<=input.asOf)return false;const at=time(j.status==='RUNNING'?j.lease_until:j.available_at);return at!==null&&at<=input.asOf;});
 const requiredKinds=passport.input.requiredEvidenceClasses.map(v=>v==='SOURCE_CANDIDATE'?'SOURCE':v);
 const candidateCount=mission.inputKinds.includes('CASE')?input.caseCandidates?.filter(c=>requiredKinds.every(k=>c.kinds.includes(k))&&c.kinds.length>0).length??0:0;
 const state=!input.readsComplete||!input.queueComplete?'READ_INCOMPLETE':!mission.executorBound?'EXECUTOR_NOT_BOUND':input.mode==='EMERGENCY_HALT'?'PAUSED_BY_CONTINUITY':!input.egressEnabled?'SCHEDULED_EGRESS_RESTRICTED':!input.queueEnabled?'QUEUE_DISABLED':mission.humanApprovalRequired?'HUMAN_APPROVAL_REQUIRED':due.length?'AUTHORIZED_QUEUE_WORK_DUE':active.length?'AUTHORIZED_QUEUE_WORK_WAITING_OR_RUNNING':'NO_AUTHORIZED_ASSIGNMENT_OBSERVED';
 return {agentId:agent.id,name:agent.name,checkedAt:input.asOf,assessment:'CHECKED_NOT_EXECUTED',roleState:state,executorBound:mission.executorBound,authority:passport.authority,simulationAllowed:mission.simulationAllowed,missionId:mission.missionId,requiredInputs:passport.input.required,requiredEvidenceClasses:passport.input.requiredEvidenceClasses,prerequisite:mission.prerequisite,expectedDeliverable:mission.deliverable,permittedTargets:mission.inputKinds,declaredTools:passport.tools.allowedToolClasses,sourceTables:mission.sourceTables,
  lastExecution:roleEventSummary(execution,agent.id,input.asOf),lastSuccessfulAttempt:roleEventSummary(success,agent.id,input.asOf),lastSkipped:roleEventSummary(skip,agent.id,input.asOf),lastFailedExecution:roleEventSummary(failedExecution,agent.id,input.asOf),lastFailedQueueJob:failedJob?{at:time(failedJob.updated_at),code:typeof failedJob.last_error_code==='string'&&/^[A-Z0-9_:-]{1,100}$/.test(failedJob.last_error_code)?failedJob.last_error_code:'FAILURE_RECORDED',state:failedJob.status}:null,
  executedToday:today.length>0,institutionalExecutedToday,unclassifiedExecutedToday,projectAttributionBoundary:'SFI_ONLY_WHEN_INSTITUTIONAL_IDENTITY_AND_HASH_VERIFIED; OTHER_PROJECTS_UNCLASSIFIED',dueAuthorizedJobs:due.length,activeAuthorizedJobs:active.length,activeCaseCount:input.activeCaseCount,assignmentCandidate:{status:!input.caseInventoryComplete?'CASE_INPUT_INVENTORY_INCOMPLETE':candidateCount?'RECORDED_INPUT_CANDIDATE_REQUIRES_PREREQUISITE_AND_OWNER_AUTHORITY':'NO_MATCHING_CASE_INPUTS_IN_BOUNDED_READ',count:candidateCount,scope:'AUTHORIZED_EXISTING_CASE_ONLY; NO CASE IDS OR RAW CONTENT IN AGGREGATE',purpose:mission.objective,requiredEvidenceClasses:passport.input.requiredEvidenceClasses,prerequisite:mission.prerequisite,next:'Review specific inputs, exact case revision, admissibility, and owner WRITE using existing C07 mission admission; no autonomous grant.',directExecutorState:'READY_BUT_NO_AUTHORIZED_NO_COST_EXECUTOR_IF_PREREQUISITES_PASS',readinessBoundary:'Presence of recorded object kinds is a candidate, not proof of admissible evidence or readiness.',institutionalRuntimeBoundary:'Existing institutional cycle sets LLM augmentation true and materializes memory/attractor/PPOI; not invoked by this no-cost assessment.'},
  next:state==='AUTHORIZED_QUEUE_WORK_DUE'?'Existing bounded heartbeat queue worker must claim and revalidate lease, revision, quota and actor WRITE.':state==='NO_AUTHORIZED_ASSIGNMENT_OBSERVED'?'Evaluate this mission prerequisite against a real authorized case/RETURN/Method Lab object; do not manufacture a task. No system actor impersonation.':state,
  boundedHistory:{executedRead:input.executions.length,skippedRead:input.skips.length,queueRead:input.jobs.length,excludedScopeOrTime:input.executions.length+input.skips.length-executions.length-skips.length,absenceNotEstablished:true},externalReturnObserved:false,caseClosureAuthority:false};
}
export async function readDailyAgentCoverage(){
 const db=createServiceSupabaseClient();const result=await db.from('epistemic_events').select(SELECT).eq('logbook_id',LOGBOOK).eq('event_name',EVENT).order('sequence',{ascending:false}).limit(1).maybeSingle();
 if(result.error)return {status:'READ_UNAVAILABLE',receipt:null};const v=row(result.data);if(!result.data)return {status:'NOT_RECORDED',receipt:null};
 if(!hashVerified(v)||row(v.source).sourceId!=='sfi_daily_agent_coverage'||v.actor_id!==null||row(v.payload).contract!==DAILY_AGENT_COVERAGE)return {status:'RECEIPT_VERIFICATION_FAILED',receipt:null};
 return {status:'VERIFIED_DAILY_CHECK',receipt:{...row(v.payload),receiptHash:v.hash_self,recordedAt:v.created_at}};
}
export async function runDailyAgentCoverage(input:{now?:string}={},deps:{db?:ReturnType<typeof createServiceSupabaseClient>;append?:typeof appendEpistemicEvent}={}){
 const parsedNow=parseExplicitUtcInstant(input.now??new Date().toISOString());
 // Event hash writer uses UTC millisecond timestamps. Reject unsupported
 // precision rather than silently truncating it; derive the ID and cutoff
 // from exactly the same normalized UTC instant.
 if(parsedNow===null||parsedNow.microseconds%1000n!==0n)return {ok:false,state:'DAILY_CHECK_TIME_INVALID',recorded:false};
 const now=new Date(Number(parsedNow.microseconds/1000n)).toISOString(),day=now.slice(0,10),id=receiptId(day);
 const db=deps.db??createServiceSupabaseClient();
 // Never route to another provider or bypass general scheduled egress authority.
 if(!scheduledEgressEnabled())return {ok:true,state:'SCHEDULED_EGRESS_RESTRICTED',recorded:false};
 const prior=await db.from('epistemic_events').select('event_id').eq('event_id',id).maybeSingle();if(prior.error)return {ok:false,state:'DAILY_CHECK_IDENTITY_UNAVAILABLE',recorded:false};if(prior.data)return {ok:true,state:'DAILY_CHECK_ALREADY_RECORDED',recorded:false};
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
   db.from('epistemic_events').select(SELECT).eq('source->>sourceId',agent.id).eq('event_name','SFI_AGENT_EXECUTED').order('occurred_at',{ascending:false}).limit(12),
   db.from('epistemic_events').select(SELECT).eq('source->>sourceId',agent.id).eq('event_name','SFI_AGENT_SKIPPED').order('occurred_at',{ascending:false}).limit(12),
   db.from('sfi_c07_mission_jobs').select('status,available_at,lease_until,expires_at,cancel_requested_at,updated_at,last_error_code').eq('agent_id',agent.id).order('updated_at',{ascending:false}).limit(30),
  ]);
  roles.push(projectDailyAgentRole({agentId:agent.id,executions:(execs.data??[]) as Row[],skips:(skips.data??[]) as Row[],jobs:(jobs.data??[]) as Row[],readsComplete:!execs.error&&!skips.error,queueComplete:!jobs.error&&(jobs.data??[]).length<30,mode,queueEnabled,egressEnabled:true,asOf:now,activeCaseCount:activeCases.error?null:activeCases.count??null,caseCandidates,caseInventoryComplete}));
 }
 const jr=await readJrCoordinationAssessment(db);
 const payload={contract:DAILY_AGENT_COVERAGE,day,jr,checkedAt:now,checkedRoleCount:roles.length,registeredRoleCount:SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.length,executedTodayCount:roles.filter(r=>r.executedToday).length,institutionalExecutedTodayCount:roles.filter(r=>r.institutionalExecutedToday).length,unclassifiedExecutedTodayCount:roles.filter(r=>r.unclassifiedExecutedToday).length,projectCountBoundary:'ROLE_COUNTS_MAY_OVERLAP; NOT PROJECT ACL OR INDEPENDENT WORK ACCEPTANCE',roles,actualDispatches:0,additionalModelCalls:0,effect:'ASSESSMENT_ONLY_NO_NEW_ASSIGNMENTS_OR_CLOSURE'};
 const appended=await (deps.append??appendEpistemicEvent)({eventId:id,eventName:EVENT,logbookId:LOGBOOK,epistemicClass:'derived',confidence:0,occurredAt:now,payload,source:{sourceId:'sfi_daily_agent_coverage',sourceType:'registry_liveness_check'},uncertainty:'Bounded history; checked is not executed, successful attempt not accepted result. SFI requires verified institutional identity; other receipts remain project-unclassified. Project role counts may overlap. No external RETURN inferred.'});
 if(!appended.ok){const race=await db.from('epistemic_events').select('event_id').eq('event_id',id).maybeSingle();return {ok:!race.error&&!!race.data,state:race.data?'DAILY_CHECK_ALREADY_RECORDED':'DAILY_CHECK_RECEIPT_FAILED',recorded:false};}
 return {ok:true,state:'DAILY_CHECK_RECORDED',recorded:true,checkedRoleCount:roles.length,executedTodayCount:payload.executedTodayCount,receiptId:id};
}

/** JR is an existing coordination component, not a twenty-second agent or an
 * observed conversational voice. Its node-level requests have no canonical
 * case/tenant/owner authority binding in the request contract. */
export async function readJrCoordinationAssessment(db=createServiceSupabaseClient()){
 const [cycle,requests,methods,dispatches]=await Promise.all([
 db.from('epistemic_events').select(SELECT).eq('event_name','SFI_JR_FIELD_CYCLE_COMPLETED').order('occurred_at',{ascending:false}).limit(1).maybeSingle(),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_JR_ACTIVE_OBSERVATION_REQUESTED'),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_FIELD_SCIENTIFIC_METHODS_EXECUTED'),
 db.from('epistemic_events').select('event_id',{head:true,count:'exact'}).eq('event_name','SFI_JR_METHOD_LAB_DISPATCH_COMPLETED'),
 ]);
 const latest=row(cycle.data),p=row(latest.payload),observed=row(p.observed),returns=row(p.returnReconciliation),cycleRequests=Array.isArray(p.activeObservationRequests)?p.activeObservationRequests.map(row):[];
 return {component:'JR',status:cycle.error?'READ_UNAVAILABLE':cycle.data?'COORDINATION_RECEIPT_OBSERVED':'NO_CYCLE_RECEIPT_OBSERVED',lastCycle:eventSummary(cycle.data?latest:null),graphNodes:typeof observed.nodes==='number'?observed.nodes:null,graphEdges:typeof observed.edges==='number'?observed.edges:null,recordedObservationRequestCount:requests.error?null:requests.count??null,latestCycleIdenticalOpenRequests:cycleRequests.filter(r=>r.reason==='IDENTICAL_OBSERVATION_REQUEST_ALREADY_OPEN').length,scientificMethodReceiptCount:methods.error?null:methods.count??null,methodLabDispatchReceiptCount:dispatches.error?null:dispatches.count??null,latestCycleReconciledReturns:typeof returns.contrasted==='number'?returns.contrasted:null,bridgeState:'CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED',blocker:'JR requests carry nodeId, evidenceRefs and historyEventIds, but no explicit case/tenant/owner authorization required by Case Platform/C07. Do not infer a case from a graph ID or issue broad external queries.',next:'Resolve exact canonical node-to-case binding and authorized mission inputs before dispatch; preserve the existing request and stopping condition.',voiceCapability:'CONVERSATIONAL_INSTITUTIONAL_VOICE_NOT_VERIFIED',countsBoundary:'Historical receipt counts are not current open inventory or external RETURN.'};
}
