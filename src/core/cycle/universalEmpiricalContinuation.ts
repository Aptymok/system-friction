import 'server-only';

import { runLlmTask } from '@/integrations/ai/providerRouter';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { assessUniversalClosure, declaredReturnClosureClass, resolveUniversalClosureRequest } from '@/core/cycle/universalClosure';
import { empiricalContrastPrerequisite, returnContrastInputFingerprint, reusableReturnContrast, SFI_RETURN_CONTRAST_IDEMPOTENCY, wasRecordedBeforeReturn, evaluateIndependentIntervalReturn, SFI_INDEPENDENT_INTERVAL_RETURN, returnAdaptiveEventId } from '@/core/cycle/universalReturnContrastIdempotency';
import { getCurrentUniversalClosureRecommendation, hasVerifiedLatestUniversalReturnCalibration } from '@/core/cycle/universalCalibrationState';
import {
  recordUniversalLearningCandidate,
  readUniversalLearningCycleState,
} from '@/memory/amv/universalLearningQuarantine';
import {
  closeUniversalCycle,
  readUniversalCycleHistory,
  type UniversalCycleHistory,
} from '@/core/cycle/universalSignalCycle';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

type Row = Record<string, unknown>;

const RETURN_EVIDENCE_CLASSES = new Set(['observed', 'imported', 'extracted', 'canonical']);
const NON_EVIDENCE_EVENT_NAMES = new Set([
  'SFI_UNIVERSAL_RETURN_RECORDED',
  'SFI_UNIVERSAL_RETURN_CONTRASTED',
  'SFI_UNIVERSAL_RETURN_AI_CLASSIFICATION_PROPOSED',
  'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED',
  'SFI_UNIVERSAL_CLOSURE_RECOMMENDED',
  'SFI_UNIVERSAL_REPORT_DENIED_BY_USER',
  'SFI_UNIVERSAL_CYCLE_CLOSED',
  'SFI_UNIVERSAL_CYCLE_OPENED',
  'SFI_UNIVERSAL_CYCLE_RESUMED',
  'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',
  'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED',
  'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED',
  'SFI_UNIVERSAL_LEARNING_PROMOTED',
  'SFI_UNIVERSAL_LEARNING_REJECTED',
]);
const TRUSTED_CYCLE_LINK_EVENTS = new Set([
  'SFI_UNIVERSAL_CYCLE_OPENED',
  'SFI_UNIVERSAL_CYCLE_RESUMED',
  'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',
  'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED',
]);

type Classification = 'CONFIRMED' | 'PARTIAL' | 'CONTRADICTED' | 'INCONCLUSIVE';

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown, max = 4000) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function strings(value: unknown, max = 50) {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim()))].slice(0, max)
    : [];
}

function payload(value: unknown) {
  return row(row(value).payload);
}

function latest(values: unknown[] | undefined) {
  return Array.isArray(values) && values.length ? values[values.length - 1] : null;
}

function sequence(value: unknown) {
  const parsed = Number(row(value).sequence);
  return Number.isFinite(parsed) ? parsed : -1;
}

function latestNamed(history: UniversalCycleHistory, eventName: string) {
  const matches = (history.events ?? []).filter((value) => text(row(value).event_name) === eventName);
  return row(latest(matches));
}

function statement(value: unknown) {
  if (typeof value === 'string') return value.trim() || null;
  const item = row(value);
  return text(item.statement) ?? text(item.hypothesis) ?? text(item.claim) ?? text(item.description) ?? text(item.prediction) ?? text(item.summary);
}

function uniqueStatements(values: unknown[]) {
  const map = new Map<string, unknown>();
  for (const value of values) {
    const key = statement(value)?.toLowerCase();
    if (key && !map.has(key)) map.set(key, value);
  }
  return [...map.values()];
}

function collectRunValues(history: UniversalCycleHistory, key: string, returnSequence?: number) {
  const values: unknown[] = [];
  const admissible = (event: unknown) => returnSequence === undefined
    || wasRecordedBeforeReturn(row(event).sequence, returnSequence);
  for (const event of history.cognitiveRuns ?? []) {
    if (!admissible(event)) continue;
    const eventPayload = payload(event);
    values.push(...(Array.isArray(eventPayload[key]) ? eventPayload[key] as unknown[] : []));
  }
  for (const event of history.structuredResults ?? []) {
    if (!admissible(event)) continue;
    const result = row(payload(event).result);
    values.push(...(Array.isArray(result[key]) ? result[key] as unknown[] : []));
  }
  for (const event of history.events ?? []) {
    if (row(event).event_name !== 'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED' || !admissible(event)) continue;
    const synthesis = row(payload(event).synthesis);
    if (key === 'hypotheses') {
      if (synthesis.primaryHypothesis) values.push(synthesis.primaryHypothesis);
      if (Array.isArray(synthesis.rivalHypotheses)) values.push(...synthesis.rivalHypotheses);
    } else if (key === 'predictions') {
      if (Array.isArray(synthesis.predictions)) values.push(...synthesis.predictions);
    } else if (key === 'stoppingCondition') {
      if (synthesis.stoppingCondition) values.push(synthesis.stoppingCondition);
    } else if (Array.isArray(synthesis[key])) {
      values.push(...synthesis[key] as unknown[]);
    }
  }
  return values;
}

function predictionSignals(predictions: unknown[]) {
  const expected = new Set<string>();
  const contradictory = new Set<string>();
  const windows = new Set<string>();
  for (const value of predictions) {
    const prediction = row(value);
    for (const signal of strings(prediction.expectedSignals)) expected.add(signal);
    for (const signal of strings(prediction.contradictionSignals)) contradictory.add(signal);
    const window = text(prediction.observationWindow);
    if (window) windows.add(window);
  }
  return { expectedSignals: [...expected], contradictionSignals: [...contradictory], observationWindows: [...windows] };
}

