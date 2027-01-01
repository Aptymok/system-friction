import { assessUniversalClosure, declareReturnPolicy, type DeclaredReturnPolicy } from '@/core/cycle/universalClosure';
import 'server-only';

import { resolveUniversalMethodReferences } from '@/core/institutional/resolvedDevelopmentRegistry';
import { resolveMihmMethod } from '@/methods/mihm/methodSelectionResolver';
import { normalizeMihmSubject, normalizeMihmTemporalScope, normalizeMihmEvidenceModalities, type MihmObservationSubject, type MihmEvidenceModality } from '@/methods/mihm/methodSelectionContract';
import { randomUUID } from 'crypto';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { sha256 } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { getLatestWorldSpectSnapshot, snapshotRowToApiData } from '@/world/spect/snapshotStore';
import { establishTenantAgentScope,bindAgentRunRevision,verifyContinuityEvent } from '@/agents/runtime/agentContinuity';
import { createKernelContext } from '@/agents/runtime/createKernelContext';
import type {KernelContext} from '@/agents/runtime/kernelContext';
import { executeCognitiveCycle, type CognitiveCycleResult } from '@/agents/runtime/cognitiveCycle';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from '@/agents/runtime/convergedRegistry';
import { readUniversalDispositionEvidence } from '@/core/cycle/universalEmpiricalContinuation';
import { getCurrentUniversalClosureRecommendation, hasVerifiedLatestUniversalReturnCalibration } from '@/core/cycle/universalCalibrationState';

export const SFI_UNIVERSAL_SIGNAL_CONTRACT = 'SFI-UNIVERSAL-SIGNAL-1.1';
export const SFI_UNIVERSAL_CYCLE_CONTRACT = 'SFI-UNIVERSAL-REASONING-CYCLE-1.2';

const UNIVERSAL_EVENT_PAGE_SIZE = 250;
const UNIVERSAL_EVENT_RECONSTRUCTION_LIMIT = 5000;

export const SFI_SIGNAL_KINDS = [
  'url', 'web_page', 'text', 'audio', 'video', 'image', 'document', 'dataset', 'json', 'csv',
  'conversation', 'email', 'code', 'api_response', 'sensor', 'event', 'organization', 'person', 'place',
  'composite', 'unknown',
] as const;

export type SfiSignalKind = typeof SFI_SIGNAL_KINDS[number];
type RecordValue = Record<string, unknown>;

type HypothesisInput = { statement: string; confidence?: number; role?: 'primary' | 'rival' };
type OpenUniversalCycle = RecordValue & {
  eventId: string;
  occurredAt: string | null;
  cycleId?: string;
  objectKey?: string;
  objectHash?: string;
  question?: string | null;
  objective?: string | null;
};

export type UniversalSignalInput = {
  kind?: SfiSignalKind | string;
  name?: string;
  mimeType?: string;
  sourceUrl?: string;
  assetRef?: string;
  objectHash?: string;
  contentHash?: string;
  fingerprint?: string;
  content?: unknown;
  extracted?: RecordValue;
  metadata?: RecordValue;
  provenance?: RecordValue;
  observedAt?: string;
};

export type UniversalCycleInput = {
  signal: UniversalSignalInput;
  question?: string;
  objective?: string;
  declaredFunction?: string;
  systemType?: string;
  context?: RecordValue;
  declaredTarget?: unknown;
  declaredExclusions?: unknown[];
  invariants?: unknown[];
  constraints?: unknown[];
  hypotheses?: HypothesisInput[];
  requestedAgents?: string[];
  llmAugmentation?: boolean;
};

export type UniversalWorkProject = {projectId:string;projectTenantId:string;attractorRefId:string};
export type UniversalCycleRunOptions = {
  /** Server-resolved active project; never taken from caller context. */
  workProject?: UniversalWorkProject;
  returnPolicy?: DeclaredReturnPolicy;
  resumeCycleId?: string;
  resumeReason?: string;
  resumeLineageEventId?: string | null;
  /** Server-authenticated owner; never derived from caller body. */
  continuityOwnerId?: string | null;
  /** Verified by the server OAuth gate, never read from the request body. */
  authenticatedOAuthPrincipal?: {subjectId:string;actorId:string;tenantId:string};
  /** Set solely by the authenticated internal continuation worker, never request data. */
  internalContinuation?: true;
};

export type UniversalCycleHistory = {
  ok: boolean;
  cycleId: string;
  state?: 'UNOPENED' | 'OPEN' | 'AWAITING_RETURN' | 'RETURN_RECORDED' | 'CALIBRATED' | 'CLOSED';
  opened?: RecordValue | null;
  resumptions?: RecordValue[];
  cognitiveRuns?: RecordValue[];
  structuredResults?: RecordValue[];
  aiSyntheses?: RecordValue[];
  returns?: RecordValue[];
  returnContrasts?: RecordValue[];
  closureEnvelopes?: RecordValue[];
  closures?: RecordValue[];
  events: RecordValue[];
  error?: string;
};

function record(value: unknown): RecordValue {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
}
function records(value: unknown): RecordValue[] {
  return Array.isArray(value)
    ? value.filter((item): item is RecordValue => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : [];
}
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value.trim() : null; }
function strings(value: unknown) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim()) : []; }
function clamp01(value: unknown, fallback = 0.5) { const parsed = Number(value); return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : fallback; }
function statement(value: unknown) {
  if (typeof value === 'string') return value.trim() || null;
  const item = record(value);
  return text(item.statement) ?? text(item.hypothesis) ?? text(item.claim) ?? text(item.description);
}
function normalizeKind(value: unknown): SfiSignalKind {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : 'unknown';
  return (SFI_SIGNAL_KINDS as readonly string[]).includes(candidate) ? candidate as SfiSignalKind : 'unknown';
}
function safeObservedAt(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) ? parsed.toISOString() : null;
}
function boundedMaterialContent(value: unknown, maxChars = 12_000) {
  if (value === null || value === undefined) return null;
  let rendered: string;
  try {
    rendered = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    rendered = String(value);
  }
  if (!rendered) return null;
  return {
    text: rendered.slice(0, maxChars),
    originalChars: rendered.length,
    truncated: rendered.length > maxChars,
    representation: typeof value === 'string' ? 'text' : 'json',
  };
}

