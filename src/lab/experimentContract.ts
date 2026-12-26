export const METHOD_LAB_EXPERIMENT_CONTRACT_VERSION = 'SFI-METHOD-LAB-EXPERIMENT-1.0' as const;

export const METHOD_LAB_EXPERIMENT_TYPES = [
  'SIMULATION',
  'REPLAY',
  'REENTRY',
  'COUNTERFACTUAL',
  'MODEL_COMPARISON',
  'PASSPORT_COMPARISON',
  'TWIN_COMPARISON',
  'INTERVENTION_DESIGN',
  'OBSERVATIONAL',
] as const;

export type MethodLabExperimentType = (typeof METHOD_LAB_EXPERIMENT_TYPES)[number];
export type MethodLabExperimentResultEpistemicClass = 'SIMULATED' | 'DERIVED' | 'OBSERVED';

/** Finite equal-prior paired-corpus bound; not observed classifier accuracy. */
export function balancedPairedContentCeiling(total:number,changed:number):number|null {
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(changed)||total<=0||changed<0||changed>total)return null;
  return (1+changed/total)/2;
}

export type InstrumentIdentifiabilityPlan = {
  estimand:string;
  strategy:'DIRECT_OBSERVATION'|'MODEL_BASED_ESTIMATION';
  observationMapping:string;
  assumptions:string[];
  rivalExplanations:string[];
  discriminatingObservations:string[];
  criterion:{metric:string;unit:string;comparison:'AT_MOST'|'AT_LEAST';threshold:number};
};

/** Separate identification diagnostic. A supplied receipt is not itself verification. */
export type InstrumentIdentifiabilityEvidence = {
  referenceRef:string; referenceHash:string; lineageRoots:string[];
  scope:string; measurand:string; unit:string; estimand:string;
  strategy:InstrumentIdentifiabilityPlan['strategy'];
  structuralAssessment:'DISTINGUISHABLE_UNDER_DECLARED_MODEL'|'OBSERVATIONALLY_EQUIVALENT'|'UNKNOWN'|'NOT_APPLICABLE_DIRECT_OBSERVATION';
  structuralAssessmentRef?:string;
  commonSupport:'ADEQUATE'|'ABSENT'|'UNKNOWN'|'NOT_APPLICABLE_DIRECT_OBSERVATION';
  commonSupportRef?:string;
  observations:Array<{description:string;referenceRef:string}>;
  metric:string; metricUnit:string; value:number|null; uncertainty:number|null; traceabilityRef:string;
  sourceKind:'OBSERVED_REFERENCE';
  observedAt:string; availableAt:string; capturedAt:string;
};

export type RealityGroundingPlan = {
  claim:string; measurand:string; unit:string; scope:string;
  claimType:'DESCRIPTIVE'|'PREDICTIVE'|'CAUSAL';
  // Roots of sources used to construct the indicator/model; shared origins
  // cannot be treated as independent even under different record identifiers.
  independenceBoundary:string[];
  constructionHashes?:string[];
  reviewerSeparationRequired:true;
  /** Optional for historical compatibility and exploratory work, mandatory for readiness. */
  identifiability?:InstrumentIdentifiabilityPlan;
  criteria:Array<{level:1|2|3|4|5; method:string; metric:string; unit:string;
    comparison:'AT_MOST'|'AT_LEAST'; threshold:number}>;
};
export type RealityGroundingEvidence = {
  level:1|2|3|4|5; referenceRef:string; referenceHash:string; lineageRoots:string[];
  scope:string; measurand:string; unit:string; metric:string; metricUnit:string;
  value:number; uncertainty:number; traceabilityRef:string;
  sourceKind:'OBSERVED_REFERENCE';
  testKind:'OPERATIONAL_DEFINITION'|'CONVERGENT_MEASUREMENT'|'DISCRIMINANT_CONTROL'|'PROSPECTIVE_OUTCOME'|'INTERVENTION_RESULT';
  interventionRef?:string;
  controlEvidenceRef?:string;
  observedAt:string;availableAt:string;capturedAt:string;
};
type GroundingContext = {
  cutoff:string;asOf:string;constructionRefs:string[];constructionHashes:string[];returnRefs:string[];
};

export function parseRealityGroundingPlan(value:unknown):RealityGroundingPlan|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const p=value as RealityGroundingPlan;
  const text=(v:unknown)=>typeof v==='string'&&Boolean(v.trim());
  const n=p.claimType==='CAUSAL'?5:p.claimType==='PREDICTIVE'?4:p.claimType==='DESCRIPTIVE'?3:0;
  if(!n||![p.claim,p.measurand,p.unit,p.scope].every(text)||p.reviewerSeparationRequired!==true||
    !Array.isArray(p.independenceBoundary)||!p.independenceBoundary.length||!p.independenceBoundary.every(text)||
    new Set(p.independenceBoundary).size!==p.independenceBoundary.length||
    p.constructionHashes!==undefined&&(!Array.isArray(p.constructionHashes)||p.constructionHashes.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/i.test(x)))||
    p.identifiability!==undefined&&!validIdentificationPlan(p.identifiability,p.claimType)||
    !Array.isArray(p.criteria)||p.criteria.length!==n||
    !Array.from({length:n},(_,i)=>i+1).every(level=>p.criteria.filter(c=>c?.level===level&&text(c.method)&&text(c.metric)&&text(c.unit)&&
      ['AT_MOST','AT_LEAST'].includes(c.comparison)&&Number.isFinite(c.threshold)).length===1))return null;
  return p;
}

