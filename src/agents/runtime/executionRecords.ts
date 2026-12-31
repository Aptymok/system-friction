import {
  SFI_EPISTEMIC_OUTPUT_RELATIONS,
  type SfiEpistemicOutputRelation,
} from '@/core/contracts/sfi';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';

export const SFI_EXECUTION_RECORD_VERSION = 'SFI-EXECUTION-RECORD-1.0' as const;

export type SfiExecutionInfrastructureState = 'OPERATIONAL' | 'GATED' | 'DEGRADED' | 'MISSING';
export type SfiExecutionWorkState = 'IDLE' | 'RUNNING' | 'WAITING_EVIDENCE' | 'WAITING_HUMAN' | 'WAITING_RETURN' | 'FAILED' | 'DEGRADED' | 'COMPLETE' | 'NOT_OBSERVED';
export type SfiExecutionEpistemicState = 'SUFFICIENT' | 'PARTIAL' | 'CONTRADICTED' | 'INSUFFICIENT' | 'NOT_OBSERVED';
export type SfiExecutionAuthorityState = 'ALLOWED' | 'ANALYSIS_ONLY' | 'APPROVAL_REQUIRED' | 'BLOCKED' | 'NOT_OBSERVED';

type Row = Record<string, unknown>;

export type SfiExecutionAttempt = {
  deterministic:'ATTEMPT_RECORDED_NO_DETERMINISTIC_ERROR'|'FAILED'|'NO_EXECUTED_RECEIPT';
  deterministicErrorRecorded:boolean;
  augmentationRequested:boolean|null;
  augmentationStatus:'NOT_REQUESTED'|'COMPLETE'|'FAILED'|'DEGRADED'|'NOT_AVAILABLE'|'UNKNOWN'|'CONFLICTED';
  readableInference:boolean;
  disposition:'CLEAN_RECORDED_ATTEMPT'|'FAILED'|'DEGRADED'|'UNKNOWN'|'SKIPPED';
};
export type SfiExecutionObjectRef = { kind: string; id: string; label: string | null };
export type SfiObservedScalar<T> = { value: T | null; observation: 'OBSERVED' | 'NOT_OBSERVED' };

export type SfiExecutionInference = {
  epistemicClass: 'INFERENCE' | 'NOT_OBSERVED';
  status: string | null;
  summary: string | null;
  observations: string[];
  hypotheses: string[];
  contradictions: string[];
  missingEvidence: string[];
  recommendations: string[];
  confidence: number | null;
  generatedAt: string | null;
};

export type SfiExecutionContextCoverage = {
  evidenceAvailable: number | null;
  evidenceDelivered: number | null;
  hypothesesAvailable: number | null;
  hypothesesDelivered: number | null;
  contradictionsAvailable: number | null;
  contradictionsDelivered: number | null;
  promptSourceCharacters: number | null;
  promptCharacters: number | null;
  maxPromptCharacters: number | null;
  promptBounded: boolean | null;
  partial: boolean | null;
};

export type SfiExecutionRecord = {
  recordVersion: typeof SFI_EXECUTION_RECORD_VERSION;
  eventId: string;
  executionId: string | null;
  agentId: string;
  eventName: 'SFI_AGENT_EXECUTED' | 'SFI_AGENT_SKIPPED';
  executed: boolean;
  attempt: SfiExecutionAttempt;
  occurredAt: string | null;
  contractVersion: string | null;
  requestSource: string | null;
  requestedBy: string | null;
  purpose: string | null;
  continuity: {contract:string|null;identity:string|null;invocationId:string|null;scopeKind:string|null;predecessorEventId:string|null;status:string};
  journal: {contract:string|null;reflectionStatus:string;revisionStatus:string;curiosityQuestionRecorded:boolean};
  acceptance: {status:'NOT_ACCEPTED'|'REVIEW_REQUIRED'|'EXECUTION_NOT_OBSERVED';gaps:string[];boundary:string};
  deterministicResult?: ReturnType<typeof projectDeterministicResult>;
  anchors: SfiExecutionObjectRef[];
  targets: SfiExecutionObjectRef[];
  requestedOutputs: SfiEpistemicOutputRelation[];
  requestedOutputsObservation: 'OBSERVED' | 'NOT_OBSERVED';
  governanceContext: Row | null;
  epistemicBoundary: string | null;
  evidence: {
    before: number | null;
    after: number | null;
    delta: number | null;
    admissionBoundary: 'CONTEXT_IS_NOT_AUTOMATICALLY_EVIDENCE';
  };
  contextCoverage: SfiExecutionContextCoverage;
  interpretation: SfiExecutionInference;
  governance: {
    disposition: string | null;
    risk: string | null;
    reasons: string[];
    policyId: string | null;
  };
  authority: SfiExecutionAuthorityState;
  telemetry: {
    provider: SfiObservedScalar<string>;
    model: SfiObservedScalar<string>;
    inputTokens: SfiObservedScalar<number>;
    outputTokens: SfiObservedScalar<number>;
    providerCost: SfiObservedScalar<number>;
    latencyMs: SfiObservedScalar<number>;
  };
  errors: { deterministic: string | null; llm: string | null };
};

