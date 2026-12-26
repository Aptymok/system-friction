import type { SfiCanonicalRef } from '../../core/contracts/epistemic';
import type { SfiMihmFoundationFrame, SfiMihmFoundationAssessment } from './foundationResearchContract';
import {WORLDSPECT_SOURCE_REGISTRY} from '../../world/spect/source-registry';
import {WORLDSPECT_DOMAINS,type WorldSpectDomain} from '../../world/spect/vector-contract';
import {parseExplicitUtcInstant} from '../../core/cycle/universalReturnContrastIdempotency';

/** Optional accounting within the existing MIHM typed-field audit. No new
 * canonical law, common scalar, physical-quantity conversion, execution, or
 * RETURN writer. All candidate effects remain scenarios/forecasts. */
export type MihmExchangeQuantity='PHYSICAL_ENERGY'|'PHYSICAL_POWER'|'MATERIAL'|'TIME'|'ATTENTION'|'MONEY'|'SOCIAL_COST'|'INFORMATION'|'FUNCTIONAL';
export type MihmExchangeWindow={start:string;end:string};
export type MihmExchangeProvenance={sourceRef:SfiCanonicalRef;availableAt:string};
export type MihmExchangeEstimate={value:number;low:number;high:number;uncertaintyBasis:string};
export type MihmExchangeEndpoint={nodeRef:SfiCanonicalRef|null;dimensionRef:SfiCanonicalRef|null;systemBoundaryRef:SfiCanonicalRef|null;scale:string|null;location:string|null;membership:'INSIDE'|'OUTSIDE'|'UNKNOWN'};
export type MihmExchangeReading={state:'MEASURED'|'REPORTED_POINT'|'MISSING'|'INFERRED'|'SIMULATED'|'CONTRADICTED';estimate:MihmExchangeEstimate|null;reportedPoint?:number;provenance:MihmExchangeProvenance|null};
export type MihmExchangeFlow={id:string;flowRef:SfiCanonicalRef;source:MihmExchangeEndpoint;recipient:MihmExchangeEndpoint;direction:'SOURCE_TO_RECIPIENT';quantity:MihmExchangeQuantity;unit:string;window:MihmExchangeWindow;sourceReading:MihmExchangeReading;recipientReading:MihmExchangeReading};
export type MihmExchangeCriterion={id:string;role:'FUNCTIONAL_RETURN'|'SOURCE_COST'|'RECIPIENT_COST'|'CROSS_SCALE_EXTERNALITY'|'INTERVENTION_MAGNITUDE'|'CAPACITY_REGULATION';nodeRef:SfiCanonicalRef;dimensionRef:SfiCanonicalRef;quantity:MihmExchangeQuantity;unit:string;direction:'HIGHER_IS_BETTER'|'LOWER_IS_BETTER';minimum:number|null;maximum:number|null};
export type MihmExchangeBaseline=MihmExchangeReading&{criterionId:string;quantity:MihmExchangeQuantity;unit:string};
export type MihmPerturbationDesign={targetFrictionRef:SfiCanonicalRef;affectedVectors:Array<{dimensionRef:SfiCanonicalRef;worldDomain:WorldSpectDomain|null;contextState:'DECLARED'|'INFERRED'|'DOCUMENTARY_MEASURED'|'UNKNOWN';contextProvenance:MihmExchangeProvenance|null;worldContext?:{scale:string;location:string;observedAt:string;uncertaintyBasis:string;nativeUnit:string|null;sourceScope:string}}>;beneficiaryRefs:SfiCanonicalRef[];costAbsorberRefs:SfiCanonicalRef[];reversibility:{state:'REVERSIBLE_WITH_DECLARED_RESTORATION'|'IRREVERSIBLE'|'UNKNOWN';restoration:string;stoppingCondition:string};returnPlan:{criterionIds:string[];window:MihmExchangeWindow;observationMethod:string;independentReference:string;stoppingCondition:string}};
export type MihmExchangeAlternative={design:MihmPerturbationDesign;id:string;perturbationRef:SfiCanonicalRef;mode:'SCENARIO'|'FORECAST';issuedAt:string;window:MihmExchangeWindow;provenance:MihmExchangeProvenance;authority:{state:'RECORDED_REFERENCE_NOT_VERIFIED'|'UNKNOWN';authorityRef:SfiCanonicalRef|null;consent:'RECORDED_REFERENCE_NOT_VERIFIED'|'NOT_APPLICABLE_WITH_RATIONALE'|'UNKNOWN';consentRef:SfiCanonicalRef|null;rationale:string};boundaryReview:{state:'DECLARED_SCOPE_REVIEWED'|'INCOMPLETE';unmeasuredEffects:string[]};effects:Array<{criterionId:string;quantity:MihmExchangeQuantity;unit:string;estimate:MihmExchangeEstimate|null;provenance:MihmExchangeProvenance|null}>};
export type MihmExchangeAccountingInput={window:MihmExchangeWindow;criteriaDeclaredAt:string;criteriaSource:MihmExchangeProvenance;flows:MihmExchangeFlow[];criteria:MihmExchangeCriterion[];baseline:MihmExchangeBaseline[];alternatives:MihmExchangeAlternative[]};