export function normalizeUniversalSignal(input: UniversalSignalInput) {
  const kind = normalizeKind(input.kind);
  const name = text(input.name);
  const sourceUrl = text(input.sourceUrl);
  const assetRef = text(input.assetRef);
  const mimeType = text(input.mimeType);
  const extracted = record(input.extracted);
  const metadata = record(input.metadata);
  const provenance = record(input.provenance);
  const suppliedContentHash = text(input.objectHash)
    ?? text(input.contentHash)
    ?? text(input.fingerprint)
    ?? text(extracted.objectHash)
    ?? text(extracted.contentHash)
    ?? text(extracted.fingerprint)
    ?? text(metadata.objectHash)
    ?? text(provenance.objectHash);
  const referenceIdentity = { contract: SFI_UNIVERSAL_SIGNAL_CONTRACT, kind, name, mimeType, sourceUrl, assetRef };
  const referenceHash = sha256(referenceIdentity);
  const objectHash = suppliedContentHash ?? referenceHash;
  const objectHashBasis = suppliedContentHash ? 'CLIENT_CONTENT_FINGERPRINT' : 'REFERENCE_IDENTITY';
  const normalized = {
    contract: SFI_UNIVERSAL_SIGNAL_CONTRACT,
    kind, name, mimeType, sourceUrl, assetRef,
    content: input.content ?? null,
    extracted,
    metadata,
    provenance,
    observedAt: safeObservedAt(input.observedAt),
  };
  const objectKey = sourceUrl
    ? `url:${sourceUrl.toLowerCase()}`
    : name
      ? `${kind}:${name.toLowerCase()}`
      : assetRef
        ? `${kind}:asset:${assetRef.toLowerCase()}`
        : `${kind}:hash:${objectHash}`;
  return { ...normalized, objectHash, referenceHash, objectHashBasis, objectKey };
}

export function buildClarifyingQuestions(input: UniversalCycleInput) {
  const signal = normalizeUniversalSignal(input.signal);
  const questions: string[] = [];
  if (!text(input.declaredFunction)) {
    if (signal.kind === 'audio') questions.push('¿Qué es este audio dentro del problema: canción, conversación, registro ambiental, evidencia técnica u otra cosa?');
    else if (signal.kind === 'video') questions.push('¿Qué función tiene este video dentro del problema: pieza artística, campaña, evidencia, contenido social, prueba u otra?');
    else if (signal.kind === 'image') questions.push('¿Qué función tiene esta imagen dentro del problema: objeto visual, evidencia, campaña, referencia, diseño u otra?');
    else if (signal.kind === 'unknown') questions.push('¿Qué clase de objeto o sistema es esta señal?');
  }
  if (!text(input.question) && !text(input.objective)) questions.push('¿Qué quieres entender, decidir o cambiar a partir de esta señal?');
  return questions;
}

function requiresWorldContext(input: UniversalCycleInput) {
  const declaredFunction = text(input.declaredFunction) ?? '';
  const question = text(input.question) ?? '';
  const objective = text(input.objective) ?? '';
  const systemType = text(input.systemType) ?? '';
  const context = `${declaredFunction} ${question} ${objective} ${systemType}`.toLowerCase();
  return /world|global|cultur|market|mercad|launch|release|lanz|timing|momento|audience|public|social|memetic|geopolit|econom|climat|trend|tendenc|external field|campo externo/.test(context);
}

function methodPlan(input: UniversalCycleInput) {
  const signal = normalizeUniversalSignal(input.signal);
  const declaredFunction = (text(input.declaredFunction) ?? '').toLowerCase();
  const question = `${text(input.question) ?? ''} ${text(input.objective) ?? ''}`.toLowerCase();
  const methods = new Set<string>(['SFI_INFERENCE','DIOL_SF','MIHM_V3','MINIMAL_FIELD_PERTURBATION','OBSERVATION_AND_RESULT_CONTRAST','CONFIGURATION_AND_RESPONSE_LIBRARY']);
  if (signal.kind === 'audio' || /song|music|canci|sonor|audio/.test(declaredFunction)) methods.add('FAD');
  if (/persist|platform|carrier|transmission|señal|signal|publica|repost|distribu/.test(`${declaredFunction} ${question}`)) methods.add('MOP_S');
  if (signal.kind === 'composite' || /audio.*video|video.*imagen|imagen.*texto|cross.media|transdimensional|identidad visual/.test(`${declaredFunction} ${question}`)) methods.add('TRANSDIMENSIONAL_COHERENCE');
  const context = record(input.context);
  const sessionId = text(context.sessionId);
  const declaredSubject = normalizeMihmSubject(context.subject);
  const subject: MihmObservationSubject = declaredSubject !== 'UNKNOWN' ? declaredSubject : signal.kind === 'person' ? 'PERSON'
    : signal.kind === 'conversation' && sessionId ? 'SESSION'
    : signal.kind === 'organization' ? 'ORGANIZATION'
    : signal.kind === 'unknown' ? 'UNKNOWN' : 'SIGNAL';
  const modalityByKind: Partial<Record<SfiSignalKind, MihmEvidenceModality>> = {
    audio:'AUDIO', video:'VIDEO', image:'IMAGE', text:'TEXT', document:'TEXT',
    dataset:'DATASET', csv:'DATASET', json:'DATASET', conversation:'CONVERSATION',
    code:'SOFTWARE', sensor:'TELEMETRY', web_page:'TEXT',
  };
  const modality = modalityByKind[signal.kind];
  const temporalScope = normalizeMihmTemporalScope(context.temporalScope);
  const worldRequested = subject === 'WORLD_CONTEXT' || context.worldContextRequested === true || requiresWorldContext(input);
  const instrumentSelection = resolveMihmMethod({
    subject, temporalScope, evidenceModalities: normalizeMihmEvidenceModalities([...(modality ? [modality] : []), ...normalizeMihmEvidenceModalities(context.evidenceModalities)]),
    subjectId: text(context.subjectId) ?? (['SIGNAL','OBJECT','ARTIFACT'].includes(subject) ? signal.objectKey : null),
    sessionId,
    caseId: text(context.caseId), phenomenonId: text(context.phenomenonId),
    worldContextRequested: worldRequested,
    requiresTrajectory: context.requiresTrajectory === true,
    requiresRivalHypothesis: context.requiresRivalHypothesis === true,
    requiresInterventionTracking: context.requiresInterventionTracking === true,
    isSfiInternal: subject === 'SFI_SYSTEM',
  });
  // A planned method is not an authorization: incompatible candidates remain
  // visible with their blockers, but are not advertised as selected methods.
  if (worldRequested) methods.add('WSV');
  if (instrumentSelection.status === 'READY' && instrumentSelection.primary) {
    for (const selected of [instrumentSelection.primary, ...instrumentSelection.supporting]) {
      methods.add(selected.methodId === 'WORLD_VECTOR' ? 'WSV' : selected.methodId);
    }
  }
  return {
    instrumentSelection,
    instrumentSelectionBoundary: 'Planning only. Signal identity is a reference and declared temporal/session context requires verification; no measurement, consent or execution is certified.',
    methodReferences: resolveUniversalMethodReferences([...methods]),
    theoryBoundary: 'SFT is treated as a theory candidate/in-development layer; operational conclusions remain evidence-bound to SFI methods and protocols.',
    methods: [...methods],
    worldContext: worldRequested ? 'RELEVANT' : 'NOT_REQUIRED',
    terms: {
      attractor: 'Dynamic region inferred from observed system behavior; not automatically an operator preference.',
      ejector: 'Repelling region inferred from dynamics.',
      declaredTarget: 'Operator-declared desired state; kept distinct from an inferred attractor.',
      declaredExclusion: 'Operator-declared unacceptable state; kept distinct from an inferred ejector.',
    },
  };
}

