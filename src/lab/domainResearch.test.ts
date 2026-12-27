import assert from 'node:assert/strict';
import test from 'node:test';
import * as contract from './experimentContract';
import { buildMethodLabPreregistrationExport } from './preregistrationExport';

// These are synthetic contract fixtures only; they are not observations or
// empirical calibration of any sector, patient, software system, or market.
const domains=[
  ['financial-services','Settlement delay','minutes','settlement-register'],
  ['software-development','Build latency','seconds','ci-telemetry'],
  ['health-services','Appointment wait','days','appointment-register'],
  ['infrastructure','Outage duration','minutes','service-meter'],
  ['culture','Attendance count','persons','ticket-register'],
  ['custom-domain-not-in-registry','Elapsed time','hours','independent-clock'],
];
const context={cutoff:'2026-10-01T00:00:00Z',asOf:'2026-12-01T00:00:00Z',constructionRefs:['fit-input'],constructionHashes:['a'.repeat(64)],returnRefs:['outcome-1','outcome-2','calibration-1','calibration-2']};
function planFor([domain,measurand,unit,sourceFamily]:string[]){
 return {
   claim:'Bounded comparison',measurand,unit,scope:'declared system cohort',claimType:'PREDICTIVE',
   independenceBoundary:['training-root'],reviewerSeparationRequired:true,
   criteria:[1,2,3,4].map(level=>({level,method:'Declared comparison',metric:'error',unit,comparison:'AT_MOST',threshold:5})),
   identifiability:{estimand:'Incremental error',strategy:'MODEL_BASED_ESTIMATION',observationMapping:'Same evaluation observations',
     assumptions:['No leakage'],rivalExplanations:['Current state mismeasurement'],discriminatingObservations:['Matched outcomes'],criterion:{metric:'error reduction',unit,comparison:'AT_LEAST',threshold:1}},
   domainResearch:{contract:'SFI-DOMAIN-RESEARCH-1.0',domain,phenomenon:'Operational process',population:'Explicit cohort',
     sampling:{startsAt:'2026-10-02T00:00:00Z',endsAt:'2026-11-30T00:00:00Z',frequency:'Daily',availabilityRule:'Only as-released measurements'},
     variables:[{id:'target',role:'TARGET',quantity:measurand,unit,instrument:'Verified instrument needed',sourceFamilies:[sourceFamily],calibration:{method:'Independent reference comparison',referenceDescription:'Separate calibration receipt',uncertaintyMethod:'Instrument error interval'}}],
     comparison:{kind:'M0_M1',baseline:'Present state only',alternative:'Present plus history',holdout:'Chronological holdout frozen before outcomes',metric:'error reduction',unit},
     minimumReturn:{variableIds:['target'],observationsPerVariable:2,independentLineagesPerVariable:2}},
 };
}
function observationsFor(p:ReturnType<typeof planFor>){
 return [1,2].map(i=>({variableId:'target',scope:p.scope,unit:p.unit,sourceFamily:p.domainResearch.variables[0].sourceFamilies[0],sourceKind:'OBSERVED_REFERENCE',referenceRef:'outcome-'+i,referenceHash:String(i).repeat(64),lineageRoots:['outcome-root-'+i],calibrationRef:'calibration-'+i,value:10+i,uncertainty:1,observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-11-03T00:00:00Z'}));
}

test('portable research rejects missing domain and a target unit inconsistent with the grounded measurand',()=>{
 for(const values of domains){
   const valid=planFor(values);
   assert(contract.parseRealityGroundingPlan(valid));
   assert.equal(contract.parseRealityGroundingPlan({...valid,domainResearch:{...valid.domainResearch,domain:''}}),null);
   const wrong=structuredClone(valid);
   wrong.domainResearch.variables[0].unit='wrong-unit';
   assert.equal(contract.parseRealityGroundingPlan(wrong),null);
 }
});
test('arbitrary domains share the same declared measurement intake and independent RETURN sufficiency gate',()=>{
 for(const values of domains){
   const plan=contract.parseRealityGroundingPlan(planFor(values))!;
   const read=(contract as any).assessDomainResearchReturn(plan,observationsFor(planFor(values)),context);
   assert.equal(read.status,'READY_FOR_GROUNDING_REVIEW');
   assert.equal(read.empiricalCalibrationValidated,false);
   assert.equal(read.canonicalMutation,false);
   assert.equal(read.variables[0].admissibleObservations,2);
 }
});
test('RETURN must abstain for reused lineage, duplicate material, unknown uncertainty, wrong scope, early and late clocks, and missing receipt',()=>{
 const raw=planFor(domains[0]);
 const plan=contract.parseRealityGroundingPlan(raw)!;
 const original=observationsFor(raw);
 const assess=(rows:unknown[]) => (contract as any).assessDomainResearchReturn(plan,rows,context);
 assert.equal(assess([]).status,'WAITING_FOR_RETURN');
 for(const change of [{lineageRoots:original[0].lineageRoots},{referenceHash:original[0].referenceHash},
   {uncertainty:null},{value:null},{scope:'another population'},{unit:'wrong-unit'},
   {sourceFamily:'not-declared'}, {referenceRef:'not-linked'}, {calibrationRef:'not-linked'},
   {observedAt:'2026-09-01T00:00:00Z'}, {capturedAt:'2026-12-02T00:00:00Z'},
   {lineageRoots:['training-root']},{sourceKind:'SIMULATED'}]){
   assert.equal(assess([original[0],{...original[1],...change}]).status,'INSUFFICIENT_RETURN',JSON.stringify(change));
 }
 assert.equal(assess([original[0],{...original[1],lineageRoots:['middle-root','outcome-root-1']}]).status,'INSUFFICIENT_RETURN');
 assert.equal((contract as any).assessDomainResearchReturn({...plan,domainResearch:undefined},[],context).status,'NOT_DECLARED');
});
test('predictive and causal designs cannot omit the present-state/history contrast or preregister a sampling window already available at T0',()=>{
 const p=planFor(domains[1]);
 const bad=structuredClone(p);bad.domainResearch.comparison.kind='DESCRIPTIVE_CONTROL';
 assert.equal(contract.parseRealityGroundingPlan(bad),null);
 const prereg:any={contractVersion:contract.METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,experimentId:'fixture',experimentType:'MODEL_COMPARISON',
   METHOD:{methodId:'method',version:'1',description:'test'},HYPOTHESIS:{statement:'test',nullStatement:'no effect'},T0:{cutoff:context.cutoff,timezone:'UTC',frozenInputRefs:['fit-input']},
   POPULATION_SYSTEM:{kind:'SYSTEM',ref:'case',description:'fixture'},INPUTS:[{ref:'fit-input',role:'CONTEXT',epistemicClass:'DECLARED'}],
   CONTROL:{kind:'CONTROL',description:'M0',inputRefs:['fit-input']},VARIANTS:[{variantId:'m1',description:'M1',changes:{}}],
   EXPECTED_SIGNAL:{description:'Test effect',measures:['target']},FALSIFICATION:{condition:'No improvement',requiredEvidence:[]},
   STOPPING_RULE:{condition:'Stop at end',maxExecutions:1},RETURN_WINDOW:{opensAt:'2026-10-02T00:00:00Z',closesAt:'2026-11-30T00:00:00Z',required:true},
   preregisteredAt:'2026-10-01T00:00:00Z',preregisteredBy:null,canonicalMutation:false,REALITY_GROUNDING:p};
 assert(contract.assertMethodLabExperimentPreregistration(prereg));
 const historical=structuredClone(prereg);historical.REALITY_GROUNDING.domainResearch.sampling.startsAt='2026-09-01T00:00:00Z';
 assert.throws(()=>contract.assertMethodLabExperimentPreregistration(historical),/DOMAIN_RESEARCH.*WINDOW/);
 const futureFreeze=structuredClone(prereg);futureFreeze.T0.cutoff='2026-10-01T00:00:00.000001Z';
 assert.throws(()=>contract.assertMethodLabExperimentPreregistration(futureFreeze),/DOMAIN_RESEARCH.*WINDOW/);
 const exported=buildMethodLabPreregistrationExport({preregistration:prereg,definitionHash:'1'.repeat(64)});
 assert.deepEqual((exported as any).REALITY_GROUNDING,p);
});

test('existing Method Lab result projection retains a portable missing or malformed RETURN without inventing measurements',()=>{
 const p=planFor(domains[2]);
 const prereg:any={contractVersion:contract.METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,experimentId:'test-research',experimentType:'MODEL_COMPARISON',
   METHOD:{methodId:'existing-method',version:'1',description:'Contract fixture only'},HYPOTHESIS:{statement:'Hypothesis',nullStatement:'No difference'},
   T0:{cutoff:context.cutoff,timezone:'UTC',frozenInputRefs:['fit-input']},POPULATION_SYSTEM:{kind:'SYSTEM',ref:'case',description:'Fixture scope'},
   INPUTS:[{ref:'fit-input',role:'CONTEXT',epistemicClass:'DECLARED'}],CONTROL:{kind:'CONTROL',description:'M0',inputRefs:['fit-input']},
   VARIANTS:[{variantId:'m1',description:'M1',changes:{}}],EXPECTED_SIGNAL:{description:'Expected target',measures:['target']},
   FALSIFICATION:{condition:'No improvement',requiredEvidence:[]},STOPPING_RULE:{condition:'End',maxExecutions:1},
   RETURN_WINDOW:{opensAt:'2026-10-02T00:00:00Z',closesAt:'2026-11-30T00:00:00Z',required:true},
   preregisteredAt:'2026-10-01T00:00:00Z',preregisteredBy:null,canonicalMutation:false,REALITY_GROUNDING:p};
 const run:any={contractVersion:prereg.contractVersion,canonicalMutation:false,observationBoundary:'SIMULATION_NEVER_INHERITS_OBSERVED',artifacts:{
   PREREGISTERED:{preregistrationRef:'plan',preregistrationHash:'3'.repeat(64)},EXECUTED:{runId:'run-fixture',experimentId:prereg.experimentId,experimentType:prereg.experimentType,
     startedAt:'2026-10-01T01:00:00Z',finishedAt:'2026-10-01T01:01:00Z',provider:null,model:null,passportRef:null,twinStateRef:null,seed:null},
   RESULT:{epistemicClass:'SIMULATED',payload:{fixture:true},evidenceRefs:[],resultHash:'b'.repeat(64)},
   CONTRAST:{status:'PENDING_RETURN',payload:null,realityReturn:null},LIMITATIONS:['Synthetic contract QA only'],
   REPRODUCIBILITY_RECEIPT:{contractVersion:prereg.contractVersion,codeRef:'fixture-code',preregistrationHash:'3'.repeat(64),inputHash:'a'.repeat(64),resultHash:'b'.repeat(64),executorRefs:[],createdAt:'2026-10-01T01:01:00Z'}}};
 const pending=contract.projectMethodLabMethodResult(prereg,run);
 assert.equal(pending.realityGrounding.domainResearch.status,'WAITING_FOR_RETURN');
 assert.equal(pending.nextState,'WAIT_RETURN');
 assert.equal(pending.epistemicClass,'SIMULATED');
 const returned=structuredClone(run);
 Object.assign(returned.artifacts.CONTRAST,{status:'AVAILABLE',groundingRecordedAt:context.asOf,realityReturn:{source:'REALITY',observedAt:'2026-11-01T00:00:00Z',
   evidenceRefs:context.returnRefs,outcome:{domainObservations:observationsFor(p)}}});
 const tooLate=structuredClone(returned);tooLate.artifacts.CONTRAST.realityReturn.observedAt='2026-11-30T01:00:00.000001+01:00';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,tooLate),/RETURN_OUTSIDE_PREREGISTERED_WINDOW/);
 const reversed=structuredClone(run);reversed.artifacts.EXECUTED.startedAt='2026-10-01T01:00:00.000002Z';reversed.artifacts.EXECUTED.finishedAt='2026-10-01T02:00:00.000001+01:00';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,reversed),/RUN_TIME_INVALID/);
 const invalidClock=structuredClone(run);invalidClock.artifacts.EXECUTED.startedAt='2026-10-01T01:00:00';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,invalidClock),/INVALID_RUN_STARTED_AT/);
 const checked=contract.projectMethodLabMethodResult(prereg,returned);
 assert.equal(checked.realityGrounding.domainResearch.status,'READY_FOR_GROUNDING_REVIEW');
 assert.equal(checked.realityGrounding.status,'NOT_VALIDATED');
 assert.equal(checked.realityGrounding.validated,false);
 assert.equal(checked.epistemicClass,'SIMULATED');
 returned.artifacts.CONTRAST.realityReturn.outcome.domainObservations[1].value=null;
 assert.equal(contract.projectMethodLabMethodResult(prereg,returned).realityGrounding.domainResearch.status,'INSUFFICIENT_RETURN');
});
test('portable intake rejects lookahead from backdated material, late twin output, or post-cutoff case creation',async()=>{
 const {assertPortableDomainInputAvailability}=await import('./uiProjection') as any;
 const valid={cutoff:'2026-10-01T00:00:00Z',asOf:'2026-10-01T00:01:00Z',caseCreatedAt:'2026-09-15T00:00:00Z',
   evidence:[{id:'r',observed_at:'2026-09-20T00:00:00Z',created_at:'2026-09-21T00:00:00Z'}],
   twinState:{case_id:'case',started_at:'2026-09-20T00:00:00Z',finished_at:'2026-09-21T00:01:00Z',created_at:'2026-09-21T00:01:00Z'},caseRef:'case'};
 assert.doesNotThrow(()=>assertPortableDomainInputAvailability(valid));
 for(const override of [
   {asOf:'2026-09-01T00:00:00Z'},
   {caseCreatedAt:'2026-10-02T00:00:00Z'},
   {evidence:[{...valid.evidence[0],created_at:'2026-10-02T00:00:00Z'}]},
   {twinState:{...valid.twinState,finished_at:'2026-10-02T00:00:00Z'}},
   {twinState:{...valid.twinState,case_id:'different-case'}},
 ])assert.throws(()=>assertPortableDomainInputAvailability({...valid,...override}),/METHOD_LAB_UI_DOMAIN_RESEARCH_FROZEN_INPUT/);
});