type Bound={low:number;high:number};
const text=(v:unknown):v is string=>typeof v==='string'&&!!v.trim();
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const ref=(v:unknown):v is SfiCanonicalRef=>!!v&&typeof v==='object'&&text((v as SfiCanonicalRef).id);
const same=(a:SfiCanonicalRef|null|undefined,b:SfiCanonicalRef|null|undefined)=>!!a&&!!b&&a.id===b.id&&(a.version??null)===(b.version??null)&&(a.hash??null)===(b.hash??null);
const instant=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;
const le=(a:unknown,b:unknown)=>{const x=instant(a),y=instant(b);return x!==null&&y!==null&&x<=y;};
const validWindow=(w:MihmExchangeWindow|null|undefined)=>!!w&&instant(w.start)!==null&&instant(w.end)!==null&&instant(w.start)!<instant(w.end)!;
const duration=(w:MihmExchangeWindow|null|undefined)=>{const a=instant(w?.start),b=instant(w?.end);return a===null||b===null||a>=b?null:b-a;};
const equalWindow=(a:MihmExchangeWindow,b:MihmExchangeWindow)=>validWindow(a)&&validWindow(b)&&instant(a.start)===instant(b.start)&&instant(a.end)===instant(b.end);
const validEstimate=(x:MihmExchangeEstimate|null|undefined,nonnegative=false):x is MihmExchangeEstimate=>!!x&&number(x.value)&&number(x.low)&&number(x.high)&&x.low<=x.value&&x.value<=x.high&&(!nonnegative||x.low>=0)&&text(x.uncertaintyBasis);
const difference=(a:Bound,b:Bound):Bound|null=>{const low=a.low-b.high,high=a.high-b.low;return number(low)&&number(high)?{low,high}:null;};
const ENERGY=/^(J|kJ|MJ|GJ|Wh|kWh|MWh|GWh|TWh|Btu|kBtu|MMBtu)$/;
const POWER=/^(W|kW|MW|GW|TW)$/;
function quantityUnit(quantity:unknown,unit:unknown){if(!text(unit))return false;switch(quantity){case 'PHYSICAL_ENERGY':return ENERGY.test(unit);case 'PHYSICAL_POWER':return POWER.test(unit);case 'TIME':return /^(s|min|h|day)$/.test(unit);case 'ATTENTION':return /^(person-s|person-min|person-h)$/.test(unit);case 'MONEY':return /^[A-Z]{3}$/.test(unit);case 'SOCIAL_COST':return !ENERGY.test(unit)&&!POWER.test(unit)&&!(/^[A-Z]{3}$/.test(unit))&&!/^(s|min|h|day|person-s|person-min|person-h)$/.test(unit);case 'MATERIAL':case 'INFORMATION':case 'FUNCTIONAL':return !ENERGY.test(unit)&&!POWER.test(unit);default:return false;}}
const contains=(refs:SfiCanonicalRef[],value:SfiCanonicalRef|null|undefined)=>!!value&&refs.some(r=>same(r,value));
const uniqueIds=(items:{id:string}[])=>items.every(x=>!!x&&text(x.id))&&new Set(items.map(x=>x.id)).size===items.length;
function boundWithin(x:Bound,c:MihmExchangeCriterion){return (c.minimum===null||x.low>=c.minimum)&&(c.maximum===null||x.high<=c.maximum);}
function robustDominates(a:Map<string,MihmExchangeEstimate>,b:Map<string,MihmExchangeEstimate>,criteria:MihmExchangeCriterion[]){
 let strict=false;for(const c of criteria){const x=a.get(c.id),y=b.get(c.id);if(!x||!y)return false;if(c.direction==='LOWER_IS_BETTER'){if(x.high>y.low)return false;strict||=x.high<y.low;}else{if(x.low<y.high)return false;strict||=x.low>y.high;}}return strict;
}