function agentPlan(input: UniversalCycleInput) {
  const requested = strings(input.requestedAgents);
  const available = SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map((agent) => agent.id);
  const requestedValid = requested.filter((id) => available.includes(id));
  return {
    totalAvailable: available.length,
    available,
    selectionMode: requestedValid.length ? 'EXPLICIT' : 'AUTO_MINIMUM_RELEVANT',
    requested: requestedValid,
    note: requestedValid.length
      ? 'Only explicitly requested valid roles are passed to the MetaOrchestrator.'
      : 'No roles are forced by the gateway. MetaOrchestrator deterministically selects the minimum relevant cognitive automations from the observed task context.',
    epistemicBoundary: 'Agents execute roles inside methods; agent output is not epistemic authority and cannot promote itself to canonical state.',
  };
}

async function readUniversalLifecycleRows() {
  const db = createServiceSupabaseClient();
  const rows: RecordValue[] = [];
  for (let from = 0; from < UNIVERSAL_EVENT_RECONSTRUCTION_LIMIT; from += UNIVERSAL_EVENT_PAGE_SIZE) {
    const page = await db.from('epistemic_events')
      .select('event_id,event_name,epistemic_class,payload,occurred_at,lineage')
      .in('event_name', ['SFI_UNIVERSAL_CYCLE_OPENED', 'SFI_UNIVERSAL_CYCLE_CLOSED'])
      .order('sequence', { ascending: false })
      .range(from, from + UNIVERSAL_EVENT_PAGE_SIZE - 1);
    if (page.error) return { rows: [] as RecordValue[], warning: `epistemic_events:${page.error.message}` };
    const pageRows = (Array.isArray(page.data) ? page.data : []) as RecordValue[];
    rows.push(...pageRows);
    if (pageRows.length < UNIVERSAL_EVENT_PAGE_SIZE) return { rows, warning: null as string | null };
  }
  return { rows, warning: 'epistemic_events:UNIVERSAL_LIFECYCLE_RECONSTRUCTION_LIMIT_REACHED' };
}

export async function readUniversalOpenCycles(limit = 80) {
  const db = createServiceSupabaseClient();
  const [events, worldHypotheses, proposals] = await Promise.all([
    readUniversalLifecycleRows(),
    db.from('world_hypotheses').select('*').in('status', ['OPEN','AWAITING_OUTCOME']).limit(Math.max(10, Math.min(100, limit))),
    db.from('action_proposals').select('*').limit(Math.max(10, Math.min(100, limit))),
  ]);
  const universalRows = events.rows;
  const closedCycleIds = new Set<string>();
  for (const row of universalRows) {
    if (row.event_name !== 'SFI_UNIVERSAL_CYCLE_CLOSED') continue;
    const cycleId = text(record(row.payload).cycleId);
    if (cycleId) closedCycleIds.add(cycleId);
  }
  const universal: OpenUniversalCycle[] = universalRows
    .filter((row) => row.event_name === 'SFI_UNIVERSAL_CYCLE_OPENED')
    .map((row): OpenUniversalCycle => ({ ...record(row.payload), eventId: String(row.event_id ?? ''), occurredAt: typeof row.occurred_at === 'string' ? row.occurred_at : null }))
    .filter((row) => typeof row.cycleId === 'string' && !closedCycleIds.has(row.cycleId))
    .slice(0, limit);
  const proposalRows = Array.isArray(proposals.data) ? proposals.data : [];
  const pendingProposals = proposalRows.filter((row) => !['accepted','rejected','superseded'].includes(String(row.status ?? '').toLowerCase()));
  return {
    universal,
    worldHypotheses: worldHypotheses.data ?? [],
    pendingProposals,
    warnings: [events.warning, worldHypotheses.error ? `world_hypotheses:${worldHypotheses.error.message}` : null, proposals.error ? `action_proposals:${proposals.error.message}` : null].filter((value): value is string => Boolean(value)),
  };
}

export async function readUniversalCycleHistory(cycleId: string): Promise<UniversalCycleHistory> {
  const db = createServiceSupabaseClient();
  const events: RecordValue[] = [];
  for (let from = 0; from < UNIVERSAL_EVENT_RECONSTRUCTION_LIMIT; from += UNIVERSAL_EVENT_PAGE_SIZE) {
    const result = await db.from('epistemic_events')
      .select('sequence,event_id,event_name,epistemic_class,confidence,payload,lineage,occurred_at,created_at,hash_prev,hash_self,logbook_id')
      .or(`logbook_id.eq.universal-cycle:${cycleId},logbook_id.eq.structured-result:${cycleId}`)
      .order('sequence', { ascending: true })
      .range(from, from + UNIVERSAL_EVENT_PAGE_SIZE - 1);
    if (result.error) return { ok: false, cycleId, events: [], error: result.error.message };
    const pageRows = (Array.isArray(result.data) ? result.data : []) as RecordValue[];
    events.push(...pageRows);
    if (pageRows.length < UNIVERSAL_EVENT_PAGE_SIZE) break;
    if (events.length >= UNIVERSAL_EVENT_RECONSTRUCTION_LIMIT) {
      return { ok: false, cycleId, events: [], error: 'CYCLE_HISTORY_TOO_LARGE_FOR_SAFE_RECONSTRUCTION' };
    }
  }
  const opened = events.find((row) => {
    const identity = record(row.payload);
    return row.event_name === 'SFI_UNIVERSAL_CYCLE_OPENED'
      && Boolean(text(row.event_id) && text(identity.tenantId) && text(identity.objectKey))
      && text(identity.cycleId) === cycleId;
  }) ?? null;
  const resumptions = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_CYCLE_RESUMED');
  const structuredResults = events.filter((row) => row.event_name === 'SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED');
  const cognitiveRuns = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED');
  const aiSyntheses = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED');
  const returns = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_RETURN_RECORDED');
  const returnContrasts = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_RETURN_CONTRASTED');
  const closureEnvelopes = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED');
  const closures = events.filter((row) => row.event_name === 'SFI_UNIVERSAL_CYCLE_CLOSED');
  const hasAnalysis = structuredResults.length > 0 || cognitiveRuns.length > 0 || aiSyntheses.length > 0;
  const policy=record(record(opened?.payload).returnPolicy);
  const optionalReturn=policy.contract==='SFI-RETURN-REQUIREMENT-1.0'&&policy.required===false;
  // A contrast is an assessment attempt, not proof of calibration. All
  // consumers share the same latest-RETURN, evidence-linked predicate.
  const isCalibrated = hasVerifiedLatestUniversalReturnCalibration(events);
  return {
    ok: true,
    cycleId,
    state: !opened
      ? 'UNOPENED'
      : closures.length
      ? 'CLOSED'
      : isCalibrated
        ? 'CALIBRATED'
        : returns.length
          ? 'RETURN_RECORDED'
          : hasAnalysis&&!optionalReturn
            ? 'AWAITING_RETURN'
            : 'OPEN',
    opened,
    resumptions,
    cognitiveRuns,
    structuredResults,
    aiSyntheses,
    returns,
    returnContrasts,
    closureEnvelopes,
    closures,
    events,
  };
}

