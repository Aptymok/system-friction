import { parseExplicitUtcInstant } from '../core/validation/explicitUtcInstant.ts';
import { parseSftContrastPlan, type SftContrastPlan } from './sftHypothesisContrast.ts';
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

export const SFI_DOMAIN_RESEARCH_CONTRACT = 'SFI-DOMAIN-RESEARCH-1.0' as const;

/** Portable declaration of a measurable research design, not a registry of
 * certified instruments or a sector-specific model. No authority follows from
 * the domain label. The existing grounding and identifiability criteria retain
 * ownership of the contrast and its review. */
export type DomainResearchPlan = {
  contract:typeof SFI_DOMAIN_RESEARCH_CONTRACT;
  domain:string; phenomenon:string; population:string;
  sampling:{startsAt:string;endsAt:string;frequency:string;availabilityRule:string};
  variables:Array<{
    id:string;role:'TARGET'|'COVARIATE'|'CONTROL';quantity:string;unit:string;instrument:string;
    sourceFamilies:string[];
    calibration:{method:string;referenceDescription:string;uncertaintyMethod:string};
  }>;
  comparison:{kind:'M0_M1'|'DESCRIPTIVE_CONTROL';baseline:string;alternative:string;holdout:string;metric:string;unit:string};
  minimumReturn:{variableIds:string[];observationsPerVariable:number;independentLineagesPerVariable:number};
};

/** Linked, submitted reference receipt. The dossier check below does NOT
 * establish actual source authenticity, independence or metrological quality. */
export type DomainObservationReceipt = {
  variableId:string;scope:string;unit:string;sourceFamily:string;
  sourceKind:'OBSERVED_REFERENCE';referenceRef:string;referenceHash:string;lineageRoots:string[];
  calibrationRef:string;value:number;uncertainty:number;
  observedAt:string;availableAt:string;capturedAt:string;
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
  /** Legacy/exploratory plans may omit this; portable readiness then stays NOT_DECLARED. */
  domainResearch?:DomainResearchPlan;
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
    p.domainResearch!==undefined&&!validDomainResearchPlan(p.domainResearch,p)||
    !Array.isArray(p.criteria)||p.criteria.length!==n||
    !Array.from({length:n},(_,i)=>i+1).every(level=>p.criteria.filter(c=>c?.level===level&&text(c.method)&&text(c.metric)&&text(c.unit)&&
      ['AT_MOST','AT_LEAST'].includes(c.comparison)&&Number.isFinite(c.threshold)).length===1))return null;
  return p;
}

const identificationText=(v:unknown):v is string=>typeof v==='string'&&Boolean(v.trim());
const identificationRefs=(v:unknown):v is string[]=>Array.isArray(v)&&v.length>0&&v.every(identificationText)&&new Set(v).size===v.length;
const identificationDigest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v);
const identificationInstant=(v:unknown):v is string=>parseExplicitUtcInstant(v)!==null;
const instantMicros=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;
function validIdentificationPlan(value:unknown,claimType:RealityGroundingPlan['claimType']):value is InstrumentIdentifiabilityPlan {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as InstrumentIdentifiabilityPlan;
  return (p.strategy==='MODEL_BASED_ESTIMATION'||p.strategy==='DIRECT_OBSERVATION'&&claimType==='DESCRIPTIVE')&&
    [p.estimand,p.observationMapping,p.criterion?.metric,p.criterion?.unit].every(identificationText)&&
    identificationRefs(p.assumptions)&&identificationRefs(p.rivalExplanations)&&identificationRefs(p.discriminatingObservations)&&
    ['AT_MOST','AT_LEAST'].includes(p.criterion?.comparison)&&Number.isFinite(p.criterion?.threshold);
}

