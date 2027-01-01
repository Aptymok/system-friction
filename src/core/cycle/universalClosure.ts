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

// The opening policy, not the research class, selects whether an
// observation is needed. A caller may explicitly select a persisted report,
// but omitting that selector must never recreate a mandatory RETURN.
export function resolveUniversalClosureRequest(history:History,raw:unknown,now=new Date().toISOString()):Row {
  const requested=row(raw);
  const opening=history.opened??(history.events??[]).find(e=>row(e).event_name==='SFI_UNIVERSAL_CYCLE_OPENED');
  const frozen=row(eventPayload(opening).returnPolicy),validated=declareReturnPolicy(frozen);
  if(frozen.contract!==SFI_RETURN_REQUIREMENT_CONTRACT||!validated.ok)return requested;
  const policy=validated.policy;
  const observed=Boolean((history.returns??[]).length||(history.events??[]).some(e=>row(e).event_name==='SFI_UNIVERSAL_RETURN_RECORDED'));
  const calibrated=Boolean(getVerifiedLatestUniversalReturnContrast((history.events??[]).map(row)));
  const inferredDisposition=!policy.required&&policy.closureClass!=='DESCRIPTIVE_DELIMITED'&&!calibrated
    ?'RETROSPECTIVE_REPORTED'
    :policy.required&&!observed&&policy.observation&&Date.parse(policy.observation.closesAt)<=Date.parse(now)
      ?'INCONCLUSIVE':null;
  const disposition=requested.disposition??inferredDisposition;
  if(disposition!=='RETROSPECTIVE_REPORTED'&&disposition!=='INCONCLUSIVE')return requested;
  const report=[...(history.structuredResults??[])].reverse().find(e=>row(row(eventPayload(e).result).closureDisposition).kind===disposition);
  return {...requested,disposition,reportRef:requested.reportRef??text(row(report).event_id)};
}