export function matchOpenCycles(objectKey: string, openCycles: Awaited<ReturnType<typeof readUniversalOpenCycles>>) {
  const sameObject = openCycles.universal.filter((cycle) => cycle.objectKey === objectKey);
  return {
    blocking: sameObject,
    related: [],
    independentCounts: { universal: Math.max(0, openCycles.universal.length - sameObject.length), worldHypotheses: Array.isArray(openCycles.worldHypotheses) ? openCycles.worldHypotheses.length : 0, governanceProposals: openCycles.pendingProposals.length },
    rule: sameObject.length ? 'An earlier cycle for the same object is still open. Resume that cycle when continuing the same methodological question; otherwise close/return it before opening a parallel cycle.' : 'No blocking open cycle was found for the same object key.',
  };
}

export async function persistUniversalSignal(input: UniversalCycleInput, actorId: string, tenantId: string, workProject?: UniversalWorkProject, returnPolicy?: DeclaredReturnPolicy) {
  const signal = normalizeUniversalSignal(input.signal);
  const event = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_SIGNAL_INGESTED', epistemicClass: 'declared', confidence: 1,
    payload: { actorId, tenantId, ...(workProject??{}), returnPolicy:returnPolicy??null, signal, question: text(input.question), objective: text(input.objective), declaredFunction: text(input.declaredFunction), systemType: text(input.systemType), context: record(input.context), declaredTarget: input.declaredTarget ?? null, declaredExclusions: Array.isArray(input.declaredExclusions) ? input.declaredExclusions : [], invariants: Array.isArray(input.invariants) ? input.invariants : [], constraints: Array.isArray(input.constraints) ? input.constraints : [], epistemicBoundary: 'The supplied object and operator declarations are persisted as declared input. Extracted, derived, inferred and simulated states remain separate.' },
    occurredAt: new Date().toISOString(), source: { sourceId: actorId, sourceType: 'external_signal_intake' }, logbookId: `signal:${signal.objectHash}`, lineage: [signal.objectHash,...(workProject?[workProject.projectId]:[])],
  });
  return { signal, event };
}

/** One ledger writer for initial and resumed cognitive work. This is a
 * derived execution record, not a RETURN, intervention or empirical closure. */
export async function appendUniversalCognitiveRun(input: {
  result: CognitiveCycleResult;
  resumed: boolean;
  source: 'sfi_cognitive_runtime' | 'sfi_universal_continuation';
  lineage: string[];
  signalIdentity?: {
    objectKey: string;
    objectHash: string;
    referenceHash: string;
    objectHashBasis: string;
  };
}) {
  const { result } = input;
  const context = result.context;
  const continuation = input.source === 'sfi_universal_continuation';
  const event = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',
    epistemicClass: 'derived',
    confidence: result.completed ? 1 : 0.5,
    occurredAt: new Date().toISOString(),
    source: { sourceId: input.source, sourceType: continuation ? 'durable_cycle_continuation' : 'cognitive_cycle' },
    logbookId: context.logbookId,
    lineage: input.lineage,
    payload: {
      cycleId: context.cycleId,
      taskId: context.taskId ?? null,
      resumed: input.resumed,
      ...input.signalIdentity,
      completed: result.completed,
      executedAgents: result.executedAgents,
      missingAgents: result.missingAgents,
      hypotheses: context.hypotheses,
      contradictions: context.contradictions,
      predictions: context.predictions,
      risks: context.risks,
      opportunities: context.opportunities,
      simulations: context.simulations,
      metadata: context.metadata,
      ...(continuation ? { continuation: 'DURABLE_CHECKPOINT_RESUME' } : {}),
    },
  });
  if (!event.ok || !event.data?.event_id) {
    throw new Error('SFI_UNIVERSAL_COGNITIVE_RUN_WRITE_FAILED');
  }
  return event;
}

const LEGACY_OWNER_BOUND='SFI_UNIVERSAL_LEGACY_OWNER_BOUND';
const CONTINUATION_ACTOR='sfi_universal_continuation';
type ResumeOwnerInput={cycleId:string;tenantId:string;actorId:string;options:UniversalCycleRunOptions};

/** Ownership derives from an authenticated principal plus the immutable opening
 * and a single append-only adoption record. This is not historical proof that
 * the legacy opening recorded an OAuth subject; no prior receipt is relabelled. */
export function resolveUniversalResumeOwner(openingValue:unknown,bridgeValue:unknown,input:ResumeOwnerInput){
 const opening=record(openingValue),p=record(opening.payload),source=record(opening.source);
 if(!verifyContinuityEvent(opening)||opening.event_name!=='SFI_UNIVERSAL_CYCLE_OPENED'||opening.logbook_id!==`universal-cycle:${input.cycleId}`
 ||text(p.cycleId)!==input.cycleId||text(p.tenantId)!==input.tenantId||!text(p.actorId)||(!text(p.taskId)&&p.humanIngress!==true))throw new Error('SFI_AGENT_CONTINUITY_OPENING_SCOPE_UNVERIFIED');
 const openingActor=text(p.actorId)!,taskId=text(p.taskId)??input.cycleId,openingId=String(opening.event_id);
 const explicitOwner=text(p.continuityOwnerId)??(p.humanIngress===true?openingActor:null);
 const currentOwner=text(input.options.continuityOwnerId);
 const worker=input.actorId===CONTINUATION_ACTOR&&input.options.internalContinuation===true;
 if(explicitOwner){
   if((!worker||currentOwner!==null)&&currentOwner!==explicitOwner)throw new Error('SFI_AGENT_CONTINUITY_OWNER_MISMATCH');
   return {ownerId:explicitOwner,taskId,openingId,bridgeId:null,needsBridge:false};
 }
 if(source.sourceId!=='universal_signal_gateway'||source.sourceType!=='cognitive_runtime')throw new Error('SFI_LEGACY_OWNER_OPENING_SOURCE_UNVERIFIED');
 const bridgeId=`universal-legacy-owner:${input.cycleId}`;
 if(bridgeValue){
   const b=record(bridgeValue),bp=record(b.payload),bs=record(b.source);
   if(!verifyContinuityEvent(b)||b.event_id!==bridgeId||b.event_name!==LEGACY_OWNER_BOUND||b.logbook_id!==opening.logbook_id
   ||bs.sourceId!=='universal_signal_gateway'||bs.sourceType!=='legacy_owner_binding'||bp.cycleId!==input.cycleId||bp.taskId!==taskId
   ||bp.openingEventId!==openingId||bp.openingHash!==opening.hash_self||bp.tenantId!==input.tenantId||bp.actorId!==openingActor
   ||!text(bp.ownerId)||!text(bp.finalizedRunEventId)||!Array.isArray(b.lineage)||!b.lineage.includes(openingId)||!b.lineage.includes(bp.finalizedRunEventId)||Number(b.sequence)<=Number(opening.sequence))
     throw new Error('SFI_LEGACY_OWNER_BINDING_UNVERIFIED');
   const ownerId=text(bp.ownerId)!;
   if(!worker){
     const auth=input.options.authenticatedOAuthPrincipal;
     if(!auth||auth.actorId!==openingActor||input.actorId!==openingActor||auth.tenantId!==input.tenantId||auth.subjectId!==ownerId||currentOwner!==ownerId)
       throw new Error('SFI_LEGACY_OWNER_PRINCIPAL_MISMATCH');
   }else if(currentOwner&&currentOwner!==ownerId)throw new Error('SFI_AGENT_CONTINUITY_OWNER_MISMATCH');
   return {ownerId,taskId,openingId,bridgeId,needsBridge:false};
 }
 const auth=input.options.authenticatedOAuthPrincipal;
 if(!auth||!currentOwner||auth.subjectId!==currentOwner||auth.actorId!==input.actorId||auth.actorId!==openingActor
   ||auth.tenantId!==input.tenantId)throw new Error('SFI_LEGACY_OWNER_AUTHENTICATED_PRINCIPAL_REQUIRED');
 return {ownerId:currentOwner,taskId,openingId,bridgeId,needsBridge:true};
}

