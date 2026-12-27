import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readContinuityEpistemicEvents } from '@/memory/data-plane/continuityPostgres';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import { SFI_AGENT_EXECUTION_MAP } from './agentExecutionMap';
import {
  deriveExecutionEpistemicState,
  deriveExecutionWorkState,
  projectExecutionRecordFromEvent,
  type SfiAgentExecutionState,
  type SfiExecutionInfrastructureState,
  type SfiExecutionRecord,
} from './executionRecords';
import { readAgentPassports } from './agentPassports';
import { stableAgentIdentity, verifiedPrior, CONTINUITY_CONTRACT, INSTITUTIONAL_AGENT_SCOPE } from './agentContinuity';
import type { SfiAgentPassport } from './agentPassports';
import { readDailyAgentCoverage, readJrCoordinationAssessment } from './dailyAgentCoverage';
import { readRootCognitiveSpineStatus } from '@/root/cognitiveSpineStatus';
import type { InstitutionalReadiness } from '@/root/closure/readInstitutionalReadiness';
import { deriveGenAiAssuranceMetrics } from './genAiAssurance';

export const SFI_AGENT_DOSSIER_READ_CONTRACT = 'SFI-AGENT-DOSSIER-READ-1.2' as const;

const freshnessHours = Math.max(1, Number(process.env.SFI_AGENT_EXECUTION_FRESHNESS_HOURS ?? 24));
const freshnessMs = freshnessHours * 60 * 60 * 1000;
const EXECUTION_EVENT_NAMES = ['SFI_AGENT_EXECUTED', 'SFI_AGENT_SKIPPED'] as const;
const ASSURANCE_EVENT_NAMES = ['SFI_UNIVERSAL_RETURN_CONTRASTED', 'SFI_EXPLICIT_QUALITY_OBSERVATION'] as const;

type Row = Record<string, unknown>;

function fresh(value: string | null) {
  if (!value) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && Date.now() - parsed <= freshnessMs;
}

function stateForAgent(
  agentId: string,
  records: SfiExecutionRecord[],
  warnings: string[],
): SfiAgentExecutionState | null {
  const agent = SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.find((item) => item.id === agentId);
  if (!agent) return null;
  const ordered = [...records].sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''));
  const latest = ordered[0] ?? null;
  const latestExecuted = ordered.find((record) => record.eventName === 'SFI_AGENT_EXECUTED' && record.executed) ?? null;
  const latestManual = ordered.find((record) => record.requestSource === 'ROOT_MANUAL') ?? null;
  const latestInference = ordered.find((record) => record.interpretation.epistemicClass === 'INFERENCE') ?? null;
  const executorBound = typeof SFI_AGENT_EXECUTION_MAP[agent.id] === 'function';
  let infrastructure: SfiExecutionInfrastructureState;
  if (agent.missingCapability || !executorBound) infrastructure = 'MISSING';
  else if (warnings.length) infrastructure = 'DEGRADED';
  else if (fresh(latestExecuted?.occurredAt ?? null)) infrastructure = 'OPERATIONAL';
  else infrastructure = 'GATED';

  const currentAuthority = latest && latest.authority !== 'NOT_OBSERVED'
    ? latest.authority
    : agent.humanApprovalRequired ? 'APPROVAL_REQUIRED' : 'NOT_OBSERVED';

  return {
    agentId: agent.id,
    agentName: agent.name,
    infrastructure,
    work: deriveExecutionWorkState(latest),
    epistemic: latest ? deriveExecutionEpistemicState(latest) : 'NOT_OBSERVED',
    authority: currentAuthority,
    latestInteractionAt: null,
    latestInteractionObservation: 'NOT_OBSERVED',
    latestExecutionAt: latestExecuted?.occurredAt ?? null,
    latestExecutionId: latestExecuted?.executionId ?? null,
    latestManualExecutionAt: latestManual?.occurredAt ?? null,
    latestInferenceAt: latestInference?.interpretation.generatedAt ?? latestInference?.occurredAt ?? null,
    latestInferenceExecutionId: latestInference?.executionId ?? null,
    latestInferenceSummary: latestInference?.interpretation.summary ?? null,
    contextCoverage: latest?.contextCoverage ?? null,
    warning: latest ? warnings[0] ?? null : warnings[0] ?? 'No execution is visible inside the bounded execution-event window; work and epistemic state remain NOT_OBSERVED.',
  };
}

