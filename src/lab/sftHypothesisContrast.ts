import { parseExplicitUtcInstant } from '../core/cycle/universalReturnContrastIdempotency.ts';
/**
 * SFT-0.3 S03/S05/S14/S15/S15b/S17/S19-S21/S23.
 * Operational candidate definitions, NOT a frozen canon or empirical validation.
 * Domain-specific observations, native units and independent review remain
 * prerequisites of the existing Method Lab Reality Grounding contract.
 */
export const SFT_CANON_SHA256='77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f';
const h=(id:string,metric:string,equation:string,requiredControls:string[],refutation:string)=>({id,metric,equation,requiredControls,refutation,status:'PROPOSED_NOT_FROZEN' as const});
export const SFT_HYPOTHESES=[
 h('H1','LOSS_GAP','mean(L(M0)-L(M1)) on identical held-out outcomes',['strong-present-state','chronological-holdout','history-ablation','order-permutation'],'No reproducible gain or enriched present-state model matches M1. S23 K1 requires PTE and another domain.'),
 h('H2','MATCHED_PATH_COST_GAP','C(γ)=Cstate+Cpath per compatible unit; paired |mean(Cb-Ca)| with relative gap reported separately',['matched-endpoint-hash','present-state-common-support','independent-operational-meter','randomized-order'],'No effect beyond frozen minimum after known state, cache, mechanisms and baseline; S23 K2 proposed 3%, not frozen.'),
 h('H3','REDISTRIBUTION_RESIDUAL','r_j = observed post-load_j - null proportional counterfactual_j; H_L=Σ_i(L_i/Σ_j L_j)^2',['typed-neighbor-graph','total-load-control','capacity-control','proportional-null'],'Topology/destination does not add reproducible information controlling total load/capacity. S20/K3 replication in at least two of three domains.'),
 h('H4','SCALE_CORRESPONDENCE_ERROR','|A(r_fine)-r_coarse| over predeclared aggregation A and compatible units',['fixed-aggregation','fixed-boundary','resolution-sensitivity','independent-replication'],'Correspondence disappears under declared resolution/boundary/aggregation choices. S20/K3.'),
 h('H5','RECOVERY_LATENCY_LOSS_GAP','L(M0(resources,dynamics))-L(M1(M0,τ_recovery)); τ from declared recovery criterion',['resource-control','recovery-event-definition','right-censoring','chronological-holdout'],'Latency adds no reproducible information beyond resource availability and known dynamics.'),
 h('H6','FUNCTION_VIABILITY_AND_RECONFIGURATION','∀t,k: K_k(t) within declared viable bounds; independent organization-change contrast',['critical-function-limits','independent-organization-observation','ordinary-persistence-control'],'Dynamic homeostasis is not operationally distinguishable from persistence or the selected measurement model.'),
 h('H7','MULTISCALE_LOSS_GAP','L(M0 enriched macro)-L(M1(M0,history,microstructure))',['matched-macro-state','strong-present-state','independent-response-observation','chronological-holdout'],'Enriched present state fully explains differences without historical or finer-scale information.'),
 h('H8','AGENCY_LOSS_GAP','L(M0(state,inputs,known policy))-L(M1(M0,recognized options,selection))',['measurable-agency','known-decision-mechanism','alternative-exposure-control','chronological-holdout'],'No incremental reproducible contribution from recognized options/selection. No anthropomorphism.'),
 h('H9','RELATIONAL_RECOVERY_FRACTION','recovered original configurations with intact provenance / preregistered corpus size',['original-configuration-hash','original-provenance','declared-reinterpretation-corpus'],'Recovery with provenance falls below the frozen fraction of cases.'),
 h('H10','BALANCED_PROVENANCE_ACCURACY','(TPR_original+TPR_reconstruction)/2; contrast metadata visible vs hidden',['balanced-ground-truth','blinded-review','metadata-hidden-control','adversarial-reconstruction'],'Visible provenance fails frozen accuracy threshold; S23 K4 proposed 0.90, not frozen.'),
 h('H11','INTEGRATION_TV_GAP','TV(P_real_after,P_before)-TV(P_placebo_after,P_before), subject to hash(I0 before)=hash(I0 after)',['original-hash-invariance','placebo-reconstruction','fixed-choice-set','independent-decision-log'],'Original changes or real shift does not exceed placebo. S21/K5; human trials require ethics and consent.'),
 h('H12','NONADJACENT_RECONSTRUCTION_LOSS_GAP','L(adjacency-only)-L(typed nonadjacent relations) on same independent utility outcome',['adjacency-only-control','typed-nonadjacent-relations','heldout-utility','leakage-control'],'No reproducible improvement from nonadjacent relations relative to adjacency-only.'),
 h('H13','NARRATIVE_OPTIONS_AND_DECISION_SHIFT','Δ recognized option set and Δ decision distribution against no narrative control; co-primary frozen estimands',['non-narrative-control','fixed-option-universe','recorded-decisions','ethics-and-consent-if-human'],'Neither recognized choices nor subsequent decisions exceed the frozen control thresholds. S21/K5.'),
] as const;
type CriticalLimit={id:string;unit:string;lower:number|null;upper:number|null};
export type SftContrastPlan={id:string;version:'SFT-0.3';sourceHash:string;metric:string;scope:string;unit:string;effectThreshold:number;comparison?:'AT_LEAST'|'AT_MOST';uncertaintyMethod:string;controlRefs:string[];returnMeasure:string;frozenAt:string;expectedReturnAt:string;secondaryEffectThreshold?:number;secondaryReturnMeasure?:string;criticalLimits?:CriticalLimit[];expectedSamples?:number};
const nonempty=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=4000;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const stamp=(x:unknown)=>parseExplicitUtcInstant(x)?.microseconds??null;
const instant=(x:unknown)=>stamp(x)!==null;
function dense(a:unknown,max=100000):boolean{if(!Array.isArray(a)||a.length>max)return false;for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i))return false;return true;}
const exactKeys=(x:object,keys:string[])=>Object.keys(x).every(k=>keys.includes(k));
const ratio=(x:unknown):x is number=>finite(x)&&x>=0&&x<=1;
const validCritical=(l:CriticalLimit)=>!!l&&typeof l==='object'&&!Array.isArray(l)&&exactKeys(l,['id','unit','lower','upper'])&&nonempty(l.id)&&nonempty(l.unit)&&(l.lower!==null||l.upper!==null)&&(l.lower===null||finite(l.lower))&&(l.upper===null||finite(l.upper))&&(l.lower===null||l.upper===null||l.lower<=l.upper);
export function parseSftContrastPlan(value:unknown):SftContrastPlan|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const p=value as SftContrastPlan,definition=SFT_HYPOTHESES.find(h=>h.id===p.id);
 const keys=['id','version','sourceHash','metric','scope','unit','effectThreshold','comparison','uncertaintyMethod','controlRefs','returnMeasure','frozenAt','expectedReturnAt'];
 if(p.id==='H13')keys.push('secondaryEffectThreshold','secondaryReturnMeasure');
 if(p.id==='H6')keys.push('criticalLimits','expectedSamples');
 if(!exactKeys(p,keys)||!definition||p.version!=='SFT-0.3'||p.sourceHash!==SFT_CANON_SHA256||p.metric!==definition.metric||
 ![p.scope,p.unit,p.uncertaintyMethod,p.returnMeasure].every(nonempty)||!finite(p.effectThreshold)||p.effectThreshold<0||
 (p.id==='H4'?p.comparison!=='AT_MOST':p.comparison!==undefined&&p.comparison!=='AT_LEAST')||
 !instant(p.frozenAt)||!instant(p.expectedReturnAt)||stamp(p.frozenAt)!>=stamp(p.expectedReturnAt)!||
 !dense(p.controlRefs,64)||!p.controlRefs.every(nonempty)||new Set(p.controlRefs).size!==p.controlRefs.length||
 !definition.requiredControls.every(c=>(p.controlRefs as string[]).includes(c)))return null;
 if(['H6','H9','H10','H11','H13'].includes(p.id)&&(p.unit!=='ratio'||!ratio(p.effectThreshold)))return null;
 if(p.id==='H13'&&(!ratio(p.secondaryEffectThreshold)||!nonempty(p.secondaryReturnMeasure)||p.returnMeasure===p.secondaryReturnMeasure))return null;
 if(p.id==='H6'&&(!Array.isArray(p.criticalLimits)||!dense(p.criticalLimits,1000)||!p.criticalLimits.length||!(p.criticalLimits as CriticalLimit[]).every(validCritical)||new Set((p.criticalLimits as CriticalLimit[]).map(l=>l.id)).size!==p.criticalLimits.length||(p.criticalLimits as CriticalLimit[]).some(l=>l.id===p.returnMeasure)||!Number.isSafeInteger(p.expectedSamples)||p.expectedSamples!<1||p.expectedSamples!>100000||p.expectedSamples!*p.criticalLimits.length>1000000))return null;
 return p;
}
const pairedMetrics=new Set(['LOSS_GAP','MATCHED_PATH_COST_GAP','RECOVERY_LATENCY_LOSS_GAP','MULTISCALE_LOSS_GAP','AGENCY_LOSS_GAP','NONADJACENT_RECONSTRUCTION_LOSS_GAP']);
export type ScalarPair={id:string;baseline:number;alternative:number;unit:string};
function pairedLossArithmetic(rows:ScalarPair[],unit:string){
 if(!nonempty(unit)||!dense(rows,100000)||rows.length<2||rows.some(r=>!nonempty(r?.id)||r.unit!==unit||!finite(r.baseline)||!finite(r.alternative)||r.baseline<0||r.alternative<0)||new Set(rows.map(r=>r.id)).size!==rows.length)return {status:'ABSTAIN' as const,reason:'UNSUPPORTED_OR_INCOMMENSURATE_PAIRED_DATA'};
 const n=rows.length,b=rows.reduce((a,r)=>a+r.baseline/n,0),v=rows.reduce((a,r)=>a+r.alternative/n,0),gap=b-v;
 if(!finite(b)||!finite(v)||!finite(gap))return {status:'ABSTAIN' as const,reason:'NUMERIC_RANGE_EXCEEDED'};
 return {status:'DERIVED_DESCRIPTIVE_ONLY' as const,n,unit,baselineMean:b,alternativeMean:v,effect:gap,relativeImprovement:b>0&&finite(gap/b)?gap/b:null,
  alternativeLowerPairs:rows.filter(r=>r.alternative<r.baseline).length,alternativeHigherPairs:rows.filter(r=>r.alternative>r.baseline).length,equalPairs:rows.filter(r=>r.alternative===r.baseline).length};
}
/** Historical rows may be compared arithmetically without manufacturing a
 * frozen plan. No threshold, uncertainty, evidence admission or preregistration
 * is inferred from the input; result must remain descriptive. */