function validDomainResearchPlan(value:unknown,plan:RealityGroundingPlan):value is DomainResearchPlan {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as DomainResearchPlan;
  const boundedText=(v:unknown)=>identificationText(v)&&v.length<=2000;
  const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=1000;
  const boundedRefs=(v:unknown)=>identificationRefs(v)&&v.length<=100&&v.every(r=>boundedText(r)&&r===r.trim());
  if(p.contract!==SFI_DOMAIN_RESEARCH_CONTRACT||![p.domain,p.phenomenon,p.population].every(boundedText)||
    !identificationInstant(p.sampling?.startsAt)||!identificationInstant(p.sampling?.endsAt)||
    instantMicros(p.sampling.startsAt)!>instantMicros(p.sampling.endsAt)!||
    ![p.sampling.frequency,p.sampling.availabilityRule].every(boundedText)||
    !Array.isArray(p.variables)||p.variables.length===0||p.variables.length>100||
    p.variables.some(v=>!v||typeof v!=='object'||!['TARGET','COVARIATE','CONTROL'].includes(v.role)||
      ![v.id,v.quantity,v.unit,v.instrument,v.calibration?.method,v.calibration?.referenceDescription,v.calibration?.uncertaintyMethod].every(boundedText)||
      !boundedRefs(v.sourceFamilies)||v.id!==v.id.trim())||new Set(p.variables.map(v=>v.id)).size!==p.variables.length||
    !['M0_M1','DESCRIPTIVE_CONTROL'].includes(p.comparison?.kind)||
    p.comparison.kind==='DESCRIPTIVE_CONTROL'&&plan.claimType!=='DESCRIPTIVE'||
    ![p.comparison.baseline,p.comparison.alternative,p.comparison.holdout,p.comparison.metric,p.comparison.unit].every(boundedText)||
    p.comparison.baseline.trim()===p.comparison.alternative.trim()||
    p.comparison.kind==='M0_M1'&&(!plan.identifiability||
      plan.identifiability.criterion.metric!==p.comparison.metric||plan.identifiability.criterion.unit!==p.comparison.unit)||
    !boundedRefs(p.minimumReturn?.variableIds)||!integer(p.minimumReturn?.observationsPerVariable)||
    !integer(p.minimumReturn?.independentLineagesPerVariable)||
    (p.minimumReturn.independentLineagesPerVariable>p.minimumReturn.observationsPerVariable||
      p.minimumReturn.variableIds.length*p.minimumReturn.observationsPerVariable>5000))return false;
  const targets=p.variables.filter(v=>v.role==='TARGET');
  return targets.length===1&&targets[0].quantity===plan.measurand&&targets[0].unit===plan.unit&&
    p.minimumReturn.variableIds.includes(targets[0].id)&&
    p.minimumReturn.variableIds.every(id=>p.variables.some(v=>v.id===id));
}

/** Count disjoint components, not distinct labels. Two receipts connected by
 * any shared root (including transitive overlap) are one lineage component.
 * Their asserted roots still require independent verification. */
function countDeclaredDisjointLineages(receipts:DomainObservationReceipt[]):number {
  const parent=receipts.map((_,i)=>i);
  const root=(i:number):number=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const first=new Map<string,number>();
  receipts.forEach((receipt,index)=>{
    for(const ref of receipt.lineageRoots){
      const previous=first.get(ref);
      if(previous===undefined)first.set(ref,index);
      else parent[root(index)]=root(previous);
    }
  });
  return new Set(parent.map((_,i)=>root(i))).size;
}

/** Read-only, domain-agnostic completeness check for the declared minimum
 * RETURN. It cannot admit a source, certify calibration, or adjudicate claims;
 * those remain with grounding, identifiability and governed independent review. */