const identificationText=(v:unknown):v is string=>typeof v==='string'&&Boolean(v.trim());
const identificationRefs=(v:unknown):v is string[]=>Array.isArray(v)&&v.length>0&&v.every(identificationText)&&new Set(v).size===v.length;
const identificationDigest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v);
const identificationInstant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
function validIdentificationPlan(value:unknown,claimType:RealityGroundingPlan['claimType']):value is InstrumentIdentifiabilityPlan {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as InstrumentIdentifiabilityPlan;
  return (p.strategy==='MODEL_BASED_ESTIMATION'||p.strategy==='DIRECT_OBSERVATION'&&claimType==='DESCRIPTIVE')&&
    [p.estimand,p.observationMapping,p.criterion?.metric,p.criterion?.unit].every(identificationText)&&
    identificationRefs(p.assumptions)&&identificationRefs(p.rivalExplanations)&&identificationRefs(p.discriminatingObservations)&&
    ['AT_MOST','AT_LEAST'].includes(p.criterion?.comparison)&&Number.isFinite(p.criterion?.threshold);
}

/** Boolean conjunction used by the read-only admission projection. */
export function instrumentClaimReady(levelContrastReady:boolean, identificationReady:boolean):boolean{
  return levelContrastReady&&identificationReady;
}

type IdentificationStatus='UNASSESSED'|'INCONCLUSIVE'|'NO_COMMON_SUPPORT'|'STRUCTURAL_NONIDENTIFICATION_REPORTED'|'IDENTIFICATION_CRITERION_REFUTED'|'READY_FOR_INDEPENDENT_REVIEW';

/** Identification, support, and measured discrimination are separate gates.
 * No submitted diagnostic, theorem, or source metadata proves its own validity. */