export function verifiedUniversalRunRevision(value:unknown,cycleId:string,taskId:string,logbookId:string){
 if(!value)return null;
 const e=record(value),p=record(e.payload),source=record(e.source);
 if(!verifyContinuityEvent(e)||e.event_name!=='SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED'||e.logbook_id!==logbookId
   ||p.cycleId!==cycleId||p.taskId!==taskId||p.completed!==true
   ||!(source.sourceId==='sfi_cognitive_runtime'&&source.sourceType==='cognitive_cycle'||source.sourceId===CONTINUATION_ACTOR&&source.sourceType==='durable_cycle_continuation'))
   throw new Error('SFI_AGENT_RUN_REVISION_UNVERIFIED');
 return String(e.event_id);
}

async function readUniversalResumeOwner(input:ResumeOwnerInput){
 const db=createServiceSupabaseClient(),logbookId=`universal-cycle:${input.cycleId}`;
 const opening=await db.from('epistemic_events').select('*').eq('logbook_id',logbookId).eq('event_name','SFI_UNIVERSAL_CYCLE_OPENED').order('sequence',{ascending:true}).limit(1).maybeSingle();
 if(opening.error||!opening.data)throw new Error('SFI_AGENT_CONTINUITY_OPENING_SCOPE_UNVERIFIED');
 const bridgeId=`universal-legacy-owner:${input.cycleId}`;
 const readBridge=()=>db.from('epistemic_events').select('*').eq('logbook_id',logbookId).eq('event_id',bridgeId).maybeSingle();
 const bridge=await readBridge();
 if(bridge.error)throw new Error('SFI_LEGACY_OWNER_BINDING_READ_FAILED');
 const scope=resolveUniversalResumeOwner(opening.data,bridge.data,input);
 return {db,logbookId,opening,readBridge,scope,bridgeId};
}

/** A read-only gate before the signal route performs acquisition or intake. */
export async function preflightUniversalResumeOwner(input:ResumeOwnerInput){await readUniversalResumeOwner(input);}

async function readUniversalResumeScope(input:ResumeOwnerInput){
 const {db,logbookId,opening,readBridge,bridgeId,...resolved}=await readUniversalResumeOwner(input);
 let scope=resolved.scope;
 const completed=await db.from('epistemic_events').select('*').eq('logbook_id',logbookId).eq('event_name','SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED').eq('payload->>completed','true').order('sequence',{ascending:false}).limit(1).maybeSingle();
 if(completed.error)throw new Error('SFI_AGENT_RUN_REVISION_READ_FAILED');
 const revision=verifiedUniversalRunRevision(completed.data,input.cycleId,scope.taskId,logbookId);
 if(scope.needsBridge){
   // Never silently adopt a partially executed unscoped legacy run. A verified
   // completed historical run supplies a stable new invocation boundary.
   if(!revision)throw new Error('SFI_LEGACY_OWNER_UNFINALIZED_REVIEW_REQUIRED');
   const latest=await db.from('epistemic_events').select('*').eq('logbook_id',logbookId)
     .in('event_name',['SFI_UNIVERSAL_CYCLE_RESUMED','SFI_UNIVERSAL_COGNITIVE_CHECKPOINT','SFI_AGENT_EXECUTED','SFI_AGENT_SKIPPED','SFI_AGENT_INVOCATION_CLAIMED']).order('sequence',{ascending:false}).limit(1).maybeSingle();
   if(latest.error||latest.data&&(!verifyContinuityEvent(latest.data)||Number(latest.data.sequence)>Number(completed.data!.sequence)))
     throw new Error('SFI_LEGACY_OWNER_UNFINALIZED_REVIEW_REQUIRED');
   const write=await appendEpistemicEvent({eventId:bridgeId,eventName:LEGACY_OWNER_BOUND,epistemicClass:'derived',confidence:1,
     source:{sourceId:'universal_signal_gateway',sourceType:'legacy_owner_binding'},logbookId,lineage:[scope.openingId,revision],
     payload:{cycleId:input.cycleId,taskId:scope.taskId,openingEventId:scope.openingId,openingHash:opening.data!.hash_self,
       actorId:input.actorId,tenantId:input.tenantId,ownerId:scope.ownerId,finalizedRunEventId:revision,
       boundary:'PROSPECTIVE_CREDENTIAL_BINDING_ONLY_NO_RETROACTIVE_CLAIMS_OR_HISTORICAL_OWNER_ASSERTION'}});
   // Concurrent first binding cannot create a second ownership record. Check
   // exact primary readback on both success and collision before adopting it.
   const persisted=await readBridge();
   if(persisted.error||!persisted.data)throw new Error(write.ok?'SFI_LEGACY_OWNER_BINDING_READBACK_FAILED':'SFI_LEGACY_OWNER_BINDING_WRITE_FAILED');
   scope=resolveUniversalResumeOwner(opening.data,persisted.data,input);
 }
 return {...scope,revision,openingPayload:record(opening.data!.payload)};
}

/** The already-authorized institutional continuation worker can only resume
 * the verified prior checkpoint's same tenant/owner. Never trust serialized
 * metadata alone or upgrade a legacy unscoped checkpoint into a new role. */
export async function restoreUniversalWorkerCheckpointScope(cycleId:string,checkpointEventId:string):Promise<KernelContext>{
 const db=createServiceSupabaseClient(),logbookId=`universal-cycle:${cycleId}`;
 const r=await db.from('epistemic_events').select('*').eq('event_id',checkpointEventId).eq('logbook_id',logbookId).maybeSingle();
 const p=record(r.data?.payload),context=p.context as KernelContext|undefined;
 if(r.error||!r.data||!verifyContinuityEvent(r.data)||r.data.event_name!=='SFI_UNIVERSAL_COGNITIVE_CHECKPOINT'||p.cycleId!==cycleId
 ||!context||context.cycleId!==cycleId||context.logbookId!==logbookId||!text(context.metadata?.tenantId)||context.taskId!==p.taskId)
   throw new Error('SFI_WORKER_CHECKPOINT_SCOPE_UNVERIFIED');
 const tenantId=text(context.metadata.tenantId)!;
 const scope=await readUniversalResumeScope({cycleId,actorId:CONTINUATION_ACTOR,tenantId,options:{internalContinuation:true}});
 const recorded=record(context.metadata.agentCheckpointScope);
 if(scope.taskId!==context.taskId||recorded.kind!=='TENANT_OWNER'||recorded.tenantId!==tenantId||recorded.ownerId!==scope.ownerId)
   throw new Error('SFI_WORKER_CHECKPOINT_OWNER_UNVERIFIED');
 const revision=text(context.metadata.agentRunRevision);
 if(revision&&revision!==scope.revision)throw new Error('SFI_WORKER_CHECKPOINT_RUN_REVISION_MISMATCH');
 return bindAgentRunRevision(establishTenantAgentScope(context,{tenantId,ownerId:scope.ownerId}),revision);
}

