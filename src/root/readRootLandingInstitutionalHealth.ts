import 'server-only';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { listOperationalCases, readOperationalCase } from '@/core/case-platform/repository';
import { planCaseEvidenceReview, proposeCaseEvidenceRequirements } from '@/core/case-platform/caseEvidenceReview';
import { readCaseEvidenceSearchReceipts } from '@/core/case-platform/caseEvidenceSeeking';
import { projectCaseEvidenceGap } from '@/core/case-platform/caseEvidenceGap';
import { readInstitutionalRunHealth, readScheduledInstitutionalHealth } from '@/core/continuity/institutionalRunHealth';

// Called only after requireFounderPage('/root') by the existing server page.
// The shared heartbeat contract keeps this notice and operational escalation consistent.
export async function readRootLandingInstitutionalHealth() {
  const cutoff = new Date().toISOString();
  try {
    return await readScheduledInstitutionalHealth(createServiceSupabaseClient(), cutoff);
  } catch {
    // A missing primary configuration is not an empty run history or evidence of failure.
    return readInstitutionalRunHealth(cutoff, async () => { throw new Error('primary_read_unavailable'); });
  }
}

// This read is a projection for the existing authenticated ROOT notice, not a
// second store, case worker, delivery receipt or closure gate.
type Row = Record<string, unknown>;
const asRow = (v:unknown):Row => v && typeof v==='object' && !Array.isArray(v) ? v as Row : {};
const text = (v:unknown) => typeof v==='string' && v.trim() ? v.trim() : null;
const ACTIVE_CASE_LIMIT = 20;
type CaseEnvelope = Awaited<ReturnType<typeof readOperationalCase>>;
type SearchRead = Awaited<ReturnType<typeof readCaseEvidenceSearchReceipts>>;
type CaseReaderDeps = {
  list: typeof listOperationalCases;
  read: typeof readOperationalCase;
  receipts: typeof readCaseEvidenceSearchReceipts;
};
const depsDefault:CaseReaderDeps = {list:listOperationalCases,read:readOperationalCase,receipts:readCaseEvidenceSearchReceipts};

function nextHeartbeat(now:string) {
  const date = new Date(now);
  // Existing continuity-heartbeat is scheduled daily at 07:15 UTC.
  const candidate = new Date(now);
  candidate.setUTCHours(7,15,0,0);
  if(candidate<=date) candidate.setUTCDate(candidate.getUTCDate()+1);
  return candidate.toISOString();
}
function dateValue(v:unknown) {
  const value=text(v);
  return value && Number.isFinite(Date.parse(value)) ? value : null;
}

