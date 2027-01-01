import { getVerifiedLatestUniversalReturnContrast } from '@/core/cycle/universalCalibrationState';

export const SFI_UNIVERSAL_CLOSURE_CONTRACT = 'SFI-UNIVERSAL-CLOSURE-1.1' as const;
export type SfiClosureClass = 'DESCRIPTIVE_DELIMITED' | 'EMPIRICAL_CONTRAST' | 'LONGITUDINAL' | 'INTERVENTION';

type Row = Record<string, unknown>;

type History = {
  ok?: boolean;
  cycleId?: string;
  opened?: unknown;
  events?: unknown[];
  cognitiveRuns?: unknown[];
  structuredResults?: unknown[];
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

function list(value: unknown) {
  return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined) : [];
}

function stringList(value: unknown) {
  return list(value).filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim());
}

function eventPayload(value: unknown) {
  return row(row(value).payload);
}

function latest(values: unknown[] | undefined) {
  return Array.isArray(values) && values.length ? values[values.length - 1] : null;
}

function aiSynthesisEvents(history: History) {
  return (history.events ?? []).filter((event) => row(event).event_name === 'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED');
}

function collectRunValues(history: History, key: string) {
  const values: unknown[] = [];
  for (const event of history.cognitiveRuns ?? []) values.push(...list(eventPayload(event)[key]));
  for (const event of history.structuredResults ?? []) {
    const payload = eventPayload(event);
    const result = row(payload.result);
    values.push(...list(result[key]));
  }
  for (const event of aiSynthesisEvents(history)) {
    const synthesis = row(eventPayload(event).synthesis);
    if (key === 'hypotheses') {
      if (synthesis.primaryHypothesis) values.push(synthesis.primaryHypothesis);
      values.push(...list(synthesis.rivalHypotheses));
    } else if (key === 'predictions') {
      values.push(...list(synthesis.predictions));
    } else {
      values.push(...list(synthesis[key]));
    }
  }
  return values;
}

function statement(value: unknown) {
  if (typeof value === 'string') return value.trim();
  const item = row(value);
  return text(item.statement) ?? text(item.hypothesis) ?? text(item.claim) ?? text(item.description) ?? text(item.prediction) ?? text(item.summary) ?? null;
}

function uniqueStatements(values: unknown[]) {
  const map = new Map<string, unknown>();
  for (const value of values) {
    const key = statement(value)?.toLowerCase();
    if (key && !map.has(key)) map.set(key, value);
  }
  return [...map.values()];
}

function closureClass(value: unknown): SfiClosureClass {
  const candidate = text(value)?.toUpperCase();
  if (candidate === 'EMPIRICAL_CONTRAST' || candidate === 'LONGITUDINAL' || candidate === 'INTERVENTION') return candidate;
  return 'DESCRIPTIVE_DELIMITED';
}

export const SFI_RETURN_REQUIREMENT_CONTRACT='SFI-RETURN-REQUIREMENT-1.0' as const;
const closureClasses=['DESCRIPTIVE_DELIMITED','EMPIRICAL_CONTRAST','LONGITUDINAL','INTERVENTION'] as const;
function explicitClosureClass(value:unknown):SfiClosureClass|null{
  return typeof value==='string'&&closureClasses.includes(value as SfiClosureClass)?value as SfiClosureClass:null;
}
export type DeclaredReturnPolicy={
  contract:typeof SFI_RETURN_REQUIREMENT_CONTRACT;
  closureClass:SfiClosureClass;
  required:boolean;
  rationale:string;
  // Null for genuinely descriptive work. This is an intended observation, not evidence.
  observation:null|{target:string;source:string;expectedSignals:string[];contradictionSignals:string[];opensAt:string;closesAt:string;stoppingRule:string};
};
export function declareReturnPolicy(raw:unknown){
  const p=row(raw);
  if(!Object.keys(p).length)return {ok:false as const,error:'SFI_RETURN_POLICY_REQUIRED',missing:['closureClass','required','rationale']};
  const klass=explicitClosureClass(p.closureClass),rationale=text(p.rationale);
  if(!klass||!rationale||typeof p.required!=='boolean')return {ok:false as const,error:'SFI_RETURN_POLICY_INCOMPLETE',missing:[...(!klass?['closureClass']:[]),...(!rationale?['rationale']:[]),...(typeof p.required!=='boolean'?['required']:[])]};
  const required=p.required;
  if(!required)return {ok:true as const,policy:{contract:SFI_RETURN_REQUIREMENT_CONTRACT,closureClass:klass,required,rationale,observation:null} satisfies DeclaredReturnPolicy};
  const o=row(p.observation),target=text(o.target),source=text(o.source),stoppingRule=text(o.stoppingRule);
  const expectedSignals=stringList(o.expectedSignals),contradictionSignals=stringList(o.contradictionSignals);
  const opensAt=text(o.opensAt),closesAt=text(o.closesAt);
  const utc=(v:string|null)=>Boolean(v&&/^\d{4}-\d{2}-\d{2}T.*Z$/.test(v)&&Number.isFinite(Date.parse(v)));
  const missing=[...(!target?['observation.target']:[]),...(!source?['observation.source']:[]),...(!expectedSignals.length?['observation.expectedSignals']:[]),...(!contradictionSignals.length?['observation.contradictionSignals']:[]),...(!utc(opensAt)||!utc(closesAt)||Date.parse(closesAt!)<=Date.parse(opensAt!)?['observation.window']:[]),...(!stoppingRule?['observation.stoppingRule']:[])];
  if(missing.length)return {ok:false as const,error:'SFI_RETURN_POLICY_INCOMPLETE',missing};
  return {ok:true as const,policy:{contract:SFI_RETURN_REQUIREMENT_CONTRACT,closureClass:klass,required,rationale,observation:{target:target!,source:source!,expectedSignals,contradictionSignals,opensAt:opensAt!,closesAt:closesAt!,stoppingRule:stoppingRule!}} satisfies DeclaredReturnPolicy};
}
export function declaredReturnClosureClass(history:History):SfiClosureClass|null{
  const opening=history.opened??(history.events??[]).find(e=>row(e).event_name==='SFI_UNIVERSAL_CYCLE_OPENED');
  const p=row(eventPayload(opening).returnPolicy);
  if(p.contract!==SFI_RETURN_REQUIREMENT_CONTRACT)return null;
  const klass=explicitClosureClass(p.closureClass);
  return klass&&typeof p.required==='boolean'?klass:null;
}