export function assessDomainResearchReturn(plan:RealityGroundingPlan|null|undefined,observations:unknown,context:GroundingContext){
  const boundary={empiricalCalibrationValidated:false as const,sourceTraceabilityVerified:false as const,
    reviewerIndependenceVerified:false as const,canonicalMutation:false as const};
  type VariableStatus={variableId:string;admissibleObservations:number;declaredIndependentLineages:number;
    requiredObservations:number;requiredLineages:number;referenceRefs:string[]};
  const status=(state:'NOT_DECLARED'|'INVALID_DESIGN'|'WAITING_FOR_RETURN'|'INSUFFICIENT_RETURN'|'READY_FOR_GROUNDING_REVIEW',
    reasons:string[],variables:VariableStatus[]=[])=>({...boundary,status:state,reasons,design:plan?.domainResearch??null,variables});
  if(!plan?.domainResearch)return status('NOT_DECLARED',['PORTABLE_DOMAIN_DESIGN_NOT_REGISTERED']);
  if(!parseRealityGroundingPlan(plan))return status('INVALID_DESIGN',['PORTABLE_DOMAIN_DESIGN_INVALID']);
  const d=plan.domainResearch;
  if(!identificationInstant(context.cutoff)||!identificationInstant(context.asOf)||instantMicros(context.cutoff)!>instantMicros(context.asOf)!||
    !Array.isArray(context.constructionRefs)||!Array.isArray(context.constructionHashes)||!Array.isArray(context.returnRefs))
    return status('INSUFFICIENT_RETURN',['INVALID_CONTRAST_CLOCK_OR_LINEAGE']);
  const minimum=d.minimumReturn;
  const variableStatus=(id:string,receipts:DomainObservationReceipt[]):VariableStatus=>{
    const matched=receipts.filter(r=>r.variableId===id);
    return {variableId:id,admissibleObservations:matched.length,declaredIndependentLineages:countDeclaredDisjointLineages(matched),
      requiredObservations:minimum.observationsPerVariable,requiredLineages:minimum.independentLineagesPerVariable,referenceRefs:matched.map(r=>r.referenceRef)};
  };
  if(observations===undefined||observations===null||Array.isArray(observations)&&observations.length===0)
    return status('WAITING_FOR_RETURN',['NO_DOMAIN_OBSERVATION_RECEIPTS'],minimum.variableIds.map(id=>variableStatus(id,[])));
  if(!Array.isArray(observations)||observations.length>5000)return status('INSUFFICIENT_RETURN',['INVALID_OR_UNBOUNDED_DOMAIN_OBSERVATION_RECEIPTS']);
  const refs=new Set(context.constructionRefs),roots=new Set([...plan.independenceBoundary,...context.constructionRefs]);
  const hashes=new Set([...context.constructionHashes,...(plan.constructionHashes??[])].filter(identificationDigest).map(h=>h.toLowerCase()));
  const linked=new Set(context.returnRefs),seenRefs=new Set<string>(),seenHashes=new Set<string>();
  const allReferenceRefs=new Set(observations.flatMap(v=>v&&typeof v==='object'&&identificationText(v.referenceRef)?[v.referenceRef]:[]));
  const admitted:DomainObservationReceipt[]=[],reasons:string[]=[];
  for(const [index,raw] of observations.entries()){
    const e=raw as DomainObservationReceipt;
    const variable=e&&d.variables.find(v=>v.id===e.variableId);
    const invalid:string[]=[];
    if(!e||typeof e!=='object'||!variable){reasons.push('OBSERVATION_'+index+':UNDECLARED_VARIABLE');continue;}
    if(e.scope!==plan.scope||e.unit!==variable.unit||!variable.sourceFamilies.includes(e.sourceFamily))invalid.push('TARGET_SCOPE_UNIT_OR_SOURCE_MISMATCH');
    if(e.sourceKind!=='OBSERVED_REFERENCE'||!identificationText(e.referenceRef)||!identificationDigest(e.referenceHash)||
      !linked.has(e.referenceRef)||e.referenceRef!==e.referenceRef.trim()||!identificationRefs(e.lineageRoots)||e.lineageRoots.length>100||e.lineageRoots.some(r=>r!==r.trim()||r.length>2000))invalid.push('UNLINKED_OR_UNOBSERVED_REFERENCE');
    if(!identificationText(e.calibrationRef)||!linked.has(e.calibrationRef)||allReferenceRefs.has(e.calibrationRef)||
      refs.has(e.calibrationRef)||roots.has(e.calibrationRef))invalid.push('SEPARATE_CALIBRATION_REFERENCE_REQUIRED');
    if(refs.has(e.referenceRef)||identificationDigest(e.referenceHash)&&hashes.has(e.referenceHash.toLowerCase())||
      Array.isArray(e.lineageRoots)&&e.lineageRoots.some(r=>roots.has(r)))invalid.push('CIRCULAR_REFERENCE_LINEAGE');
    if(seenRefs.has(e.referenceRef)||identificationDigest(e.referenceHash)&&seenHashes.has(e.referenceHash.toLowerCase()))invalid.push('DUPLICATE_REFERENCE_MATERIAL');
    if(typeof e.value!=='number'||typeof e.uncertainty!=='number'||!Number.isFinite(e.value)||!Number.isFinite(e.uncertainty)||
      e.uncertainty<0||!Number.isFinite(e.value+e.uncertainty)||!Number.isFinite(e.value-e.uncertainty))invalid.push('UNKNOWN_OR_INVALID_MEASUREMENT_UNCERTAINTY');
    if(!identificationInstant(e.observedAt)||!identificationInstant(e.availableAt)||!identificationInstant(e.capturedAt)||
      instantMicros(e.observedAt)!<instantMicros(d.sampling.startsAt)!||instantMicros(e.observedAt)!>instantMicros(d.sampling.endsAt)!||
      instantMicros(e.observedAt)!>instantMicros(e.availableAt)!||instantMicros(e.availableAt)!>instantMicros(e.capturedAt)!||
      instantMicros(e.capturedAt)!>instantMicros(context.asOf)!||
      (plan.claimType!=='DESCRIPTIVE'&&instantMicros(e.observedAt)!<=instantMicros(context.cutoff)!))invalid.push('OUTSIDE_DECLARED_OR_AVAILABLE_OBSERVATION_WINDOW');
    if(identificationText(e.referenceRef))seenRefs.add(e.referenceRef);
    if(identificationDigest(e.referenceHash))seenHashes.add(e.referenceHash.toLowerCase());
    if(invalid.length)reasons.push(...invalid.map(r=>'OBSERVATION_'+index+':'+r));
    else admitted.push(e);
  }
  const variables=minimum.variableIds.map(id=>variableStatus(id,admitted));
  if(variables.some(v=>v.admissibleObservations<v.requiredObservations||v.declaredIndependentLineages<v.requiredLineages))
    reasons.push('MINIMUM_RETURN_NOT_SATISFIED');
  return reasons.length?status('INSUFFICIENT_RETURN',reasons,variables):
    status('READY_FOR_GROUNDING_REVIEW',['DECLARED_RECEIPT_SUFFICIENCY_ONLY_NOT_CALIBRATION_OR_VALIDATION'],variables);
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
     instantMicros(e.observedAt)!>instantMicros(e.availableAt)!||instantMicros(e.availableAt)!>instantMicros(e.capturedAt)!||
     instantMicros(e.capturedAt)!>instantMicros(context.asOf)!||
     (plan.claimType!=='DESCRIPTIVE'&&instantMicros(e.observedAt)!<=instantMicros(context.cutoff)!))reasons.push('INVALID_IDENTIFICATION_CLOCK');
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
  plan:RealityGroundingPlan|null|undefined,evidence:RealityGroundingEvidence[],context:GroundingContext,identificationEvidence?:InstrumentIdentifiabilityEvidence,domainObservations?:unknown,
){
  const boundary={validated:false as const,causalMechanismValidated:false as const,
    sourceTraceabilityVerified:false as const,reviewerIndependenceVerified:false as const,canonicalMutation:false as const};
  const empty=(status:'UNASSESSED'|'NOT_VALIDATED',reason:string)=>({...boundary,status,levelContrastStatus:status,reason,requiredLevels:0,consecutiveSatisfiedLevels:0,levels:[],domainResearch:assessDomainResearchReturn(plan,domainObservations,context),identifiability:assessInstrumentIdentifiability(undefined,identificationEvidence,[],{cutoff:'',asOf:'',constructionRefs:[],constructionHashes:[],returnRefs:[]})});
  const nonempty=(v:unknown):v is string=>typeof v==='string'&&Boolean(v.trim());
  const instant=identificationInstant;
  const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v);
  const refs=(a:unknown):a is string[]=>Array.isArray(a)&&a.length>0&&a.every(nonempty)&&new Set(a).size===a.length;
  if(!plan)return empty('UNASSESSED','NO_GROUNDING_PLAN_REGISTERED');
  const n=plan.claimType==='CAUSAL'?5:plan.claimType==='PREDICTIVE'?4:plan.claimType==='DESCRIPTIVE'?3:0;
  if(!parseRealityGroundingPlan(plan)||!n||![plan.claim,plan.measurand,plan.unit,plan.scope].every(nonempty)||
    plan.reviewerSeparationRequired!==true||!refs(plan.independenceBoundary)||
    !Array.isArray(plan.criteria)||!Array.isArray(evidence)||!instant(context.cutoff)||!instant(context.asOf)||
    instantMicros(context.cutoff)!>instantMicros(context.asOf)!||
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
        instantMicros(e.observedAt)!>instantMicros(e.availableAt)!||instantMicros(e.availableAt)!>instantMicros(e.capturedAt)!||
        instantMicros(e.capturedAt)!>instantMicros(context.asOf)!)reasons.push('REFERENCE_CLOCK_INVALID');
      if(level>=4&&instant(e.observedAt)&&instantMicros(e.observedAt)!<=instantMicros(context.cutoff)!)reasons.push('REFERENCE_NOT_AFTER_FROZEN_CUTOFF');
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
  const domainResearch=assessDomainResearchReturn(plan,domainObservations,context);
  const portableReady=!plan.domainResearch||domainResearch.status==='READY_FOR_GROUNDING_REVIEW';
  return {...boundary,requiredLevels:n,consecutiveSatisfiedLevels,levels,levelContrastStatus,identifiability,domainResearch,
    status:refuted||identifiability.status==='IDENTIFICATION_CRITERION_REFUTED'?'REFUTATION_RECORDED_REVIEW_REQUIRED' as const:
      portableReady&&instrumentClaimReady(levelContrastStatus==='READY_FOR_INDEPENDENT_REVIEW',identifiability.status==='READY_FOR_INDEPENDENT_REVIEW')?'READY_FOR_INDEPENDENT_REVIEW' as const:'NOT_VALIDATED' as const,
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
  SFT_CONTRAST?: SftContrastPlan;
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

function assertIso(value: string, field: string, strictClock=false) {
  if (!value || (strictClock?instantMicros(value)===null:Number.isNaN(Date.parse(value)))) throw new Error(`METHOD_LAB_EXPERIMENT_INVALID_${field.toUpperCase()}`);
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
  // An SFT candidate is a scoped preregistration, not a theorem or a
  // retrospective rewrite. Match its clock and native unit to the same Lab
  // grounding plan; the supplied declarations do not prove controls occurred.
  if(value.SFT_CONTRAST!==undefined){
    const p=parseSftContrastPlan(value.SFT_CONTRAST),g=value.REALITY_GROUNDING;
    const stamp=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;
    const freeze=stamp(p?.frozenAt),registered=stamp(value.preregisteredAt),cutoff=stamp(value.T0.cutoff),expected=stamp(p?.expectedReturnAt),opens=stamp(value.RETURN_WINDOW.opensAt),closes=stamp(value.RETURN_WINDOW.closesAt);
    const required=(id:string)=>value.EXPECTED_SIGNAL.measures.includes(id)&&g?.domainResearch?.minimumReturn.variableIds.includes(id);
    const variable=(id:string,unit:string)=>g?.domainResearch?.variables.some(v=>v.id===id&&v.unit===unit);
    if(!p||!g?.identifiability||!g.domainResearch||g.scope!==p.scope||g.identifiability.criterion.unit!==p.unit||
       value.CONTROL.kind!=='CONTROL'||!value.CONTROL.inputRefs.length||!value.HYPOTHESIS.nullStatement?.trim()||
       !value.FALSIFICATION.requiredEvidence.length||!value.RETURN_WINDOW.required||
       freeze===null||registered===null||cutoff===null||expected===null||opens===null||freeze!==registered||cutoff>freeze||expected<opens||
       value.RETURN_WINDOW.closesAt!==null&&(closes===null||expected>closes)||
       !required(p.returnMeasure)||!variable(p.returnMeasure,p.unit)||
       p.id==='H13'&&(!required(p.secondaryReturnMeasure!)||!variable(p.secondaryReturnMeasure!,'ratio'))||
       p.id==='H6'&&(!p.criticalLimits!.every(l=>required(l.id)&&variable(l.id,l.unit))||g.domainResearch.minimumReturn.observationsPerVariable<p.expectedSamples!)){
      throw new Error('METHOD_LAB_SFT_CONTRAST_PLAN_INVALID');
    }
  }
  const domain=value.REALITY_GROUNDING?.domainResearch;
  if(domain){
    const starts=instantMicros(domain.sampling.startsAt),ends=instantMicros(domain.sampling.endsAt),opens=instantMicros(value.RETURN_WINDOW.opensAt),
      closes=instantMicros(value.RETURN_WINDOW.closesAt),cutoff=instantMicros(value.T0.cutoff),registered=instantMicros(value.preregisteredAt);
    if(!value.RETURN_WINDOW.required||starts===null||ends===null||opens===null||cutoff===null||registered===null||
      cutoff>registered||starts<opens||value.RETURN_WINDOW.closesAt!==null&&(closes===null||ends>closes)||
      value.REALITY_GROUNDING!.claimType!=='DESCRIPTIVE'&&(starts<=cutoff||starts<=registered))
      throw new Error('METHOD_LAB_DOMAIN_RESEARCH_RETURN_WINDOW_INVALID');
    if(!domain.minimumReturn.variableIds.every(id=>value.EXPECTED_SIGNAL.measures.includes(id)))
      throw new Error('METHOD_LAB_DOMAIN_RESEARCH_EXPECTED_MEASURE_MISMATCH');
  }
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
  // Portable/SFT designs use exact clocks; retain the existing no-domain
  // legacy simulation validation semantics rather than relabeling its run.
  const portableClock=Boolean(preregistration.REALITY_GROUNDING?.domainResearch);
  const runClock=(stamp:string)=>portableClock?instantMicros(stamp)!:Date.parse(stamp);
  assertNonEmpty(PREREGISTERED.preregistrationRef, 'preregistration_ref');
  assertNonEmpty(PREREGISTERED.preregistrationHash, 'preregistration_hash');
  assertNonEmpty(EXECUTED.runId, 'run_id');
  if (EXECUTED.experimentId !== preregistration.experimentId || EXECUTED.experimentType !== preregistration.experimentType) {
    throw new Error('METHOD_LAB_EXPERIMENT_RUN_PREREGISTRATION_MISMATCH');
  }
  assertIso(EXECUTED.startedAt, 'run_started_at',portableClock);
  assertIso(EXECUTED.finishedAt, 'run_finished_at',portableClock);
  if (runClock(EXECUTED.finishedAt) < runClock(EXECUTED.startedAt)) throw new Error('METHOD_LAB_EXPERIMENT_RUN_TIME_INVALID');
  if(portableClock&&preregistration.REALITY_GROUNDING!.claimType!=='DESCRIPTIVE'&&
    (runClock(EXECUTED.startedAt)<runClock(preregistration.preregisteredAt)||runClock(EXECUTED.startedAt)<runClock(preregistration.T0.cutoff)))
    throw new Error('METHOD_LAB_PORTABLE_RUN_CLOCK_INVALID');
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
    assertIso(CONTRAST.realityReturn.observedAt, 'return_observed_at',portableClock);
    if (CONTRAST.realityReturn.evidenceRefs.length === 0) throw new Error('METHOD_LAB_EXPERIMENT_RETURN_EVIDENCE_REQUIRED');
    assertUniqueRefs(CONTRAST.realityReturn.evidenceRefs, 'return_evidence_refs');
    const returnObservedAt = runClock(CONTRAST.realityReturn.observedAt);
    const returnOpensAt = runClock(preregistration.RETURN_WINDOW.opensAt);
    const returnClosesAt = preregistration.RETURN_WINDOW.closesAt === null ? null : runClock(preregistration.RETURN_WINDOW.closesAt);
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
  assertIso(REPRODUCIBILITY_RECEIPT.createdAt, 'reproducibility_created_at',portableClock);
  if(portableClock){
    // Receipt clocks are for the original execution; later independent RETURN
    // is appended with its own server observation clock, not backdated to that receipt.
    if(runClock(REPRODUCIBILITY_RECEIPT.createdAt)<runClock(EXECUTED.finishedAt))
      throw new Error('METHOD_LAB_PORTABLE_RUN_CLOCK_INVALID');
    if(CONTRAST.status==='AVAILABLE'){
      const asOf=instantMicros(CONTRAST.groundingRecordedAt),observed=instantMicros(CONTRAST.realityReturn?.observedAt);
      if(asOf===null||observed===null||asOf<instantMicros(REPRODUCIBILITY_RECEIPT.createdAt)!||observed>asOf||
        (preregistration.REALITY_GROUNDING!.claimType!=='DESCRIPTIVE'&&
          (observed<=instantMicros(preregistration.preregisteredAt)!||observed<=instantMicros(preregistration.T0.cutoff)!)))
        throw new Error('METHOD_LAB_PORTABLE_CONTRAST_CLOCK_INVALID');
    }
  }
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
  sftContrast?:{plan:SftContrastPlan;status:'PENDING_RETURN'|'RETURN_REQUIRES_SCOPED_CONTRAST_AND_REVIEW';empiricalValidation:false;externallyFrozen:false};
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
    ...(preregistration.SFT_CONTRAST?{sftContrast:{plan:preregistration.SFT_CONTRAST,status:checked.artifacts.CONTRAST.status==='AVAILABLE'?'RETURN_REQUIRES_SCOPED_CONTRAST_AND_REVIEW' as const:'PENDING_RETURN' as const,empiricalValidation:false as const,externallyFrozen:false as const}}:{}),
    realityGrounding:assessRealityGrounding(preregistration.REALITY_GROUNDING,checked.artifacts.CONTRAST.groundingEvidence??[],{
      cutoff:preregistration.T0.cutoff,asOf:checked.artifacts.CONTRAST.groundingRecordedAt??checked.artifacts.REPRODUCIBILITY_RECEIPT.createdAt,
      constructionRefs:[...preregistration.T0.frozenInputRefs,...preregistration.INPUTS.map(x=>x.ref),...checked.artifacts.RESULT.evidenceRefs],
      constructionHashes:[checked.artifacts.RESULT.resultHash,checked.artifacts.REPRODUCIBILITY_RECEIPT.inputHash],
      returnRefs:checked.artifacts.CONTRAST.realityReturn?.evidenceRefs??[],
    },checked.artifacts.CONTRAST.identifiabilityEvidence,checked.artifacts.CONTRAST.realityReturn?.outcome?.domainObservations),
  };
}