test('native preregistration freezes the scoped SFT candidate and exports its exact hypothesis controls',()=>{
 const p=planFor(domains[1]);
 const sft={id:'H1',version:'SFT-0.3',sourceHash:'77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f',metric:'LOSS_GAP',scope:p.scope,unit:p.unit,effectThreshold:1,uncertaintyMethod:'TEST grouped temporal bootstrap',controlRefs:['strong-present-state','chronological-holdout','history-ablation','order-permutation'],returnMeasure:'target',frozenAt:context.cutoff,expectedReturnAt:'2026-11-01T00:00:00Z'};
 const prereg:any={contractVersion:contract.METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,experimentId:'fixture-sft',experimentType:'MODEL_COMPARISON',
 METHOD:{methodId:'method',version:'1',description:'test'},HYPOTHESIS:{statement:'test',nullStatement:'no effect'},T0:{cutoff:context.cutoff,timezone:'UTC',frozenInputRefs:['fit-input']},
 POPULATION_SYSTEM:{kind:'SYSTEM',ref:'case',description:'fixture'},INPUTS:[{ref:'fit-input',role:'CONTEXT',epistemicClass:'DECLARED'}],
 CONTROL:{kind:'CONTROL',description:'M0',inputRefs:['fit-input']},VARIANTS:[{variantId:'m1',description:'M1',changes:{}}],
 EXPECTED_SIGNAL:{description:'Test effect',measures:['target']},FALSIFICATION:{condition:'No improvement',requiredEvidence:['holdout']},
 STOPPING_RULE:{condition:'Stop at end',maxExecutions:1},RETURN_WINDOW:{opensAt:'2026-10-02T00:00:00Z',closesAt:'2026-11-30T00:00:00Z',required:true},
 preregisteredAt:context.cutoff,preregisteredBy:null,canonicalMutation:false,REALITY_GROUNDING:p,SFT_CONTRAST:sft};
 assert(contract.assertMethodLabExperimentPreregistration(prereg));
 const e=buildMethodLabPreregistrationExport({preregistration:prereg,definitionHash:'c'.repeat(64)}) as any;
 assert.deepEqual(e.SFT_CONTRAST,sft);
 for(const change of [{sourceHash:'a'.repeat(64)},{effectThreshold:null},{scope:'wrong scope'},{frozenAt:'2026-10-02T00:00:00Z'},{expectedReturnAt:'2026-12-02T00:00:00Z'}]){
  assert.throws(()=>contract.assertMethodLabExperimentPreregistration({...prereg,SFT_CONTRAST:{...sft,...change}}),/SFT_CONTRAST/);
 }
 assert.throws(()=>contract.assertMethodLabExperimentPreregistration({...prereg,CONTROL:{...prereg.CONTROL,kind:'NONE'}}),/SFT_CONTRAST/);
 const wrongUnit=structuredClone(prereg);
 wrongUnit.REALITY_GROUNDING.domainResearch.variables.push({...p.domainResearch.variables[0],id:'other',role:'COVARIATE',unit:'MW'});
 wrongUnit.REALITY_GROUNDING.domainResearch.minimumReturn.variableIds.push('other');
 wrongUnit.EXPECTED_SIGNAL.measures.push('other');
 wrongUnit.SFT_CONTRAST.returnMeasure='other';
 assert.throws(()=>contract.assertMethodLabExperimentPreregistration(wrongUnit),/SFT_CONTRAST/);

 const e2=buildMethodLabPreregistrationExport({preregistration:{...prereg,SFT_CONTRAST:{...sft,effectThreshold:2}},definitionHash:'c'.repeat(64)});
 assert.notEqual(e.exportHash,e2.exportHash);
});

