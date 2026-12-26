import 'server-only';

import { getVerifiedLatestUniversalReturnContrast, isVerifiedUniversalContrastPayload } from '@/core/cycle/universalCalibrationState';
import { returnAdaptiveEventId } from '@/core/cycle/universalReturnContrastIdempotency';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readUniversalCycleHistory } from '@/core/cycle/universalSignalCycle';

export const SFI_UNIVERSAL_LEARNING_QUARANTINE_CONTRACT = 'SFI-UNIVERSAL-LEARNING-QUARANTINE-1.1' as const;

export type UniversalLearningClass =
  | 'TEST_SYNTHETIC'
  | 'FAILED_EXPERIMENT'
  | 'OPERATIONAL_EVIDENCE'
  | 'CALIBRATED_RETURN';

export type UniversalLearningPromotionState =
  | 'QUARANTINED'
  | 'REVIEW_REQUIRED'
  | 'ELIGIBLE_FOR_ROOT_PROMOTION'
  | 'PROMOTED'
  | 'REJECTED';

type Row = Record<string, unknown>;

type UniversalCycleHistory = {
  ok?: boolean;
  cycleId?: string;
  events?: unknown[];
  cognitiveRuns?: unknown[];
  aiSyntheses?: unknown[];
  returns?: unknown[];
  returnContrasts?: unknown[];
  closures?: unknown[];
};

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : [];
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
    : [];
}

function latest(values: unknown[] | undefined) {
  return Array.isArray(values) && values.length ? values[values.length - 1] : null;
}

function payload(value: unknown) {
  return row(row(value).payload);
}

function explicitClass(value: unknown): UniversalLearningClass | null {
  const candidate = text(value)?.toUpperCase();
  return candidate === 'TEST_SYNTHETIC'
    || candidate === 'FAILED_EXPERIMENT'
    || candidate === 'OPERATIONAL_EVIDENCE'
    || candidate === 'CALIBRATED_RETURN'
    ? candidate
    : null;
}

function learningState(classification: UniversalLearningClass): UniversalLearningPromotionState {
  if (classification === 'CALIBRATED_RETURN') return 'ELIGIBLE_FOR_ROOT_PROMOTION';
  if (classification === 'OPERATIONAL_EVIDENCE') return 'REVIEW_REQUIRED';
  return 'QUARANTINED';
}

function lastAiLearning(history: UniversalCycleHistory) {
  const event = latest(history.aiSyntheses);
  if (!event) return {};
  const eventPayload = payload(event);
  const synthesis = row(eventPayload.synthesis);
  return {
    eventId: text(row(event).event_id),
    primaryHypothesis: synthesis.primaryHypothesis ?? null,
    rivalHypotheses: Array.isArray(synthesis.rivalHypotheses) ? synthesis.rivalHypotheses : [],
    predictions: Array.isArray(synthesis.predictions) ? synthesis.predictions : [],
    expectedSignals: Array.isArray(synthesis.expectedSignals) ? synthesis.expectedSignals : [],
    contradictionSignals: Array.isArray(synthesis.contradictionSignals) ? synthesis.contradictionSignals : [],
    missingEvidence: Array.isArray(synthesis.missingEvidence) ? synthesis.missingEvidence : [],
    observationWindow: synthesis.observationWindow ?? null,
    confidence: typeof synthesis.confidence === 'number' ? synthesis.confidence : null,
  };
}

function lastClosureEnvelope(history: UniversalCycleHistory) {
  const event = [...(history.events ?? [])].reverse().find((item) => row(item).event_name === 'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED');
  return event ? row(payload(event).closure) : {};
}

function calibratedReturnEligibility(history: UniversalCycleHistory) {
  const contrastEvent = getVerifiedLatestUniversalReturnContrast((history.events ?? []).map(row));
  if (!contrastEvent) return { eligible: false, reason: 'LATEST_RETURN_NOT_VERIFIABLY_CALIBRATED' };

  return { eligible: true, reason: 'EVIDENCE_COMPLETE_CALIBRATED_RETURN' };
}