export type SfiAgentExecutionState = {
  agentId: string;
  agentName: string;
  infrastructure: SfiExecutionInfrastructureState;
  work: SfiExecutionWorkState;
  latestAttempt: SfiExecutionAttempt | null;
  latestAcceptance:SfiExecutionRecord['acceptance']['status']|null;
  latestWorkReceiptAt?:string|null;
  latestExecutionRead?:string;
  freshness?:string;
  recordedAuthority?:SfiExecutionAuthorityState;
  latestReceiptIntegrity?:'NOT_REVERIFIED_IN_BOUNDED_PROJECTION'|'NOT_OBSERVED';
  epistemic: SfiExecutionEpistemicState;
  authority: SfiExecutionAuthorityState;
  latestInteractionAt: string | null;
  latestInteractionObservation: 'OBSERVED' | 'NOT_OBSERVED';
  latestExecutionAt: string | null;
  latestExecutionId: string | null;
  latestManualExecutionAt: string | null;
  latestInferenceAt: string | null;
  latestInferenceExecutionId: string | null;
  latestInferenceSummary: string | null;
  contextCoverage: SfiExecutionContextCoverage | null;
  warning: string | null;
};

const asRow = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const text = (value: unknown, max = 8_000): string | null => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
const number = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const bool = (value: unknown): boolean | null => typeof value === 'boolean' ? value : null;
const iso = (value: unknown): string | null => {
  const source = text(value, 120);
  if (!source) return null;
  const parsed = new Date(source);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
};
const strings = (value: unknown, max = 16): string[] => Array.isArray(value)
  ? value.map((item) => text(item, 2_000)).filter((item): item is string => Boolean(item)).slice(0, max)
  : [];
const observed = <T extends string | number>(value: T | null): SfiObservedScalar<T> => value === null
  ? { value: null, observation: 'NOT_OBSERVED' }
  : { value, observation: 'OBSERVED' };

function outputRelations(value: unknown): SfiEpistemicOutputRelation[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<string>(SFI_EPISTEMIC_OUTPUT_RELATIONS);
  return [...new Set(value.map((item) => text(item, 80)?.toUpperCase()).filter((item): item is SfiEpistemicOutputRelation => Boolean(item && allowed.has(item))))];
}

function refs(value: unknown): SfiExecutionObjectRef[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((candidate) => {
    const source = asRow(candidate);
    const kind = text(source.kind, 80);
    const id = text(source.id, 500);
    if (!kind || !id || seen.has(`${kind}:${id}`)) return [];
    seen.add(`${kind}:${id}`);
    return [{ kind, id, label: text(source.label ?? source.title, 500) }];
  }).slice(0, 24);
}

function inference(payload: Row): SfiExecutionInference {
  const insight = asRow(asRow(payload.metadata).agentInsight);
  if (text(insight.epistemicClass, 60) !== 'INFERENCE') {
    return {
      epistemicClass: 'NOT_OBSERVED', status: null, summary: null, observations: [], hypotheses: [], contradictions: [],
      missingEvidence: [], recommendations: [], confidence: null, generatedAt: null,
    };
  }
  return {
    epistemicClass: 'INFERENCE',
    status: text(insight.status, 80),
    summary: text(insight.summary, 2_000),
    observations: strings(insight.observations, 10),
    hypotheses: strings(insight.hypotheses, 10),
    contradictions: strings(insight.contradictions, 10),
    missingEvidence: strings(insight.missingEvidence, 10),
    recommendations: strings(insight.recommendations, 10),
    confidence: number(insight.confidence),
    generatedAt: iso(insight.generatedAt),
  };
}