export async function readAgentExecutionDossier(input: {
  agentId: string;
  executionId?: string;
  historyLimit?: number;
  includeAssurance?: boolean;
}) {
  const db = createServiceSupabaseClient();
  const historyLimit = Math.max(1, Math.min(200, input.historyLimit ?? 80));
  const eventReadLimit = 500;
  const executionRead = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,confidence,payload,occurred_at,source,hash_self')
    .in('event_name', [...EXECUTION_EVENT_NAMES])
    .order('sequence', { ascending: false })
    .limit(eventReadLimit);
  const executionWarnings = executionRead.error ? [`epistemic_events:execution:${executionRead.error.message}`, 'read_plane:NEON_CONTINUITY'] : [];
  const executionEvents = executionRead.error
    ? await readContinuityEpistemicEvents([...EXECUTION_EVENT_NAMES], eventReadLimit) as Row[]
    : (executionRead.data ?? []) as Row[];
  const allRecords = executionEvents
    .map(projectExecutionRecordFromEvent)
    .filter((record): record is SfiExecutionRecord => Boolean(record));
  const agentRecords = allRecords.filter((record) => record.agentId === input.agentId);
  const history = agentRecords
    .filter((record) => !input.executionId || record.executionId === input.executionId)
    .slice(0, historyLimit);
  const state = stateForAgent(input.agentId, agentRecords, executionWarnings);

  let assurance: ReturnType<typeof deriveGenAiAssuranceMetrics> | null = null;
  let assuranceWarnings: string[] = [];
  let assuranceReadCount = 0;
  if (input.includeAssurance) {
    const assuranceRead = await db.from('epistemic_events')
      .select('event_id,event_name,epistemic_class,payload,occurred_at')
      .in('event_name', [...ASSURANCE_EVENT_NAMES])
      .order('sequence', { ascending: false })
      .limit(eventReadLimit);
    assuranceReadCount = 1;
    assuranceWarnings = assuranceRead.error ? [`epistemic_events:assurance:${assuranceRead.error.message}`, 'read_plane:NEON_CONTINUITY'] : [];
    const assuranceEvents = assuranceRead.error
      ? await readContinuityEpistemicEvents([...ASSURANCE_EVENT_NAMES], eventReadLimit)
      : (assuranceRead.data ?? []);
    assurance = deriveGenAiAssuranceMetrics(agentRecords, assuranceEvents, { agentId: input.agentId });
  }

  return {
    contractVersion: SFI_AGENT_DOSSIER_READ_CONTRACT,
    generatedAt: new Date().toISOString(),
    source: executionRead.error ? 'NEON_CONTINUITY:epistemic_events' : 'epistemic_events',
    eventReadLimit,
    historyLimit,
    exhaustive: false as const,
    state,
    history,
    assurance,
    warnings: [...executionWarnings, ...assuranceWarnings],
    readPlan: {
      executionEventReads: 1,
      assuranceEventReads: assuranceReadCount,
      overlappingEventNames: 0,
      duplicateEventReads: 0,
    },
    boundary: {
      executionAndAssuranceEventSetsDisjoint: true,
      duplicateCanonicalEventReads: 0,
      absenceOutsideWindowMeansNonExistence: false,
      telemetryIsEvidence: false,
      modelConfidenceIsTruthProbability: false,
    },
  };
}

// Scope is institutional, not a global user/tenant execution ledger. Legacy or
// unmatched receipts are excluded; absence is not a statement of inactivity.
const AGENT_READING_LIMIT=200;
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const safeText=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim().slice(0,5000):null;

export function projectInstitutionalAgentReceipt(value:unknown,agentId:string,cutoff:string){
  const e=object(value),payload=object(e.payload),c=object(payload.continuity);
  const identity=stableAgentIdentity(INSTITUTIONAL_AGENT_SCOPE,agentId);
  if(c.scopeKind!=='INSTITUTIONAL_SYSTEM'||c.contract!==CONTINUITY_CONTRACT||c.identity!==identity)return null;
  const verified=verifiedPrior(e,identity,agentId,cutoff);
  if(!verified)return null;
  const record=projectExecutionRecordFromEvent(e);
  if(!record||record.agentId!==agentId)return null;
  // No raw provider transcript, actor identifiers, governed context, private
  // evidence contents or arbitrary event fields are delivered to the homepage.
  return {
    project:'SFI' as const,integrityStatus:'INTERNAL_HASH_VERIFIED' as const,
    evidenceReviewStatus:'NOT_OBSERVED' as const,externalAnchorStatus:'NOT_OBSERVED' as const,
    eventId:verified.eventId,hash:verified.hash,occurredAt:verified.occurredAt,eventName:record.eventName,
    purpose:record.purpose,acceptance:record.acceptance.status,
    continuityStatus:record.continuity.status,predecessorEventId:record.continuity.predecessorEventId,
    passportVersion:safeText(c.passportVersion),sourceCutoff:safeText(c.sourceCutoff),
    reflectionStatus:record.journal.reflectionStatus,revisionStatus:record.journal.revisionStatus,
    questionRecorded:Boolean(safeText(object(object(payload.journal).curiosityQuestion).question)),
    summary:record.interpretation.summary,missingEvidence:record.interpretation.missingEvidence,
    alternatives:[...record.interpretation.hypotheses,...record.interpretation.contradictions],
  };
}