function trustedCycleLinkedEvidenceRefs(history: UniversalCycleHistory) {
  const refs = new Set<string>();
  for (const value of history.events ?? []) {
    const event = row(value);
    const eventName = text(event.event_name);
    if (!eventName || !TRUSTED_CYCLE_LINK_EVENTS.has(eventName)) continue;
    const eventPayload = row(event.payload);
    for (const ref of [text(eventPayload.webEvidenceEventId), text(eventPayload.hydrationEventId)]) if (ref) refs.add(ref);
    const metadata = row(eventPayload.metadata);
    for (const ref of [text(metadata.webEvidenceEventId), text(metadata.hydrationEventId)]) if (ref) refs.add(ref);
  }
  return refs;
}

function normalizeReturnEvidenceRef(value: string) {
  const match = value.match(/^epistemic_events:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
  return match?.[1] ?? value;
}

function hasReturnEvidenceMaterial(eventName: string | null, payload: Row) {
  if (eventName !== 'SFI_UNIVERSAL_WEB_EVIDENCE_ACQUIRED') return true;
  const sources = Array.isArray(payload.sources) ? payload.sources : [];
  const sourceCount = Number(payload.sourceCount);
  return Number.isFinite(sourceCount) && sourceCount > 0 && sources.some((value) => {
    const source = row(value);
    return Boolean(text(source.url) && text(source.retrievedAt));
  });
}

async function validateReturnEvidenceRefs(input: {
  refs: string[];
  cycleId: string;
  tenantId: string;
  history: UniversalCycleHistory;
}) {
  const declaredRefs = [...new Set(input.refs)].slice(0, 50);
  const refs = [...new Set(declaredRefs.map(normalizeReturnEvidenceRef))];
  if (!refs.length) return { ok: true as const, verified: [] as string[], rejected: declaredRefs, warning: null as string | null };
  const db = createServiceSupabaseClient();
  const result = await db.from('epistemic_events')
    .select('event_id,event_name,epistemic_class,payload,logbook_id,sequence,source,lineage,occurred_at,created_at,hash_self')
    .in('event_id', refs);
  if (result.error) return { ok: false as const, verified: [] as string[], rejected: declaredRefs, warning: result.error.message };

  const expectedLogbooks = new Set([
    `universal-cycle:${input.cycleId}`,
    `structured-result:${input.cycleId}`,
    `universal-evidence:${input.cycleId}`,
  ]);
  const trustedLinkedRefs = trustedCycleLinkedEvidenceRefs(input.history);
  const verified: string[] = [];
  for (const value of result.data ?? []) {
    const event = row(value);
    const eventPayload = row(event.payload);
    const eventId = text(event.event_id);
    const eventName = text(event.event_name);
    const eventTenant = text(eventPayload.tenantId);
    const eventCycle = text(eventPayload.cycleId) ?? text(eventPayload.cycleKey);
    const logbookId = text(event.logbook_id);
    const sameTenant = eventTenant === input.tenantId;
    const sameCycle = eventCycle === input.cycleId
      || Boolean(logbookId && expectedLogbooks.has(logbookId))
      || Boolean(eventId && trustedLinkedRefs.has(eventId));
    const evidenceClass = RETURN_EVIDENCE_CLASSES.has(text(event.epistemic_class) ?? '');
    const evidenceBearing = Boolean(eventName) && evidenceClass && !NON_EVIDENCE_EVENT_NAMES.has(eventName!) && hasReturnEvidenceMaterial(eventName, eventPayload);
    if (eventId && sameTenant && sameCycle && evidenceBearing) verified.push(eventId);
  }
  const verifiedSet = new Set(verified);
  return { ok: true as const, verified, rejected: declaredRefs.filter((ref) => !verifiedSet.has(normalizeReturnEvidenceRef(ref))), warning: null as string | null, records:(result.data??[]).filter(v=>verifiedSet.has(String(v.event_id))) as Row[] };
}

// Same evidence admission used by the observed-RETURN path, without
// registering a RETURN or treating the reported comparison as calibrated.
export async function readUniversalDispositionEvidence(history:UniversalCycleHistory,requested:unknown){
  const request=resolveUniversalClosureRequest(history,requested);
  if(request.disposition!=='RETROSPECTIVE_REPORTED')return [];
  const opening=payload(history.opened),cycleId=text(history.cycleId),tenantId=text(opening.tenantId);
  if(!cycleId||!tenantId||!text(opening.projectId))return [];
  const report=(history.structuredResults??[]).map(row).find(event=>event.event_id===request.reportRef);
  const rp=payload(report),disposition=row(row(rp.result).closureDisposition);
  if(!report||rp.projectId!==opening.projectId||rp.tenantId!==tenantId||rp.cycleId!==cycleId||
    rp.openingEventId!==row(history.opened).event_id||disposition.kind!=='RETROSPECTIVE_REPORTED')return [];
  const refs=strings(disposition.evidenceRefs);
  const validation=await validateReturnEvidenceRefs({refs,cycleId,tenantId,history});
  return validation.ok?validation.records??[]:[];
}

function parseAiClassification(value: string): { classification: Classification; reason: string; confidence: number | null } | null {
  try {
    const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = row(JSON.parse(clean));
    const classification = text(parsed.classification, 40)?.toUpperCase();
    if (!['CONFIRMED', 'PARTIAL', 'CONTRADICTED', 'INCONCLUSIVE'].includes(classification ?? '')) return null;
    const rawConfidence = typeof parsed.confidence === 'number' ? parsed.confidence : NaN;
    const confidence = Number.isFinite(rawConfidence) ? Math.max(0, Math.min(1, rawConfidence > 1 ? rawConfidence / 100 : rawConfidence)) : null;
    return {
      classification: classification as Classification,
      reason: text(parsed.reason, 1800) ?? 'No reason supplied.',
      confidence,
    };
  } catch {
    return null;
  }
}

async function classifyReturnWithAi(history: UniversalCycleHistory, cycleId: string, returnEvent: Row) {
  const returnPayload = payload(returnEvent);
  const declared = text(returnPayload.classification)?.toUpperCase();
  if (declared && ['CONFIRMED', 'PARTIAL', 'CONTRADICTED', 'INCONCLUSIVE'].includes(declared)) {
    return {
      classification: declared as Classification,
      source: 'RETURN_DECLARED' as const,
      eventId: null,
      provider: null,
      model: null,
      reason: 'The observed RETURN already carries an explicit classification supplied with the observation.',
      confidence: null,
    };
  }

  const cutoff = sequence(returnEvent);
  const hypotheses = uniqueStatements(collectRunValues(history, 'hypotheses', cutoff));
  const predictions = uniqueStatements(collectRunValues(history, 'predictions', cutoff));
  const discriminatingObservations = uniqueStatements(collectRunValues(history, 'discriminatingObservations', cutoff));
  const stoppingConditions = uniqueStatements(collectRunValues(history, 'stoppingCondition', cutoff));
  const signals = predictionSignals(predictions);
  const llm = await runLlmTask({
    task: 'fast_classification',
    system: [
      'You are the reality-calibration classifier inside System Friction Institute.',
      'Classify the relationship between a persisted prediction and a persisted observed RETURN.',
      'Do not create evidence, measurements, causal claims, source semantics or observations.',
      'CONFIRMED means the observed evidence matches the discriminating expected signals without a material contradiction.',
      'PARTIAL means material expected signals appear but the observation is incomplete, mixed or contains meaningful contradictory signal.',
      'CONTRADICTED means the observed evidence materially matches preregistered contradiction signals or falsifies the prediction.',
      'INCONCLUSIVE means the evidence or discriminating structure is insufficient.',
      'Return ONLY JSON: {"classification":"CONFIRMED|PARTIAL|CONTRADICTED|INCONCLUSIVE","reason":string,"confidence":number|null}.',
    ].join('\n'),
    prompt: JSON.stringify({
      cycleId,
      primaryHypothesis: hypotheses[0] ?? null,
      rivalHypotheses: hypotheses.slice(1, 5),
      predictions: predictions.slice(0, 6),
      discriminatingObservations: discriminatingObservations.slice(0, 8),
      stoppingConditions: stoppingConditions.slice(0, 4),
      expectedSignals: signals.expectedSignals,
      contradictionSignals: signals.contradictionSignals,
      observationWindows: signals.observationWindows,
      observedReturn: returnPayload.outcome ?? null,
      returnEvidenceRefs: strings(returnPayload.evidenceRefs),
    }).slice(0, 12000),
    fallbackResult: '{"classification":"INCONCLUSIVE","reason":"No governed model produced a valid contrast classification.","confidence":null}',
    requirements: { reasoning: true, structuredOutput: true, priority: 'quality' },
    maxTokens: 650,
  });
  const parsed = (llm.ok ? parseAiClassification(llm.result) : null) ?? {
    classification: 'INCONCLUSIVE' as const,
    reason: 'AI contrast classification schema was invalid.',
    confidence: null,
  };
  const classificationEvent = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_RETURN_AI_CLASSIFICATION_PROPOSED',
    epistemicClass: 'inferred',
    confidence: parsed.confidence ?? 0,
    occurredAt: new Date().toISOString(),
    source: { sourceId: 'sfi_empirical_continuation', sourceType: 'ai_return_classifier' },
    logbookId: `universal-cycle:${cycleId}`,
    lineage: [text(returnEvent.event_id)].filter((item): item is string => Boolean(item)),
    payload: {
      cycleId,
      returnEventId: text(returnEvent.event_id),
      classification: parsed.classification,
      reason: parsed.reason,
      modelConfidence: parsed.confidence,
      provider: llm.ok ? llm.provider : null,
      model: llm.ok ? llm.model : null,
      warnings: llm.warnings,
      authority: 'INFERENCE_ONLY',
      epistemicBoundary: 'AI classification proposes the contrast direction. Verified evidence linkage and persisted preregistration remain mandatory before calibration can be recorded.',
    },
  });
  const eventId = classificationEvent.ok ? String(classificationEvent.data.event_id ?? '') || null : null;
  return {
    ...parsed,
    ...(!eventId ? { classification: 'INCONCLUSIVE' as const, confidence: null, reason: 'AI classification persistence not confirmed.' } : {}),
    source: 'AI_GOVERNED_RETURN_CONTRAST' as const,
    eventId,
    provider: llm.ok ? llm.provider : null,
    model: llm.ok ? llm.model : null,
  };
}