/** An execution receipt records an attempt, not acceptance, independent truth,
 * or a successful external RETURN. A model failure does not rewrite the
 * deterministic executor's observed event. Missing/conflicting status fails
 * closed rather than inheriting success from a null error string. */
export function projectExecutionAttempt(payload:Row,executed:boolean):SfiExecutionAttempt {
 const deterministicErrorRecorded=Boolean(payload.deterministicError);
 const deterministic=!executed?'NO_EXECUTED_RECEIPT':deterministicErrorRecorded?'FAILED':'ATTEMPT_RECORDED_NO_DETERMINISTIC_ERROR';
 const augmentationRequested=bool(payload.llmAugmentationRequested);
 const declared=text(payload.llmAugmentationStatus,80)?.toUpperCase()??null;
 const insight=inference(payload);
 const inferred=insight.status?.toUpperCase()??null;
 const readableInference=Boolean(insight.summary);
 const allowed=['NOT_REQUESTED','COMPLETE','FAILED','DEGRADED','NOT_AVAILABLE'] as const;
 type Known=typeof allowed[number];
 const known=(v:string|null):v is Known=>allowed.includes(v as Known);
 let augmentationStatus:SfiExecutionAttempt['augmentationStatus']=known(declared)?declared:declared!==null?'UNKNOWN':known(inferred)?inferred:'UNKNOWN';
 if(augmentationStatus!=='UNKNOWN'&&((inferred!==null&&inferred!==augmentationStatus)||(augmentationRequested===false&&augmentationStatus!=='NOT_REQUESTED')||(augmentationRequested===true&&augmentationStatus==='NOT_REQUESTED')))augmentationStatus='CONFLICTED';
 if(payload.llmError)augmentationStatus='FAILED';
 let disposition:SfiExecutionAttempt['disposition'];
 if(deterministicErrorRecorded||payload.runtimeError||payload.llmError||augmentationStatus==='FAILED')disposition='FAILED';
 else if(!executed)disposition='SKIPPED';
 else if(['DEGRADED','NOT_AVAILABLE','CONFLICTED'].includes(augmentationStatus)||augmentationStatus==='COMPLETE'&&!readableInference)disposition='DEGRADED';
 else if(augmentationStatus==='NOT_REQUESTED'&&augmentationRequested===false||augmentationStatus==='COMPLETE'&&readableInference&&augmentationRequested===true)disposition='CLEAN_RECORDED_ATTEMPT';
 else disposition='UNKNOWN';
 return {deterministic,deterministicErrorRecorded,augmentationRequested,augmentationStatus,readableInference,disposition};
}

function coverage(payload: Row): SfiExecutionContextCoverage {
  const metadata = asRow(payload.metadata);
  const llmRuntime = asRow(metadata.llmRuntime);
  const refsCoverage = asRow(asRow(asRow(metadata.refs).contextCoverage).llm);
  const runtimeCoverage = asRow(llmRuntime.contextCoverage);
  const source = Object.keys(refsCoverage).length ? refsCoverage : runtimeCoverage;
  const evidenceAvailable = number(source.evidenceAvailable);
  const evidenceDelivered = number(source.evidenceDelivered);
  const hypothesesAvailable = number(source.hypothesesAvailable);
  const hypothesesDelivered = number(source.hypothesesDelivered);
  const contradictionsAvailable = number(source.contradictionsAvailable);
  const contradictionsDelivered = number(source.contradictionsDelivered);
  const promptSourceCharacters = number(source.promptSourceCharacters ?? llmRuntime.promptSourceCharacters);
  const promptCharacters = number(source.promptCharacters ?? llmRuntime.promptCharacters);
  const maxPromptCharacters = number(source.maxPromptCharacters ?? llmRuntime.maxPromptCharacters);
  const promptBounded = bool(source.promptBounded ?? llmRuntime.promptBounded);
  const truncated = promptBounded === true
    || (evidenceAvailable !== null && evidenceDelivered !== null && evidenceDelivered < evidenceAvailable)
    || (hypothesesAvailable !== null && hypothesesDelivered !== null && hypothesesDelivered < hypothesesAvailable)
    || (contradictionsAvailable !== null && contradictionsDelivered !== null && contradictionsDelivered < contradictionsAvailable);
  const sufficientlyObservedToSayNotPartial = promptBounded === false && evidenceAvailable !== null && evidenceDelivered !== null;
  return {
    evidenceAvailable, evidenceDelivered, hypothesesAvailable, hypothesesDelivered, contradictionsAvailable, contradictionsDelivered,
    promptSourceCharacters, promptCharacters, maxPromptCharacters, promptBounded,
    partial: truncated ? true : sufficientlyObservedToSayNotPartial ? false : null,
  };
}