type CompactAgentReceipt=NonNullable<ReturnType<typeof projectInstitutionalAgentReceipt>>;
export type AgentComponentsRead={
  owner:string;generatedAt:string;scope:'INSTITUTIONAL_SYSTEM';daily:{status:string;day:string|null;checkedAt:string|null;recordedAt:string|null;receiptHash:string|null;registeredRoleCount:number|null;checkedRoleCount:number|null;executedTodayCount:number|null;institutionalExecutedTodayCount?:number|null;unclassifiedExecutedTodayCount?:number|null};historyState:'AVAILABLE'|'UNAVAILABLE';historyLimit:number;
  agents:{id:string;name:string;namespace:SfiAgentPassport['namespace'];purpose:string;lifecycle:SfiAgentPassport['lifecycle'];executorBound:boolean;approvalRequired:boolean;simulationAllowed:boolean;authority:string;skills:string[];permissions:string[];duties:string[];records:CompactAgentReceipt[];daily?:{checkedAt:string|null;roleState:string;executedToday:boolean;institutionalExecutedToday?:boolean|null;unclassifiedExecutedToday?:boolean|null;lastExecutionAt:string|null;lastExecutionProject?:string|null;lastExecutionProjectClassification?:string|null;receiptState:string|null;lastSuccessfulAttemptAt:string|null;lastSkippedAt:string|null;lastFailedExecutionAt:string|null;dueJobs:number|null;activeJobs:number|null;assignmentStatus:string|null;prerequisite:string|null;expectedDeliverable:string|null;next:string|null}}[];
  components:{id:string;label:string;state:InstitutionalReadiness['modules'][number]['state'];observed:boolean;blockerCount:number;description?:string;latestReceipt?:{occurredAt:string|null;eventHash:string|null;receiptState:string|null;nodes:number|null;edges:number|null;observationRequests:number|null;identicalPendingRequests:number|null;scientificMethodReceipts:number|null;methodLabDispatchReceipts:number|null;contrastedReturns:number|null;bridgeState:string|null;blocker:string|null;next:string|null;voiceCapability:string|null;source:'DAILY_CHECK'|'DIRECT_JR_READ'}}[];
};