export function deriveRetrospectivePairedLoss(rows:ScalarPair[],unit:string){
 const boundary={epistemicClass:'DERIVED' as const,empiricalValidation:false as const,uncertaintyInterval:null,canonicalMutation:false as const,independentReviewVerified:false as const,preregistrationVerified:false as const,minimumEffectMetAtPoint:null};
 const result=pairedLossArithmetic(rows,unit);
 if(result.status==='ABSTAIN')return {...boundary,...result,n:0,effect:null,relativeImprovement:null};
 return {...boundary,...result,reason:'Retrospective point arithmetic only; no frozen threshold, independent admission or scientific validation.'};
}
export function derivePairedSftContrast(plan:SftContrastPlan,rows:ScalarPair[]){
 const boundary={epistemicClass:'DERIVED' as const,empiricalValidation:false as const,uncertaintyInterval:null,canonicalMutation:false as const,independentReviewVerified:false as const};
 const abstain=(reason:string)=>({...boundary,status:'ABSTAIN' as const,reason,n:0,effect:null,minimumEffectMetAtPoint:null,relativeImprovement:null});
 if(!parseSftContrastPlan(plan)||!pairedMetrics.has(plan.metric))return abstain('UNSUPPORTED_OR_INCOMMENSURATE_PAIRED_DATA');
 const result=pairedLossArithmetic(rows,plan.unit);
 if(result.status==='ABSTAIN')return abstain(result.reason);
 const effect=plan.metric==='MATCHED_PATH_COST_GAP'?Math.abs(result.effect):result.effect;
 return {...boundary,status:result.status,n:result.n,unit:result.unit,baselineMean:result.baselineMean,alternativeMean:result.alternativeMean,effect,relativeImprovement:result.relativeImprovement,minimumEffectMetAtPoint:effect>=plan.effectThreshold,reason:'Point contrast only; prerequisites and sampling/measurement uncertainty require independent review. No support or refutation is certified.'};
}
/** SFT S05: H_L not itself friction or proof of causal burden transfer. */
export function sftLoadConcentration(rows:Array<{id:string;unit:string;load:number}>):number|null{
 if(!dense(rows,100000)||!rows.length||rows.some(r=>!nonempty(r?.id)||!nonempty(r.unit)||!finite(r.load)||r.load<0)||new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.unit)).size!==1)return null;
 const max=rows.reduce((a,r)=>Math.max(a,r.load),0);if(max===0)return null;
 const total=rows.reduce((a,r)=>a+r.load/max,0);return rows.reduce((a,r)=>a+(r.load/max/total)**2,0);
}
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function tv(a:number[],b:number[]):number|null{
 if(!dense(a,10000)||!dense(b,10000)||a.length!==b.length||!a.length||[...a,...b].some(x=>!finite(x)||x<0))return null;
 const x=a.reduce((s,v)=>s+v,0),y=b.reduce((s,v)=>s+v,0);
 if(!finite(x)||!finite(y)||x<=0||y<=0)return null;
 return a.reduce((s,v,i)=>s+Math.abs(v/x-b[i]/y),0)/2;
}
/** S21/H11: decision categories must be the same preregistered order. Hash equality is NOT proof of provenance. */
export function sftIntegrationContrast(input:{before:number[];realAfter:number[];placeboAfter:number[];originalBeforeHash:string;originalAfterHash:string}){
 const base={empiricalValidation:false as const,provenanceVerified:false as const,uncertaintyInterval:null};
 if(!input||!hash(input.originalBeforeHash)||!hash(input.originalAfterHash))return {...base,status:'ABSTAIN',originalPreserved:null,realShift:null,placeboShift:null,effect:null};
 if(input.originalBeforeHash!==input.originalAfterHash)return {...base,status:'ORIGINAL_HASH_MISMATCH',originalPreserved:false,realShift:null,placeboShift:null,effect:null};
 const realShift=tv(input.before,input.realAfter),placeboShift=tv(input.before,input.placeboAfter);
 if(realShift===null||placeboShift===null)return {...base,status:'ABSTAIN',originalPreserved:true,realShift:null,placeboShift:null,effect:null};
 return {...base,status:'DERIVED_DESCRIPTIVE_ONLY',originalPreserved:true,realShift,placeboShift,effect:realShift-placeboShift};
}