function authority(payload: Row): SfiExecutionAuthorityState {
  const disposition = text(asRow(payload.aiGovernance).disposition, 100);
  if (disposition === 'BLOCK') return 'BLOCKED';
  if (disposition === 'ALLOW_ANALYSIS_ONLY') return 'ANALYSIS_ONLY';
  if (disposition === 'ALLOW_INTERNAL') return 'ALLOWED';
  return 'NOT_OBSERVED';
}

export function deriveExecutionEpistemicState(record: SfiExecutionRecord): SfiExecutionEpistemicState {
  if (record.interpretation.epistemicClass !== 'INFERENCE') return 'NOT_OBSERVED';
  if (record.interpretation.missingEvidence.length > 0 && (record.contextCoverage.evidenceAvailable ?? 0) === 0) return 'INSUFFICIENT';
  if (record.contextCoverage.partial === true || record.interpretation.missingEvidence.length > 0 || record.interpretation.contradictions.length > 0) return 'PARTIAL';
  // SFI does not certify SUFFICIENT merely because the model omitted a missing-evidence warning.
  return 'NOT_OBSERVED';
}

export function deriveExecutionWorkState(record: SfiExecutionRecord | null): SfiExecutionWorkState {
  if (!record) return 'NOT_OBSERVED';
  if (record.authority === 'BLOCKED') return 'NOT_OBSERVED';
  if (record.attempt.disposition === 'FAILED') return 'FAILED';
  if (record.attempt.disposition === 'DEGRADED') return 'DEGRADED';
  // Execution receipt establishes an attempt, not institutional acceptance.
  if (record.eventName === 'SFI_AGENT_EXECUTED' && record.executed)
    return record.acceptance.status==='NOT_ACCEPTED'?'WAITING_EVIDENCE':'WAITING_RETURN';
  return 'NOT_OBSERVED';
}

/** Bounded receipt output is available to authorized readers, but remains
 * operational and never substitutes for independently admitted evidence. */
function projectDeterministicResult(payload:Row,agentId:string){
 const result=asRow(payload.deterministicResult);
 if(result.contract!=='SFI-DETERMINISTIC-RESULT-1.0'||result.agentId!==agentId
 ||result.classification!=='DERIVED_OPERATIONAL_RESULT_NOT_ACCEPTANCE'||!text(result.outputKey)
 ||!/^[0-9a-f]{64}$/.test(text(result.outputDigest)??'')
 ||!['DIAGNOSTIC_INPUT_MISSING','RESULT_CANDIDATE_REQUIRES_REVIEW'].includes(String(result.disposition)))return null;
 return {contract:result.contract,outputKey:text(result.outputKey),
   metrics:Object.fromEntries(Object.entries(asRow(result.metrics)).filter(([,v])=>typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)).slice(0,32)),
   statuses:Object.fromEntries(Object.entries(asRow(result.statuses)).filter(([,v])=>typeof v==='string'&&/^[A-Za-z_]{1,90}$/.test(v)).slice(0,16)),
   outputDigest:result.outputDigest,generatedOutputCount:number(result.generatedOutputCount),
   outputRefs:(Array.isArray(result.outputRefs)?result.outputRefs:[]).map(asRow).filter(r=>[r.idSha256,r.sha256].every(v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v))).slice(0,50)
     .map(r=>({idSha256:r.idSha256,sha256:r.sha256,classification:'IN_MEMORY_OUTPUT_NOT_ADMITTED'})),
   disposition:result.disposition,classification:result.classification,
   boundary:'DIGESTS_OF_IN_MEMORY_OUTPUTS_NOT_DURABLE_EVIDENCE_REFERENCES_OR_VERIFIED_RETURN'};
}