export async function readInstitutionalAgentComponents(owner:string,registry:Awaited<ReturnType<typeof readAgentPassports>>,readiness:InstitutionalReadiness):Promise<AgentComponentsRead>{
  const cutoff=new Date().toISOString();
  const identities=registry.passports.filter(p=>p.namespace==='cognitive_runtime').map(p=>stableAgentIdentity(INSTITUTIONAL_AGENT_SCOPE,p.id));
  let events:unknown[]=[],historyState:AgentComponentsRead['historyState']='AVAILABLE';
  try{
    const db=createServiceSupabaseClient();
    const read=await db.from('epistemic_events').select('*')
      .in('payload->continuity->>identity',identities)
      .in('event_name',['SFI_AGENT_EXECUTED','SFI_AGENT_SKIPPED'])
      .lte('occurred_at',cutoff).lte('created_at',cutoff).order('sequence',{ascending:false}).limit(AGENT_READING_LIMIT);
    if(read.error)historyState='UNAVAILABLE';else events=read.data??[];
  }catch{historyState='UNAVAILABLE';}
  const [spine,dailyRead]=await Promise.all([readRootCognitiveSpineStatus(),readDailyAgentCoverage().catch(()=>({status:'READ_UNAVAILABLE',receipt:null}))]);
  const daily=object(dailyRead.receipt);
  const dailyRoles=Array.isArray(daily.roles)?daily.roles.map(object):[];
  // Reuse the dated JR aggregate when supplied by the verified daily receipt.
  // Direct fallback is strictly read-only and only occurs if no aggregate exists.
  const persistedJr=object(daily.jr);
  const useDailyJr=Object.keys(persistedJr).length>0;
  const jr=useDailyJr?persistedJr:object(await readJrCoordinationAssessment().catch(()=>null));
  const cycle=object(jr.lastCycle);
  const count=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
  const dailySummary={status:dailyRead.status,day:safeText(daily.day),checkedAt:safeText(daily.checkedAt),recordedAt:safeText(daily.recordedAt),receiptHash:safeText(daily.receiptHash),registeredRoleCount:count(daily.registeredRoleCount),checkedRoleCount:count(daily.checkedRoleCount),executedTodayCount:count(daily.executedTodayCount),institutionalExecutedTodayCount:count(daily.institutionalExecutedTodayCount),unclassifiedExecutedTodayCount:count(daily.unclassifiedExecutedTodayCount)};
  const dailyRole=(agentId:string)=>{
    const role=dailyRoles.find(r=>r.agentId===agentId);
    return role?{checkedAt:safeText(role.checkedAt),roleState:safeText(role.roleState)??'NOT_RECORDED',executedToday:role.executedToday===true,institutionalExecutedToday:typeof role.institutionalExecutedToday==='boolean'?role.institutionalExecutedToday:null,unclassifiedExecutedToday:typeof role.unclassifiedExecutedToday==='boolean'?role.unclassifiedExecutedToday:null,
      lastExecutionAt:safeText(object(role.lastExecution).at),lastExecutionProject:safeText(object(role.lastExecution).project),lastExecutionProjectClassification:safeText(object(role.lastExecution).projectClassification),receiptState:safeText(object(role.lastExecution).receiptState),
      lastSuccessfulAttemptAt:safeText(object(role.lastSuccessfulAttempt).at),lastSkippedAt:safeText(object(role.lastSkipped).at),lastFailedExecutionAt:safeText(object(role.lastFailedExecution).at),
      dueJobs:count(role.dueAuthorizedJobs),activeJobs:count(role.activeAuthorizedJobs),assignmentStatus:safeText(object(role.assignmentCandidate).status),prerequisite:safeText(role.prerequisite),expectedDeliverable:safeText(role.expectedDeliverable),next:safeText(role.next)}:undefined;
  };
  const jrReceipt=Object.keys(jr).length?{
    occurredAt:safeText(cycle.at),eventHash:safeText(cycle.eventHash),receiptState:safeText(cycle.receiptState),
    nodes:count(jr.graphNodes),edges:count(jr.graphEdges),observationRequests:count(jr.recordedObservationRequestCount),identicalPendingRequests:count(jr.latestCycleIdenticalOpenRequests),
    scientificMethodReceipts:count(jr.scientificMethodReceiptCount),methodLabDispatchReceipts:count(jr.methodLabDispatchReceiptCount),contrastedReturns:count(jr.latestCycleReconciledReturns),
    bridgeState:safeText(jr.bridgeState),blocker:safeText(jr.blocker),next:safeText(jr.next),voiceCapability:safeText(jr.voiceCapability),source:useDailyJr?'DAILY_CHECK' as const:'DIRECT_JR_READ' as const
  }:undefined;
  return {
    owner,generatedAt:cutoff,scope:'INSTITUTIONAL_SYSTEM',daily:dailySummary,historyState,historyLimit:AGENT_READING_LIMIT,
    agents:registry.passports.map(p=>({
      id:p.id,name:p.name,namespace:p.namespace,purpose:p.purpose,lifecycle:p.lifecycle,
      executorBound:p.executorBound,approvalRequired:p.humanApprovalRequired,simulationAllowed:p.simulationAllowed,
      authority:p.cognitiveContract?.authority.ceiling??p.authorityLevel,
      skills:[...new Set([...p.executes,...(p.cognitiveContract?.tools.allowedToolClasses??[])])],
      permissions:[...p.reads.map(v=>'Read: '+v),...p.writes.map(v=>'Write: '+v)],
      duties:p.institutionalDuties,daily:dailyRole(p.id),
      records:p.namespace==='cognitive_runtime'?events.map(e=>projectInstitutionalAgentReceipt(e,p.id,cutoff)).filter((r):r is CompactAgentReceipt=>r!==null):[],
    })),
    components:[...readiness.modules.map(c=>({id:c.id,label:c.label,state:c.state,observed:c.observed,blockerCount:c.blockers.length})),{id:'cognitive_spine',label:'Cognitive Spine',state:spine.available?'READY':'DEGRADED',observed:false,blockerCount:spine.warnings.length},{id:'jr',label:'JR (Junior) · Scientific field coordinator',state:jr.status==='COORDINATION_RECEIPT_OBSERVED'?'READY':'DEGRADED',observed:jr.status==='COORDINATION_RECEIPT_OBSERVED',blockerCount:jr.bridgeState==='CASE_TENANT_OWNER_AUTHORITY_BINDING_NOT_ESTABLISHED'?1:0,description:'Registered field-cycle coordinator and institutional voice candidate. A cycle receipt is not proof of conversational personality, completed evidence acquisition, or a new experiment.',latestReceipt:jrReceipt}],
  };
}