export function projectRootCaseAttention(base:CaseEnvelope, reviews:SearchRead, checkedAt:string) {
  const record=base.caseRecord;
  const gap=projectCaseEvidenceGap(base);
  // The canonical planner owns the source scope and the acquisition routing.
  const plan=planCaseEvidenceReview({...base,now:checkedAt});
  const draft=proposeCaseEvidenceRequirements({...base,asOf:checkedAt});
  const acquisition=asRow(asRow(plan).acquisition);
  const tasks=Array.isArray(acquisition.tasks)?acquisition.tasks.map(asRow):[];
  const humanTasks=tasks.filter(task=>task.responsibility==='CASE_OWNER_OR_CUSTODIAN');
  const sfiTasks=tasks.filter(task=>task.responsibility!=='CASE_OWNER_OR_CUSTODIAN');
  const projectTask=(task:Row)=>({
    stage:text(task.stage), sourceType:text(task.sourceType), action:text(task.action),
    windowStart:dateValue(task.windowStart),windowEnd:dateValue(task.windowEnd),
    responsible:task.responsibility==='CASE_OWNER_OR_CUSTODIAN'?'CASE_OWNER_OR_CUSTODIAN':'SFI',
  });
  const requirements=draft.requirements.filter(r=>r.kind==='REQUIRED_SOURCE_TYPE'||r.kind==='RECORDED_EXPECTED_OUTPUT'||r.kind==='PROTOCOL_QUESTION'||r.kind==='UNRESOLVED_QUESTION')
    .map(r=>({kind:text(r.kind),statement:text(r.statement),windowStart:dateValue(r.windowStart),windowEnd:dateValue(r.windowEnd)}));
  const latest=!reviews.warning?reviews.receipts[0]:undefined;
  // Stale a receipt belongs to its exact earlier case revision.
  const currentReceipt=latest && latest.caseUpdatedAt===record.updatedAt ? latest : null;
  const discovered=asRow(currentReceipt?.discovery);
  const discoveryPlan=asRow(currentReceipt?.discoveryPlan);
  const reviewState=reviews.warning?'READ_UNAVAILABLE_OR_UNVERIFIED':!latest?'NO_VERIFIED_RECEIPT':!currentReceipt?'PREVIOUS_REVISION_ONLY':'VERIFIED_CURRENT_REVISION_RECEIPT';
  return {
    id:record.id,subject:record.subject,status:record.status,updatedAt:record.updatedAt,
    gap, requirements, tasks:{sfi:sfiTasks.map(projectTask),human:humanTasks.map(projectTask)},
    humanNeeded:acquisition.ownerEvidenceRequired===true && humanTasks.length>0,
    nextAction:plan.next,
    returnAction:gap.references.return===0?'Determine whether an observed RETURN is applicable; for a predictive/action case, record a measurable expected outcome and explicit observation window prospectively, then obtain dated linked observations. Do not fabricate a RETURN or retrospectively freeze a prediction.':gap.references.return===null?'Restore the authorized case read; RETURN state is unknown.':'Verify linked RETURN, expectation, observation window and minimum criteria in Reality Chain; a link alone is not a verified result.',
    declaredDeadline:dateValue(record.temporalWindow.end),
    declaredDeadlineBasis:'CASE_OBSERVATION_WINDOW_END_NOT_WORK_DEADLINE',
    workDeadline:null,
    reviewState,
    reviewReceiptId:text(currentReceipt?.reviewEventId),
    reviewAt:dateValue(currentReceipt?.recordedAt),
    reviewReceiptState:text(currentReceipt?.state),
    sourceRetrievalAttempts:typeof currentReceipt?.attemptedTargetCount==='number'?currentReceipt.attemptedTargetCount:null,
    publicIndexQueryStatus:currentReceipt
      ? text(discovered.status) ?? (text(discoveryPlan.query)?'QUERY_RESULT_NOT_OBSERVED'
        :currentReceipt.discoveryPlan===null && currentReceipt.discovery===null?'NO_QUERY_DECLARED_IN_RECEIPT':'QUERY_DECLARATION_NOT_OBSERVED')
      : null,
    publicIndexQueryAttempts:currentReceipt?.discoveryPlan===null && currentReceipt.discovery===null?0:null,
    priorReviewReceiptId:latest&&!currentReceipt?text(latest.reviewEventId):null,
    priorReviewAt:latest&&!currentReceipt?dateValue(latest.recordedAt):null,
    nextCheck:nextHeartbeat(checkedAt),
    nextCheckBasis:'NEXT_SCHEDULED_HEARTBEAT_NOT_A_CASE_EXECUTION_PROMISE',
    // A projection existing in the console cannot confirm it was delivered or read.
    delivery:'CONSOLE_ONLY_NO_EXTERNAL_DELIVERY_RECEIPT',
    acknowledgement:'NOT_OBSERVED',
  } as const;
}
export type RootCaseAttention = ReturnType<typeof projectRootCaseAttention>;
export type RootCaseAttentionQueue = {
  checkedAt:string; state:'OBSERVED'|'PARTIAL'|'READ_UNAVAILABLE'; listedCount:number|null;
  failedCount:number|null; items:RootCaseAttention[]; nextCheck:string;
  notification?:{state:string;at:string|null;providerId:string|null;requestCount:number;caseCount:number};
};
/** Called only after founder authorization; list/read both recheck tenant access.
 * Serial, bounded reads avoid adding pool pressure to existing ROOT reads. */
export async function readRootCaseAttention(userId:string, checkedAt=new Date().toISOString(), deps:CaseReaderDeps=depsDefault):Promise<RootCaseAttentionQueue> {
  const nextCheck=nextHeartbeat(checkedAt);
  let active:Awaited<ReturnType<typeof listOperationalCases>>;
  try {active=(await deps.list(userId)).filter(c=>!['CLOSED','REJECTED'].includes(c.status));}
  catch {return {checkedAt,state:'READ_UNAVAILABLE',listedCount:null,failedCount:null,items:[],nextCheck};}
  const items:RootCaseAttention[]=[];
  let failedCount=0;
  for(const listed of active.slice(0,ACTIVE_CASE_LIMIT)){
    try{
      const base=await deps.read(listed.id,userId);
      if(base.caseRecord.id!==listed.id||base.caseRecord.tenantId!==listed.tenantId||['CLOSED','REJECTED'].includes(base.caseRecord.status)){failedCount++;continue;}
      const reviews=await deps.receipts(base.caseRecord.id,base.caseRecord.tenantId);
      const projected=projectRootCaseAttention(base,reviews,checkedAt);
      items.push(projected);
      if(reviews.warning)failedCount++;
    }catch{failedCount++;}
  }
  return {checkedAt,state:failedCount||active.length>ACTIVE_CASE_LIMIT?'PARTIAL':'OBSERVED',listedCount:active.length,failedCount,items,nextCheck};
}