function hasCalibratedReturn(history: UniversalCycleHistory) {
  return calibratedReturnEligibility(history).eligible;
}

function inferLearningClass(history: UniversalCycleHistory, requested: Row): UniversalLearningClass {
  const explicit = explicitClass(requested.classification);
  if (explicit === 'TEST_SYNTHETIC' || explicit === 'FAILED_EXPERIMENT' || explicit === 'OPERATIONAL_EVIDENCE') return explicit;
  if (explicit === 'CALIBRATED_RETURN') return hasCalibratedReturn(history) ? 'CALIBRATED_RETURN' : 'OPERATIONAL_EVIDENCE';
  if (requested.synthetic === true || requested.test === true || requested.fixture === true) return 'TEST_SYNTHETIC';
  if (requested.failedExperiment === true) return 'FAILED_EXPERIMENT';
  if (hasCalibratedReturn(history)) return 'CALIBRATED_RETURN';
  return 'OPERATIONAL_EVIDENCE';
}

export function buildUniversalLearningCandidate(input: {
  history: UniversalCycleHistory;
  requested?: unknown;
  closureEventId?: string | null;
}) {
  const requested = row(input.requested);
  const eligibility = calibratedReturnEligibility(input.history);
  const classification = inferLearningClass(input.history, requested);
  const promotionState = learningState(classification);
  const aiLearning = lastAiLearning(input.history);
  const closure = lastClosureEnvelope(input.history);
  const latestReturn = latest(input.history.returns);
  const verifiedContrast = getVerifiedLatestUniversalReturnContrast((input.history.events ?? []).map(row));
  const latestContrast = verifiedContrast ?? latest(input.history.returnContrasts);
  const latestRun = latest(input.history.cognitiveRuns);
  const latestContrastPayload = payload(latestContrast);
  const latestReturnPayload = payload(latestReturn);
  const cycleId = text(input.history.cycleId) ?? text(payload(latestRun).cycleId);

  // Calibration-bearing fields always come from the persisted canonical RETURN
  // and contrast events. Closure prose is retained separately and cannot replace
  // the record that promotion revalidates.
  const candidate = {
    contract: SFI_UNIVERSAL_LEARNING_QUARANTINE_CONTRACT,
    cycleId,
    classification,
    promotionState,
    eligibleForRootPromotion: promotionState === 'ELIGIBLE_FOR_ROOT_PROMOTION' && eligibility.eligible,
    eligibilityBasis: eligibility.reason,
    learning: {
      primaryHypothesis: verifiedContrast ? latestContrastPayload.primaryHypothesis ?? null : closure.primaryHypothesis ?? aiLearning.primaryHypothesis ?? null,
      rivalHypotheses: verifiedContrast ? latestContrastPayload.rivalHypotheses ?? [] : Array.isArray(closure.rivalHypotheses) ? closure.rivalHypotheses : aiLearning.rivalHypotheses ?? [],
      prediction: verifiedContrast ? (Array.isArray(latestContrastPayload.predictions) ? latestContrastPayload.predictions[0] ?? null : null) : closure.prediction ?? (Array.isArray(aiLearning.predictions) ? aiLearning.predictions[0] ?? null : null),
      predictions: verifiedContrast ? latestContrastPayload.predictions ?? [] : aiLearning.predictions ?? [],
      expectedSignals: latestContrast ? latestContrastPayload.expectedSignals ?? [] : Array.isArray(closure.expectedSignals) ? closure.expectedSignals : aiLearning.expectedSignals ?? [],
      contradictionSignals: latestContrast ? latestContrastPayload.contradictionSignals ?? [] : Array.isArray(closure.contradictionSignals) ? closure.contradictionSignals : aiLearning.contradictionSignals ?? [],
      observedReturn: latestReturn ? latestReturnPayload.outcome ?? null : closure.observedReturn ?? null,
      contrast: latestContrast ? latestContrastPayload : null,
      contrastNarrative: closure.contrast ?? null,
      updatedConfidence: latestContrast ? latestContrastPayload.updatedConfidence ?? null : null,
      outcome: latestReturn ? latestReturnPayload.outcome ?? null : closure.outcome ?? null,
      recurrenceAssessment: closure.recurrenceAssessment ?? null,
      limitations: Array.isArray(closure.limitations) ? closure.limitations : [],
      missingEvidence: Array.isArray(closure.missingEvidence) ? closure.missingEvidence : aiLearning.missingEvidence ?? [],
      conclusion: closure.conclusion ?? null,
      learningCandidate: closure.learningCandidate ?? requested.learningCandidate ?? null,
    },
    lineage: {
      runEventId: text(row(latestRun).event_id),
      aiSynthesisEventId: aiLearning.eventId ?? null,
      returnEventId: text(row(latestReturn).event_id),
      contrastEventId: text(row(latestContrast).event_id),
      closureEventId: input.closureEventId ?? null,
    },
    quarantineReason: classification === 'TEST_SYNTHETIC'
      ? 'Synthetic/test material is retained only for QA/audit and never enters institutional learning.'
      : classification === 'FAILED_EXPERIMENT'
        ? 'Failed experiment remains an audit/diagnostic trace and does not become doctrine.'
        : classification === 'OPERATIONAL_EVIDENCE'
          ? `Operational observation may inform review but is not promotion-eligible: ${eligibility.reason}.`
          : 'Evidence-complete calibrated return is eligible for ROOT review; eligibility is not promotion and does not establish truth.',
    epistemicBoundary: 'Cycle closure creates a quarantined learning candidate only. CALIBRATED_RETURN requires prediction, discriminating signals, a verified evidence-linked RETURN, completed contrast and updated confidence. Closure narrative cannot replace canonical contrast. Candidate status does not make a hypothesis evidence, memory, canonical truth, or Cognitive Spine input.',
  };

  return candidate;
}