function assessInstrumentIdentifiability(plan:RealityGroundingPlan|null|undefined,evidence:InstrumentIdentifiabilityEvidence|undefined,
    groundingEvidence:RealityGroundingEvidence[],context:GroundingContext){
  const base={structuralProofVerified:false as const,empiricalCalibrationValidated:false as const,
    reviewerIndependenceVerified:false as const,canonicalMutation:false as const};
  const assessment=(status:IdentificationStatus,reasons:string[],structuralAssessment:InstrumentIdentifiabilityEvidence['structuralAssessment']|null=null,
      commonSupport:InstrumentIdentifiabilityEvidence['commonSupport']|null=null)=>({...base,status,reasons,structuralAssessment,commonSupport,
    plan:plan?.identifiability??null,reference:evidence??null});
  const p=plan?.identifiability;
  if(!plan||!p)return assessment('UNASSESSED',['IDENTIFIABILITY_PLAN_REQUIRED_FOR_ALL_INSTRUMENT_CLAIMS']);
  if(!validIdentificationPlan(p,plan.claimType))return assessment('UNASSESSED',['INVALID_IDENTIFIABILITY_PLAN']);
  if(!evidence||typeof evidence!=='object'||Array.isArray(evidence))return assessment('UNASSESSED',['INDEPENDENT_IDENTIFICATION_RECEIPT_REQUIRED']);
  const e=evidence;
  const reasons:string[]=[];
  const groundRefs=new Set(groundingEvidence.map(r=>r?.referenceRef));
  const roots=new Set(plan.independenceBoundary);
  const construction=new Set(context.constructionRefs);
  const constructionHashes=new Set([...context.constructionHashes,...(plan.constructionHashes??[])].map(h=>h.toLowerCase()));
  const separateRef=(r:unknown)=>identificationText(r)&&context.returnRefs.includes(r)&&!construction.has(r)&&!groundRefs.has(r)&&!roots.has(r);
  if(!separateRef(e.referenceRef)||!identificationDigest(e.referenceHash)||!identificationRefs(e.lineageRoots)||
     !identificationText(e.traceabilityRef)||e.sourceKind!=='OBSERVED_REFERENCE')reasons.push('UNVERIFIABLE_OR_UNLINKED_IDENTIFICATION_RECEIPT');
  if(identificationDigest(e.referenceHash)&&(constructionHashes.has(e.referenceHash.toLowerCase())||
      groundingEvidence.some(r=>identificationDigest(r?.referenceHash)&&r.referenceHash.toLowerCase()===e.referenceHash.toLowerCase()))||
    Array.isArray(e.lineageRoots)&&e.lineageRoots.some(r=>roots.has(r)||construction.has(r)))reasons.push('CIRCULAR_OR_REUSED_IDENTIFICATION_MATERIAL');
  if(e.scope!==plan.scope||e.measurand!==plan.measurand||e.unit!==plan.unit||e.estimand!==p.estimand||e.strategy!==p.strategy||
    e.metric!==p.criterion.metric||e.metricUnit!==p.criterion.unit)reasons.push('IDENTIFICATION_TARGET_OR_CRITERION_MISMATCH');
  const numeric=typeof e.value==='number'&&typeof e.uncertainty==='number'&&Number.isFinite(e.value)&&Number.isFinite(e.uncertainty)&&e.uncertainty>=0&&Number.isFinite(e.value+e.uncertainty)&&Number.isFinite(e.value-e.uncertainty);
  if(!numeric&&!(e.value===null&&e.uncertainty===null))reasons.push('IDENTIFICATION_UNCERTAINTY_INVALID');
  if(!identificationInstant(e.observedAt)||!identificationInstant(e.availableAt)||!identificationInstant(e.capturedAt)||
     Date.parse(e.observedAt)>Date.parse(e.availableAt)||Date.parse(e.availableAt)>Date.parse(e.capturedAt)||
     Date.parse(e.capturedAt)>Date.parse(context.asOf)||
     (plan.claimType!=='DESCRIPTIVE'&&Date.parse(e.observedAt)<=Date.parse(context.cutoff)))reasons.push('INVALID_IDENTIFICATION_CLOCK');
  const direct=p.strategy==='DIRECT_OBSERVATION';
  const observationRefs=Array.isArray(e.observations)?e.observations.map(x=>x?.referenceRef):[];
  // A valid negative support/structural receipt may lack actual discriminating observations.
  // Missing observations block positive admission; they do not erase recorded nonidentification.
  const observationCoverage=Array.isArray(e.observations)&&p.discriminatingObservations.every(d=>e.observations.filter(x=>x?.description===d&&separateRef(x.referenceRef)).length===1);
  if(!Array.isArray(e.observations)||e.observations.some(x=>!x||!p.discriminatingObservations.includes(x.description)||!separateRef(x.referenceRef))||
    new Set(observationRefs).size!==observationRefs.length||observationRefs.includes(e.referenceRef))reasons.push('DISCRIMINATING_OBSERVATIONS_NOT_DISTINCT_OR_LINKED');
  if(direct){
    if(e.structuralAssessment!=='NOT_APPLICABLE_DIRECT_OBSERVATION'||e.commonSupport!=='NOT_APPLICABLE_DIRECT_OBSERVATION')
      reasons.push('DIRECT_OBSERVATION_IDENTIFICATION_MODE_MISMATCH');
  }else{
    if(!['DISTINGUISHABLE_UNDER_DECLARED_MODEL','OBSERVATIONALLY_EQUIVALENT','UNKNOWN'].includes(e.structuralAssessment)||
       !['ADEQUATE','ABSENT','UNKNOWN'].includes(e.commonSupport))reasons.push('INVALID_STRUCTURAL_OR_SUPPORT_ASSESSMENT');
    if(e.structuralAssessment!=='UNKNOWN'&&!separateRef(e.structuralAssessmentRef)||
       e.commonSupport!=='UNKNOWN'&&!separateRef(e.commonSupportRef)||
       typeof e.structuralAssessmentRef==='string'&&(e.structuralAssessmentRef===e.referenceRef||observationRefs.includes(e.structuralAssessmentRef))||
       typeof e.commonSupportRef==='string'&&(e.commonSupportRef===e.referenceRef||e.commonSupportRef===e.structuralAssessmentRef||observationRefs.includes(e.commonSupportRef)))
      reasons.push('MISSING_OR_REUSED_STRUCTURAL_OR_SUPPORT_RECEIPT');
  }
  if(reasons.length)return assessment('UNASSESSED',reasons);
  const verdict=(status:IdentificationStatus,reasons:string[])=>assessment(status,reasons,e.structuralAssessment,e.commonSupport);
  if(e.structuralAssessment==='OBSERVATIONALLY_EQUIVALENT')
    return verdict('STRUCTURAL_NONIDENTIFICATION_REPORTED',['ALTERNATIVES_REPORTED_OBSERVATIONALLY_EQUIVALENT_UNDER_DECLARED_MODEL']);
  if(e.commonSupport==='ABSENT')return verdict('NO_COMMON_SUPPORT',['OUTSIDE_DECLARED_MODEL_OR_CONTRAST_SUPPORT']);
  if(!numeric||!observationCoverage)return verdict('INCONCLUSIVE',['DISCRIMINATING_OBSERVATIONS_OR_UNCERTAINTY_NOT_OBSERVED']);
  const lo=e.value!-e.uncertainty!,hi=e.value!+e.uncertainty!,limit=p.criterion.threshold;
  const decision=p.criterion.comparison==='AT_MOST'?(hi<=limit?'SUPPORTS':lo>limit?'REFUTES':'INCONCLUSIVE'):
    (lo>=limit?'SUPPORTS':hi<limit?'REFUTES':'INCONCLUSIVE');
  if(decision==='REFUTES')return verdict('IDENTIFICATION_CRITERION_REFUTED',['INTERVAL_FAILS_DECLARED_DISCRIMINATING_CRITERION']);
  if(decision==='INCONCLUSIVE'||e.structuralAssessment==='UNKNOWN'||e.commonSupport==='UNKNOWN')
    return verdict('INCONCLUSIVE',['INTERVAL_OR_MODEL_SUPPORT_DOES_NOT_ESTABLISH_IDENTIFICATION']);
  return verdict('READY_FOR_INDEPENDENT_REVIEW',['DECLARED_IDENTIFICATION_DIAGNOSTIC_SATISFIES_CRITERION_NOT_EMPIRICAL_CALIBRATION']);
}

/** This checks a dossier, not the truth of a sensor or the independence of a
 * reviewer. It cannot grant canon/validation. A negative is retained even
 * when higher-level claims remain unsupported; unknown is never a zero. */