export async function runUniversalCognitiveCycle(input: UniversalCycleInput, actorId: string, tenantId: string, options: UniversalCycleRunOptions = {}) {
  const signal = normalizeUniversalSignal(input.signal);
  const resumeCycleId = text(options.resumeCycleId);
  const resumed = Boolean(resumeCycleId);
  const cycleId = resumeCycleId ?? randomUUID();
  let taskId:string = randomUUID(), ownerId=text(options.continuityOwnerId);
  const logbookId = `universal-cycle:${cycleId}`;
  let resumeScope:Awaited<ReturnType<typeof readUniversalResumeScope>>|null=null;
  if(resumed){
    resumeScope=await readUniversalResumeScope({cycleId,actorId,tenantId,options});
    ownerId=resumeScope.ownerId;
    taskId=resumeScope.taskId;
    const prior=resumeScope.openingPayload;
    const priorPolicy=prior.returnPolicy;
    if(priorPolicy!==null&&priorPolicy!==undefined){
      const frozen=declareReturnPolicy(priorPolicy);
      if(!frozen.ok||options.returnPolicy&&JSON.stringify(options.returnPolicy)!==JSON.stringify(frozen.policy))throw new Error('SFI_RETURN_POLICY_IMMUTABLE');
      options={...options,returnPolicy:frozen.policy};
    }else if(options.returnPolicy)throw new Error('SFI_HISTORICAL_RETURN_POLICY_CANNOT_BE_BACKDATED');
    const projectId=text(prior.projectId),projectTenantId=text(prior.projectTenantId),attractorRefId=text(prior.attractorRefId);
    if(projectId&&projectTenantId&&attractorRefId){
      if(options.workProject&&(options.workProject.projectId!==projectId||options.workProject.projectTenantId!==projectTenantId))throw new Error('SFI_CYCLE_PROJECT_BINDING_MISMATCH');
      options={...options,workProject:{projectId,projectTenantId,attractorRefId}};
    }else if(options.workProject)throw new Error('SFI_HISTORICAL_PROJECT_BINDING_CANNOT_BE_BACKDATED');

  }
  const resolvedMethodPlan = methodPlan(input);
  const worldContextRequested = resolvedMethodPlan.worldContext === 'RELEVANT';
  const worldSnapshot = worldContextRequested ? await getLatestWorldSpectSnapshot() : null;
  const useWorldContext = Boolean(worldSnapshot);
  const inputContext = record(input.context);
  const acquiredWebEvidence = record(inputContext.acquiredWebEvidence);
  const webEvidenceEventId = text(acquiredWebEvidence.eventId);
  const hydrationContext = record(inputContext.observationHydration);
  const hydrationEventId = text(hydrationContext.eventId);
  const hydrationBasis = text(hydrationContext.basis);
  const canonicalExtraction = hydrationContext.hydrated === true
    && Boolean(hydrationEventId)
    && ['SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED', 'SFI_DATASET_PROFILE_ADMITTED'].includes(hydrationBasis ?? '');
  const directMaterialContent = boundedMaterialContent(signal.content);
  const context = createKernelContext(cycleId, logbookId, 'SFI_TASK_REQUESTED');
  context.taskId = taskId;

  context.evidence.push({
    id: signal.objectHash,
    source: 'UniversalSignalGateway',
    confidence: 1,
    payload: {
      epistemicClass: 'declared',
      signalIdentity: {
        contract: signal.contract,
        kind: signal.kind,
        name: signal.name,
        mimeType: signal.mimeType,
        sourceUrl: signal.sourceUrl,
        assetRef: signal.assetRef,
        objectHash: signal.objectHash,
        objectHashBasis: signal.objectHashBasis,
        objectKey: signal.objectKey,
      },
      materialContent: directMaterialContent,
      materialContentBoundary: directMaterialContent
        ? 'CONTENT_OBSERVED_AS_SUPPLIED_MATERIAL; CLAIMS_INSIDE_CONTENT_ARE_NOT_AUTO_VERIFIED'
        : null,
      actorId,
      tenantId,
      question: text(input.question),
      objective: text(input.objective),
      declaredFunction: text(input.declaredFunction),
      context: inputContext,
    },
  });

  const extracted = record(signal.extracted);
  const measurements = record(extracted.measurements);
  const materialMeasurements = Object.keys(measurements).length ? measurements : {
    schema: extracted.schema ?? extracted.fields ?? extracted.columns ?? extracted.headers ?? null,
    rowCount: extracted.rowCount ?? extracted.recordCount ?? extracted.totalRows ?? null,
    analyzableRowCount: extracted.analyzableRowCount ?? null,
    malformedRows: extracted.malformedRows ?? null,
    sheetCount: extracted.sheetCount ?? null,
  };
  if (Object.values(materialMeasurements).some((value) => value !== null && value !== undefined)) {
    context.evidence.push({
      id: hydrationEventId ?? `${signal.objectHash}:measurements`,
      source: canonicalExtraction ? 'UniversalStructuredMeasurements' : 'UniversalDeclaredExtractionMeasurements',
      confidence: canonicalExtraction ? 1 : 0.6,
      payload: {
        epistemicClass: canonicalExtraction ? 'derived' : 'declared',
        measurements: materialMeasurements,
        hydrationEventId,
        extractionProvenance: canonicalExtraction ? hydrationBasis : 'CALLER_SUPPLIED_UNVERIFIED',
      },
    });
  }

  const partition = record(extracted.epistemicPartition);
  for (const item of records(partition.observed).slice(0, 24)) {
    context.evidence.push({
      id: randomUUID(),
      source: canonicalExtraction ? 'UniversalStructuredObservation' : 'UniversalDeclaredExtraction',
      confidence: canonicalExtraction ? clamp01(item.confidence, 1) : 0.6,
      payload: {
        ...item,
        epistemicClass: canonicalExtraction ? 'observed' : 'declared',
        hydrationEventId,
        extractionProvenance: canonicalExtraction ? hydrationBasis : 'CALLER_SUPPLIED_UNVERIFIED',
      },
    });
  }
  for (const item of records(partition.derived).slice(0, 24)) {
    context.evidence.push({
      id: randomUUID(),
      source: canonicalExtraction ? 'UniversalStructuredDerived' : 'UniversalDeclaredExtraction',
      confidence: canonicalExtraction ? clamp01(item.confidence, 0.9) : 0.6,
      payload: {
        ...item,
        epistemicClass: canonicalExtraction ? 'derived' : 'declared',
        hydrationEventId,
        extractionProvenance: canonicalExtraction ? hydrationBasis : 'CALLER_SUPPLIED_UNVERIFIED',
      },
    });
  }

  const knownHypotheses = new Set<string>();
  const pushHypothesis = (value: unknown) => {
    const item = record(value);
    const valueStatement = statement(value);
    if (!valueStatement) return;
    const key = valueStatement.toLowerCase();
    if (knownHypotheses.has(key)) return;
    knownHypotheses.add(key);
    const assessed = typeof item.confidence === 'number' && Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1;
    context.hypotheses.push({ id: text(item.id) ?? randomUUID(), statement: valueStatement, confidence: assessed ? item.confidence as number : 0, confidenceAssessment: assessed ? 'SUPPLIED_ESTIMATE' : 'UNASSESSED' });
  };
  for (const hypothesis of Array.isArray(input.hypotheses) ? input.hypotheses : []) pushHypothesis(hypothesis);
  for (const hypothesis of records(extracted.hypotheses).slice(0, 12)) pushHypothesis(hypothesis);
  for (const rival of records(extracted.rivals).slice(0, 12)) pushHypothesis(rival);
  for (const inferred of records(partition.inferred).slice(0, 12)) pushHypothesis(inferred);

  const resolvedAgentPlan = agentPlan(input);
  context.metadata = {
    actorId, tenantId, ...(options.workProject??{}), returnPolicy:options.returnPolicy??null, question: text(input.question), objective: text(input.objective), declaredFunction: text(input.declaredFunction), systemType: text(input.systemType),
    signal: canonicalExtraction ? signal : { ...signal, extracted: {} },
    universalSignalContract: SFI_UNIVERSAL_SIGNAL_CONTRACT, universalCycleContract: SFI_UNIVERSAL_CYCLE_CONTRACT, methods: resolvedMethodPlan, declaredTarget: input.declaredTarget ?? null,
    declaredExclusions: Array.isArray(input.declaredExclusions) ? input.declaredExclusions : [], invariants: Array.isArray(input.invariants) ? input.invariants : [], constraints: Array.isArray(input.constraints) ? input.constraints : [],
    caseContext: inputContext,
    caseClass: text(inputContext.caseClass),
    materialMeasurements: canonicalExtraction ? materialMeasurements : {},
    materialEpistemicPartition: canonicalExtraction ? partition : {},
    declaredExtraction: canonicalExtraction ? null : extracted,
    materialUnresolved: canonicalExtraction ? (extracted.unresolved ?? partition.unresolved ?? partition.missing ?? null) : null,
    webEvidenceEventId,
    hydrationEventId,
    resumedCycle: resumed,
    resumeReason: text(options.resumeReason),
    worldSpect: worldSnapshot ? snapshotRowToApiData(worldSnapshot) : null, worldContextRequested, worldContextUsed: useWorldContext, requestedAgents: resolvedAgentPlan.requested, llmAugmentation: input.llmAugmentation === true,
    epistemicBoundary: 'Observed/declaration/derived/inferred/simulated states remain distinct. Direct signal content remains available as bounded supplied material. Extracted measurements become derived/observed only with canonical hydration provenance; caller-supplied extraction remains declared. Structured inferences remain hypotheses rather than evidence. Rival hypotheses are not collapsed by narrative coherence.',
  };

  const lifecycleLineage = [signal.objectHash, hydrationEventId, webEvidenceEventId, text(options.resumeLineageEventId),resumeScope?.bridgeId,resumeScope?.revision].filter((value): value is string => Boolean(value));
  const lifecycleEvent = await appendEpistemicEvent({
    eventName: resumed ? 'SFI_UNIVERSAL_CYCLE_RESUMED' : 'SFI_UNIVERSAL_CYCLE_OPENED', epistemicClass: 'derived', confidence: 1,
    payload: { cycleId, taskId, resumed, resumeReason: text(options.resumeReason), objectKey: signal.objectKey, objectHash: signal.objectHash, referenceHash: signal.referenceHash, objectHashBasis: signal.objectHashBasis, actorId, tenantId, ...(options.workProject??{}), returnPolicy:options.returnPolicy??null, continuityOwnerId:ownerId, continuityOwnerBindingEventId:resumeScope?.bridgeId??null, priorFinalizedRunEventId:resumeScope?.revision??null, question: text(input.question), objective: text(input.objective), methodPlan: resolvedMethodPlan, agentPlan: resolvedAgentPlan, hydrationEventId, webEvidenceEventId, worldSnapshotId: worldSnapshot?.id ?? null, worldContextRequested, worldContextUsed: useWorldContext },
    occurredAt: new Date().toISOString(), source: { sourceId: 'universal_signal_gateway', sourceType: resumed ? 'cognitive_runtime_resume' : 'cognitive_runtime' }, logbookId, lineage: lifecycleLineage,
  });

  if (!lifecycleEvent.ok || !lifecycleEvent.data?.event_id) {
    throw new Error('SFI_UNIVERSAL_CYCLE_LIFECYCLE_WRITE_FAILED');
  }
  const scoped=ownerId?establishTenantAgentScope(context,{tenantId,ownerId}):context;
  const result = await executeCognitiveCycle(bindAgentRunRevision(scoped,resumeScope?.revision??null));
  const completedEvent = await appendUniversalCognitiveRun({
    result,
    resumed,
    source: 'sfi_cognitive_runtime',
    signalIdentity: { objectKey: signal.objectKey, objectHash: signal.objectHash, referenceHash: signal.referenceHash, objectHashBasis: signal.objectHashBasis },
    lineage: [signal.objectHash, hydrationEventId, webEvidenceEventId, String(lifecycleEvent.data.event_id)].filter((value): value is string => Boolean(value)),
  });

  return { signal, cycleId, taskId, logbookId, resumed, methodPlan: resolvedMethodPlan, agentPlan: resolvedAgentPlan, worldSnapshot: worldSnapshot ? snapshotRowToApiData(worldSnapshot) : null, result, opened: lifecycleEvent, lifecycleEvent, completedEvent };
}