/** Admission review is separate from the execution event. No self-attestation,
 * reference count or output text can establish independent acceptance. */
function executionAcceptance(event:Row,payload:Row,executed:boolean):SfiExecutionRecord['acceptance']{
 const input=asRow(payload.acceptanceInput), time=asRow(input.timeRange);
 const gaps:string[]=[];
 const present=(x:unknown)=>Boolean(text(x)||(x&&typeof x==='object'&&Object.keys(x).length));
 const purpose=text(payload.purpose), recordedPurpose=text(input.purpose);
 if(!purpose||!recordedPurpose||purpose!==recordedPurpose)gaps.push('PURPOSE_MISSING');
 if(!text(payload.requestedBy)||text(input.requestedBy)!==text(payload.requestedBy))gaps.push('REQUESTER_NOT_RECONSTRUCTABLE');
 if(!text(event.hash_self)||!text(payload.executionId)||!iso(input.recordedAt))gaps.push('RECEIPT_IDENTITY_OR_PRE_EXECUTION_TIME_MISSING');
 const from=iso(time.from),to=iso(time.to);
 if(!from||!to||from>to||!text(time.timezone))gaps.push('TIMEFRAME_MISSING_OR_INVALID');
 const refs=Array.isArray(input.inputEvidence)?input.inputEvidence:[];
 if(!refs.length||refs.length!==input.inputEvidenceCount||refs.some(v=>{
   const r=asRow(v);return !text(r.id)||!(/^[0-9a-f]{64}$/i.test(text(r.sha256)??''));
 })||new Set(refs.map(v=>text(asRow(v).id))).size!==refs.length)gaps.push('INPUT_EVIDENCE_NOT_RECONSTRUCTABLE');
 if(!present(input.hypothesis)||!present(input.contrast))gaps.push('HYPOTHESIS_OR_CONTRAST_MISSING');
 if(!present(input.expectedReturn)||!present(input.minimumReturn))gaps.push('RETURN_CONTRACT_MISSING');
 const result=projectDeterministicResult(payload,String(asRow(event.source).sourceId??''));
 if(!text(inference(payload).summary)&&(!result||!Object.keys(result.metrics).length))gaps.push('READABLE_RESULT_MISSING');
 if(result?.disposition==='DIAGNOSTIC_INPUT_MISSING')gaps.push('DETERMINISTIC_RESULT_INPUT_MISSING');
 return {status:!executed?'EXECUTION_NOT_OBSERVED':gaps.length?'NOT_ACCEPTED':'REVIEW_REQUIRED',gaps,
   boundary:'Recorded inputs and hashes are not independent evidence retrieval, approval, or a verified RETURN. Acceptance requires an independently reviewed linked record.'};
}