export function auditMihmExchangeAccounting(input:MihmExchangeAccountingInput,frame:SfiMihmFoundationFrame,parent:SfiMihmFoundationAssessment){
 const base={epistemicClass:'INFERENCE' as const,comparisonRule:'ROBUST_PARETO_WITHIN_DECLARED_CRITERIA_NO_COMMON_SCALAR',externalActionAuthorized:false as const,observedReturnCreated:false as const,homeostasisEstablished:false as const,causalTransferEstablished:false as const,conservationAssumed:false as const,selection:null as null};
 const unavailable=(reason:string)=>({...base,status:'ABSTAIN_MISSING_OR_UNVERIFIED',reasons:[reason],flows:[],criteria:[],alternatives:[],nonDominatedIds:[] as string[],baselineConditionallyFeasible:false,authorityIndependentlyVerified:false});
 // Do not run accounting of a blocked parent or malformed/massive request.
 if(parent.readiness==='BLOCKED')return unavailable('PARENT_BOUNDARY_OR_VINTAGE_BLOCKED');
 if(!input||!validWindow(input.window)||!le(input.window.end,frame.timeCut)||!Array.isArray(input.flows)||!Array.isArray(input.criteria)||!Array.isArray(input.baseline)||!Array.isArray(input.alternatives)||input.flows.length>128||input.criteria.length>32||input.alternatives.length>16||!input.flows.length||!uniqueIds(input.flows)||!uniqueIds(input.criteria)||!uniqueIds(input.alternatives))return unavailable('INVALID_OR_UNBOUNDED_ACCOUNTING_INPUT');
 const admitted=new Set(parent.admittedSourceIds),vintages=new Map(frame.sourceVintages.map(v=>[v.sourceId,v]));
 const provenance=(p:MihmExchangeProvenance|null|undefined,notBefore?:string,real=false)=>{if(!p||!ref(p.sourceRef)||!admitted.has(p.sourceRef.id)||!le(p.availableAt,frame.timeCut)||notBefore&&!le(notBefore,p.availableAt))return false;const v=vintages.get(p.sourceRef.id);return !!v&&le(v.availableAt,p.availableAt)&&(!real||['REAL_DOCUMENTARY','REAL_TELEMETRY'].includes(v.sourceClass));};
 const endpoint=(e:MihmExchangeEndpoint|null|undefined)=>!!e&&e.membership!=='UNKNOWN'&&ref(e.nodeRef)&&contains(frame.model.nodeRefs,e.nodeRef)&&ref(e.dimensionRef)&&contains(frame.model.dimensionRefs,e.dimensionRef)&&ref(e.systemBoundaryRef)&&(same(e.systemBoundaryRef,frame.model.boundaryRef)||contains(frame.boundary.includedRefs,e.systemBoundaryRef)||contains(frame.boundary.excludedRefs,e.systemBoundaryRef))&&(e.membership!=='OUTSIDE'||!same(e.systemBoundaryRef,frame.model.boundaryRef))&&text(e.scale)&&text(e.location)&& (e.membership==='INSIDE'?contains(frame.boundary.includedRefs,e.nodeRef):e.membership==='OUTSIDE'&&contains(frame.boundary.excludedRefs,e.nodeRef));
 const validReading=(r:MihmExchangeReading|null|undefined,w:MihmExchangeWindow)=>!!r&&validWindow(w)&&r.state==='MEASURED'&&validEstimate(r.estimate,true)&&provenance(r.provenance,w.end,true);
 // Documentary reporting is separable from calibration and normative comparison.
 // A point with unknown uncertainty never becomes a zero-width measurement interval.
 const point=(r:MihmExchangeReading|null|undefined,w:MihmExchangeWindow):number|null=>{
  if(validReading(r,w))return r!.estimate!.value;
  if(r?.state==='REPORTED_POINT'&&r.estimate===null&&number(r.reportedPoint)&&r.reportedPoint>=0&&provenance(r.provenance,w.end,true))return r.reportedPoint;
  return null;
 };
 const flows=input.flows.map(f=>{const reasons:string[]=[];
  const shape=contains(frame.model.flowRefs,f.flowRef)&&quantityUnit(f.quantity,f.unit)&&f.direction==='SOURCE_TO_RECIPIENT'&&equalWindow(f.window,input.window)&&!(f.source?.nodeRef&&f.recipient?.nodeRef&&same(f.source.nodeRef,f.recipient.nodeRef));
  if(!shape)reasons.push('INVALID_FLOW_IDENTITY_UNIT_DIRECTION_OR_WINDOW');
  const a=endpoint(f.source),b=endpoint(f.recipient),x=validReading(f.sourceReading,f.window),y=validReading(f.recipientReading,f.window);
  const p=shape&&a&&b?point(f.sourceReading,f.window):null,q=shape&&a&&b?point(f.recipientReading,f.window):null;
  if(!a||!b)reasons.push('SOURCE_OR_RECEIVER_BOUNDARY_SCALE_NOT_ESTABLISHED');if(p===null||q===null)reasons.push('ENDPOINT_REPORT_OR_ADMISSIBLE_VINTAGE_MISSING');else if(!x||!y)reasons.push('ENDPOINT_MEASUREMENT_UNCERTAINTY_NOT_ESTABLISHED');
  const state=!shape?'INVALID_OR_UNADMITTED':a&&b&&x&&y?'DOCUMENTARY_MEASURED_PAIR':p!==null&&q!==null?'DOCUMENTARY_REPORTED_PAIR':'INCOMPLETE_BOUNDARY_OR_MEASUREMENT';
  const physical=f.quantity==='PHYSICAL_ENERGY'||f.quantity==='PHYSICAL_POWER';
  return {id:f.id,flowRef:f.flowRef,source:f.source,recipient:f.recipient,quantity:f.quantity,unit:f.unit,window:f.window,sourceReading:f.sourceReading,recipientReading:f.recipientReading,state,reasons,
   reportedEndpointPointDifference:physical&&p!==null&&q!==null&&number(p-q)?p-q:null,
   reportedEndpointDifference:state==='DOCUMENTARY_MEASURED_PAIR'&&physical?difference(f.sourceReading.estimate!,f.recipientReading.estimate!):null,lossEstablished:false,unobservedSinkInvented:false,behavior:{transfer:state==='DOCUMENTARY_MEASURED_PAIR'||state==='DOCUMENTARY_REPORTED_PAIR'?'REPORTED_ENDPOINT_PAIR_NOT_CAUSAL':'NOT_ESTABLISHED',accumulation:'NOT_ESTABLISHED',stagnation:'NOT_ESTABLISHED',redistribution:'NOT_ESTABLISHED',dissipation:'NOT_ESTABLISHED',transformation:'NOT_ESTABLISHED',recovery:'NOT_ESTABLISHED'},interpretation:'Reported source and recipient quantities only; difference is not loss, storage, causality or conservation proof.'};
 });
 const roles=['FUNCTIONAL_RETURN','SOURCE_COST','RECIPIENT_COST','CROSS_SCALE_EXTERNALITY','INTERVENTION_MAGNITUDE','CAPACITY_REGULATION'];
 const reasons:string[]=[];
 if(!input.criteria.length||!input.alternatives.length)reasons.push('PRESCRIPTIVE_COMPARISON_NOT_DECLARED');
 const criteriaValid=input.criteria.every(c=>roles.includes(c.role)&&contains(frame.model.nodeRefs,c.nodeRef)&&contains(frame.model.dimensionRefs,c.dimensionRef)&&quantityUnit(c.quantity,c.unit)&&['HIGHER_IS_BETTER','LOWER_IS_BETTER'].includes(c.direction)&&(c.minimum===null||number(c.minimum))&&(c.maximum===null||number(c.maximum))&&(c.minimum!==null||c.maximum!==null)&&(c.minimum===null||c.maximum===null||c.minimum<=c.maximum)&&(!['FUNCTIONAL_RETURN','CAPACITY_REGULATION'].includes(c.role)||c.direction==='HIGHER_IS_BETTER'&&c.minimum!==null||c.direction==='LOWER_IS_BETTER'&&c.maximum!==null));
 const rolesComplete=roles.every(role=>input.criteria.some(c=>c.role===role));
 const endpointCostsComplete=input.flows.every(f=>input.criteria.some(c=>c.role==='SOURCE_COST'&&same(c.nodeRef,f.source?.nodeRef))&&input.criteria.some(c=>c.role==='RECIPIENT_COST'&&same(c.nodeRef,f.recipient?.nodeRef))&&input.criteria.some(c=>c.role==='CAPACITY_REGULATION'&&same(c.nodeRef,f.source?.nodeRef))&&input.criteria.some(c=>c.role==='CAPACITY_REGULATION'&&same(c.nodeRef,f.recipient?.nodeRef))&&((f.source?.scale===f.recipient?.scale&&f.source?.membership===f.recipient?.membership)||input.criteria.some(c=>c.role==='CROSS_SCALE_EXTERNALITY'&&same(c.nodeRef,f.recipient?.nodeRef))));
 const firstWindow=input.alternatives[0]?.window;
 if(!validWindow(firstWindow)||input.alternatives.some(a=>!equalWindow(a.window,firstWindow))||duration(firstWindow)!==duration(input.window))reasons.push('ALTERNATIVE_COMPARISON_WINDOWS_NOT_COMMENSURATE');
 if(!criteriaValid||!rolesComplete||!endpointCostsComplete)reasons.push('CRITERIA_OR_AFFECTED_ENDPOINT_COSTS_INCOMPLETE');
 if(!provenance(input.criteriaSource)||!le(input.criteriaSource.availableAt,input.criteriaDeclaredAt)||!le(input.criteriaDeclaredAt,frame.timeCut))reasons.push('CRITERIA_DECLARATION_TIME_OR_LINEAGE_MISSING');
 if(flows.some(f=>f.state!=='DOCUMENTARY_MEASURED_PAIR'))reasons.push('FLOW_BOUNDARY_OR_REPORTED_ENDPOINTS_INCOMPLETE');
 const baseline=new Map<string,MihmExchangeEstimate>();
 if(input.baseline.length!==input.criteria.length||new Set(input.baseline.map(b=>b?.criterionId)).size!==input.baseline.length)reasons.push('BASELINE_CRITERIA_INCOMPLETE');
 for(const c of input.criteria){const b=input.baseline.find(x=>x?.criterionId===c.id);if(!b||b.quantity!==c.quantity||b.unit!==c.unit||!validReading(b,input.window)){reasons.push('BASELINE_MEASUREMENT_MISSING:'+c.id);continue;}baseline.set(c.id,b.estimate!);}
 const completeBaseline=reasons.length===0&&baseline.size===input.criteria.length;
 const baselineConditionallyFeasible=completeBaseline&&input.criteria.every(c=>boundWithin(baseline.get(c.id)!,c));
 const maps=new Map<string,Map<string,MihmExchangeEstimate>>();
 const alternativeResults=input.alternatives.map(a=>{const issues=[...reasons];const m=new Map<string,MihmExchangeEstimate>();
  if(!contains(frame.model.perturbationRefs,a.perturbationRef)||!['SCENARIO','FORECAST'].includes(a.mode)||!validWindow(a.window)||!le(input.criteriaDeclaredAt,a.issuedAt)||!le(a.issuedAt,frame.timeCut)||!le(a.issuedAt,a.window.start)||!provenance(a.provenance)||!le(a.provenance.availableAt,a.issuedAt))issues.push('ALTERNATIVE_IDENTITY_ISSUE_TIME_OR_VINTAGE_INVALID');
  const auth=a.authority,c=auth?.consent,d=a.design;
  const vectorFit=Array.isArray(d?.affectedVectors)&&d.affectedVectors.every(v=>{if(!v||!contains(frame.model.dimensionRefs,v.dimensionRef)||!(v.worldDomain===null||WORLDSPECT_DOMAINS.includes(v.worldDomain))||!['DECLARED','INFERRED','DOCUMENTARY_MEASURED','UNKNOWN'].includes(v.contextState))return false;
   if(v.contextState==='UNKNOWN')return v.worldDomain===null&&v.contextProvenance===null;
   if(!provenance(v.contextProvenance,undefined,v.contextState==='DOCUMENTARY_MEASURED'))return false;
   if(v.worldDomain===null)return true;
   const w=v.worldContext;if(!w||!text(w.scale)||!text(w.location)||!text(w.uncertaintyBasis)||!text(w.sourceScope)||!le(w.observedAt,v.contextProvenance?.availableAt))return false;
   const registered=WORLDSPECT_SOURCE_REGISTRY.find(s=>s.sourceId===v.contextProvenance?.sourceRef.id&&s.domain===v.worldDomain);
   // WSV documentary context retains native unit and scope, never a pressure score.
   return v.contextState!=='DOCUMENTARY_MEASURED'||!!registered&&w.nativeUnit===registered.unit&&w.sourceScope===registered.scope;
  })&&input.criteria.every(c=>d.affectedVectors.some(v=>same(v.dimensionRef,c.dimensionRef)));
  if(!d||!contains(frame.model.frictionRefs,d.targetFrictionRef)||!vectorFit||!Array.isArray(d.beneficiaryRefs)||!d.beneficiaryRefs.every(r=>contains(frame.model.nodeRefs,r))||!input.criteria.filter(c=>c.role==='FUNCTIONAL_RETURN').every(c=>contains(d.beneficiaryRefs,c.nodeRef))||!Array.isArray(d.costAbsorberRefs)||!d.costAbsorberRefs.every(r=>contains(frame.model.nodeRefs,r))||!input.criteria.filter(c=>['SOURCE_COST','RECIPIENT_COST','CROSS_SCALE_EXTERNALITY','CAPACITY_REGULATION'].includes(c.role)).every(c=>contains(d.costAbsorberRefs,c.nodeRef))||d.reversibility?.state!=='REVERSIBLE_WITH_DECLARED_RESTORATION'||!text(d.reversibility.restoration)||!text(d.reversibility.stoppingCondition)||!d.returnPlan||!Array.isArray(d.returnPlan.criterionIds)||!input.criteria.every(c=>d.returnPlan.criterionIds.includes(c.id))||!equalWindow(d.returnPlan.window,a.window)||!text(d.returnPlan.observationMethod)||!text(d.returnPlan.independentReference)||!text(d.returnPlan.stoppingCondition))issues.push('MINIMUM_PERTURBATION_SEVEN_QUESTION_DESIGN_INCOMPLETE');
  // Authority/consent references are declarations for separate review, never
  // verified decision signatures or permission to execute an intervention.
  if(auth?.state!=='RECORDED_REFERENCE_NOT_VERIFIED'||!ref(auth.authorityRef)||!admitted.has(auth.authorityRef.id)||!text(auth.rationale)||!(c==='RECORDED_REFERENCE_NOT_VERIFIED'&&ref(auth.consentRef)&&admitted.has(auth.consentRef.id)||c==='NOT_APPLICABLE_WITH_RATIONALE'&&text(auth.rationale)))issues.push('AUTHORITY_OR_AFFECTED_CONSENT_DECLARATION_MISSING');
  if(a.boundaryReview?.state!=='DECLARED_SCOPE_REVIEWED'||!Array.isArray(a.boundaryReview.unmeasuredEffects)||a.boundaryReview.unmeasuredEffects.length>0)issues.push('POTENTIAL_DISPLACED_COST_OR_EXTERNALITY_UNMEASURED');
  if(!Array.isArray(a.effects)||a.effects.length!==input.criteria.length||new Set(a.effects.map(e=>e?.criterionId)).size!==a.effects.length)issues.push('ALTERNATIVE_CRITERIA_INCOMPLETE');
  const effects=input.criteria.map(criterion=>{const e=Array.isArray(a.effects)?a.effects.find(x=>x?.criterionId===criterion.id):null;
   if(!e||e.quantity!==criterion.quantity||e.unit!==criterion.unit||!validEstimate(e.estimate,true)||!provenance(e.provenance)||!le(e.provenance?.availableAt,a.issuedAt)){issues.push('ALTERNATIVE_EFFECT_MISSING_OR_UNADMITTED:'+criterion.id);return {criterionId:criterion.id,estimate:null,deltaFromBaseline:null,limitSatisfied:null,regulationNonDegradation:null};}
   m.set(criterion.id,e.estimate);const b=baseline.get(criterion.id),r=e.estimate;const regulation=criterion.role!=='CAPACITY_REGULATION'||!b?null:criterion.direction==='HIGHER_IS_BETTER'?(r.low>=b.high?'ROBUST_NON_DEGRADATION':r.high<b.low?'ROBUST_DEGRADATION':'UNCERTAIN'):(r.high<=b.low?'ROBUST_NON_DEGRADATION':r.low>b.high?'ROBUST_DEGRADATION':'UNCERTAIN');if(regulation==='UNCERTAIN')issues.push('CAPACITY_NON_DEGRADATION_NOT_ESTABLISHED:'+criterion.id);return {criterionId:criterion.id,estimate:r,deltaFromBaseline:b?difference(r,b):null,limitSatisfied:boundWithin(r,criterion),regulationNonDegradation:regulation};
  });
  const state=issues.length?'ABSTAIN_MISSING_OR_UNVERIFIED':effects.every(e=>e.limitSatisfied===true&&e.regulationNonDegradation!=='ROBUST_DEGRADATION')?'CONDITIONAL_FEASIBLE_FOR_REVIEW':'NOT_FEASIBLE_UNDER_DECLARED_INTERVAL_LIMITS';
  if(state==='CONDITIONAL_FEASIBLE_FOR_REVIEW')maps.set(a.id,m);
  return {id:a.id,perturbationRef:a.perturbationRef,mode:a.mode,window:a.window,issuedAt:a.issuedAt,state,reasons:[...new Set(issues)],effects,design:a.design,authority:a.authority,authorityIndependentlyVerified:false,dominatesStatusQuo:state==='CONDITIONAL_FEASIBLE_FOR_REVIEW'&&baselineConditionallyFeasible?robustDominates(m,baseline,input.criteria):null,dominatedByStatusQuo:state==='CONDITIONAL_FEASIBLE_FOR_REVIEW'&&baselineConditionallyFeasible?robustDominates(baseline,m,input.criteria):null};
 });
 const nonDominatedIds=[...maps].filter(([id,m])=>!alternativeResults.find(a=>a.id===id)?.dominatedByStatusQuo&&![...maps].some(([other,n])=>other!==id&&robustDominates(n,m,input.criteria))).map(([id])=>id);
 return {...base,status:reasons.length||!maps.size?'ABSTAIN_MISSING_OR_UNVERIFIED':'CONDITIONAL_COMPARISON_ONLY',reasons:[...new Set(reasons)],flows,criteria:input.criteria,baseline:input.baseline,baselineConditionallyFeasible,alternatives:alternativeResults,nonDominatedIds,authorityIndependentlyVerified:false,tradeoffBoundary:'Non-dominated alternatives are not a winner. Preserve uncertainty, functional minimum, affected costs and scope; no aggregate scalar, no claim beyond declared criteria and no execution.'};
}