function contrastEvents(history: History) {
  if (Array.isArray(history.returnContrasts) && history.returnContrasts.length) return history.returnContrasts;
  return (history.events ?? []).filter((event) => row(event).event_name === 'SFI_UNIVERSAL_RETURN_CONTRASTED');
}

export function assessUniversalClosure(input: {
  history: History;
  requested?: unknown;
  evidenceRefs?: string[];
}) {
  const requested = row(input.requested);
  const declaredClass=declaredReturnClosureClass(input.history);
  const klass = declaredClass??closureClass(requested.closureClass);
  const empirical = klass !== 'DESCRIPTIVE_DELIMITED';
  const hypotheses = uniqueStatements(collectRunValues(input.history, 'hypotheses'));
  const predictions = uniqueStatements(collectRunValues(input.history, 'predictions'));
  const contradictions = uniqueStatements(collectRunValues(input.history, 'contradictions'));
  const lastReturn = latest(input.history.returns);
  const returnPayload = lastReturn ? eventPayload(lastReturn) : {};
  const returnOutcome = row(returnPayload.outcome);
  const lastContrast = empirical
    ? getVerifiedLatestUniversalReturnContrast((input.history.events ?? []).map(row))
    : latest(contrastEvents(input.history));
  const lastContrastPayload = lastContrast ? eventPayload(lastContrast) : {};

  // Empirical closure may describe persisted facts, but it may not manufacture
  // preregistration, RETURN, calibration or confidence inside the close request.
  const primaryHypothesis = empirical ? lastContrastPayload.primaryHypothesis ?? null : requested.primaryHypothesis ?? hypotheses[0] ?? null;
  const rivalHypotheses = empirical
    ? list(lastContrastPayload.rivalHypotheses)
    : list(requested.rivalHypotheses).length
      ? list(requested.rivalHypotheses)
      : hypotheses.slice(1);
  const prediction = empirical ? list(lastContrastPayload.predictions)[0] ?? null : requested.prediction ?? predictions[0] ?? null;
  const predictionRow = row(prediction);
  const supportingEvidence = empirical ? stringList(lastContrastPayload.returnEvidenceRefs) : [
    ...(Array.isArray(input.evidenceRefs) ? input.evidenceRefs : []),
    ...list(requested.supportingEvidence).filter((item): item is string => typeof item === 'string'),
  ];
  const counterEvidence = list(requested.counterEvidence).length ? list(requested.counterEvidence) : contradictions;
  const missingEvidence = list(requested.missingEvidence).length
    ? list(requested.missingEvidence)
    : list(returnOutcome.missingEvidence);
  const expectedSignals = empirical
    ? list(lastContrastPayload.expectedSignals)
    : list(requested.expectedSignals).length ? list(requested.expectedSignals) : list(predictionRow.expectedSignals);
  const contradictionSignals = empirical
    ? list(lastContrastPayload.contradictionSignals)
    : list(requested.contradictionSignals).length
      ? list(requested.contradictionSignals)
      : list(predictionRow.contradictionSignals).length
        ? list(predictionRow.contradictionSignals)
        : contradictions;
  const observationWindow = empirical
    ? list(lastContrastPayload.observationWindows)[0] ?? null
    : requested.observationWindow ?? predictionRow.observationWindow ?? null;
  const observedReturn = empirical ? returnPayload.outcome ?? null : requested.observedReturn ?? returnPayload.outcome ?? null;
  const contrast = empirical ? (lastContrast ? lastContrastPayload : null) : requested.contrast ?? (lastContrast ? lastContrastPayload : null);
  const residualError = requested.residualError ?? null;
  const persistedUpdatedConfidence = typeof lastContrastPayload.updatedConfidence === 'number' && Number.isFinite(lastContrastPayload.updatedConfidence)
    ? Math.max(0, Math.min(1, Number(lastContrastPayload.updatedConfidence)))
    : null;
  const updatedConfidence = empirical
    ? persistedUpdatedConfidence
    : typeof requested.updatedConfidence === 'number' && Number.isFinite(requested.updatedConfidence)
      ? Math.max(0, Math.min(1, requested.updatedConfidence))
      : persistedUpdatedConfidence;
  const outcome = empirical ? returnPayload.outcome ?? null : requested.outcome ?? observedReturn ?? null;
  const recurrenceAssessment = requested.recurrenceAssessment ?? null;
  const learningCandidate = empirical
    ? lastContrast && lastContrastPayload.calibrationStatus === 'CONTRAST_RECORDED'
      ? {
          type: 'CONFIGURATION_RESPONSE_CANDIDATE',
          cycleId: input.history.cycleId ?? null,
          primaryHypothesis,
          rivalHypotheses,
          prediction,
          observedReturn,
          contrastClassification: lastContrastPayload.classification ?? null,
          calibrationStatus: lastContrastPayload.calibrationStatus ?? null,
          promotionState: 'CANDIDATE_NOT_CANONICAL',
        }
      : null
    : requested.learningCandidate ?? null;
  const conclusion = text(requested.conclusion) ?? text(returnOutcome.conclusion) ?? null;
  const limitations = list(requested.limitations).length
    ? list(requested.limitations)
    : list(returnOutcome.limitations);

  const missing: string[] = [];
  const frozenPolicy=row(eventPayload(input.history.opened).returnPolicy);
  if(declaredClass&&frozenPolicy.required===true&&!lastReturn)missing.push('OBSERVED_RETURN');
  if(declaredClass&&requested.closureClass!==undefined&&requested.closureClass!==declaredClass)missing.push('RETURN_POLICY_CLASS_MISMATCH');
  if (klass === 'DESCRIPTIVE_DELIMITED') {
    if (!conclusion && !primaryHypothesis) missing.push('CONCLUSION_OR_PRIMARY_HYPOTHESIS');
    if (!limitations.length && !missingEvidence.length) missing.push('LIMITATIONS_OR_MISSING_EVIDENCE');
  } else {
    if (!primaryHypothesis) missing.push('PRIMARY_HYPOTHESIS');
    if (!rivalHypotheses.length) missing.push('RIVAL_HYPOTHESIS');
    if (!prediction) missing.push('PREDICTION');
    if (!expectedSignals.length) missing.push('EXPECTED_SIGNALS');
    if (!contradictionSignals.length) missing.push('CONTRADICTION_SIGNALS');
    if (!observationWindow) missing.push('OBSERVATION_WINDOW');
    if (!lastReturn || !observedReturn) missing.push('OBSERVED_RETURN');
    if (!lastContrast || !contrast) missing.push('CONTRAST');
    if (!lastContrast || lastContrastPayload.calibrationStatus !== 'CONTRAST_RECORDED') missing.push('CALIBRATED_CONTRAST');
    if (updatedConfidence === null) missing.push('UPDATED_CONFIDENCE');
    if (!outcome) missing.push('OUTCOME');
    if (!learningCandidate) missing.push('LEARNING_CANDIDATE');
  }
  if (klass === 'LONGITUDINAL' && !recurrenceAssessment) missing.push('RECURRENCE_ASSESSMENT');
  if (klass === 'INTERVENTION' && !requested.interventionRef && !requested.interventionDescription) missing.push('INTERVENTION_REFERENCE');

  const envelope = {
    contract: SFI_UNIVERSAL_CLOSURE_CONTRACT,
    closureClass: klass,
    primaryHypothesis,
    rivalHypotheses,
    supportingEvidence: [...new Set(supportingEvidence)],
    counterEvidence,
    missingEvidence,
    prediction,
    expectedSignals,
    contradictionSignals,
    observationWindow,
    observedReturn,
    contrast,
    residualError,
    updatedConfidence,
    outcome,
    recurrenceAssessment,
    learningCandidate,
    conclusion,
    limitations,
    interventionRef: requested.interventionRef ?? null,
    interventionDescription: requested.interventionDescription ?? null,
  };

  return {
    contract: SFI_UNIVERSAL_CLOSURE_CONTRACT,
    ready: missing.length === 0,
    missing,
    envelope,
    rule: klass === 'DESCRIPTIVE_DELIMITED'
      ? 'A prospectively delimited descriptive case may close without a future prediction only if its conclusion and uncertainty/limitations are explicit.'
      : 'Contrastable, longitudinal and intervention cases require persisted preregistration, an observed RETURN, verified evidence lineage, completed contrast and calibrated learning before closure. Request-scoped substitutes cannot satisfy those gates.',
  };
}
