import test from 'node:test';
import assert from 'node:assert/strict';
import * as sft from './sftHypothesisContrast';

// Synthetic contract tests only; no observation or empirical validation.
test('all canonical hypotheses retain distinct operational designs and no frozen threshold',()=>{
 assert.equal(sft.SFT_HYPOTHESES.length,13);
 assert.deepEqual(sft.SFT_HYPOTHESES.map(x=>x.id),Array.from({length:13},(_,i)=>'H'+(i+1)));
 for(const h of sft.SFT_HYPOTHESES){assert(h.equation);assert(h.refutation);assert(h.requiredControls.length>=2);assert.equal(h.status,'PROPOSED_NOT_FROZEN');}
});
const base={id:'H1',version:'SFT-0.3',sourceHash:sft.SFT_CANON_SHA256,metric:'LOSS_GAP',scope:'TEST cohort',unit:'MW',effectThreshold:1,uncertaintyMethod:'TEST preregistered blocked resampling',controlRefs:['strong-present-state','chronological-holdout','history-ablation','order-permutation'],returnMeasure:'target',frozenAt:'2026-11-01T00:00:00Z',expectedReturnAt:'2026-11-03T00:00:00Z'};
test('a hypothesis cannot use a post hoc threshold or omit its comparator controls',()=>{
 assert(sft.parseSftContrastPlan(base));
 assert.equal(sft.parseSftContrastPlan({...base,effectThreshold:null}),null);
 assert.equal(sft.parseSftContrastPlan({...base,frozenAt:'2026-11-04T00:00:00Z'}),null);
 assert.equal(sft.parseSftContrastPlan({...base,controlRefs:['strong-present-state']}),null);
 assert.equal(sft.parseSftContrastPlan({...base,metric:'MATCHED_PATH_COST_GAP'}),null);
});
test('SFT H1 loss-gap signs preserved and no confidence interval is fabricated',()=>{
 const q=sft.derivePairedSftContrast(sft.parseSftContrastPlan(base)!,[{id:'a',baseline:4,alternative:2,unit:'MW'},{id:'b',baseline:2,alternative:5,unit:'MW'}]);
 assert.equal(q.effect,-.5);assert.equal(q.uncertaintyInterval,null);assert.equal(q.empiricalValidation,false);
 assert.equal(q.status,'DERIVED_DESCRIPTIVE_ONLY');assert.equal(q.minimumEffectMetAtPoint,false);
});
test('different units, duplicate observations, and missing data abstain',()=>{
 const p=sft.parseSftContrastPlan(base)!;
 for(const rows of [[{id:'a',baseline:1,alternative:0,unit:'s'}],[{id:'a',baseline:1,alternative:0,unit:'MW'},{id:'a',baseline:2,alternative:1,unit:'MW'}],[{id:'a',baseline:1,alternative:null,unit:'MW'}]]){
  const r=sft.derivePairedSftContrast(p,rows as any);assert.equal(r.status,'ABSTAIN');assert.equal(r.effect,null);
 }
});
test('SFT concentration uses homogeneous nonnegative loads; zero total is undefined',()=>{
 assert.equal(sft.sftLoadConcentration([{id:'a',unit:'MW',load:1},{id:'b',unit:'MW',load:3}]),.625);
 assert.equal(sft.sftLoadConcentration([{id:'a',unit:'MW',load:0},{id:'b',unit:'MW',load:0}]),null);
 assert.equal(sft.sftLoadConcentration([{id:'a',unit:'MW',load:1},{id:'b',unit:'s',load:3}]),null);
});
test('H11 total variation uses separate before/after distributions and exact original hash guard',()=>{
 const before=[2,2],realAfter=[4,0],placeboAfter=[3,1],digest='a'.repeat(64);
 const r=sft.sftIntegrationContrast({before,realAfter,placeboAfter,originalBeforeHash:digest,originalAfterHash:digest});
 assert.equal(r.realShift,.5);assert.equal(r.placeboShift,.25);assert.equal(r.effect,.25);assert.equal(r.originalPreserved,true);
 assert.equal(sft.sftIntegrationContrast({before,realAfter,placeboAfter,originalBeforeHash:digest,originalAfterHash:'b'.repeat(64)}).status,'ORIGINAL_HASH_MISMATCH');
});