export async function recordUniversalLearningCandidate(input: {
  history: UniversalCycleHistory;
  requested?: unknown;
  actorId: string;
  tenantId: string;
  closureEventId?: string | null;
}) {
  const candidate = buildUniversalLearningCandidate({
    history: input.history,
    requested: input.requested,
    closureEventId: input.closureEventId,
  });
  if (!candidate.cycleId) return { ok: false as const, error: 'LEARNING_CANDIDATE_CYCLE_ID_MISSING', candidate };
  const lineage = Object.values(candidate.lineage).filter((value): value is string => typeof value === 'string' && value.length > 0);
  const contrast=row(candidate.learning.contrast);
  const adaptive=contrast.contrastMode==='DETERMINISTIC_INTERVAL'&&contrast.classificationSource==='DETERMINISTIC_INTERVAL'&&candidate.lineage.contrastEventId;
  const eventId=adaptive?returnAdaptiveEventId('learning-candidate',input.tenantId,candidate.cycleId,adaptive):undefined;
  const event = await appendEpistemicEvent({
    ...(eventId?{eventId}:{}),
    eventName: 'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED',
    epistemicClass: 'derived',
    confidence: adaptive?0:candidate.classification === 'CALIBRATED_RETURN' ? 0.9 : 0.65,
    ...(adaptive?{uncertainty:'Deterministic interval candidate; numeric ledger confidence projected to zero because probability is unassessed.'}:{}),
    payload: {
      actorId: input.actorId,
      tenantId: input.tenantId,
      ...candidate,
      ...(adaptive?{confidenceAssessment:'UNASSESSED',confidenceBoundary:'NUMERIC_LEDGER_PROJECTION_ZERO_NOT_PROBABILITY',assessmentScope:'DETERMINISTIC_INTERVAL_COMPARISON_ONLY',metrologicalIndependenceVerified:false}:{}),
    },
    occurredAt: new Date().toISOString(),
    source: { sourceId: 'universal_learning_quarantine', sourceType: 'learning_candidate' },
    logbookId: `universal-cycle:${candidate.cycleId}`,
    lineage,
  });
  if(!event.ok&&eventId){
    const prior=await readUniversalCycleHistory(candidate.cycleId);
    const existing=prior.ok?prior.events.find(e=>e.event_id===eventId&&e.event_name==='SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED'&&row(e.payload).tenantId===input.tenantId):null;
    if(existing)return {ok:true as const,eventId,event:existing,candidate};
  }
  return event.ok
    ? { ok: true as const, eventId: String(event.data.event_id ?? ''), event: event.data, candidate }
    : { ok: false as const, error: event.error, candidate };
}