// The canonical lifecycle writer checks persisted identity before emitting RETURN or closure.
export async function readWritableCycle(cycleId: string, tenantId: string, objectKey?: string) {
  const history = await readUniversalCycleHistory(cycleId);
  if (!history.ok) return { ok: false as const, error: history.error ?? 'CYCLE_HISTORY_UNAVAILABLE' };
  const opening = record(history.opened);
  const identity = record(opening.payload);
  const openingId = text(opening.event_id);
  const knownObject = text(identity.objectKey);
  if (!openingId || text(identity.cycleId) !== cycleId) return { ok: false as const, error: 'CYCLE_OPENING_NOT_OBSERVED' };
  if (text(identity.tenantId) !== tenantId) return { ok: false as const, error: 'CYCLE_TENANT_NOT_AUTHORIZED' };
  if (objectKey && knownObject !== objectKey) return { ok: false as const, error: 'CYCLE_OBJECT_IDENTITY_MISMATCH' };
  if (history.closures?.length) return { ok: false as const, error: 'CYCLE_ALREADY_CLOSED' };
  return { ok: true as const, history, openingId, knownObject };
}

export async function recordUniversalReturn(input: { cycleId: string; objectKey?: string; outcome: unknown; evidenceRefs?: string[]; classification?: string; notes?: string }, actorId: string, tenantId: string) {
  const admission = await readWritableCycle(input.cycleId, tenantId, input.objectKey);
  if (!admission.ok) return admission;
  const project=record(record(admission.history.opened).payload);
  const evidenceRefs = Array.isArray(input.evidenceRefs) ? input.evidenceRefs.filter((item) => typeof item === 'string' && item.trim().length > 0) : [];
  return appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_RETURN_RECORDED', epistemicClass: 'observed', confidence: 1,
    payload: { cycleId: input.cycleId, objectKey: admission.knownObject, actorId, tenantId, projectId:project.projectId??null,projectTenantId:project.projectTenantId??null,attractorRefId:project.attractorRefId??null, outcome: input.outcome, classification: text(input.classification), notes: text(input.notes), evidenceRefs, returnTraceability: evidenceRefs.length ? 'EVIDENCE_LINKED' : 'ACTOR_OBSERVED_UNLINKED', instruction: 'Return must be contrasted against preregistered prediction, rival hypotheses, invariants, secondary effects and stop conditions before sedimentation.' },
    occurredAt: new Date().toISOString(), source: { sourceId: actorId, sourceType: 'external_return' }, logbookId: `universal-cycle:${input.cycleId}`, lineage: [...new Set([admission.openingId, ...evidenceRefs])],
  });
}