export function assessRealityGrounding(
  plan:RealityGroundingPlan|null|undefined,evidence:RealityGroundingEvidence[],context:GroundingContext,identificationEvidence?:InstrumentIdentifiabilityEvidence,
){
  const boundary={validated:false as const,causalMechanismValidated:false as const,
    sourceTraceabilityVerified:false as const,reviewerIndependenceVerified:false as const,canonicalMutation:false as const};
  const empty=(status:'UNASSESSED'|'NOT_VALIDATED',reason:string)=>({...boundary,status,levelContrastStatus:status,reason,requiredLevels:0,consecutiveSatisfiedLevels:0,levels:[],identifiability:assessInstrumentIdentifiability(undefined,identificationEvidence,[],{cutoff:'',asOf:'',constructionRefs:[],constructionHashes:[],returnRefs:[]})});
  const nonempty=(v:unknown):v is string=>typeof v==='string'&&Boolean(v.trim());
  const instant=(v:unknown)=>nonempty(v)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
  const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v);
  const refs=(a:unknown):a is string[]=>Array.isArray(a)&&a.length>0&&a.every(nonempty)&&new Set(a).size===a.length;
  if(!plan)return empty('UNASSESSED','NO_GROUNDING_PLAN_REGISTERED');
  const n=plan.claimType==='CAUSAL'?5:plan.claimType==='PREDICTIVE'?4:plan.claimType==='DESCRIPTIVE'?3:0;
  if(!parseRealityGroundingPlan(plan)||!n||![plan.claim,plan.measurand,plan.unit,plan.scope].every(nonempty)||
    plan.reviewerSeparationRequired!==true||!refs(plan.independenceBoundary)||
    !Array.isArray(plan.criteria)||!Array.isArray(evidence)||!instant(context.cutoff)||!instant(context.asOf)||
    Date.parse(context.cutoff)>Date.parse(context.asOf)||
    !Array.isArray(context.constructionRefs)||!context.constructionRefs.every(nonempty)||!Array.isArray(context.constructionHashes)||!context.constructionHashes.every(nonempty)||!Array.isArray(context.returnRefs)||!context.returnRefs.every(nonempty))
    return empty('NOT_VALIDATED','MALFORMED_OR_UNBOUNDED_GROUNDING_PLAN');
  const roots=new Set(plan.independenceBoundary);
  const usedRefs=new Set(context.constructionRefs);
  const usedHashes=new Set([...context.constructionHashes,...(plan.constructionHashes??[])].map(v=>v.toLowerCase()));
  const levels=Array.from({length:n},(_,index)=>{
    const level=index+1;
    const criteria=plan.criteria.filter(c=>c?.level===level);
    const matches=evidence.filter(e=>e?.level===level);
    const reasons:string[]=[];
    const c=criteria[0],e=matches[0];
    if(criteria.length!==1||!c||![c.method,c.metric,c.unit].every(nonempty)||
      !['AT_MOST','AT_LEAST'].includes(c.comparison)||!Number.isFinite(c.threshold))reasons.push('MISSING_OR_AMBIGUOUS_PREREGISTERED_CRITERION');
    if(matches.length!==1||!e)reasons.push('MISSING_OR_AMBIGUOUS_REFERENCE_RECEIPT');
    if(e){
      if(!nonempty(e.referenceRef)||!digest(e.referenceHash)||!refs(e.lineageRoots)||
        !nonempty(e.traceabilityRef)||e.sourceKind!=='OBSERVED_REFERENCE')reasons.push('UNVERIFIABLE_REFERENCE_METADATA');
      if(!context.returnRefs.includes(e.referenceRef))reasons.push('REFERENCE_NOT_LINKED_TO_OBSERVED_RETURN');
      const expectedKind=['OPERATIONAL_DEFINITION','CONVERGENT_MEASUREMENT','DISCRIMINANT_CONTROL','PROSPECTIVE_OUTCOME','INTERVENTION_RESULT'][index];
      if(e.testKind!==expectedKind)reasons.push('REFERENCE_TEST_KIND_MISMATCH');
      if(level>=4&&evidence.some(previous=>previous?.level<level&&
        (previous.referenceRef===e.referenceRef||digest(previous.referenceHash)&&digest(e.referenceHash)&&previous.referenceHash.toLowerCase()===e.referenceHash.toLowerCase())))
        reasons.push('OUTCOME_REUSED_FROM_EARLIER_LEVEL');
      if(level===5&&(!nonempty(e.interventionRef)||!nonempty(e.controlEvidenceRef)||
        e.interventionRef===e.controlEvidenceRef||e.controlEvidenceRef===e.referenceRef||
        !context.returnRefs.includes(e.interventionRef)||!context.returnRefs.includes(e.controlEvidenceRef)))
        reasons.push('INTERVENTION_AND_CONTROL_EVIDENCE_REQUIRED');

      if(usedRefs.has(e.referenceRef)||digest(e.referenceHash)&&usedHashes.has(e.referenceHash.toLowerCase())||
        Array.isArray(e.lineageRoots)&&e.lineageRoots.some(root=>roots.has(root)||usedRefs.has(root)))reasons.push('CIRCULAR_REFERENCE_LINEAGE');
      if(e.scope!==plan.scope||e.measurand!==plan.measurand||e.unit!==plan.unit||e.metric!==c?.metric||e.metricUnit!==c?.unit)
        reasons.push('REFERENCE_TARGET_OR_UNIT_MISMATCH');
      if(!Number.isFinite(e.value)||!Number.isFinite(e.uncertainty)||e.uncertainty<0||
        !Number.isFinite(e.value+e.uncertainty)||!Number.isFinite(e.value-e.uncertainty))reasons.push('UNKNOWN_OR_INVALID_UNCERTAINTY');
      if(!instant(e.observedAt)||!instant(e.availableAt)||!instant(e.capturedAt)||
        Date.parse(e.observedAt)>Date.parse(e.availableAt)||Date.parse(e.availableAt)>Date.parse(e.capturedAt)||
        Date.parse(e.capturedAt)>Date.parse(context.asOf))reasons.push('REFERENCE_CLOCK_INVALID');
      if(level>=4&&Date.parse(e.observedAt)<=Date.parse(context.cutoff))reasons.push('REFERENCE_NOT_AFTER_FROZEN_CUTOFF');
    }
    let decision:'SUPPORTS'|'REFUTES'|'INCONCLUSIVE'|'UNASSESSED'='UNASSESSED';
    if(!reasons.length&&c&&e){
      const low=e.value-e.uncertainty,high=e.value+e.uncertainty;
      decision=c.comparison==='AT_MOST'?(high<=c.threshold?'SUPPORTS':low>c.threshold?'REFUTES':'INCONCLUSIVE'):
        (low>=c.threshold?'SUPPORTS':high<c.threshold?'REFUTES':'INCONCLUSIVE');
    }
    return {level,decision,reasons,criterion:c??null,reference:e??null};
  });
  let consecutiveSatisfiedLevels=0;
  for(const level of levels){if(level.decision!=='SUPPORTS')break;consecutiveSatisfiedLevels++;}
  const refuted=levels.some(l=>l.decision==='REFUTES');
  const levelContrastStatus=refuted?'REFUTATION_RECORDED_REVIEW_REQUIRED' as const:
    consecutiveSatisfiedLevels===n?'READY_FOR_INDEPENDENT_REVIEW' as const:'NOT_VALIDATED' as const;
  const identifiability=assessInstrumentIdentifiability(plan,identificationEvidence,evidence,context);
  return {...boundary,requiredLevels:n,consecutiveSatisfiedLevels,levels,levelContrastStatus,identifiability,
    status:refuted||identifiability.status==='IDENTIFICATION_CRITERION_REFUTED'?'REFUTATION_RECORDED_REVIEW_REQUIRED' as const:
      instrumentClaimReady(levelContrastStatus==='READY_FOR_INDEPENDENT_REVIEW',identifiability.status==='READY_FOR_INDEPENDENT_REVIEW')?'READY_FOR_INDEPENDENT_REVIEW' as const:'NOT_VALIDATED' as const,
    reason:'Dossier-level interval contrast only. Independent metrological and methodological review is required; no automatic empirical or causal certification.',
  };
}