// Methodological disposition is separate from a material RETURN and from
// calibration. A persisted same-project analysis can report a historical
// comparison, or document that an authorized observation window expired.
function assessNonReturnDisposition(history:History,requested:Row,now:string,evidenceRecords:unknown[]) {
  const kind=text(requested.disposition);
  if(kind!=='RETROSPECTIVE_REPORTED'&&kind!=='INCONCLUSIVE')return null;
  const opening=row(history.opened),identity=eventPayload(opening);
  const validated=declareReturnPolicy(identity.returnPolicy);
  const policy=validated.ok?validated.policy:null;
  const klass=policy?.closureClass??closureClass(requested.closureClass);
  const reportRef=text(requested.reportRef);
  const report=(history.events??[]).map(row).find(e=>e.event_id===reportRef&&e.event_name==='SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED');
  const reportPayload=eventPayload(report),result=row(reportPayload.result),disposition=row(result.closureDisposition);
  const missing:string[]=[];
  if(!policy||row(identity.returnPolicy).contract!==SFI_RETURN_REQUIREMENT_CONTRACT)missing.push('DECLARED_RETURN_POLICY');
  if(requested.closureClass!==undefined&&requested.closureClass!==klass)missing.push('RETURN_POLICY_CLASS_MISMATCH');
  const recordedReturn=latest(history.returns)??latest((history.events??[]).filter(e=>row(e).event_name==='SFI_UNIVERSAL_RETURN_RECORDED'));
  if(kind==='INCONCLUSIVE'&&recordedReturn)missing.push('EXISTING_RETURN_REQUIRES_CONTRAST');
  if(!report||!reportRef||!text(report.hash_self)||!text(identity.projectId)||!text(identity.tenantId)||reportPayload.cycleId!==history.cycleId||
    reportPayload.tenantId!==identity.tenantId||reportPayload.projectId!==identity.projectId||
    reportPayload.objectKey!==identity.objectKey||reportPayload.openingEventId!==opening.event_id||
    reportPayload.admissionMode!=='CYCLE_LINKED'||!stringList(report.lineage).includes(String(opening.event_id))||
    disposition.kind!==kind)missing.push('PERSISTED_SCOPED_DISPOSITION_REPORT');
  const conclusion=text(disposition.conclusion),limitations=stringList(disposition.limitations),missingEvidence=stringList(disposition.missingEvidence);
  if(!text(disposition.method))missing.push('REPORTED_METHOD');
  if(!conclusion)missing.push('CONCLUSION');
  if(!limitations.length)missing.push('LIMITATIONS');
  const evidenceRefs=stringList(disposition.evidenceRefs);
  const verified=evidenceRefs.filter(ref=>evidenceRecords.map(row).some(e=>{
    const ep=eventPayload(e);
    return e.event_id===ref&&!!text(e.hash_self)&&['observed','imported','extracted','canonical'].includes(String(e.epistemic_class))&&
      !String(e.event_name).startsWith('SFI_UNIVERSAL_RETURN_')&&
      !String(e.event_name).startsWith('SFI_UNIVERSAL_CLOSURE_')&&
      ep.tenantId===identity.tenantId&&
      (ep.projectId===undefined||ep.projectId===identity.projectId)&&
      Number(e.sequence)<Number(report?.sequence)&&stringList(report?.lineage).includes(ref);
  }));
  const historical=kind==='RETROSPECTIVE_REPORTED';
  if(historical){
    if(policy?.required!==false||klass==='DESCRIPTIVE_DELIMITED')missing.push('RETROSPECTIVE_OPTIONAL_EMPIRICAL_POLICY');
    if(!text(disposition.primaryHypothesis)||!stringList(disposition.rivalHypotheses).length)missing.push('HYPOTHESIS_AND_RIVAL');
    if(Object.keys(row(disposition.comparison)).length<2)missing.push('REPORTED_COMPARISON');
    if(!verified.length||verified.length!==evidenceRefs.length)missing.push('PERSISTED_OBSERVATION_LINEAGE');
    if(klass==='LONGITUDINAL'&&!text(disposition.recurrenceAssessment))missing.push('REPORTED_RECURRENCE_ASSESSMENT');
    if(klass==='INTERVENTION'&&!verified.includes(text(disposition.interventionRef)??''))missing.push('PERSISTED_INTERVENTION_REFERENCE');
  }else{
    if(policy?.required!==true||!policy.observation)missing.push('REQUIRED_OBSERVATION_POLICY');
    const end=Date.parse(policy?.observation?.closesAt??''),checked=Date.parse(text(disposition.checkedAt)??''),receipt=Date.parse(text(reportPayload.receivedAt)??'');
    if(!Number.isFinite(end)||!Number.isFinite(checked)||!Number.isFinite(receipt)||end>Date.parse(now)||checked<end||checked>receipt||receipt>Date.parse(now))missing.push('OBSERVATION_WINDOW_EXPIRED_AND_CHECK_DOCUMENTED');
    if(text(disposition.checkedSource)!==policy?.observation?.source)missing.push('DECLARED_SOURCE_CHECK');
    if(!missingEvidence.length)missing.push('MISSING_OBSERVATION_DOCUMENTED');
  }
  return {contract:SFI_UNIVERSAL_CLOSURE_CONTRACT,ready:missing.length===0,missing,
    envelope:{contract:SFI_UNIVERSAL_CLOSURE_CONTRACT,closureClass:klass,disposition:kind,reportRef,
      primaryHypothesis:historical?text(disposition.primaryHypothesis):null,rivalHypotheses:historical?stringList(disposition.rivalHypotheses):[],
      supportingEvidence:[...new Set(verified)],counterEvidence:[],missingEvidence,prediction:null,
      expectedSignals:policy?.observation?.expectedSignals??[],contradictionSignals:policy?.observation?.contradictionSignals??[],
      observationWindow:policy?.observation?{opensAt:policy.observation.opensAt,closesAt:policy.observation.closesAt}:null,
      observedReturn:historical?eventPayload(recordedReturn).outcome??null:null,contrast:historical?{status:'REPORTED_NOT_CALIBRATED',comparison:row(disposition.comparison),method:text(disposition.method)}:null,
      residualError:null,updatedConfidence:null,outcome:null,recurrenceAssessment:historical?text(disposition.recurrenceAssessment):null,learningCandidate:null,conclusion,limitations,
      interventionRef:historical?text(disposition.interventionRef):null,interventionDescription:historical?text(disposition.interventionDescription):null,returnPolicy:policy},
    rule:historical?'Close the historical comparison as reported, without manufacturing a prospective RETURN or calibration.':'Dispose as inconclusive only after the frozen observation window and a persisted check of the declared source; the required RETURN remains unobserved.'};
}

export function assessUniversalClosure(input: {
  history: History;
  requested?: unknown;
  evidenceRefs?: string[];
  assessedAt?:string;
  verifiedEvidenceRecords?:unknown[];
}) {
  const now=input.assessedAt??new Date().toISOString();
  const requested = resolveUniversalClosureRequest(input.history,input.requested,now);
  const alternative=assessNonReturnDisposition(input.history,requested,now,input.verifiedEvidenceRecords??[]);
  if(alternative)return alternative;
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
  const observedReturn = empirical || declaredClass ? returnPayload.outcome ?? null : requested.observedReturn ?? returnPayload.outcome ?? null;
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
  const outcome = empirical || declaredClass ? returnPayload.outcome ?? null : requested.outcome ?? observedReturn ?? null;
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
  if(requested.disposition!==undefined&&requested.disposition!==null)missing.push('INVALID_CLOSURE_DISPOSITION');
  const frozenPolicy=row(eventPayload(input.history.opened).returnPolicy);
  if(frozenPolicy.contract===SFI_RETURN_REQUIREMENT_CONTRACT&&!declareReturnPolicy(frozenPolicy).ok)missing.push('DECLARED_RETURN_POLICY');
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
    disposition:null, reportRef:null,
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