export async function closeUniversalCycle(input: { cycleId: string; objectKey?: string; reason: string; evidenceRefs?: string[]; closureReceiptId: string }, actorId: string, tenantId: string) {
  const admission = await readWritableCycle(input.cycleId, tenantId, input.objectKey);
  if (!admission.ok) return admission;
  const { history, openingId, knownObject } = admission;
  const project=record(record(history.opened).payload);
  const receiptIndex = history.events.findIndex(event => event.event_id === input.closureReceiptId);
  const receipt = history.events[receiptIndex];
  const receiptPayload = record(receipt?.payload);
  if (!receipt || text(receiptPayload.cycleId) !== input.cycleId || text(receiptPayload.tenantId) !== tenantId) {
    return { ok: false as const, error: 'CLOSURE_RECEIPT_NOT_OBSERVED' };
  }
  const closureClass = text(record(receiptPayload.closure).closureClass);
  const frozen=record(project.returnPolicy);
  if(frozen.contract==='SFI-RETURN-REQUIREMENT-1.0'&&closureClass!==frozen.closureClass)return {ok:false as const,error:'RETURN_POLICY_CLASS_MISMATCH'};
  if (!closureClass || !['DESCRIPTIVE_DELIMITED', 'EMPIRICAL_CONTRAST', 'LONGITUDINAL', 'INTERVENTION'].includes(closureClass)) {
    return { ok: false as const, error: 'CLOSURE_RECEIPT_CLASS_MISSING' };
  }
  if (receipt.event_name === 'SFI_UNIVERSAL_CLOSURE_RECOMMENDED') {
    if (getCurrentUniversalClosureRecommendation(history.events)?.event_id !== input.closureReceiptId) {
      return { ok: false as const, error: 'CLOSURE_RECOMMENDATION_STALE_OR_UNVERIFIED' };
    }
  } else if (receipt.event_name === 'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED') {
    const checkpoint = text(receiptPayload.assessedThroughEventId);
    if (!checkpoint || history.events[receiptIndex - 1]?.event_id !== checkpoint || !strings(receipt.lineage).includes(checkpoint)) {
      return { ok: false as const, error: 'CLOSURE_ENVELOPE_CHECKPOINT_MISMATCH' };
    }
    const supersedingNames = new Set(['SFI_UNIVERSAL_RETURN_RECORDED', 'SFI_UNIVERSAL_RETURN_CONTRASTED', 'SFI_UNIVERSAL_REPORT_DENIED_BY_USER', 'SFI_UNIVERSAL_CYCLE_RESUMED', 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED', 'SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED', 'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED']);
    if (history.events.slice(receiptIndex + 1).some(event => supersedingNames.has(String(event.event_name)))) {
      return { ok: false as const, error: 'CLOSURE_ENVELOPE_SUPERSEDED' };
    }
    const closure=record(receiptPayload.closure);
    if(closure.disposition==='RETROSPECTIVE_REPORTED'||closure.disposition==='INCONCLUSIVE'){
      // Reassess against the canonical prefix and persisted report, rather than
      // trusting a caller-supplied receipt or an altered observation policy.
      const prefix={...history,events:history.events.slice(0,receiptIndex)};
      const verifiedEvidenceRecords=await readUniversalDispositionEvidence(prefix,closure);
      const disposition=assessUniversalClosure({history:prefix,requested:closure,verifiedEvidenceRecords});
      if(!disposition.ready||!strings(receipt.lineage).includes(String(closure.reportRef)))return {ok:false as const,error:'CLOSURE_DISPOSITION_NOT_VERIFIED'};
    } else if (closureClass !== 'DESCRIPTIVE_DELIMITED' && !hasVerifiedLatestUniversalReturnCalibration(history.events)) {
      return { ok: false as const, error: 'CLOSURE_RETURN_NOT_CALIBRATED' };
    }
  } else {
    return { ok: false as const, error: 'CLOSURE_RECEIPT_WRONG_EVENT_TYPE' };
  }
  const evidenceRefs = strings(input.evidenceRefs);
  return appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_CYCLE_CLOSED', epistemicClass: 'derived', confidence: 1,
    payload: { cycleId: input.cycleId, objectKey: knownObject, actorId, tenantId, projectId:project.projectId??null,projectTenantId:project.projectTenantId??null,attractorRefId:project.attractorRefId??null, reason: input.reason, closureReceiptId: input.closureReceiptId, openingEventId: openingId, closureClass, disposition:record(receiptPayload.closure).disposition??null, returnPolicy:project.returnPolicy??null, evidenceRefs, closureBoundary: 'Closure means the methodological question has sufficient disposition; it does not mean the observed system is permanently resolved or canon promoted.' },
    occurredAt: new Date().toISOString(), source: { sourceId: actorId, sourceType: 'external_cycle_closure' }, logbookId: `universal-cycle:${input.cycleId}`, lineage: [...new Set([openingId, input.closureReceiptId, ...evidenceRefs])],
  });
}

export function describeUniversalSignalContract(input: UniversalCycleInput) {
  return { signal: normalizeUniversalSignal(input.signal), clarifyingQuestions: buildClarifyingQuestions(input), methodPlan: methodPlan(input), agentPlan: agentPlan(input) };
}