export async function contrastLatestUniversalReturn(input: { history: UniversalCycleHistory; cycleId: string; tenantId: string; actorId: string; autonomousNoModel?:boolean }) {
  const { history, cycleId, tenantId, actorId } = input;
  const opening = payload(history.opened);
  if (!history.ok || history.cycleId !== cycleId || text(opening.cycleId) !== cycleId || text(opening.tenantId) !== tenantId || history.closures?.length) {
    return { ok: false as const, error: 'CONTRAST_CYCLE_NOT_WRITABLE' };
  }
  const lastReturn = row(latest(history.returns));
  if (!Object.keys(lastReturn).length) return { ok: false as const, error: 'RETURN_REQUIRED_FOR_CONTRAST' };
  // Predictions and hypotheses appearing after a RETURN cannot retrospectively
  // satisfy preregistration, regardless of what the later model said.
  const cutoff = sequence(lastReturn);
  const predictions = uniqueStatements(collectRunValues(history, 'predictions', cutoff));
  const hypotheses = uniqueStatements(collectRunValues(history, 'hypotheses', cutoff));
  const discriminatingObservations = uniqueStatements(collectRunValues(history, 'discriminatingObservations', cutoff));
  const stoppingConditions = uniqueStatements(collectRunValues(history, 'stoppingCondition', cutoff));
  const signals = predictionSignals(predictions);
  const returnPayload = payload(lastReturn);
  const returnEventId = text(lastReturn.event_id) ?? '';
  if (!returnEventId || text(returnPayload.cycleId) !== cycleId || text(returnPayload.tenantId) !== tenantId) {
    return { ok: false as const, error: 'CONTRAST_RETURN_IDENTITY_MISMATCH' };
  }

  const linkedContrasts = (history.returnContrasts ?? []).filter((value) => strings(row(value).lineage).includes(returnEventId));
  const existingContrast = linkedContrasts.length ? linkedContrasts[linkedContrasts.length - 1] : null;

  const declaredReturnEvidenceRefs = [
    ...strings(returnPayload.evidenceRefs),
    ...strings(lastReturn.lineage).filter(ref => ref !== text(row(history.opened).event_id)),
  ].filter((value, index, values) => values.indexOf(value) === index);
  const evidenceValidation = await validateReturnEvidenceRefs({ refs: declaredReturnEvidenceRefs, cycleId, tenantId, history });
  // Structured prediction is sourced from the original pre-RETURN event, not
  // the model/classification narrative. An explicitly supplied interval is
  // evaluated even for an explicit user run, never sent to a model.
  const designs=(history.events??[]).flatMap(event=>{
    if(!wasRecordedBeforeReturn(event.sequence,lastReturn.sequence))return [];
    const p=payload(event);
    const source=event.event_name==='SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED'?p:
      event.event_name==='SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED'?row(p.result):
      event.event_name==='SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED'?row(p.synthesis):{};
    return (Array.isArray(source.predictions)?source.predictions:[]).flatMap(value=>{
      const plan=row(row(value).operationalContrast);
      return plan.contract===SFI_INDEPENDENT_INTERVAL_RETURN?[{plan,event}]:[];
    });
  });
  const frozen=designs[0];
  const distinctDesigns=new Set(designs.map(x=>JSON.stringify(x.plan)));
  const intervalRequested=Boolean(frozen)||input.autonomousNoModel===true;
  let interval:ReturnType<typeof evaluateIndependentIntervalReturn>|null=null;
  if(intervalRequested){
    let baselineEvents:Row[]=[];
    const baselineRefs=frozen&&Array.isArray(frozen.plan.baselineRefs)?strings(frozen.plan.baselineRefs,20):[];
    if(frozen&&distinctDesigns.size===1&&baselineRefs.length){
      const result=await createServiceSupabaseClient().from('epistemic_events')
       .select('event_id,event_name,epistemic_class,payload,logbook_id,sequence,source,lineage,occurred_at,created_at,hash_self').in('event_id',baselineRefs);
      if(!result.error)baselineEvents=(result.data??[]) as Row[];
    }
    interval=evaluateIndependentIntervalReturn({prediction:distinctDesigns.size===1?frozen?.plan:null,
      preregisteredAt:String(frozen?.event.created_at??''),preregisteredSequence:Number(frozen?.event.sequence),
      returnAt:String(lastReturn.created_at??''),returnSequence:Number(lastReturn.sequence),
      tenantId,cycleId,baselineEvents,returnEvents:evidenceValidation.records??[]});
  }
  const returnTraceability = evidenceValidation.verified.length > 0
    ? 'VERIFIED_EVIDENCE_LINKED' as const
    : declaredReturnEvidenceRefs.length > 0
      ? 'DECLARED_BUT_UNVERIFIED' as const
      : 'UNLINKED_OBSERVATION' as const;
  const contrastInputs = {
    returnEventId,
    primaryHypothesis: hypotheses[0] ?? null,
    rivalHypotheses: hypotheses.slice(1),
    predictions,
    discriminatingObservations,
    stoppingConditions,
    expectedSignals: signals.expectedSignals,
    contradictionSignals: signals.contradictionSignals,
    observationWindows: signals.observationWindows,
    observedReturn: returnPayload.outcome ?? null,
    declaredReturnEvidenceRefs,
    returnEvidenceRefs: evidenceValidation.verified,
    rejectedReturnEvidenceRefs: evidenceValidation.rejected,
    evidenceValidationWarning: evidenceValidation.warning,
    evidenceValidationSucceeded: evidenceValidation.ok,
    returnTraceability,
    ...(intervalRequested?{contrastMode:'DETERMINISTIC_INTERVAL' as const,independentInterval:interval}:{}),
  };
  // Revalidate the exact mode, currently available evidence and frozen
  // inputs. Legacy calibrated results remain valid for explicit historical
  // review only, never for autonomous deterministic closure or learning.
  if(existingContrast&&reusableReturnContrast(existingContrast,contrastInputs)
      &&(intervalRequested||payload(existingContrast).calibrationStatus!=='CONTRAST_RECORDED'||hasVerifiedLatestUniversalReturnCalibration(history.events))){
    return {ok:true as const,reused:true as const,event:existingContrast,data:existingContrast};
  }
  // No chargeable classification when preregistration, measurable criteria or
  // admissible evidence are absent. The missing prerequisite is the result.
  const rawPriorConfidence = row(hypotheses[0]).confidence;
  const priorConfidence = row(hypotheses[0]).confidenceAssessment !== 'UNASSESSED' && typeof rawPriorConfidence === 'number' && Number.isFinite(rawPriorConfidence) && rawPriorConfidence >= 0 && rawPriorConfidence <= 1 ? rawPriorConfidence : null;
  const blockedReason = empiricalContrastPrerequisite(contrastInputs) ?? (priorConfidence === null ? 'PRIOR_CONFIDENCE_MISSING' : null);
  const classification = blockedReason
    ? {
        classification: 'INCONCLUSIVE' as const,
        source: intervalRequested?'DETERMINISTIC_INTERVAL' as const:'PREREQUISITE_GATE' as const,
        eventId: null,
        provider: null,
        model: null,
        reason: `Empirical classification was not attempted: ${blockedReason}`,
        confidence: null,
      }
    : intervalRequested ? {classification:interval?.classification??'INCONCLUSIVE' as const,source:'DETERMINISTIC_INTERVAL' as const,eventId:null,provider:null,model:null,reason:interval?.reason??'FROZEN_INTERVAL_DESIGN_MISSING_OR_INVALID',confidence:null} : await classifyReturnWithAi(history, cycleId, lastReturn);
  const calibrationStatus = blockedReason
    ?? (classification.classification === 'INCONCLUSIVE' ? 'REQUIRES_REVIEW' : 'CONTRAST_RECORDED');
  const accepted: Classification = calibrationStatus === 'CONTRAST_RECORDED' ? classification.classification : 'INCONCLUSIVE';
  const updatedConfidence = priorConfidence === null ? null : intervalRequested ? priorConfidence : accepted === 'CONFIRMED'
    ? Math.min(0.95, Math.max(priorConfidence, 0.7) + 0.1)
    : accepted === 'PARTIAL'
      ? Math.min(0.8, Math.max(0.5, priorConfidence))
      : accepted === 'CONTRADICTED'
        ? Math.max(0.05, Math.min(priorConfidence, 0.4) - 0.15)
        : priorConfidence;

  const deterministicId=intervalRequested?returnAdaptiveEventId('contrast',tenantId,cycleId,returnContrastInputFingerprint(contrastInputs)):undefined;
  const appended=await appendEpistemicEvent({
    ...(deterministicId?{eventId:deterministicId}:{}),
    eventName: 'SFI_UNIVERSAL_RETURN_CONTRASTED',
    epistemicClass: 'derived',
    confidence: intervalRequested?0:calibrationStatus === 'CONTRAST_RECORDED' ? updatedConfidence ?? 0 : 0,
    uncertainty: intervalRequested?'Deterministic interval comparison; numeric ledger confidence projection zero is unassessed, not a probability.':calibrationStatus !== 'CONTRAST_RECORDED' ? 'No confirmed calibration; numeric ledger projection zero.' : undefined,
    payload: {
      contract: 'SFI-RETURN-CONTRAST-1.3',
      cycleId,
      actorId,
      tenantId,
      primaryHypothesis: hypotheses[0] ?? null,
      rivalHypotheses: hypotheses.slice(1),
      predictions,
      discriminatingObservations,
      stoppingConditions,
      expectedSignals: signals.expectedSignals,
      contradictionSignals: signals.contradictionSignals,
      observationWindows: signals.observationWindows,
      observedReturn: returnPayload.outcome ?? null,
      declaredReturnEvidenceRefs,
      returnEvidenceRefs: evidenceValidation.verified,
      rejectedReturnEvidenceRefs: evidenceValidation.rejected,
      evidenceValidationWarning: evidenceValidation.warning,
      contrastInputFingerprint: returnContrastInputFingerprint(contrastInputs),
      contrastInputContract: SFI_RETURN_CONTRAST_IDEMPOTENCY,
      returnTraceability,
      requestedClassification: classification.classification,
      classification: accepted,
      classificationSource: classification.source,
      classificationEventId: classification.eventId,
      classificationProvider: classification.provider,
      classificationModel: classification.model,
      classificationReason: classification.reason,
      ...(intervalRequested?{contrastMode:'DETERMINISTIC_INTERVAL',independentInterval:interval,additionalModelCalls:0,confidenceAssessment:'UNASSESSED',ledgerConfidenceBoundary:'NUMERIC_PROJECTION_ZERO_NOT_PROBABILITY',metrologicalIndependenceVerified:false}:{}),
      classificationConfidence: classification.confidence,
      priorConfidence,
      updatedConfidence,
      calibrationStatus,
      calibrationHeuristic: intervalRequested?'FROZEN_INTERVAL_DIRECTION_ONLY':'BOUNDED_DIRECTIONAL_V1',
      confidenceBoundary: priorConfidence === null ? 'NO_EVALUATED_PRIOR_CONFIDENCE_NUMERIC_LEDGER_PROJECTION_ZERO' : intervalRequested?'PRIOR_RETAINED_NO_PROBABILITY_UPDATE_WITHOUT_CALIBRATION':'PERSISTED_PRIOR_BOUNDED_HEURISTIC_NOT_TRUTH_PROBABILITY',
      epistemicBoundary: intervalRequested?'Deterministic interval comparison only; prior confidence is retained because no probabilistic calibration was supplied. Distinct source identities do not establish independent metrological custody or causal validity. Not canon.':'AI proposes classification only. Contrast becomes calibrated only when a preregistered discriminating observation and discriminating prediction signals exist and the RETURN links to verified evidence-bearing events. Updated confidence is bounded operational calibration, not truth probability or canon.',
    },
    occurredAt: new Date().toISOString(),
    source: { sourceId: 'sfi_empirical_continuation', sourceType: 'governed_return_contrast' },
    logbookId: `universal-cycle:${cycleId}`,
    lineage: [returnEventId, classification.eventId, ...evidenceValidation.verified].filter((item): item is string => Boolean(item)),
  });
  if(!appended.ok&&deterministicId){
    const fresh=await readUniversalCycleHistory(cycleId);
    const prior=fresh.ok?fresh.returnContrasts?.find(e=>e.event_id===deterministicId&&reusableReturnContrast(e,contrastInputs)):null;
    if(prior)return {ok:true as const,reused:true as const,event:prior,data:prior};
  }
  return appended;
}