export async function readUniversalLearningQuarantine(limit = 120) {
  const db = createServiceSupabaseClient();
  const result = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,payload,lineage,occurred_at,hash_self')
    .in('event_name', [
      'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED',
      'SFI_UNIVERSAL_LEARNING_PROMOTED',
      'SFI_UNIVERSAL_LEARNING_REJECTED',
    ])
    .order('sequence', { ascending: false })
    .limit(Math.max(20, Math.min(400, limit)));
  if (result.error) return { ok: false as const, candidates: [], promotions: [], rejections: [], warnings: [result.error.message] };

  const events = rows(result.data);
  const promotions = events.filter((event) => event.event_name === 'SFI_UNIVERSAL_LEARNING_PROMOTED');
  const rejections = events.filter((event) => event.event_name === 'SFI_UNIVERSAL_LEARNING_REJECTED');
  const terminalCandidateIds = new Set([
    ...promotions.map((event) => text(payload(event).candidateEventId)).filter((value): value is string => Boolean(value)),
    ...rejections.map((event) => text(payload(event).candidateEventId)).filter((value): value is string => Boolean(value)),
  ]);
  const candidates = events.filter((event) => event.event_name === 'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED' && !terminalCandidateIds.has(text(event.event_id) ?? ''));

  return {
    ok: true as const,
    candidates,
    promotions,
    rejections,
    warnings: [] as string[],
    summary: {
      quarantined: candidates.length,
      eligible: candidates.filter((event) => payload(event).eligibleForRootPromotion === true).length,
      promoted: promotions.length,
      rejected: rejections.length,
    },
  };
}

export async function readUniversalLearningCycleState(cycleId: string) {
  const db = createServiceSupabaseClient();
  const result = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,payload,lineage,occurred_at,hash_self')
    .in('event_name', [
      'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED',
      'SFI_UNIVERSAL_LEARNING_PROMOTED',
      'SFI_UNIVERSAL_LEARNING_REJECTED',
    ])
    .eq('payload->>cycleId', cycleId)
    .order('sequence', { ascending: false })
    .limit(20);
  if (result.error) return { ok: false as const, events: [] as Row[], warning: result.error.message };
  return { ok: true as const, events: rows(result.data), warning: null };
}

export async function readUniversalLearningTerminalState(candidateEventId: string) {
  const db = createServiceSupabaseClient();
  const result = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,payload,lineage,occurred_at,hash_self')
    .in('event_name', ['SFI_UNIVERSAL_LEARNING_PROMOTED', 'SFI_UNIVERSAL_LEARNING_REJECTED'])
    .eq('payload->>candidateEventId', candidateEventId)
    .order('sequence', { ascending: false })
    .limit(2);
  if (result.error) return { ok: false as const, terminal: null, warning: result.error.message };
  const terminal = rows(result.data)[0] ?? null;
  return {
    ok: true as const,
    terminal,
    state: terminal?.event_name === 'SFI_UNIVERSAL_LEARNING_PROMOTED'
      ? 'PROMOTED' as const
      : terminal?.event_name === 'SFI_UNIVERSAL_LEARNING_REJECTED'
        ? 'REJECTED' as const
        : null,
    warning: null,
  };
}