test('SFT H2 does not compare only final-state cost while hiding path cost',()=>{
 const r=sft.sftTrajectoryCost([{stateCost:2,pathCost:4,unit:'s'},{stateCost:3,pathCost:0,unit:'s'}]);
 assert.deepEqual(r,{unit:'s',stateCost:5,pathCost:4,total:9});
 assert.equal(sft.sftTrajectoryCost([{stateCost:2,pathCost:4,unit:'s'},{stateCost:3,pathCost:null,unit:'s'}] as any),null);
});
test('SFT H3 reports per-node residuals with no causal transfer or global scalar',()=>{
 const r=sft.sftRedistributionResiduals([{id:'a',unit:'MW',observed:8,nullExpected:6},{id:'b',unit:'MW',observed:3,nullExpected:5}]);
 assert.deepEqual(r?.residuals,[{id:'a',unit:'MW',residual:2},{id:'b',unit:'MW',residual:-2}]);
 assert.equal(r?.causalTransferEstablished,false);
 assert.equal(sft.sftRedistributionResiduals([{id:'a',unit:'MW',observed:8,nullExpected:null}] as any),null);
});
test('H4 scale correspondence requires a declared partition and matching native quantity',()=>{
 const fine=[{id:'a',unit:'MW',value:10},{id:'b',unit:'MW',value:5}];
 assert.deepEqual(sft.sftScaleCorrespondence(fine,[{id:'coarse',unit:'MW',value:14,members:['a','b']}]),[{id:'coarse',unit:'MW',aggregate:15,observed:14,absoluteError:1}]);
 assert.equal(sft.sftScaleCorrespondence(fine,[{id:'coarse',unit:'MW',value:14,members:['a']}]),null);
});
test('H5 recovery after interruption is right-censored if recovery is not observed',()=>{
 assert.deepEqual(sft.sftRecoveryLatency('2026-01-01T00:00:00Z','2026-01-01T00:10:00Z',null),{elapsedMs:600000,rightCensored:true});
 assert.deepEqual(sft.sftRecoveryLatency('2026-01-01T00:00:00Z','2026-01-01T00:10:00Z','2026-01-01T00:03:00Z'),{elapsedMs:180000,rightCensored:false});
 assert.equal(sft.sftRecoveryLatency('2026-01-01T00:00:00Z','2026-01-01T00:10:00Z','2026-01-01T00:11:00Z'),null);
});
test('H6 checks each declared critical dimension; never imputes missing readings',()=>{
 const limits=[{id:'thermal',unit:'°C',lower:19,upper:23},{id:'flow',unit:'L/s',lower:3,upper:null}];
 const rows=[{id:'thermal',unit:'°C',values:[20,21]},{id:'flow',unit:'L/s',values:[4,2]}];
 const r=sft.sftSampledViability(limits,rows,2);
 assert.equal(r?.allSamplesWithinLimits,false);assert.equal(r?.homeostasisEstablished,false);
 assert.equal(sft.sftSampledViability(limits,rows.slice(0,1),2),null);
});
test('H9 exact recovery and H10 balanced provenance results preserve explicit missing and uncertainty',()=>{
 const a='a'.repeat(64),b='b'.repeat(64);
 const r=sft.sftRelationalRecovery([{id:'ok',originalHash:a,originalLineageHash:b,recoveredHash:a,recoveredLineageHash:b},{id:'lost',originalHash:a,originalLineageHash:b,recoveredHash:null,recoveredLineageHash:null}]);
 assert.equal(r?.fraction,.5);assert.equal(r?.provenanceAuthenticated,false);
 const v=sft.sftProvenanceAccuracy([{id:'o1',truth:'ORIGINAL',judgment:'ORIGINAL'},{id:'o2',truth:'ORIGINAL',judgment:'ORIGINAL'},{id:'r1',truth:'RECONSTRUCTION',judgment:'ORIGINAL'}]);
 assert.equal(v?.balancedAccuracy,.5);assert.equal(v?.ordinaryAccuracy,2/3);assert.equal(v?.independentReviewVerified,false);
});
test('H13 reports co-primary option and decision differences, not a universal effect',()=>{
 const r=sft.sftNarrativeContrast({optionUniverse:['a','b','c'],beforeOptions:['a'],narrativeOptions:['a','b'],controlOptions:['a'],beforeChoices:[2,2,0],narrativeChoices:[4,0,0],controlChoices:[3,1,0]});
 assert.equal(r?.optionShiftGap,.5);assert.equal(r?.decisionShiftGap,.25);assert.equal(r?.causalEstablished,false);
});