export type MethodLabExperimentPreregistration = {
  contractVersion: typeof METHOD_LAB_EXPERIMENT_CONTRACT_VERSION;
  experimentId: string;
  experimentType: MethodLabExperimentType;
  METHOD: {
    methodId: string;
    version: string;
    description: string;
  };
  HYPOTHESIS: {
    statement: string;
    nullStatement: string | null;
  };
  T0: {
    cutoff: string;
    timezone: string | null;
    frozenInputRefs: string[];
  };
  POPULATION_SYSTEM: {
    kind: 'POPULATION' | 'SYSTEM';
    ref: string;
    description: string;
  };
  INPUTS: Array<{
    ref: string;
    role: 'EVIDENCE' | 'CONTEXT' | 'PARAMETER' | 'MODEL' | 'PASSPORT' | 'TWIN_STATE';
    epistemicClass: 'OBSERVED' | 'DECLARED' | 'DERIVED' | 'INFERRED' | 'SIMULATED' | 'MISSING';
  }>;
  CONTROL: {
    kind: 'CONTROL' | 'NONE';
    description: string;
    inputRefs: string[];
  };
  VARIANTS: Array<{
    variantId: string;
    description: string;
    changes: Record<string, unknown>;
  }>;
  EXPECTED_SIGNAL: {
    description: string;
    measures: string[];
  };
  FALSIFICATION: {
    condition: string;
    requiredEvidence: string[];
  };
  STOPPING_RULE: {
    condition: string;
    maxExecutions: number | null;
  };
  RETURN_WINDOW: {
    opensAt: string;
    closesAt: string | null;
    required: boolean;
    basis?: 'CHRONOLOGY' | 'PHENOMENON_CONDITION';
    condition?: string | null;
  };
  REALITY_GROUNDING?: RealityGroundingPlan;
  preregisteredAt: string;
  preregisteredBy: string | null;
  canonicalMutation: false;
};

export type MethodLabRealityReturn = {
  source: 'REALITY';
  observedAt: string;
  evidenceRefs: string[];
  outcome: Record<string, unknown>;
};

