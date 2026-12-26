import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMihmFoundationMissingness } from './mihmFoundationDiagnostic';

test('MIHM G1 detects null-vs-zero observational equivalence in current reduced math', () => {
  const result = evaluateMihmFoundationMissingness();
  assert.equal(result.epistemicClass, 'SIMULATED');
  assert.equal(result.validationLevel, 'SIMULATION');
  assert.equal(result.measuredSystemClaim, false);
  assert.equal(result.observations.nullVsZeroIdentical, true);
  assert.equal(result.observations.guardedMissingAbstains, true);
  assert.equal(result.observations.guardedSyntheticZeroAbstains, true);
  assert.equal(result.observations.guardedEmptyAbstains, true);
  assert.equal(result.outputs.gatedResearchCandidate.missing.decision, 'ABSTAIN');
  assert.equal(result.outputs.gatedResearchCandidate.measuredZeroSynthetic.decision, 'ABSTAIN');
  assert.equal(result.outputs.gatedResearchCandidate.empty.decision, 'ABSTAIN');
  assert.equal(result.outputs.gatedResearchCandidate.canonicalPhiCalculated, false);
  assert.equal(result.outputs.gatedResearchCandidate.sourceProvenanceVerified, false);
  assert.equal(result.observations.nullInputsExplicitlyWarned, false);
  assert.equal(result.observations.measuredCoverage, 2 / 3);
  assert.ok(Math.abs(result.observations.meanZeroImputed - (1.4 / 3)) < 1e-12);
  assert.ok(Math.abs(result.observations.meanAvailableCase - 0.7) < 1e-12);
  assert.equal(result.observations.noNodesProducesNumericContinuity, true);
  assert.equal(result.observations.controlNumericPerturbationChangesOutput, true);
  assert.equal(result.outputs.null.vector.continuity, result.outputs.explicitZero.vector.continuity);
  assert.equal(result.decision, 'ABSTAIN_FROM_EMPIRICAL_HOMEOSTASIS_CLAIM');
});

test('MIHM G1 is repeatable and does not invent canonical Phi or observed-world results', () => {
  const first = evaluateMihmFoundationMissingness();
  const second = evaluateMihmFoundationMissingness();
  assert.deepEqual(first, second);
  assert.equal(first.outputs.null.vector.phi, first.outputs.null.vector.continuity); // legacy alias only
  assert.ok(first.limitations.some((x) => x.includes('not canonical Phi')));
  assert.ok(first.limitations.some((x) => x.includes('No real-world homeostasis')));
});

test('Method Lab exposes the real frozen Manhattan cohort without claiming source truth or validated alarms',async()=>{
  const { readFileSync }=await import('node:fs');
  const mod=await import('./mihmFoundationDiagnostic');
  const raw=readFileSync('docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json');
  const original=JSON.parse(readFileSync('docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json','utf8'));
  const fn=(mod as any).evaluateMihmHistoricalSignalCalibration;
  assert.equal(typeof fn,'function');
  const result=fn(raw,original.sourceArchiveSHA256);
  assert.equal(result.status,'RETROSPECTIVE_CANDIDATES_ONLY');
  assert.equal(result.archivedDays,365);
  assert.equal(result.epistemicClass,'DERIVED');
  assert.equal(result.series.length,4);
  assert(result.series.every((r:any)=>r.screen.status==='EXPLORATORY_SCREENING'&&r.screen.falseAlarmRate===null));
  assert.equal(result.sourceVintage,'NOT_VERIFIED');
  assert.equal(result.empiricalSftValidated,false);
  assert.equal(result.productionPromotionAllowed,false);
  assert.equal(fn(Buffer.concat([raw,Buffer.from(' ')]),original.sourceArchiveSHA256).status,'ABSTAINED');
  assert.equal(fn(Buffer.from('{}'),'not-a-hash').status,'ABSTAINED');
});