async function finalizeLearningIfEligible(cycleId: string, tenantId: string, history: UniversalCycleHistory) {
  const learningState = await readUniversalLearningCycleState(cycleId);
  if (learningState.ok && learningState.events.some((event) => row(event).event_name === 'SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED')) {
    return { state: 'LEARNING_CANDIDATE_ALREADY_RECORDED' as const };
  }
  const closure = latest(history.closures);
  if (!closure) return { state: 'CLOSURE_REQUIRED_FOR_LEARNING' as const };
  const candidate = await recordUniversalLearningCandidate({
    history,
    requested: { classification: 'CALIBRATED_RETURN' },
    actorId: 'sfi_empirical_continuation',
    tenantId,
    closureEventId: text(row(closure).event_id),
  });
  return candidate.ok
    ? { state: 'LEARNING_CANDIDATE_RECORDED' as const, eventId: candidate.eventId, candidate: candidate.candidate }
    : { state: 'LEARNING_CANDIDATE_FAILED' as const, error: candidate.error, candidate: candidate.candidate };
}

async function continueOne(cycleId: string) {
  let history = await readUniversalCycleHistory(cycleId);
  if (!history.ok) return { cycleId, state: 'HISTORY_UNAVAILABLE', error: history.error };
  const latestReturn = row(latest(history.returns));
  if (!Object.keys(latestReturn).length) return { cycleId, state: 'RETURN_NOT_RECORDED' };
  const tenantId = text(payload(history.opened).tenantId);
  if (!tenantId || text(payload(latestReturn).tenantId) !== tenantId || text(payload(latestReturn).cycleId) !== cycleId) return { cycleId, state: 'RETURN_IDENTITY_NOT_AUTHORIZED' };

  if(history.closures?.length){
    const last=row(latest(history.returnContrasts)),p=payload(last);
    if(p.contrastMode!=='DETERMINISTIC_INTERVAL'||p.classificationSource!=='DETERMINISTIC_INTERVAL'||p.additionalModelCalls!==0||!hasVerifiedLatestUniversalReturnCalibration(history.events)){
      return {cycleId,state:'CLOSED_HISTORICAL_REVIEW_ONLY'};
    }
    const learning=await finalizeLearningIfEligible(cycleId,tenantId,history);
    return {cycleId,state:learning.state,learning};
  }

  const contrast = await contrastLatestUniversalReturn({ history, cycleId, tenantId, actorId: 'sfi_empirical_continuation', autonomousNoModel:true });
  if (!contrast.ok) return { cycleId, state: 'CONTRAST_FAILED', contrast };
  history = await readUniversalCycleHistory(cycleId);
  if (!history.ok) return { cycleId, state: 'POST_CONTRAST_HISTORY_UNAVAILABLE', error: history.error };

  const latestContrast = row(latest(history.returnContrasts));
  const contrastPayload = payload(latestContrast);
  // Fail closed if a concurrent or legacy writer replaced the just-verified
  // deterministic result. Only the same exact return revision may advance.
  if (text(contrastPayload.calibrationStatus) !== 'CONTRAST_RECORDED'
      ||contrastPayload.contrastMode!=='DETERMINISTIC_INTERVAL'
      ||contrastPayload.classificationSource!=='DETERMINISTIC_INTERVAL'
      ||contrastPayload.additionalModelCalls!==0
      ||latestContrast.event_id!==row(contrast.data).event_id
      ||contrastPayload.contrastInputFingerprint!==payload(contrast.data).contrastInputFingerprint
      ||!hasVerifiedLatestUniversalReturnCalibration(history.events)) {
    return {
      cycleId,
      state: 'CONTRAST_NOT_CALIBRATED',
      calibrationStatus: text(contrastPayload.calibrationStatus),
      classification: text(contrastPayload.classification),
      returnTraceability: text(contrastPayload.returnTraceability),
    };
  }

  const denial = latestNamed(history, 'SFI_UNIVERSAL_REPORT_DENIED_BY_USER');
  const contrastSequence = sequence(latestContrast);
  if (Object.keys(denial).length && sequence(denial) > contrastSequence) {
    return {
      cycleId,
      state: 'CLOSURE_RECOMMENDATION_DENIED_AWAITING_REVISED_CONTRAST',
      denialEventId: text(denial.event_id),
      contrastEventId: text(latestContrast.event_id),
      rule: 'A denial keeps the cycle open. New evidence or analysis must produce a revised contrast after the denial before closure can be recommended again.',
    };
  }

  const closureAssessment = assessUniversalClosure({
    history,
    requested: { closureClass: declaredReturnClosureClass(history)??'EMPIRICAL_CONTRAST' },
    evidenceRefs: strings(contrastPayload.returnEvidenceRefs),
  });
  if (!closureAssessment.ready) {
    return { cycleId, state: 'CLOSURE_NOT_READY', missing: closureAssessment.missing, closureAssessment };
  }

  const evidenceRefs = strings(contrastPayload.returnEvidenceRefs);
  const recommendation = getCurrentUniversalClosureRecommendation(history.events ?? []);
  let recommendationEventId = recommendation ? text(recommendation.event_id) : null;

  if (!recommendationEventId) {
    const recommendationEvent = await appendEpistemicEvent({
      eventName: 'SFI_UNIVERSAL_CLOSURE_RECOMMENDED',
      epistemicClass: 'derived',
      confidence: 1,
      payload: {
        cycleId,
        actorId: 'sfi_empirical_continuation',
        tenantId,
        reason: 'EMPIRICAL_RETURN_CONTRAST_COMPLETE',
        closure: closureAssessment.envelope,
        reportState: 'AUTO_CLOSE_READY',
        finalClosureAuthority: 'SFI_EXISTING_AUTHORITY',
        autonomousContinuation: true,
        epistemicBoundary: 'SFI may close a methodologically complete cycle under existing authority. Closure records completion only; it does not publish, promote learning, canonize a conclusion, create a capability or expand authority.',
      },
      occurredAt: new Date().toISOString(),
      source: { sourceId: 'sfi_empirical_continuation', sourceType: 'empirical_closure_recommendation' },
      logbookId: `universal-cycle:${cycleId}`,
      lineage: [text(latestContrast.event_id), ...evidenceRefs].filter((item): item is string => Boolean(item)),
    });
    if (!recommendationEvent.ok) return { cycleId, state: 'CLOSURE_RECOMMENDATION_PERSIST_FAILED', error: recommendationEvent.error };
    recommendationEventId = String(recommendationEvent.data.event_id ?? '') || null;
  }

  const closed = await closeUniversalCycle({
    cycleId,
    reason: 'EMPIRICAL_RETURN_CONTRAST_COMPLETE_AUTO_CLOSE',
    closureReceiptId: recommendationEventId ?? '',
    evidenceRefs: [recommendationEventId, text(latestContrast.event_id), ...evidenceRefs].filter((item): item is string => Boolean(item)),
  }, 'sfi_empirical_continuation', tenantId);
  if (!closed.ok) return { cycleId, state: 'CLOSURE_FAILED', error: closed.error, closureAssessment };

  history = await readUniversalCycleHistory(cycleId);
  if (!history.ok) return { cycleId, state: 'POST_CLOSE_HISTORY_UNAVAILABLE', error: history.error };
  const learning = await finalizeLearningIfEligible(cycleId, tenantId, history);
  return {
    cycleId,
    state: 'CLOSED_AUTONOMOUSLY',
    contrastEventId: text(latestContrast.event_id),
    recommendationEventId,
    closureEventId: String(closed.data.event_id ?? ''),
    classification: text(contrastPayload.classification),
    closureAssessment,
    learning,
    authorityBoundary: 'ROUTINE_CLOSE_WITHIN_EXISTING_AUTHORITY; LEARNING_PROMOTION_REMAINS_ROOT_GATED',
  };
}