/** S03: compatible nonnegative states and path costs; no cross-unit conversion. */
export function sftTrajectoryCost(rows:Array<{stateCost:number;pathCost:number;unit:string}>){
 if(!dense(rows,100000)||!rows.length||rows.some(r=>!nonempty(r?.unit)||!finite(r.stateCost)||!finite(r.pathCost)||r.stateCost<0||r.pathCost<0)||new Set(rows.map(r=>r.unit)).size!==1)return null;
 const stateCost=rows.reduce((a,r)=>a+r.stateCost,0),pathCost=rows.reduce((a,r)=>a+r.pathCost,0),total=stateCost+pathCost;
 return [stateCost,pathCost,total].every(finite)?{unit:rows[0].unit,stateCost,pathCost,total}:null;
}
/** S20: the supplied model-null expected values must be preregistered externally.
 * A residual is not proof that local relief caused the neighbor burden. */
export function sftRedistributionResiduals(rows:Array<{id:string;unit:string;observed:number;nullExpected:number}>){
 if(!dense(rows,100000)||!rows.length||rows.some(r=>!nonempty(r?.id)||!nonempty(r.unit)||!finite(r.observed)||!finite(r.nullExpected)||r.observed<0||r.nullExpected<0)||new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.unit)).size!==1)return null;
 const residuals=rows.map(r=>({id:r.id,unit:r.unit,residual:r.observed-r.nullExpected}));
 return residuals.every(r=>finite(r.residual))?{residuals,causalTransferEstablished:false as const,nullModelVerified:false as const}:null;
}
/** H4: only a declared additive aggregation across a disjoint full partition.
 * Non-additive quantities need a domain-specific operator, never this sum. */