test('Reality Grounding is cumulative, rejects shared lineage, preserves refutation, and never self-certifies (contract QA only)',async()=>{
  const {assessRealityGrounding}=await import('./experimentContract') as any;
  assert.equal(typeof assessRealityGrounding,'function');
  const plan={
    claim:'Functional loss',measurand:'Service unavailable minutes',unit:'minutes',
    scope:'specified service cohort',claimType:'PREDICTIVE',independenceBoundary:['training-source'],
    reviewerSeparationRequired:true,
    criteria:[1,2,3,4].map(level=>({level,method:'predeclared control '+level,metric:'error',unit:'minutes',comparison:'AT_MOST',threshold:5})),
  };
  const context={cutoff:'2026-10-01T00:00:00Z',asOf:'2026-12-01T00:00:00Z',
    constructionRefs:['fit'],constructionHashes:['a'.repeat(64)],returnRefs:['r1','r2','r3','r4']};
  const evidence=[1,2,3,4].map(level=>({
    level,referenceRef:'r'+level,referenceHash:String(level).repeat(64),lineageRoots:['independent-'+level],
    scope:plan.scope,measurand:plan.measurand,unit:plan.unit,metric:'error',metricUnit:'minutes',
    testKind:['OPERATIONAL_DEFINITION','CONVERGENT_MEASUREMENT','DISCRIMINANT_CONTROL','PROSPECTIVE_OUTCOME'][level-1],
    value:2,uncertainty:1,traceabilityRef:'calibration-receipt-'+level,sourceKind:'OBSERVED_REFERENCE',
    observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-11-03T00:00:00Z',
  }));
  const ready=assessRealityGrounding(plan,evidence,context);
  assert.equal(ready.levelContrastStatus,'READY_FOR_INDEPENDENT_REVIEW');
  assert.equal(ready.status,'NOT_VALIDATED');
  assert.equal(ready.identifiability.status,'UNASSESSED');
  assert.equal(ready.validated,false);
  assert.equal(ready.requiredLevels,4);
  const reused=structuredClone(evidence);reused[1].lineageRoots=['training-source'];
  const blocked=assessRealityGrounding(plan,reused,context);
  assert.equal(blocked.status,'NOT_VALIDATED');assert.equal(blocked.consecutiveSatisfiedLevels,1);
  assert(blocked.levels[1].reasons.includes('CIRCULAR_REFERENCE_LINEAGE'));
  const bad=structuredClone(evidence);bad[2].value=9;
  const refuted=assessRealityGrounding(plan,bad,context);
  assert.equal(refuted.status,'REFUTATION_RECORDED_REVIEW_REQUIRED');assert.equal(refuted.levels[2].decision,'REFUTES');
  const inconclusive=structuredClone(evidence);inconclusive[2].value=5;
  assert.equal(assessRealityGrounding(plan,inconclusive,context).levels[2].decision,'INCONCLUSIVE');
  const early=structuredClone(evidence);early[3].observedAt='2026-09-01T00:00:00Z';
  assert.equal(assessRealityGrounding(plan,early,context).status,'NOT_VALIDATED');
  assert.equal(assessRealityGrounding({...plan,claimType:'CAUSAL'},evidence,context).status,'NOT_VALIDATED');
  const causalPlan={...plan,claimType:'CAUSAL',criteria:[...plan.criteria,{...plan.criteria[0],level:5,method:'Declared intervention and matched control'}]};
  const causalEvidence=[...evidence,{...evidence[0],level:5,referenceRef:'r5',referenceHash:'5'.repeat(64),testKind:'INTERVENTION_RESULT'}];
  const causalContext={...context,returnRefs:[...context.returnRefs,'r5','intervention','control']};
  assert(assessRealityGrounding(causalPlan,causalEvidence,causalContext).levels[4].reasons.includes('INTERVENTION_AND_CONTROL_EVIDENCE_REQUIRED'));
  Object.assign(causalEvidence[4],{interventionRef:'intervention',controlEvidenceRef:'control'});
  assert.equal(assessRealityGrounding(causalPlan,causalEvidence,causalContext).levelContrastStatus,'READY_FOR_INDEPENDENT_REVIEW');
  assert.equal(assessRealityGrounding(causalPlan,causalEvidence,causalContext).status,'NOT_VALIDATED');
  assert.equal(assessRealityGrounding(causalPlan,causalEvidence,causalContext).causalMechanismValidated,false);
  const reusedOutcome=structuredClone(evidence);reusedOutcome[3].referenceHash=reusedOutcome[1].referenceHash;
  assert(assessRealityGrounding(plan,reusedOutcome,context).levels[3].reasons.includes('OUTCOME_REUSED_FROM_EARLIER_LEVEL'));

  assert.equal(assessRealityGrounding(null,[],context).status,'UNASSESSED');
});