async function readCandidateEvent(candidateEventId: string) {
  const db = createServiceSupabaseClient();
  const result = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,payload,lineage,occurred_at,hash_self')
    .eq('event_id', candidateEventId)
    .eq('event_name', 'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED')
    .maybeSingle();
  if (result.error) return { ok: false as const, error: result.error.message, event: null };
  if (!result.data) return { ok: false as const, error: 'LEARNING_CANDIDATE_NOT_FOUND', event: null };
  return { ok: true as const, event: row(result.data) };
}

function persistedCandidateEvidenceEligible(candidatePayload: Row) {
  if (text(candidatePayload.contract) !== SFI_UNIVERSAL_LEARNING_QUARANTINE_CONTRACT) return false;
  const learning = row(candidatePayload.learning);
  const contrast = row(learning.contrast);
  return candidatePayload.eligibleForRootPromotion === true
    && text(candidatePayload.classification) === 'CALIBRATED_RETURN'
    && text(candidatePayload.eligibilityBasis) === 'EVIDENCE_COMPLETE_CALIBRATED_RETURN'
    && isVerifiedUniversalContrastPayload(contrast);
}

export async function promoteUniversalLearningCandidate(input: {
  candidateEventId: string;
  actorId: string;
  reviewNote?: string | null;
}) {
  const terminal = await readUniversalLearningTerminalState(input.candidateEventId);
  if (!terminal.ok) return { ok: false as const, error: 'LEARNING_TERMINAL_STATE_UNAVAILABLE', details: terminal.warning };
  if (terminal.terminal) {
    if (terminal.state === 'PROMOTED') {
      return { ok: true as const, idempotent: true as const, eventId: String(terminal.terminal.event_id ?? ''), event: terminal.terminal };
    }
    return { ok: false as const, error: 'LEARNING_CANDIDATE_ALREADY_TERMINAL', terminalState: terminal.state, terminalEventId: String(terminal.terminal.event_id ?? '') };
  }

  const candidateRead = await readCandidateEvent(input.candidateEventId);
  if (!candidateRead.ok || !candidateRead.event) return candidateRead;
  const candidatePayload = payload(candidateRead.event);
  if (!persistedCandidateEvidenceEligible(candidatePayload)) {
    return {
      ok: false as const,
      error: 'LEARNING_CANDIDATE_NOT_ELIGIBLE_FOR_PROMOTION',
      classification: candidatePayload.classification ?? null,
      promotionState: candidatePayload.promotionState ?? null,
      eligibilityBasis: candidatePayload.eligibilityBasis ?? null,
    };
  }
  const cycleId = text(candidatePayload.cycleId);
  const history = cycleId ? await readUniversalCycleHistory(cycleId) : null;
  const currentContrast = history?.ok ? getVerifiedLatestUniversalReturnContrast(history.events) : null;
  const candidateLineage = row(candidatePayload.lineage);
  if (!history?.ok || !history.closures?.some(event => event.event_id === candidateLineage.closureEventId)
      || !currentContrast || currentContrast.event_id !== candidateLineage.contrastEventId) {
    return { ok: false as const, error: 'LEARNING_CANDIDATE_CANONICAL_LINEAGE_NOT_VERIFIED' };
  }
  const lineage = Array.isArray(candidateRead.event.lineage)
    ? candidateRead.event.lineage.filter((item): item is string => typeof item === 'string')
    : [];
  const deterministic=candidatePayload.assessmentScope==='DETERMINISTIC_INTERVAL_COMPARISON_ONLY'&&candidatePayload.confidenceAssessment==='UNASSESSED';
  const event = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_LEARNING_PROMOTED',
    epistemicClass: 'derived',
    confidence: deterministic?0:0.92,
    ...(deterministic?{uncertainty:'ROOT authorized use of a deterministic interval comparison; probability and metrological independence remain unassessed.'}:{}),
    payload: {
      contract: SFI_UNIVERSAL_LEARNING_QUARANTINE_CONTRACT,
      candidateEventId: input.candidateEventId,
      cycleId: candidatePayload.cycleId ?? null,
      classification: candidatePayload.classification,
      promotionState: 'PROMOTED',
      assessmentClass: 'VERIFIED_CONTRAST',
      ...(deterministic?{confidenceAssessment:'UNASSESSED',confidenceBoundary:'NUMERIC_LEDGER_PROJECTION_ZERO_NOT_PROBABILITY',assessmentScope:'DETERMINISTIC_INTERVAL_COMPARISON_ONLY',metrologicalIndependenceVerified:false}:{}),
      learning: candidatePayload.learning ?? null,
      candidateLineage: candidatePayload.lineage ?? null,
      promotedBy: input.actorId,
      promotedAt: new Date().toISOString(),
      reviewNote: input.reviewNote ?? null,
      epistemicBoundary: 'ROOT authorizes institutional use of an evidence-complete calibrated learning record. The persisted event remains DERIVED; VERIFIED_CONTRAST is an explicit assessment/projection class and does not erase uncertainty, provenance, rival hypotheses, or residual error.',
    },
    occurredAt: new Date().toISOString(),
    source: { sourceId: input.actorId, sourceType: 'root_learning_promotion' },
    logbookId: `universal-cycle:${text(candidatePayload.cycleId) ?? 'unknown'}`,
    lineage: [input.candidateEventId, ...lineage],
  });
  return event.ok
    ? { ok: true as const, idempotent: false as const, eventId: String(event.data.event_id ?? ''), event: event.data }
    : { ok: false as const, error: event.error };
}