export type MethodLabExperimentRunArtifacts = {
  PREREGISTERED: {
    preregistrationRef: string;
    preregistrationHash: string;
  };
  EXECUTED: {
    runId: string;
    experimentId: string;
    experimentType: MethodLabExperimentType;
    startedAt: string;
    finishedAt: string;
    provider: string | null;
    model: string | null;
    passportRef: string | null;
    twinStateRef: string | null;
    seed: string | number | null;
  };
  RESULT: {
    epistemicClass: MethodLabExperimentResultEpistemicClass;
    payload: Record<string, unknown>;
    evidenceRefs: string[];
    resultHash: string;
  };
  CONTRAST: {
    status: 'PENDING_RETURN' | 'AVAILABLE' | 'NOT_APPLICABLE';
    payload: Record<string, unknown> | null;
    realityReturn: MethodLabRealityReturn | null;
    groundingEvidence?:RealityGroundingEvidence[];
    identifiabilityEvidence?:InstrumentIdentifiabilityEvidence;
    groundingRecordedAt?:string;
  };
  LIMITATIONS: string[];
  REPRODUCIBILITY_RECEIPT: {
    contractVersion: typeof METHOD_LAB_EXPERIMENT_CONTRACT_VERSION;
    codeRef: string;
    preregistrationHash: string;
    inputHash: string;
    resultHash: string;
    executorRefs: string[];
    createdAt: string;
  };
};

export type MethodLabExperimentRun = {
  contractVersion: typeof METHOD_LAB_EXPERIMENT_CONTRACT_VERSION;
  artifacts: MethodLabExperimentRunArtifacts;
  canonicalMutation: false;
  observationBoundary: 'SIMULATION_NEVER_INHERITS_OBSERVED';
};

function assertIso(value: string, field: string) {
  if (!value || Number.isNaN(Date.parse(value))) throw new Error(`METHOD_LAB_EXPERIMENT_INVALID_${field.toUpperCase()}`);
}

function assertNonEmpty(value: string, field: string) {
  if (!value.trim()) throw new Error(`METHOD_LAB_EXPERIMENT_INVALID_${field.toUpperCase()}`);
}

function assertUniqueRefs(values: string[], field: string) {
  const normalized = values.map((value) => value.trim()).filter(Boolean);
  if (normalized.length !== values.length || new Set(normalized).size !== normalized.length) {
    throw new Error(`METHOD_LAB_EXPERIMENT_INVALID_${field.toUpperCase()}`);
  }
}

export function assertMethodLabExperimentPreregistration(value: MethodLabExperimentPreregistration) {
  if (value.contractVersion !== METHOD_LAB_EXPERIMENT_CONTRACT_VERSION) throw new Error('METHOD_LAB_EXPERIMENT_CONTRACT_VERSION_INVALID');
  if (!METHOD_LAB_EXPERIMENT_TYPES.includes(value.experimentType)) throw new Error('METHOD_LAB_EXPERIMENT_TYPE_INVALID');
  assertNonEmpty(value.experimentId, 'experiment_id');
  assertNonEmpty(value.METHOD.methodId, 'method_id');
  assertNonEmpty(value.METHOD.version, 'method_version');
  assertNonEmpty(value.METHOD.description, 'method_description');
  assertNonEmpty(value.HYPOTHESIS.statement, 'hypothesis');
  assertIso(value.T0.cutoff, 't0');
  assertUniqueRefs(value.T0.frozenInputRefs, 't0_frozen_input_refs');
  assertNonEmpty(value.POPULATION_SYSTEM.ref, 'population_system_ref');
  assertNonEmpty(value.POPULATION_SYSTEM.description, 'population_system_description');
  if (value.INPUTS.length === 0) throw new Error('METHOD_LAB_EXPERIMENT_INPUTS_REQUIRED');
  assertUniqueRefs(value.INPUTS.map((item) => item.ref), 'input_refs');
  assertUniqueRefs(value.CONTROL.inputRefs, 'control_input_refs');
  assertNonEmpty(value.CONTROL.description, 'control_description');
  if (value.VARIANTS.length === 0) throw new Error('METHOD_LAB_EXPERIMENT_VARIANT_REQUIRED');
  assertUniqueRefs(value.VARIANTS.map((item) => item.variantId), 'variant_ids');
  for (const variant of value.VARIANTS) assertNonEmpty(variant.description, 'variant_description');
  assertNonEmpty(value.EXPECTED_SIGNAL.description, 'expected_signal');
  if (value.EXPECTED_SIGNAL.measures.length === 0) throw new Error('METHOD_LAB_EXPERIMENT_EXPECTED_SIGNAL_MEASURE_REQUIRED');
  assertUniqueRefs(value.EXPECTED_SIGNAL.measures, 'expected_signal_measures');
  assertNonEmpty(value.FALSIFICATION.condition, 'falsification');
  assertUniqueRefs(value.FALSIFICATION.requiredEvidence, 'falsification_required_evidence');
  assertNonEmpty(value.STOPPING_RULE.condition, 'stopping_rule');
  if (value.STOPPING_RULE.maxExecutions !== null && (!Number.isInteger(value.STOPPING_RULE.maxExecutions) || value.STOPPING_RULE.maxExecutions < 1)) {
    throw new Error('METHOD_LAB_EXPERIMENT_MAX_EXECUTIONS_INVALID');
  }
  assertIso(value.RETURN_WINDOW.opensAt, 'return_window_opens_at');
  const returnBasis = value.RETURN_WINDOW.basis ?? 'CHRONOLOGY';
  if (value.RETURN_WINDOW.closesAt !== null) assertIso(value.RETURN_WINDOW.closesAt, 'return_window_closes_at');
  if (returnBasis === 'CHRONOLOGY' && value.RETURN_WINDOW.closesAt === null) throw new Error('METHOD_LAB_EXPERIMENT_RETURN_WINDOW_CLOSE_REQUIRED');
  if (returnBasis === 'PHENOMENON_CONDITION') assertNonEmpty(value.RETURN_WINDOW.condition ?? '', 'return_window_condition');
  if (value.RETURN_WINDOW.closesAt !== null && Date.parse(value.RETURN_WINDOW.closesAt) < Date.parse(value.RETURN_WINDOW.opensAt)) throw new Error('METHOD_LAB_EXPERIMENT_RETURN_WINDOW_INVALID');
  assertIso(value.preregisteredAt, 'preregistered_at');
  if (value.REALITY_GROUNDING!==undefined&&!parseRealityGroundingPlan(value.REALITY_GROUNDING))throw new Error('METHOD_LAB_REALITY_GROUNDING_PLAN_INVALID');
  if (value.canonicalMutation !== false) throw new Error('METHOD_LAB_EXPERIMENT_CANNOT_MUTATE_CANON');
  return value;
}