test('S21 archival equivalence does not infer authenticity from identical content (parser QA on documented rows)',async()=>{
  const {readFileSync}=await import('node:fs');
  const mod=await import('./mihmFoundationDiagnostic') as any;
  const bytes=readFileSync('docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json');
  const archive=JSON.parse(bytes.toString('utf8'));
  const receipt=JSON.parse(readFileSync('docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json','utf8'));
  // Deliberately constructed parser fixture, NOT a source-hosted original event.
  const fixture={contract:'MIHM-MANHATTAN-365D-RETROSPECTIVE-SOURCE-0.1',status:'COMPLETE_OBSERVED_PANEL',sourceReads:archive.sourceReads,panel:archive.rows,failures:[]};
  const wrap=(obj:unknown)=>Buffer.from(JSON.stringify(obj,null,2).split('\n').map(line=>'2026-12-01T00:00:00.000Z '+line).join('\n')+'\n');
  const same=mod.evaluateMihmArchiveEquivalence(bytes,receipt.sourceArchiveSHA256,wrap(fixture));
  assert.equal(same.status,'NORMALIZED_CONTENT_MATCH');
  assert.equal(same.matchedCells,1460);
  assert.equal(same.contentOnlyAccuracyCeiling,0.5);
  assert.equal(same.sourceOriginAuthenticated,false);
  assert.equal(same.judgesExecuted,false);
  const changed=structuredClone(fixture);changed.panel[0].service311+=1;
  const diff=mod.evaluateMihmArchiveEquivalence(bytes,receipt.sourceArchiveSHA256,wrap(changed));
  assert.equal(diff.status,'NORMALIZED_CONTENT_DIVERGES');
  assert.equal(diff.changedCells,1);
  assert.equal(diff.contentOnlyAccuracyCeiling,(1460+1)/(2*1460));
  assert.equal(diff.sourceOriginAuthenticated,false);
  const missing=structuredClone(fixture);missing.panel.pop();
  assert.equal(mod.evaluateMihmArchiveEquivalence(bytes,receipt.sourceArchiveSHA256,wrap(missing)).status,'ABSTAINED');
  assert.equal(mod.evaluateMihmArchiveEquivalence(bytes,'invalid',wrap(fixture)).status,'ABSTAINED');
});

test('episode reconstruction is source-linked and fails closed on missing vintage material (QA fixtures, not empirical results)',async()=>{
  const {readFileSync}=await import('node:fs');
  const {reconstructMihmObservedEpisode}=await import('./mihmFoundationDiagnostic');
  const bytes=readFileSync('docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json');
  const archive=JSON.parse(bytes.toString());
  const digest=JSON.parse(readFileSync('docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json','utf8')).sourceArchiveSHA256;
  const fixture={contract:'MIHM-MANHATTAN-365D-RETROSPECTIVE-SOURCE-0.1',status:'COMPLETE_OBSERVED_PANEL',sourceReads:archive.sourceReads,panel:archive.rows,failures:[]};
  const log=Buffer.from(JSON.stringify(fixture).split('\n').map(line=>'2026-10-25T13:11:07Z '+line).join('\n'));
  const input={archive:bytes,archiveDigest:digest,providerLog:log,laterCapture:Buffer.from(JSON.stringify(fixture)),
    laterCapturedAt:'2026-12-25T22:00:00Z',eventDay:'2026-01-25',externalDocument:Buffer.from('Test-only context'),
    externalSource:'https://example.invalid/context',externalCapturedAt:'2026-12-25T22:01:00Z',externalEvidenceText:'Test-only context'};
  const result=reconstructMihmObservedEpisode(input);
  assert.equal(result.status,'DOCUMENTARY_EPISODE_RECONSTRUCTED');
  if(result.status!=='DOCUMENTARY_EPISODE_RECONSTRUCTED')throw Error('Unexpected abstention');
  assert.equal(result.metrics.length,4);
  assert.equal(result.metrics.find(m=>m.dimension==='cbdEntries')?.archivedValue,129658);
  assert.equal(result.rootCount,4);
  assert.equal(result.horizon.horizonCrossedAt,null);
  assert.equal(result.horizon.status,'READ_INCOMPLETE');
  assert.equal(result.independentFunctionalOutcomeVerified,false);
  assert(result.passports.every(p=>p.persistence.represented===false));
  assert(result.ablation.some(a=>a.removedRoot==='MTA_CBD_CRZ'&&a.unavailableMetrics.length===2));
  assert.equal(reconstructMihmObservedEpisode({...input,externalEvidenceText:'nonexistent'}).status,'ABSTAINED');
  assert.equal(reconstructMihmObservedEpisode({...input,laterCapture:Buffer.from('{}')}).status,'ABSTAINED');
  assert.equal(reconstructMihmObservedEpisode({...input,archiveDigest:'0'.repeat(64)}).status,'ABSTAINED');
});