export async function rejectUniversalLearningCandidate(input: {
  candidateEventId: string;
  actorId: string;
  reason: string;
}) {
  const terminal = await readUniversalLearningTerminalState(input.candidateEventId);
  if (!terminal.ok) return { ok: false as const, error: 'LEARNING_TERMINAL_STATE_UNAVAILABLE', details: terminal.warning };
  if (terminal.terminal) {
    if (terminal.state === 'REJECTED') {
      return { ok: true as const, idempotent: true as const, eventId: String(terminal.terminal.event_id ?? ''), event: terminal.terminal };
    }
    return { ok: false as const, error: 'LEARNING_CANDIDATE_ALREADY_TERMINAL', terminalState: terminal.state, terminalEventId: String(terminal.terminal.event_id ?? '') };
  }

  const candidateRead = await readCandidateEvent(input.candidateEventId);
  if (!candidateRead.ok || !candidateRead.event) return candidateRead;
  const candidatePayload = payload(candidateRead.event);
  const candidateLineage = row(candidatePayload.lineage);
  const event = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_LEARNING_REJECTED',
    epistemicClass: 'derived',
    confidence: 1,
    payload: {
      contract: SFI_UNIVERSAL_LEARNING_QUARANTINE_CONTRACT,
      candidateEventId: input.candidateEventId,
      cycleId: candidatePayload.cycleId ?? null,
      classification: candidatePayload.classification ?? null,
      promotionState: 'REJECTED',
      candidateLineage,
      rejectedBy: input.actorId,
      rejectedAt: new Date().toISOString(),
      reason: input.reason,
      epistemicBoundary: 'Rejection prevents institutional learning promotion but preserves the immutable audit lineage of the original run and candidate.',
    },
    occurredAt: new Date().toISOString(),
    source: { sourceId: input.actorId, sourceType: 'root_learning_rejection' },
    logbookId: `universal-cycle:${text(candidatePayload.cycleId) ?? 'unknown'}`,
    lineage: [input.candidateEventId],
  });
  return event.ok
    ? { ok: true as const, idempotent: false as const, eventId: String(event.data.event_id ?? ''), event: event.data }
    : { ok: false as const, error: event.error };
}