test('owner UI SFT draft binds a server freeze and cannot supply or backdate its own freeze',async()=>{
 const {prepareSftUiContrastDraft}=await import('./uiProjection') as any;
 const p={id:'H1',version:'SFT-0.3',sourceHash:'77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f',metric:'LOSS_GAP',scope:'TEST cohort',unit:'MW',effectThreshold:1,uncertaintyMethod:'TEST independent interval',controlRefs:['strong-present-state','chronological-holdout','history-ablation','order-permutation'],returnMeasure:'target',expectedReturnAt:'2026-11-03T00:00:00Z'};
 const server='2026-11-01T00:00:00Z';
 assert.deepEqual(prepareSftUiContrastDraft(p,server),{...p,frozenAt:server});
 assert.equal(prepareSftUiContrastDraft(undefined,server),null);
 for(const bad of [{...p,frozenAt:'2026-10-01T00:00:00Z'},{...p,expectedReturnAt:'2026-10-01T00:00:00Z'},{...p,privatePayload:'TEST'},{...p,effectThreshold:null}]){
  assert.throws(()=>prepareSftUiContrastDraft(bad,server),/METHOD_LAB_UI_SFT_CONTRAST_DRAFT_INVALID/);
 }
});

test('portable T0 requires explicit calendar-valid clocks and microsecond-exact availability',async()=>{
 const {assertPortableDomainInputAvailability}=await import('./uiProjection');
 const valid={cutoff:'2026-10-01T00:00:00.000001Z',asOf:'2026-10-01T01:00:00.000002+01:00',caseRef:'case',caseCreatedAt:'2026-09-30T00:00:00Z',
   evidence:[{id:'r',observed_at:'2026-09-20T00:00:00Z',created_at:'2026-10-01T01:00:00.000001+01:00'}],
   twinState:{case_id:'case',started_at:'2026-09-20T00:00:00Z',finished_at:'2026-09-21T00:01:00Z',created_at:'2026-10-01T01:00:00.000001+01:00'}};
 assert.doesNotThrow(()=>assertPortableDomainInputAvailability(valid));
 for(const override of [
   {cutoff:'2026-10-01T00:00:00'},
   {caseCreatedAt:'2026-02-30T00:00:00Z'},
   {asOf:'2026-10-01T00:00:00.000000Z'},
   {evidence:[{...valid.evidence[0],created_at:'2026-10-01T00:00:00.000002Z'}]},
   {evidence:[{...valid.evidence[0],observed_at:'2026-09-20T00:00:00'}]},
   {twinState:{...valid.twinState,finished_at:'2026-10-01T01:00:00.000002+01:00'}},
 ])assert.throws(()=>assertPortableDomainInputAvailability({...valid,...override}),/METHOD_LAB_UI_DOMAIN_RESEARCH_FROZEN_INPUT/,JSON.stringify(override));
});
test('portable frozen records reject internally reversed observation/capture and twin start/finish clocks',async()=>{
 const {assertPortableDomainInputAvailability}=await import('./uiProjection');
 const valid={cutoff:'2026-10-01T00:00:00Z',asOf:'2026-10-01T01:00:00Z',caseRef:'case',caseCreatedAt:'2026-09-01T00:00:00Z',
   evidence:[{id:'r',observed_at:'2026-09-20T00:00:00Z',created_at:'2026-09-20T00:00:00.000001Z'}],
   twinState:{case_id:'case',started_at:'2026-09-20T00:00:00Z',created_at:'2026-09-20T00:00:00.000001Z',finished_at:'2026-09-21T00:00:00Z'}};
 assert.doesNotThrow(()=>assertPortableDomainInputAvailability(valid)); // mutable twin may be created before completion
 assert.throws(()=>assertPortableDomainInputAvailability({...valid,evidence:[{...valid.evidence[0],observed_at:'2026-09-20T01:00:00.000002+01:00'}]}),/FROZEN_INPUT_UNAVAILABLE/);
 assert.throws(()=>assertPortableDomainInputAvailability({...valid,twinState:{...valid.twinState,started_at:'2026-09-21T01:00:00.000001+01:00'}}),/FROZEN_INPUT_TWIN_UNAVAILABLE/);
});
test('UI registration rejects timezone-less, impossible or unrepresentable sub-millisecond clock before owned data access',async()=>{
 const {persistMethodLabUiPreregistration}=await import('./uiProjection');
 const definition:any={experimentId:'test',experimentType:'SIMULATION',caseRef:'case',hypothesis:'test',t0Cutoff:'2026-10-01T00:00:00Z',
  returnWindow:{opensAt:'2026-10-01T00:00:00Z',closesAt:'2026-10-02T00:00:00Z',required:true},evidenceRefs:[],variantDescriptions:[],expectedMeasures:[]};
 for(const t0Cutoff of ['2026-10-01T00:00:00','2026-02-30T00:00:00Z','2026-10-01T00:00:00.000001Z'])
   await assert.rejects(()=>persistMethodLabUiPreregistration({ownerId:'test',definition:{...definition,t0Cutoff}}),/METHOD_LAB_UI_T0_INVALID/);
 await assert.rejects(()=>persistMethodLabUiPreregistration({ownerId:'test',definition:{...definition,t0Cutoff:'2026-10-01T01:00:00.000000+01:00'}}),/METHOD_LAB_UI_VARIANT_REQUIRED/);
});
test('portable sampling and RETURN clocks compare exact offsets and microseconds',()=>{
 const raw=planFor(domains[0]);const p=contract.parseRealityGroundingPlan(raw)!;const orig=observationsFor(raw);
 assert.equal(contract.parseRealityGroundingPlan({...raw,domainResearch:{...raw.domainResearch,sampling:{...raw.domainResearch.sampling,startsAt:'2026-11-30T00:00:00.000002Z',endsAt:'2026-11-30T01:00:00.000001+01:00'}}}),null);
 assert.equal(contract.parseRealityGroundingPlan({...raw,domainResearch:{...raw.domainResearch,sampling:{...raw.domainResearch.sampling,startsAt:'2026-10-32T00:00:00Z'}}}),null);
 for(const change of [
   {capturedAt:'2026-12-01T00:00:00.000001Z'},
   {observedAt:'2026-11-01T00:00:00.000002Z',availableAt:'2026-11-01T01:00:00.000001+01:00'},
   {observedAt:'2026-11-30T00:00:00.000001Z',availableAt:'2026-11-30T01:00:00Z',capturedAt:'2026-12-01T00:00:00Z'},
   {observedAt:'2026-11-31T00:00:00Z',availableAt:'2026-12-01T00:00:00Z',capturedAt:'2026-12-01T00:00:00Z'},
 ])assert.equal(contract.assessDomainResearchReturn(p,[orig[0],{...orig[1],...change}],context).status,'INSUFFICIENT_RETURN',JSON.stringify(change));
 const same={...orig[1],capturedAt:'2026-12-01T01:00:00.000000+01:00'};
 assert.equal(contract.assessDomainResearchReturn(p,[orig[0],same],context).status,'READY_FOR_GROUNDING_REVIEW');
});
test('grounding dossier never admits future microseconds in a measurement or diagnostic',()=>{
 const raw=planFor(domains[0]);const p=contract.parseRealityGroundingPlan(raw)!;
 const returns=[1,2,3,4].map(level=>({level,referenceRef:'r'+level,referenceHash:String(level).repeat(64),lineageRoots:['root-'+level],
 scope:p.scope,measurand:p.measurand,unit:p.unit,metric:'error',metricUnit:p.unit,value:2,uncertainty:1,traceabilityRef:'trace-'+level,sourceKind:'OBSERVED_REFERENCE',
 testKind:['OPERATIONAL_DEFINITION','CONVERGENT_MEASUREMENT','DISCRIMINANT_CONTROL','PROSPECTIVE_OUTCOME'][level-1],
 observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-11-03T00:00:00Z'}));
 const c={...context,returnRefs:[...context.returnRefs,...returns.map(x=>x.referenceRef),'diagnostic','structure','support','matched']};
 const ident={referenceRef:'diagnostic',referenceHash:'b'.repeat(64),lineageRoots:['held-out'],scope:p.scope,measurand:p.measurand,unit:p.unit,
 estimand:p.identifiability!.estimand,strategy:p.identifiability!.strategy,structuralAssessment:'DISTINGUISHABLE_UNDER_DECLARED_MODEL',
 structuralAssessmentRef:'structure',commonSupport:'ADEQUATE',commonSupportRef:'support',observations:[{description:'Matched outcomes',referenceRef:'matched'}],
 metric:'error reduction',metricUnit:p.unit,value:3,uncertainty:1,sourceKind:'OBSERVED_REFERENCE',traceabilityRef:'trace-diagnostic',
 observedAt:'2026-11-01T00:00:00Z',availableAt:'2026-11-02T00:00:00Z',capturedAt:'2026-12-01T00:00:00Z'};
 const assess=(r:any,i:any)=>contract.assessRealityGrounding(p,r,c,i,observationsFor(raw));
 assert.equal(assess(returns,ident).status,'READY_FOR_INDEPENDENT_REVIEW');
 assert.equal(assess([...returns.slice(0,3),{...returns[3],capturedAt:'2026-12-01T00:00:00.000001Z'}],ident).levels[3].decision,'UNASSESSED');
 assert.equal(assess(returns,{...ident,capturedAt:'2026-12-01T00:00:00.000001Z'}).identifiability.status,'UNASSESSED');
 assert.equal(assess(returns,{...ident,capturedAt:'2026-12-01T01:00:00.000000+01:00'}).status,'READY_FOR_INDEPENDENT_REVIEW');
});

function portablePersistenceFixture(){
 const p=planFor(domains[2]);const prereg:any={contractVersion:contract.METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,experimentId:'clock-fixture',experimentType:'MODEL_COMPARISON',
   METHOD:{methodId:'method',version:'1',description:'test'},HYPOTHESIS:{statement:'test',nullStatement:'no effect'},T0:{cutoff:context.cutoff,timezone:'UTC',frozenInputRefs:['fit-input']},
   POPULATION_SYSTEM:{kind:'SYSTEM',ref:'case',description:'fixture'},INPUTS:[{ref:'fit-input',role:'CONTEXT',epistemicClass:'DECLARED'}],
   CONTROL:{kind:'CONTROL',description:'M0',inputRefs:['fit-input']},VARIANTS:[{variantId:'m1',description:'M1',changes:{}}],
   EXPECTED_SIGNAL:{description:'Test effect',measures:['target']},FALSIFICATION:{condition:'No improvement',requiredEvidence:[]},
   STOPPING_RULE:{condition:'Stop at end',maxExecutions:1},RETURN_WINDOW:{opensAt:'2026-10-02T00:00:00Z',closesAt:'2026-11-30T00:00:00Z',required:true},
   preregisteredAt:'2026-10-01T00:00:00Z',preregisteredBy:null,canonicalMutation:false,REALITY_GROUNDING:p};
 const run:any={contractVersion:prereg.contractVersion,canonicalMutation:false,observationBoundary:'SIMULATION_NEVER_INHERITS_OBSERVED',artifacts:{
   PREREGISTERED:{preregistrationRef:'plan',preregistrationHash:'3'.repeat(64)},EXECUTED:{runId:'clock-run-fixture',experimentId:prereg.experimentId,experimentType:prereg.experimentType,
     startedAt:'2026-10-01T01:00:00Z',finishedAt:'2026-10-01T01:01:00Z',provider:null,model:null,passportRef:null,twinStateRef:null,seed:null},
   RESULT:{epistemicClass:'SIMULATED',payload:{fixture:true},evidenceRefs:[],resultHash:'b'.repeat(64)},
   CONTRAST:{status:'PENDING_RETURN',payload:null,realityReturn:null},LIMITATIONS:['Synthetic contract QA only'],
   REPRODUCIBILITY_RECEIPT:{contractVersion:prereg.contractVersion,codeRef:'fixture-code',preregistrationHash:'3'.repeat(64),inputHash:'a'.repeat(64),resultHash:'b'.repeat(64),executorRefs:[],createdAt:'2026-10-01T01:01:00Z'}}};
 const realityReturn={source:'REALITY',observedAt:'2026-11-01T00:00:00Z',evidenceRefs:['outcome-1'],outcome:{fixture:true}};
 return {prereg,run,realityReturn};
}
test('portable AVAILABLE requires explicit contrast registration after run receipt and no future observed RETURN',()=>{
 const {prereg,run,realityReturn}=portablePersistenceFixture();
 const contrasted=structuredClone(run);contrasted.artifacts.CONTRAST={status:'AVAILABLE',payload:{},realityReturn};
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,contrasted),/PORTABLE.*CONTRAST.*CLOCK/);
 for(const groundingRecordedAt of ['2026-11-03T00:00:00','2026-02-30T00:00:00Z','2026-10-01T01:00:59.999999Z'])
  assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,{...contrasted,artifacts:{...contrasted.artifacts,CONTRAST:{...contrasted.artifacts.CONTRAST,groundingRecordedAt}}}),/PORTABLE.*CONTRAST.*CLOCK/);
 const valid={...contrasted,artifacts:{...contrasted.artifacts,CONTRAST:{...contrasted.artifacts.CONTRAST,groundingRecordedAt:'2026-11-03T00:00:00Z'}}};
 assert(contract.assertMethodLabExperimentRun(prereg,valid));
 const future=structuredClone(valid);future.artifacts.CONTRAST.realityReturn.observedAt='2026-11-03T01:00:00.000001+01:00';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,future),/PORTABLE.*CONTRAST.*CLOCK/);
});
test('portable prospective execution cannot begin before registration or finish after its receipt',()=>{
 const {prereg,run}=portablePersistenceFixture();
 const early=structuredClone(run);early.artifacts.EXECUTED.startedAt='2026-09-30T23:59:59.999999Z';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,early),/PORTABLE.*RUN.*CLOCK/);
 const reversed=structuredClone(run);reversed.artifacts.REPRODUCIBILITY_RECEIPT.createdAt='2026-10-01T01:00:59.999999Z';
 assert.throws(()=>contract.assertMethodLabExperimentRun(prereg,reversed),/PORTABLE.*RUN.*CLOCK/);
});
test('actual owner and institutional RETURN persistence reject future-within-window before insert, attach server stamp to valid rows',async()=>{
 const {readFileSync}=await import('node:fs'),{createRequire}=await import('node:module'),{default:vm}=await import('node:vm'),{default:ts}=await import('typescript');
 const ids=await import('./experimentIds'),clock=await import('../core/validation/explicitUtcInstant');const nodeRequire=createRequire(import.meta.url);
 const code=ts.transpileModule(readFileSync('src/lab/experimentPersistence.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const now='2026-11-03T00:00:00.000Z';
 class FixtureDate extends Date {constructor(value?:string|number){super(value??now)}static now(){return Date.parse(now)}}
 for(const owner of ['owner-fixture',null]){
  const {prereg,run,realityReturn}=portablePersistenceFixture(),rows:Record<string,any>={},inserts:any[]=[];
  const planRef=ids.methodLabPreregistrationId(prereg.experimentId),runRef=ids.methodLabRunId(run.artifacts.EXECUTED.runId);
  const exports:any={};const db={from:(_table:string)=>{let id='';const q={select:()=>q,eq:(key:string,value:string)=>{if(key==='id')id=value;return q},is:()=>q,maybeSingle:async()=>({data:rows[id]??null,error:null}),insert:(v:any)=>{inserts.push(v);return{select:()=>({single:async()=>({data:{id:v.id,created_at:now},error:null})})}}};return q;}};
  vm.runInNewContext(code,{exports,Date:FixtureDate,require:(id:string)=>{
    if(id==='server-only')return {};
    if(id==='node:crypto')return nodeRequire(id);
    if(id==='@/integrations/supabase/server')return {createServiceSupabaseClient:()=>db};
    if(id==='./experimentContract')return contract;
    if(id==='./experimentIds')return ids;
    if(id==='../core/validation/explicitUtcInstant')return clock;
    if(id==='@/memory/amv/universalLearningQuarantine')return {recordUniversalLearningCandidate:()=>{throw Error('unexpected learning')}};
    throw Error('unexpected dependency '+id);
  }});
  const definitionHash=exports.hashMethodLabPreregistration(prereg);
  run.artifacts.PREREGISTERED.preregistrationRef=planRef;run.artifacts.PREREGISTERED.preregistrationHash=definitionHash;run.artifacts.REPRODUCIBILITY_RECEIPT.preregistrationHash=definitionHash;
  rows[planRef]={id:planRef,owner_id:owner,created_at:prereg.preregisteredAt,raw_analysis:{phase:'PREREGISTERED',contractVersion:prereg.contractVersion,preregistration:prereg,definitionHash}};
  rows[runRef]={id:runRef,owner_id:owner,source:planRef,created_at:run.artifacts.REPRODUCIBILITY_RECEIPT.createdAt,raw_analysis:{run}};
  const forged=structuredClone(run);forged.artifacts.CONTRAST={status:'AVAILABLE',payload:{},realityReturn:{...realityReturn,observedAt:'2026-11-04T00:00:00Z'},groundingRecordedAt:'2026-11-05T00:00:00Z'};
  // A base-run writer cannot trust a caller-supplied later contrast clock.
  await assert.rejects(()=>exports.persistMethodLabExperimentRun({preregistration:prereg,run:forged,ownerId:owner}),/PORTABLE.*RETURN.*APPEND/);
  assert.equal(inserts.length,0);
  const invoke=(observedAt:string)=>(owner?exports.persistMethodLabRealityReturn:exports.persistInstitutionalMethodLabRealityReturn)({
    ownerId:owner,experimentId:prereg.experimentId,runId:run.artifacts.EXECUTED.runId,realityReturn:{...realityReturn,observedAt},contrastPayload:{groundingRecordedAt:'2999-01-01T00:00:00Z'}});
  await assert.rejects(()=>invoke('2026-11-03T00:00:00.000001Z'),/PORTABLE.*CONTRAST.*CLOCK/);
  assert.equal(inserts.length,0);
  assert.equal((await invoke('2026-11-03T01:00:00.000000+01:00')).ok,true);
  assert.equal(inserts.length,1);assert.equal(inserts[0].raw_analysis.run.artifacts.CONTRAST.groundingRecordedAt,now);
  assert.equal(inserts[0].raw_analysis.run.artifacts.REPRODUCIBILITY_RECEIPT.createdAt,run.artifacts.REPRODUCIBILITY_RECEIPT.createdAt);
  assert.equal((await exports.persistMethodLabExperimentRun({preregistration:prereg,run,ownerId:owner})).ok,true);
  assert.equal(inserts.length,2);assert.equal(inserts[1].raw_analysis.run.artifacts.CONTRAST.status,'PENDING_RETURN');
  if(owner===null){
   const ref=ids.methodLabReturnId(run.artifacts.EXECUTED.runId);
   rows[ref]={id:ref,created_at:now,raw_analysis:structuredClone(inserts[0].raw_analysis)};
   assert.equal((await invoke('2026-11-03T01:00:00.000000+01:00')).alreadyPersisted,true);
   await assert.rejects(()=>invoke('2026-11-03T00:00:00.000001Z'),/PORTABLE.*CONTRAST.*CLOCK/);
   rows[ref].raw_analysis.run.artifacts.CONTRAST.groundingRecordedAt=undefined;
   await assert.rejects(()=>invoke('2026-11-03T01:00:00.000000+01:00'),/PORTABLE.*CONTRAST.*CLOCK/);
   assert.equal(inserts.length,2);
  }
 }
});