test('unit-specific ranges, H4 direction and H13 dual outcomes cannot be bypassed',()=>{
 assert.equal(sft.parseSftContrastPlan({...base,frozenAt:'2026-02-30T00:00:00Z'}),null);
 assert.equal(sft.parseSftContrastPlan({...base,privateTwinPayload:{secret:'TEST'}}),null);
 const p={...base,id:'H13',metric:'NARRATIVE_OPTIONS_AND_DECISION_SHIFT',unit:'ratio',effectThreshold:.03,controlRefs:['non-narrative-control','fixed-option-universe','recorded-decisions','ethics-and-consent-if-human']};
 assert.equal(sft.parseSftContrastPlan(p),null);
 assert(sft.parseSftContrastPlan({...p,secondaryEffectThreshold:.04,secondaryReturnMeasure:'decision'}));
 assert.equal(sft.parseSftContrastPlan({...p,unit:'MW',secondaryEffectThreshold:.04,secondaryReturnMeasure:'decision'}),null);
 assert.equal(sft.parseSftContrastPlan({...p,effectThreshold:100,secondaryEffectThreshold:.04,secondaryReturnMeasure:'decision'}),null);
 const h4={...base,id:'H4',metric:'SCALE_CORRESPONDENCE_ERROR',controlRefs:['fixed-aggregation','fixed-boundary','resolution-sensitivity','independent-replication']};
 assert.equal(sft.parseSftContrastPlan(h4),null);
 assert(sft.parseSftContrastPlan({...h4,comparison:'AT_MOST'}));
});
test('sparse arrays are unknown and null shape fails closed',()=>{
 assert.equal(sft.sftSampledViability([{id:'x',unit:'s',lower:0,upper:10}],[{id:'x',unit:'s',values:[1,,3] as number[]}],3),null);
 assert.equal(sft.sftSampledViability([null] as any,[null] as any,3),null);
 assert.equal(sft.sftLoadConcentration([{id:'a',unit:'MW',load:1},, {id:'b',unit:'MW',load:2}] as any),null);
 assert.equal(sft.derivePairedSftContrast(sft.parseSftContrastPlan(base)!,[{id:'a',unit:'MW',baseline:1,alternative:2},, {id:'b',unit:'MW',baseline:2,alternative:1}] as any).status,'ABSTAIN');
});

test('historical paired losses are described without backdating a preregistration or threshold',()=>{
 const r=sft.deriveRetrospectivePairedLoss([{id:'a',baseline:4,alternative:2,unit:'MW'},{id:'b',baseline:2,alternative:5,unit:'MW'}],'MW');
 assert.equal(r.status,'DERIVED_DESCRIPTIVE_ONLY');assert.equal(r.effect,-.5);assert.equal(r.relativeImprovement,-.5/3);
 assert.equal(r.minimumEffectMetAtPoint,null);assert.equal(r.preregistrationVerified,false);assert.equal(r.empiricalValidation,false);assert.equal(r.uncertaintyInterval,null);
 assert.equal(r.alternativeLowerPairs,1);assert.equal(r.alternativeHigherPairs,1);assert.equal(r.equalPairs,0);
});
test('retrospective paired loss abstains on incompatible rows and preserves unidentifiable relative change',()=>{
 for(const rows of [[{id:'a',baseline:1,alternative:0,unit:'MW'},{id:'a',baseline:2,alternative:1,unit:'MW'}],
 [{id:'a',baseline:1,alternative:0,unit:'MW'},{id:'b',baseline:2,alternative:1,unit:'s'}],
 [{id:'a',baseline:1,alternative:0,unit:'MW'},,{id:'b',baseline:2,alternative:1,unit:'MW'}]]){
  assert.equal(sft.deriveRetrospectivePairedLoss(rows as any,'MW').status,'ABSTAIN');
 }
 const r=sft.deriveRetrospectivePairedLoss([{id:'a',baseline:0,alternative:1,unit:'MW'},{id:'b',baseline:0,alternative:0,unit:'MW'}],'MW');
 assert.equal(r.relativeImprovement,null);assert.equal(r.equalPairs,1);assert.equal(r.alternativeHigherPairs,1);
});