export function assertMethodLabExperimentRun(
  preregistration: MethodLabExperimentPreregistration,
  value: MethodLabExperimentRun,
) {
  assertMethodLabExperimentPreregistration(preregistration);
  if (value.contractVersion !== METHOD_LAB_EXPERIMENT_CONTRACT_VERSION) throw new Error('METHOD_LAB_EXPERIMENT_CONTRACT_VERSION_INVALID');
  if (value.canonicalMutation !== false) throw new Error('METHOD_LAB_EXPERIMENT_CANNOT_MUTATE_CANON');
  if (value.observationBoundary !== 'SIMULATION_NEVER_INHERITS_OBSERVED') throw new Error('METHOD_LAB_EXPERIMENT_OBSERVATION_BOUNDARY_INVALID');

  const { PREREGISTERED, EXECUTED, RESULT, CONTRAST, LIMITATIONS, REPRODUCIBILITY_RECEIPT } = value.artifacts;
  assertNonEmpty(PREREGISTERED.preregistrationRef, 'preregistration_ref');
  assertNonEmpty(PREREGISTERED.preregistrationHash, 'preregistration_hash');
  assertNonEmpty(EXECUTED.runId, 'run_id');
  if (EXECUTED.experimentId !== preregistration.experimentId || EXECUTED.experimentType !== preregistration.experimentType) {
    throw new Error('METHOD_LAB_EXPERIMENT_RUN_PREREGISTRATION_MISMATCH');
  }
  assertIso(EXECUTED.startedAt, 'run_started_at');
  assertIso(EXECUTED.finishedAt, 'run_finished_at');
  if (Date.parse(EXECUTED.finishedAt) < Date.parse(EXECUTED.startedAt)) throw new Error('METHOD_LAB_EXPERIMENT_RUN_TIME_INVALID');
  assertUniqueRefs(RESULT.evidenceRefs, 'result_evidence_refs');
  assertNonEmpty(RESULT.resultHash, 'result_hash');

  if (preregistration.experimentType !== 'OBSERVATIONAL' && RESULT.epistemicClass === 'OBSERVED') {
    throw new Error('METHOD_LAB_EXPERIMENT_SIMULATION_CANNOT_BECOME_OBSERVED');
  }
  if (RESULT.epistemicClass === 'OBSERVED' && RESULT.evidenceRefs.length === 0) {
    throw new Error('METHOD_LAB_EXPERIMENT_OBSERVED_RESULT_EVIDENCE_REQUIRED');
  }
  if (preregistration.RETURN_WINDOW.required && CONTRAST.status === 'NOT_APPLICABLE') {
    throw new Error('METHOD_LAB_EXPERIMENT_REQUIRED_RETURN_CANNOT_BE_NOT_APPLICABLE');
  }
  if (CONTRAST.status === 'AVAILABLE') {
    if (!CONTRAST.realityReturn) throw new Error('METHOD_LAB_EXPERIMENT_RETURN_REQUIRED_FOR_CONTRAST');
    if (CONTRAST.realityReturn.source !== 'REALITY') throw new Error('METHOD_LAB_EXPERIMENT_RETURN_MUST_COME_FROM_REALITY');
    assertIso(CONTRAST.realityReturn.observedAt, 'return_observed_at');
    if (CONTRAST.realityReturn.evidenceRefs.length === 0) throw new Error('METHOD_LAB_EXPERIMENT_RETURN_EVIDENCE_REQUIRED');
    assertUniqueRefs(CONTRAST.realityReturn.evidenceRefs, 'return_evidence_refs');
    const returnObservedAt = Date.parse(CONTRAST.realityReturn.observedAt);
    const returnOpensAt = Date.parse(preregistration.RETURN_WINDOW.opensAt);
    const returnClosesAt = preregistration.RETURN_WINDOW.closesAt === null ? null : Date.parse(preregistration.RETURN_WINDOW.closesAt);
    if (returnObservedAt < returnOpensAt || (returnClosesAt !== null && returnObservedAt > returnClosesAt)) {
      throw new Error('METHOD_LAB_EXPERIMENT_RETURN_OUTSIDE_PREREGISTERED_WINDOW');
    }
  } else if (CONTRAST.realityReturn !== null) {
    throw new Error('METHOD_LAB_EXPERIMENT_RETURN_WITHOUT_AVAILABLE_CONTRAST');
  }

  if (LIMITATIONS.length === 0 || LIMITATIONS.some((item) => !item.trim())) throw new Error('METHOD_LAB_EXPERIMENT_LIMITATIONS_REQUIRED');
  if (REPRODUCIBILITY_RECEIPT.contractVersion !== METHOD_LAB_EXPERIMENT_CONTRACT_VERSION) throw new Error('METHOD_LAB_EXPERIMENT_RECEIPT_VERSION_INVALID');
  assertNonEmpty(REPRODUCIBILITY_RECEIPT.codeRef, 'reproducibility_code_ref');
  assertNonEmpty(REPRODUCIBILITY_RECEIPT.preregistrationHash, 'reproducibility_preregistration_hash');
  assertNonEmpty(REPRODUCIBILITY_RECEIPT.inputHash, 'reproducibility_input_hash');
  assertNonEmpty(REPRODUCIBILITY_RECEIPT.resultHash, 'reproducibility_result_hash');
  assertUniqueRefs(REPRODUCIBILITY_RECEIPT.executorRefs, 'reproducibility_executor_refs');
  assertIso(REPRODUCIBILITY_RECEIPT.createdAt, 'reproducibility_created_at');
  if (REPRODUCIBILITY_RECEIPT.preregistrationHash !== PREREGISTERED.preregistrationHash) throw new Error('METHOD_LAB_EXPERIMENT_PREREGISTRATION_HASH_MISMATCH');
  if (REPRODUCIBILITY_RECEIPT.resultHash !== RESULT.resultHash) throw new Error('METHOD_LAB_EXPERIMENT_RESULT_HASH_MISMATCH');
  return value;
}