export function projectExecutionRecordFromEvent(event: unknown): SfiExecutionRecord | null {
  const source = asRow(event);
  const eventName = text(source.event_name ?? source.eventName, 120);
  if (eventName !== 'SFI_AGENT_EXECUTED' && eventName !== 'SFI_AGENT_SKIPPED') return null;
  const payload = asRow(source.payload);
  const metadata = asRow(payload.metadata);
  const llmRuntime = asRow(metadata.llmRuntime);
  const agentId = text(asRow(source.source).sourceId, 300) ?? text(payload.agentId, 300);
  const eventId = text(source.event_id ?? source.eventId ?? source.id, 500);
  if (!agentId || !eventId) return null;
  const before = number(payload.evidenceBefore);
  const after = number(payload.evidenceAfter);
  const governance = asRow(payload.aiGovernance);
  const hasObservedRequestedOutputs = Array.isArray(payload.requestedOutputs);

  return {
    recordVersion: SFI_EXECUTION_RECORD_VERSION,
    eventId,
    executionId: text(payload.executionId, 500),
    agentId,
    eventName,
    executed: eventName === 'SFI_AGENT_EXECUTED',
    attempt: projectExecutionAttempt(payload,eventName==='SFI_AGENT_EXECUTED'),
    occurredAt: iso(source.occurred_at ?? source.occurredAt ?? source.created_at),
    contractVersion: text(payload.executionContractVersion, 200),
    requestSource: text(payload.requestSource, 300),
    requestedBy: text(payload.requestedBy, 500),
    purpose: text(payload.purpose, 5_000),
    continuity:{contract:text(asRow(payload.continuity).contract),identity:text(asRow(payload.continuity).identity),invocationId:text(asRow(payload.continuity).invocationId),scopeKind:text(asRow(payload.continuity).scopeKind),predecessorEventId:text(asRow(asRow(payload.continuity).predecessor).eventId),status:text(asRow(payload.continuity).state??asRow(payload.continuity).status)??'LEGACY_UNVERIFIED_ROLE_ONLY'},
    journal:{contract:text(asRow(payload.journal).contract),reflectionStatus:text(asRow(payload.journal).reflectionStatus)??'NOT_RECORDED',revisionStatus:text(asRow(payload.journal).revisionStatus)??'NOT_RECORDED',curiosityQuestionRecorded:Boolean(text(asRow(asRow(payload.journal).curiosityQuestion).question))},
    acceptance: executionAcceptance(source,payload,eventName==='SFI_AGENT_EXECUTED'),
    deterministicResult: eventName==='SFI_AGENT_EXECUTED'?projectDeterministicResult(payload,agentId):null,
    anchors: refs(payload.anchors),
    targets: refs(payload.targets),
    requestedOutputs: outputRelations(payload.requestedOutputs),
    requestedOutputsObservation: hasObservedRequestedOutputs ? 'OBSERVED' : 'NOT_OBSERVED',
    governanceContext: Object.keys(asRow(payload.governanceContext)).length ? asRow(payload.governanceContext) : null,
    epistemicBoundary: text(payload.epistemicBoundary, 4_000),
    evidence: {
      before,
      after,
      delta: before !== null && after !== null ? after - before : null,
      admissionBoundary: 'CONTEXT_IS_NOT_AUTOMATICALLY_EVIDENCE',
    },
    contextCoverage: coverage(payload),
    interpretation: inference(payload),
    governance: {
      disposition: text(governance.disposition, 120),
      risk: text(governance.risk, 120),
      reasons: strings(governance.reasons, 20),
      policyId: text(payload.aiGovernancePolicyId, 200),
    },
    authority: authority(payload),
    telemetry: {
      provider: observed(text(payload.llmProvider, 300)),
      model: observed(text(payload.llmModel, 500)),
      inputTokens: observed(number(llmRuntime.observedInputTokens)),
      outputTokens: observed(number(llmRuntime.observedOutputTokens)),
      providerCost: observed(number(llmRuntime.observedProviderCost)),
      latencyMs: observed(number(llmRuntime.observedLatencyMs)),
    },
    errors: {
      deterministic: text(payload.deterministicError, 4_000),
      llm: text(payload.llmError, 4_000),
    },
  };
}

export async function readExecutionRecords(input?: { agentId?: string; executionId?: string; limit?: number }) {
  const { streamRecentEpistemicEvents } = await import('@/memory/events/eventStore');
  const readLimit = Math.max(1, Math.min(500, input?.limit ?? 200));
  const cutoff=new Date().toISOString(),cutoffUs=parseExplicitUtcInstant(cutoff)!.microseconds;
  const stream = await streamRecentEpistemicEvents(readLimit);
  const records = (stream.data ?? [])
    .filter((e)=>{const at=parseExplicitUtcInstant(asRow(e).occurred_at),created=parseExplicitUtcInstant(asRow(e).created_at);return !!at&&!!created&&at.microseconds<=created.microseconds&&created.microseconds<=cutoffUs;})
    .map(projectExecutionRecordFromEvent)
    .filter((record): record is SfiExecutionRecord => Boolean(record))
    .filter((record) => !input?.agentId || record.agentId === input.agentId)
    .filter((record) => !input?.executionId || record.executionId === input.executionId);
  return {
    generatedAt: new Date().toISOString(),
    source: 'epistemic_events',
    readLimit,
    exhaustive: false as const,
    warnings: [
      ...('warnings' in stream && Array.isArray(stream.warnings) ? stream.warnings.map(String) : []),
      'Execution history is a bounded projection over canonical events; absence outside the read window is not proof of non-existence.',
    ],
    records,
  };
}