async function documentedDisposition(cycleId:string, db:ReturnType<typeof createServiceSupabaseClient>) {
  const history=await readUniversalCycleHistory(cycleId);
  if(!history.ok)return {cycleId,state:'DOCUMENTED_HISTORY_FAILED',error:history.error};
  if(history.closures?.length||history.returns?.length)return {cycleId,state:'DOCUMENTED_NOT_APPLICABLE'};
  const opening=payload(history.opened), tenantId=text(opening.tenantId), projectId=text(opening.projectId), projectTenantId=text(opening.projectTenantId), checkpoint=text(history.events.at(-1)?.event_id);
  const request=resolveUniversalClosureRequest(history,{});
  if(!tenantId||!projectId||!projectTenantId||!checkpoint||!['RETROSPECTIVE_REPORTED','INCONCLUSIVE'].includes(String(request.disposition))||!request.reportRef)return {cycleId,state:'DOCUMENTED_NOT_APPLICABLE'};
  const verifiedEvidenceRecords=await readUniversalDispositionEvidence(history,request);
  const assessment=assessUniversalClosure({history,requested:request,verifiedEvidenceRecords});
  if(!assessment.ready)return {cycleId,state:'DOCUMENTED_NOT_READY',missing:assessment.missing};
  const project=await db.from('sfi_projects').select('id,tenant_id,status,attractor_ref').eq('id',projectId).maybeSingle();
  const tenant=await db.from('sfi_tenants').select('status').eq('id',projectTenantId).maybeSingle();
  if(project.error||tenant.error)return {cycleId,state:'DOCUMENTED_PROJECT_READ_FAILED'};
  if(project.data?.status!=='ACTIVE'||project.data.tenant_id!==projectTenantId||tenant.data?.status!=='ACTIVE'||!opening.attractorRefId||row(project.data.attractor_ref).id!==opening.attractorRefId)return {cycleId,state:'DOCUMENTED_PROJECT_NOT_ACTIVE'};
  const fresh=await readUniversalCycleHistory(cycleId);
  if(!fresh.ok||fresh.closures?.length||fresh.returns?.length||fresh.events.at(-1)?.event_id!==checkpoint)return {cycleId,state:'DOCUMENTED_HISTORY_CHANGED'};
  const actorId='sfi_empirical_continuation', reason=assessment.envelope.conclusion??'Documented methodological disposition';
  const refs=[assessment.envelope.reportRef,...assessment.envelope.supportingEvidence].filter((ref):ref is string=>typeof ref==='string');
  // Reuse an already accepted envelope after an interrupted close. The writer
  // revalidates its exact checkpoint and rejects any superseding event.
  const existing=row(fresh.events.at(-1));
  let envelopeId=existing.event_name==='SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED'&&payload(existing).closure&&row(payload(existing).closure).reportRef===assessment.envelope.reportRef?text(existing.event_id):null;
  if(!envelopeId){
    const envelope=await appendEpistemicEvent({eventName:'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED',epistemicClass:'derived',confidence:1,
      payload:{cycleId,actorId,tenantId,projectId,projectTenantId,attractorRefId:opening.attractorRefId,reason,closure:assessment.envelope,assessedThroughEventId:checkpoint,
        autonomousContinuation:true,epistemicBoundary:'Documented methodological disposition; no new RETURN, calibration, learning promotion or canon.'},
      occurredAt:new Date().toISOString(),source:{sourceId:actorId,sourceType:'closure_gate'},logbookId:`universal-cycle:${cycleId}`,lineage:[...new Set([checkpoint,...refs])]});
    if(!envelope.ok)return {cycleId,state:'DOCUMENTED_ENVELOPE_FAILED',error:envelope.error};
    envelopeId=text(envelope.data.event_id);
  }
  if(!envelopeId)return {cycleId,state:'DOCUMENTED_ENVELOPE_FAILED'};
  const closed=await closeUniversalCycle({cycleId,reason,closureReceiptId:envelopeId,evidenceRefs:refs},actorId,tenantId);
  if(!closed.ok)return {cycleId,state:'DOCUMENTED_CLOSURE_FAILED',error:closed.error,envelopeId};
  return {cycleId,state:'DOCUMENTED_CLOSED',disposition:request.disposition,closureEventId:closed.data.event_id,envelopeId};
}