export function sftScaleCorrespondence(fine:Array<{id:string;unit:string;value:number}>,coarse:Array<{id:string;unit:string;value:number;members:string[]}>){
 const valid=(r:{id:string;unit:string;value:number})=>!!r&&nonempty(r.id)&&nonempty(r.unit)&&finite(r.value);
 if(!dense(fine,100000)||!dense(coarse,100000)||!fine.length||!coarse.length||coarse.length>fine.length||!fine.every(valid)||!coarse.every(valid)||new Set(fine.map(x=>x.id)).size!==fine.length||new Set(coarse.map(x=>x.id)).size!==coarse.length)return null;
 const map=new Map(fine.map(x=>[x.id,x])),used=new Set<string>(),out=[];
 for(const c of coarse){
  if(!dense(c.members,fine.length)||!c.members.length)return null;
  let aggregate=0;
  for(const id of c.members){const f=map.get(id);if(!f||used.has(id)||f.unit!==c.unit)return null;used.add(id);aggregate+=f.value;}
  if(!finite(aggregate)||!finite(aggregate-c.value))return null;
  out.push({id:c.id,unit:c.unit,aggregate,observed:c.value,absoluteError:Math.abs(aggregate-c.value)});
 }
 return used.size===fine.length?out:null;
}
/** H5: interval to first independently-defined recovery event; otherwise censor. */
export function sftRecoveryLatency(start:string,observationEnd:string,recoveredAt:string|null){
 if(!instant(start)||!instant(observationEnd)||recoveredAt!==null&&!instant(recoveredAt))return null;
 const a=stamp(start)!,b=stamp(observationEnd)!,r=recoveredAt===null?b:stamp(recoveredAt)!;
 return a<=r&&r<=b?{elapsedMs:Number(r-a)/1000,rightCensored:recoveredAt===null}:null;
}
/** H6: samples only, not continuous-time viability or proved homeostasis. Each
 * dimension keeps its native units and threshold; no aggregate score. */