test('instrument identifiability gate distinguishes candidate structural mapping, common support and measured discrimination; legacy remains unassessed', async()=>{
  const {assessRealityGrounding,parseRealityGroundingPlan}=await import('./experimentContract') as any;
  const plan={claim:'Historical state prediction',measurand:'Service downtime',unit:'minutes',scope:'building cohort',
    claimType:'PREDICTIVE',independenceBoundary:['fit-root'],reviewerSeparationRequired:true,
    criteria:[1,2,3,4].map(level=>({level,method:'bounded test',metric:'error',unit:'minutes',comparison:'AT_MOST',threshold:5})),
    identifiability:{estimand:'incremental error vs present state',strategy:'MODEL_BASED_ESTIMATION',observationMapping:'M0 and M1 evaluated on identical present observations',
      assumptions:['No future observations in train'],rivalExplanations:['State mismeasurement'],discriminatingObservations:['Held-out state-matched outcomes'],
      criterion:{metric:'incremental error reduction',unit:'minutes',comparison:'AT_LEAST',threshold:2}}};
  const context={cutoff:'2026-10-01T00:00:00Z',asOf:'2026-12-01T00:00:00Z',
    constructionRefs:['fit'],constructionHashes:['a'.repeat(64)],returnRefs:['r1','r2','r3','r4','identification','structure','support','matched-outcome']};
  const evidence=[1,2,3,4].map(level=>({level,referenceRef:'r'+level,referenceHash:String(level).repeat(64),lineageRoots:['root-'+level],
    scope:plan.scope,measurand:plan.measurand,unit:plan.unit,metric:'error',metricUnit:'minutes',value:2,uncertainty:1,
    traceabilityRef:'trace-'+level,sourceKind:'OBSERVED_REFERENCE',
    testKind:['OPERATIONAL_DEFINITION','CONVERGENT_MEASUREMENT','DISCRIMINANT_CONTROL','PROSPECTIVE_OUTCOME'][level-1],
    observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-11-03T00:00:00Z'}));
  const identification={referenceRef:'identification',referenceHash:'b'.repeat(64),lineageRoots:['holdout-root'],scope:plan.scope,measurand:plan.measurand,
    unit:plan.unit,estimand:plan.identifiability.estimand,strategy:plan.identifiability.strategy,structuralAssessment:'DISTINGUISHABLE_UNDER_DECLARED_MODEL',
    structuralAssessmentRef:'structure',commonSupport:'ADEQUATE',commonSupportRef:'support',
    observations:[{description:'Held-out state-matched outcomes',referenceRef:'matched-outcome'}],
    metric:'incremental error reduction',metricUnit:'minutes',value:4,uncertainty:1,sourceKind:'OBSERVED_REFERENCE',
    traceabilityRef:'trace-identification',observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-11-03T00:00:00Z'};
  const assess=(id:any,p:any=plan,c:any=context)=>assessRealityGrounding(p,evidence,c,id);
  assert.equal(assess(undefined).identifiability.status,'UNASSESSED');
  assert.equal(assess(undefined).status,'NOT_VALIDATED');
  const supported=assess(identification);
  assert.equal(supported.status,'READY_FOR_INDEPENDENT_REVIEW');
  assert.equal(supported.identifiability.status,'READY_FOR_INDEPENDENT_REVIEW');
  assert.equal(supported.identifiability.structuralProofVerified,false);
  assert.equal(supported.identifiability.empiricalCalibrationValidated,false);
  assert.equal(supported.reviewerIndependenceVerified,false);
  assert.equal(assess({...identification,commonSupport:'ABSENT'}).identifiability.status,'NO_COMMON_SUPPORT');
  assert.equal(assess({...identification,commonSupport:'ABSENT'}).status,'NOT_VALIDATED');
  assert.equal(assess({...identification,commonSupport:'ABSENT',value:null,uncertainty:null,observations:[]}).identifiability.status,'NO_COMMON_SUPPORT');
  assert.equal(assess({...identification,value:null,uncertainty:null}).identifiability.status,'INCONCLUSIVE');
  assert.equal(assess({...identification,structuralAssessment:'OBSERVATIONALLY_EQUIVALENT'}).identifiability.status,'STRUCTURAL_NONIDENTIFICATION_REPORTED');
  assert.equal(assess({...identification,structuralAssessment:'UNKNOWN',commonSupport:'UNKNOWN'}).identifiability.status,'INCONCLUSIVE');
  assert.equal(assess({...identification,value:2}).identifiability.status,'INCONCLUSIVE');
  assert.equal(assess({...identification,value:0}).status,'REFUTATION_RECORDED_REVIEW_REQUIRED');
  assert.equal(assess({...identification,value:0}).identifiability.status,'IDENTIFICATION_CRITERION_REFUTED');
  for(const bad of [{referenceRef:'fit'},{referenceHash:'a'.repeat(64)},{lineageRoots:['fit-root']},{referenceRef:'r3',referenceHash:'3'.repeat(64)},
    {estimand:'different'},{commonSupportRef:'fit'},{observations:[{description:'Held-out state-matched outcomes',referenceRef:'fit'}]},
    {observedAt:'2026-09-01T00:00:00Z'},{uncertainty:-1}]){
    assert.equal(assess({...identification,...bad}).status,'NOT_VALIDATED');
  }
  assert.equal(parseRealityGroundingPlan({...plan,identifiability:{...plan.identifiability,strategy:'DIRECT_OBSERVATION'}}),null);
  assert.equal(assess(identification,{...plan,identifiability:undefined}).identifiability.status,'UNASSESSED');
  const descriptive={...plan,claimType:'DESCRIPTIVE',criteria:plan.criteria.slice(0,3),identifiability:{...plan.identifiability,strategy:'DIRECT_OBSERVATION'}};
  const direct={...identification,strategy:'DIRECT_OBSERVATION',structuralAssessment:'NOT_APPLICABLE_DIRECT_OBSERVATION',commonSupport:'NOT_APPLICABLE_DIRECT_OBSERVATION',structuralAssessmentRef:undefined,commonSupportRef:undefined};
  const directResult=assessRealityGrounding(descriptive,evidence.slice(0,3),context,direct);
  assert.equal(directResult.status,'READY_FOR_INDEPENDENT_REVIEW');
  assert.equal(directResult.validated,false);
});

test('holiday sensitivity preserves original baseline and changes only comparison dates (documentary replay QA)',async()=>{
  const {readFileSync}=await import('node:fs');
  const {evaluateMihmHolidayDesignSensitivity}=await import('./mihmFoundationDiagnostic');
  const bytes=readFileSync('docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json');
  const archive=JSON.parse(bytes.toString());
  const digest=JSON.parse(readFileSync('docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json','utf8')).sourceArchiveSHA256;
  const fixture={contract:'MIHM-MANHATTAN-365D-RETROSPECTIVE-SOURCE-0.1',status:'COMPLETE_OBSERVED_PANEL',sourceReads:archive.sourceReads,panel:archive.rows,failures:[]};
  const log=Buffer.from('2026-10-25T13:11:07Z '+JSON.stringify(fixture));
  const input={archive:bytes,archiveDigest:digest,providerLog:log,laterCapture:Buffer.from(JSON.stringify(fixture)),laterCapturedAt:'2026-12-25T22:00:00Z',
    eventDay:'2026-02-22',externalDocument:Buffer.from('QA only'),externalSource:'https://example.invalid/context',externalCapturedAt:'2026-12-25T22:01:00Z',externalEvidenceText:'QA only'};
  const cal=Buffer.from(JSON.stringify({nyc_calendar_regular_dates:{'2026-02-16':'Presidents Day'},nyc_calendar_floating:{},calendar_sources:['https://example.invalid/calendar'],calendar_download_hashes:{'https://example.invalid/calendar':'a'.repeat(64)},knownEpisodeAnchors:['2026-01-25']}));
  const x=evaluateMihmHolidayDesignSensitivity(input,cal);
  assert.equal(x.status,'EXPLORATORY_DESIGN_SENSITIVITY');
  if(x.status!=='EXPLORATORY_DESIGN_SENSITIVITY')throw Error('unexpected abstention');
  assert.equal(x.exactHolidayDaysExcluded,0);
  assert.equal(x.empiricalUncertaintyCalibrated,false);
  const fdny=x.metrics.find(m=>m.dimension==='fdnyCount')!;
  assert.equal(fdny.variants[0].referenceDays.length,8);
  assert(fdny.variants.find(v=>v.id==='holiday_proximity_3d_fixed')!.referenceDays.length<8);
  assert(fdny.variants.every(v=>v.referenceDays.every(d=>d<input.eventDay)));
  assert.equal(evaluateMihmHolidayDesignSensitivity(input,Buffer.from('{}')).status,'ABSTAINED');
});

test('S21 learning replay preserves negative outcomes and abstains from H13 without independent blinded observer (QA only)',async()=>{
  const {readFileSync}=await import('node:fs');
  const {evaluateMihmArchiveLearningContrast}=await import('./mihmFoundationDiagnostic');
  const bytes=readFileSync('docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json');
  const archive=JSON.parse(bytes.toString());
  const digest=JSON.parse(readFileSync('docs/research/evidence/MIHM-FOUNDATION-T0-CALIBRATION-2026-10-29.json','utf8')).sourceArchiveSHA256;
  const f={contract:'MIHM-MANHATTAN-365D-RETROSPECTIVE-SOURCE-0.1',status:'COMPLETE_OBSERVED_PANEL',sourceReads:archive.sourceReads,panel:archive.rows,failures:[]};
  const input={archive:bytes,archiveDigest:digest,providerLog:Buffer.from('2026-10-25T13:11:07Z '+JSON.stringify(f)),laterCapture:Buffer.from(JSON.stringify(f)),laterCapturedAt:'2026-12-25T22:00:00Z',
    eventDay:'2026-01-25',externalDocument:Buffer.from('QA only'),externalSource:'https://example.invalid/context',externalCapturedAt:'2026-12-25T22:01:00Z',externalEvidenceText:'QA only'};
  const plan={start:'2026-07-01',end:'2026-09-30',corridor:.2,placeboCount:10,seed:12};
  const x=evaluateMihmArchiveLearningContrast(input,plan);
  assert.equal(x.status,'EXPLORATORY_DOCUMENTARY_LEARNING_CONTRAST');
  if(x.status!=='EXPLORATORY_DOCUMENTARY_LEARNING_CONTRAST')throw Error('unexpected abstention');
  assert.equal(x.H11.real.totalVariation,0);assert.equal(x.H11.strictAbovePlacebo,false);
  assert.equal(x.H12.allRootsImproved,false);assert.equal(x.scientificValidation,false);
  assert.match(x.H13.status,/NOT_EXECUTED/);
  assert.equal(evaluateMihmArchiveLearningContrast(input,{...plan,start:'2025-10-01'}).status,'ABSTAINED');
});