async function runDocumentedDisposition(input:{limit?:number;cycleId?:string},db:ReturnType<typeof createServiceSupabaseClient>){
  let query=db.from('epistemic_events').select('sequence,event_name,payload,occurred_at')
    .in('event_name',['SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED','SFI_UNIVERSAL_CYCLE_CLOSED','SFI_UNIVERSAL_RETURN_RECORDED']);
  const requested=text(input.cycleId);
  if(requested)query=query.or(`logbook_id.eq.universal-cycle:${requested},logbook_id.eq.structured-result:${requested}`);
  const recent=await query.order('occurred_at',{ascending:false}).limit(500);
  if(recent.error)return {ok:false as const,processed:0,results:[] as Row[],error:recent.error.message};
  const omitted=new Set<string>(), candidates=new Map<string,string>();
  for(const value of recent.data??[]){
    const event=row(value), p=payload(event), cycleId=text(p.cycleId);
    if(!cycleId||(requested&&cycleId!==requested))continue;
    if(event.event_name!=='SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED'){omitted.add(cycleId);continue;}
    const kind=row(row(p.result).closureDisposition).kind;
    if(['RETROSPECTIVE_REPORTED','INCONCLUSIVE'].includes(String(kind)))candidates.set(cycleId,text(event.occurred_at)??'');
  }
  const results:Row[]=[], skipped:Row[]=[], limit=Math.max(1,Math.min(10,input.limit??3));
  // Oldest report first; closed cycles and incomplete reports do not consume
  // the execution limit. Each candidate is re-read by exact cycle identity.
  for(const [cycleId] of [...candidates].filter(([id])=>!omitted.has(id)).sort((a,b)=>a[1].localeCompare(b[1]))){
    if(results.length>=limit)break;
    try{
      const result=await documentedDisposition(cycleId,db);
      if(['DOCUMENTED_NOT_READY','DOCUMENTED_NOT_APPLICABLE','DOCUMENTED_PROJECT_NOT_ACTIVE','DOCUMENTED_HISTORY_CHANGED'].includes(result.state)){if(skipped.length<20)skipped.push(result);continue;}
      results.push(result);
    }catch(error){results.push({cycleId,state:'DOCUMENTED_CONTINUATION_FAILED',error:error instanceof Error?error.message:String(error)});}
  }
  return {ok:results.every(item=>!String(item.state).endsWith('_FAILED')),processed:results.length,results,skipped,scanLimit:500};
}

