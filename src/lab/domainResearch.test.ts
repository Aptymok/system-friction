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