export async function readAgentExecutionStates() {
  const { readObservedSfiCognitiveRuntime } = await import('./observedRuntime');
  const [runtime, executionRead] = await Promise.all([
    readObservedSfiCognitiveRuntime(),
    readExecutionRecords({ limit: 500 }),
  ]);
  const byAgent = new Map<string, SfiExecutionRecord[]>();
  for (const execution of executionRead.records) {
    const list = byAgent.get(execution.agentId) ?? [];
    list.push(execution);
    byAgent.set(execution.agentId, list);
  }

  const states: SfiAgentExecutionState[] = SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map((agent) => {
    const runtimeAgent = runtime.agents.find((item) => item.id === agent.id);
    const records = (byAgent.get(agent.id) ?? []).sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''));
    const latestVisible=records[0]??null;
    const metadataEventId=runtimeAgent?.evidence.lastExecutionEventId??null;
    const metadataAt=runtimeAgent?.evidence.lastExecutedAt??null;
    const matched=records.find(r=>r.eventId===metadataEventId&&r.executed)??null;
    const metadataAvailable=['OBSERVED','NO_RECEIPT_AT_CUTOFF'].includes(runtimeAgent?.evidence.latestExecutionRead??'');
    const latest=metadataAvailable?(latestVisible?.eventName==='SFI_AGENT_SKIPPED'&&(!metadataAt||Date.parse(latestVisible.occurredAt??'')>Date.parse(metadataAt))?latestVisible:matched):null;
    const latestManual = records.find((record) => record.requestSource === 'ROOT_MANUAL') ?? null;
    const latestInference = records.find((record) => record.interpretation.epistemicClass === 'INFERENCE') ?? null;
    const infrastructure = (runtimeAgent?.status ?? 'missing').toUpperCase() as SfiExecutionInfrastructureState;
    const currentAuthority=agent.humanApprovalRequired?'APPROVAL_REQUIRED':latest?.authority??'NOT_OBSERVED';

    return {
      agentId: agent.id,
      agentName: agent.name,
      infrastructure,
      work: deriveExecutionWorkState(latest),
      latestAttempt: latest?.attempt??null,
      latestAcceptance:latest?.acceptance.status??null,latestWorkReceiptAt:latest?.occurredAt??null,latestExecutionRead:runtimeAgent?.evidence.latestExecutionRead??'READ_UNAVAILABLE',freshness:runtimeAgent?.evidence.freshness??'UNKNOWN',recordedAuthority:latest?.authority??'NOT_OBSERVED',latestReceiptIntegrity:latest?'NOT_REVERIFIED_IN_BOUNDED_PROJECTION':'NOT_OBSERVED',
      epistemic: latest ? deriveExecutionEpistemicState(latest) : 'NOT_OBSERVED',
      authority: currentAuthority,
      // No generic interaction timestamp is fabricated from an execution event.
      latestInteractionAt: null,
      latestInteractionObservation: 'NOT_OBSERVED',
      latestExecutionAt:metadataAt,
      latestExecutionId:matched?.executionId??null,
      latestManualExecutionAt: latestManual?.occurredAt ?? null,
      latestInferenceAt: latestInference?.interpretation.generatedAt ?? latestInference?.occurredAt ?? null,
      latestInferenceExecutionId: latestInference?.executionId ?? null,
      latestInferenceSummary: latestInference?.interpretation.summary ?? null,
      contextCoverage: latest?.contextCoverage ?? null,
      warning: latest ? null : 'Current work payload not established by bounded history; metadata is not acceptance.',
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    source: 'epistemic_events + observed cognitive runtime',
    executionRecordVersion: SFI_EXECUTION_RECORD_VERSION,
    exhaustive: false as const,
    warnings: executionRead.warnings,
    states,
  };
}