export async function runUniversalEmpiricalContinuation(input: { limit?: number; cycleId?: string; mode?:'DOCUMENTED_ONLY'|'RETURN_ONLY' } = {}, dependencies: {db?: ReturnType<typeof createServiceSupabaseClient>; continueCycle?: (cycleId: string) => Promise<Row>} = {}) {
  const db = dependencies.db ?? createServiceSupabaseClient();
  if(input.mode==='DOCUMENTED_ONLY')return runDocumentedDisposition(input,db);
  const requestedCycleId = text(input.cycleId);
  let query = db.from('epistemic_events')
    .select('sequence,payload')
    .eq('event_name', 'SFI_UNIVERSAL_RETURN_RECORDED');
  if (requestedCycleId) query = query.eq('logbook_id', `universal-cycle:${requestedCycleId}`);
  const recent = await query.order('sequence', { ascending: false })
    .limit(500);
  if (recent.error) return { ok: false as const, processed: 0, results: [], error: recent.error.message };

  const cycleIds: string[] = [];
  for (const value of recent.data ?? []) {
    const cycleId = text(row(value.payload).cycleId);
    if (!cycleId || cycleIds.includes(cycleId)) continue;
    if (requestedCycleId && cycleId !== requestedCycleId) continue;
    cycleIds.push(cycleId);
  }
  if(requestedCycleId&&!cycleIds.length&&input.mode!=='RETURN_ONLY')return runDocumentedDisposition(input,db);
  const selected = cycleIds.slice(0, requestedCycleId ? 1 : Math.max(1, Math.min(10, input.limit ?? 3)));
  const results: Row[] = [];
  for (const cycleId of selected) {
    try {
      results.push(await (dependencies.continueCycle ?? continueOne)(cycleId));
    } catch (error) {
      results.push({ cycleId, state: 'EMPIRICAL_CONTINUATION_FAILED', error: error instanceof Error ? error.message : String(error) });
    }
  }
  return {
    ok: results.every((item) => !String(item.state ?? '').endsWith('_FAILED')),
    processed: results.length,
    requestedCycleId: requestedCycleId ?? null,
    results,
    rule: 'A real evidence-linked RETURN may advance automatically through governed contrast, closure assessment and routine closure. Closure is operational and does not promote learning/canon or expand authority. A learning candidate may be recorded after closure, but promotion remains a separate ROOT decision.',
  };
}