/** Institutional runtime admission, distinct from the pure declared-model audit.
 * A graph or case declaration alone cannot authenticate measurement custody. */
export function hasMihmExchangeDeclaration(node:{attributes?:Record<string,unknown>}, includeCasePayload=true){
 const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
 const a=record(node.attributes), payload=record(a.payload);
 const envelope=(v:unknown)=>{const i=record(record(v).input);return Object.hasOwn(i,'exchangeAccounting');};
 return envelope(a.mihmTypedFieldAudit)||(includeCasePayload&&envelope(payload.mihmTypedFieldAudit));
}
export function inspectMihmExchangeReadiness(nodes:Array<{nodeId:string;attributes?:Record<string,unknown>}>,graphState:string,context:ReturnType<typeof import('../../world/spect/snapshotStore').verifyPrimaryWorldSpectSnapshot>){
 const declarations=nodes.filter(node=>hasMihmExchangeDeclaration(node));
 const available=graphState==='observed';
 return {contract:'SFI-MIHM-EXCHANGE-RUNTIME-ADMISSION-1.0',scope:'BOUNDED_CANONICAL_GRAPH_READ_NOT_EXHAUSTIVE_INVENTORY',status:!available?'GRAPH_COVERAGE_UNVERIFIED':declarations.length?'DECLARATIONS_REQUIRE_EVIDENCE_REVIEW':'NO_EXCHANGE_DECLARATION',
   checkedGraphNodeCount:available?nodes.length:null,declarationsObserved:available?declarations.length:null,seenDeclarationCount:declarations.length,
   runtimeEligibleCount:available?0:null,selection:null,materialInterventionAuthorized:false,observedReturnCreated:false,methodLabStatus:'NOT_CREATED',
   context:{status:context.status,snapshotId:context.snapshotId,snapshotHash:context.snapshotHash,observedAt:context.observedAt,createdAt:context.createdAt,cutoff:context.cutoff,reason:context.reason,sourceCount:context.sources.length,domains:[...new Set(context.sources.map(s=>s.domain))],sources:context.sources,pressure:null,transfer:null,providerBytesIndependentlyVerified:false,versionAvailabilityIndependentlyVerified:false,snapshotContentVersionAsOfCutoff:'NOT_ESTABLISHED'},
   missing:declarations.length?['OWNER_SCOPED_CASE_CYCLE_AND_SOURCE_CUSTODY_REQUIRED','INDEPENDENT_SOURCE_RECIPIENT_MEASUREMENTS_REQUIRED','GOVERNED_METHOD_LAB_PREREG_AND_RETURN_REQUIRED']:['EXPLICIT_TYPED_EXCHANGE_DECLARATION_REQUIRED'],
   boundary:'Verified snapshot hash supports recorded native context only. A declaration, source registration or public context cannot authenticate paired flow measurements or authorize a Method Lab run, perturbation, transfer or RETURN.'};
}