export type MethodLabMethodResult = {
  methodId: string;
  methodVersion: string;
  runId: string;
  epistemicClass: MethodLabExperimentResultEpistemicClass;
  resultHash: string;
  evidenceRefs: string[];
  expectedSignal: { description: string; measures: string[] };
  falsificationCondition: string;
  stoppingCondition: string;
  returnWindow: MethodLabExperimentPreregistration['RETURN_WINDOW'];
  contrastStatus: MethodLabExperimentRunArtifacts['CONTRAST']['status'];
  nextState: 'WAIT_RETURN' | 'CONTRAST_AVAILABLE' | 'COMPLETE_WITHOUT_RETURN';
  canonicalMutation: false;
  boundary: 'METHOD_RESULT_IS_NOT_OBSERVATION_OR_CANON';
  realityGrounding:ReturnType<typeof assessRealityGrounding>;
};

export function projectMethodLabMethodResult(
  preregistration: MethodLabExperimentPreregistration,
  run: MethodLabExperimentRun,
): MethodLabMethodResult {
  const checked = assertMethodLabExperimentRun(preregistration, run);
  return {
    methodId: preregistration.METHOD.methodId,
    methodVersion: preregistration.METHOD.version,
    runId: checked.artifacts.EXECUTED.runId,
    epistemicClass: checked.artifacts.RESULT.epistemicClass,
    resultHash: checked.artifacts.RESULT.resultHash,
    evidenceRefs: [...checked.artifacts.RESULT.evidenceRefs],
    expectedSignal: { description: preregistration.EXPECTED_SIGNAL.description, measures: [...preregistration.EXPECTED_SIGNAL.measures] },
    falsificationCondition: preregistration.FALSIFICATION.condition,
    stoppingCondition: preregistration.STOPPING_RULE.condition,
    returnWindow: { ...preregistration.RETURN_WINDOW },
    contrastStatus: checked.artifacts.CONTRAST.status,
    nextState: checked.artifacts.CONTRAST.status === 'PENDING_RETURN' ? 'WAIT_RETURN' : checked.artifacts.CONTRAST.status === 'AVAILABLE' ? 'CONTRAST_AVAILABLE' : 'COMPLETE_WITHOUT_RETURN',
    canonicalMutation: false,
    boundary: 'METHOD_RESULT_IS_NOT_OBSERVATION_OR_CANON',
    realityGrounding:assessRealityGrounding(preregistration.REALITY_GROUNDING,checked.artifacts.CONTRAST.groundingEvidence??[],{
      cutoff:preregistration.T0.cutoff,asOf:checked.artifacts.CONTRAST.groundingRecordedAt??checked.artifacts.REPRODUCIBILITY_RECEIPT.createdAt,
      constructionRefs:[...preregistration.T0.frozenInputRefs,...preregistration.INPUTS.map(x=>x.ref),...checked.artifacts.RESULT.evidenceRefs],
      constructionHashes:[checked.artifacts.RESULT.resultHash,checked.artifacts.REPRODUCIBILITY_RECEIPT.inputHash],
      returnRefs:checked.artifacts.CONTRAST.realityReturn?.evidenceRefs??[],
    },checked.artifacts.CONTRAST.identifiabilityEvidence),
  };
}