export function sftSampledViability(limits:Array<{id:string;unit:string;lower:number|null;upper:number|null}>,rows:Array<{id:string;unit:string;values:number[]}>,expectedSamples:number){
 if(!dense(limits,1000)||!dense(rows,1000)||!limits.length||rows.length!==limits.length||!limits.every(validCritical)||rows.some(r=>!r||typeof r!=='object'||!nonempty(r.id)||!nonempty(r.unit))||!Number.isInteger(expectedSamples)||expectedSamples<1||expectedSamples>100000||limits.length*expectedSamples>1000000||new Set(limits.map(l=>l.id)).size!==limits.length||new Set(rows.map(r=>r.id)).size!==rows.length)return null;
 const out=[];
 for(const l of limits){
  if(!nonempty(l?.id)||!nonempty(l.unit)||l.lower===null&&l.upper===null||l.lower!==null&&!finite(l.lower)||l.upper!==null&&!finite(l.upper)||l.lower!==null&&l.upper!==null&&l.lower>l.upper)return null;
  const r=rows.find(x=>x.id===l.id);if(!r||r.unit!==l.unit||!dense(r.values,expectedSamples)||r.values.length!==expectedSamples||r.values.some(v=>!finite(v)))return null;
  const violations=r.values.filter(v=>l.lower!==null&&v<l.lower||l.upper!==null&&v>l.upper).length;
  out.push({id:l.id,unit:l.unit,sampledViolations:violations});
 }
 return {dimensions:out,allSamplesWithinLimits:out.every(x=>x.sampledViolations===0),homeostasisEstablished:false as const,organizationChangeVerified:false as const};
}
/** H9: known corpus cases only; explicit null counts as unrecovered, not an
 * absent unknown corpus member. Hash matches do not authenticate provenance. */
export function sftRelationalRecovery(rows:Array<{id:string;originalHash:string;originalLineageHash:string;recoveredHash:string|null;recoveredLineageHash:string|null}>){
 if(!dense(rows,100000)||!rows.length||rows.some(r=>!nonempty(r?.id)||!hash(r.originalHash)||!hash(r.originalLineageHash)||r.recoveredHash!==null&&!hash(r.recoveredHash)||r.recoveredLineageHash!==null&&!hash(r.recoveredLineageHash))||new Set(rows.map(r=>r.id)).size!==rows.length)return null;
 const recovered=rows.filter(r=>r.originalHash===r.recoveredHash&&r.originalLineageHash===r.recoveredLineageHash).length;
 return {n:rows.length,recovered,fraction:recovered/rows.length,provenanceAuthenticated:false as const,corpusCompletenessVerified:false as const};
}
/** H10: both true labels required. ABSTAIN is incorrect, not silently excluded. */
export function sftProvenanceAccuracy(rows:Array<{id:string;truth:'ORIGINAL'|'RECONSTRUCTION';judgment:'ORIGINAL'|'RECONSTRUCTION'|'ABSTAIN'}>){
 if(!dense(rows,100000)||rows.length<2||rows.some(r=>!nonempty(r?.id)||!['ORIGINAL','RECONSTRUCTION'].includes(r.truth)||!['ORIGINAL','RECONSTRUCTION','ABSTAIN'].includes(r.judgment))||new Set(rows.map(r=>r.id)).size!==rows.length)return null;
 const a=rows.filter(r=>r.truth==='ORIGINAL'),b=rows.filter(r=>r.truth==='RECONSTRUCTION');if(!a.length||!b.length)return null;
 const x=a.filter(r=>r.truth===r.judgment).length,y=b.filter(r=>r.truth===r.judgment).length;
 return {originalN:a.length,reconstructionN:b.length,correctOriginal:x,correctReconstruction:y,balancedAccuracy:(x/a.length+y/b.length)/2,ordinaryAccuracy:(x+y)/rows.length,independentReviewVerified:false as const,groundTruthVerified:false as const};
}
/** H13: option-set Jaccard distance and decision TV are separate co-primary
 * descriptives. Same fixed category order; missing observations never zero. */
export function sftNarrativeContrast(input:{optionUniverse:string[];beforeOptions:string[];narrativeOptions:string[];controlOptions:string[];beforeChoices:number[];narrativeChoices:number[];controlChoices:number[]}){
 const u=input?.optionUniverse;if(!dense(u,10000)||!u.length||!u.every(nonempty)||new Set(u).size!==u.length)return null;
 const universe=new Set(u);const valid=(a:string[])=>dense(a,u.length)&&a.every(x=>universe.has(x))&&new Set(a).size===a.length;
 if(!valid(input.beforeOptions)||!valid(input.narrativeOptions)||!valid(input.controlOptions))return null;
 const j=(a:string[],b:string[])=>{const s=new Set(a),t=new Set(b),union=new Set([...s,...t]);return union.size?1-[...s].filter(x=>t.has(x)).length/union.size:0;};
 const choice=[input.beforeChoices,input.narrativeChoices,input.controlChoices];if(choice.some(x=>!dense(x,u.length)||x.length!==u.length))return null;
 const n=tv(input.beforeChoices,input.narrativeChoices),c=tv(input.beforeChoices,input.controlChoices);if(n===null||c===null)return null;
 return {optionShiftGap:j(input.beforeOptions,input.narrativeOptions)-j(input.beforeOptions,input.controlOptions),decisionShiftGap:n-c,causalEstablished:false as const,ethicsAndConsentVerified:false as const,uncertaintyInterval:null};
}
