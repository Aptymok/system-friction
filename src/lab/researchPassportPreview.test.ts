import test from 'node:test';
import assert from 'node:assert/strict';
import { previewMethodLabRealityPassport } from './researchPassportPreview';

test('MIHM research object remains a read-only abstaining hypothesis passport', () => {
  const result = previewMethodLabRealityPassport({
    objectId: 'SFI-MIHM-FOUNDATION-001',
    title: 'MIHM scientific foundation',
    epistemicState: 'MIXED',
    returnState: 'PENDING',
    evidenceRefs: ['github:pr:740'],
    lineage: ['github:run:38182873096'],
    version: '0.1.1',
    updatedAt: '2026-10-11T23:12:20.735Z',
    limitations: ['No empirical validation'],
    findings: [{ id: 'MIHM-G1-01', state: 'DERIVED', evidenceRefs: [] }],
  });
  assert.equal(result.graphPersisted, false);
  assert.equal(result.canonicalAuthority, false);
  assert.equal(result.passport.decision, 'ABSTAIN');
  assert.equal(result.passport.epistemicState, 'UNKNOWN');
  assert.equal(result.passport.verification.state, 'NOT VERIFIED');
  assert.equal(result.passport.returnState.status, 'PENDING');
  assert.equal(result.passport.returnState.observed, null);
  assert.equal(result.passport.authority.mayMintReturn, false);
  assert.equal(result.passport.authority.mayPromoteCanon, false);
  assert.equal(result.passport.persistence.represented, false);
  assert.equal(result.completeness.linkToCanonicalGraphVerified, false);
  assert.equal(result.completeness.provenanceRefs, 2);
});

test('read-only preview never upgrades an observed Lab finding to observed global RETURN', () => {
  const result = previewMethodLabRealityPassport({
    objectId: 'diagnostic',
    title: 'Diagnostics',
    epistemicState: 'DERIVED',
    returnState: 'OBSERVED',
    evidenceRefs: [],
    lineage: [],
    version: '0.1',
    updatedAt: null,
    limitations: [],
    findings: [{ id: 'F1', state: 'OBSERVED', evidenceRefs: [] }],
  });
  assert.equal(result.passport.returnState.observed, null);
  assert.equal(result.passport.authority.authorityExpanded, false);
  assert.equal(result.graphPersisted, false);
});

test('bounded experiment reconstruction never turns an unavailable or cross-case ref into evidence (QA only)',async()=>{
  const {previewMethodLabExperimentReconstruction}=await import('./researchPassportPreview');
  const v='SFI-METHOD-LAB-EXPERIMENT-1.0' as const,t0='2026-01-01T00:00:00Z',t1='2026-01-02T00:00:00Z',t2='2026-01-03T00:00:00Z';
  const plan:import('./experimentContract').MethodLabExperimentPreregistration={contractVersion:v,experimentId:'QA',experimentType:'SIMULATION',
    METHOD:{methodId:'QA',version:'1',description:'test'},HYPOTHESIS:{statement:'test',nullStatement:null},T0:{cutoff:t0,timezone:null,frozenInputRefs:['owned','other']},
    POPULATION_SYSTEM:{kind:'SYSTEM',ref:'qa',description:'test'},INPUTS:[{ref:'owned',role:'EVIDENCE',epistemicClass:'DECLARED'},{ref:'other',role:'EVIDENCE',epistemicClass:'DECLARED'}],
    CONTROL:{kind:'CONTROL',description:'test',inputRefs:['owned']},VARIANTS:[{variantId:'v',description:'test',changes:{}}],
    EXPECTED_SIGNAL:{description:'test',measures:['x']},FALSIFICATION:{condition:'test',requiredEvidence:[]},STOPPING_RULE:{condition:'test',maxExecutions:1},
    RETURN_WINDOW:{opensAt:t1,closesAt:t2,required:true},preregisteredAt:t0,preregisteredBy:'qa-user',canonicalMutation:false};
  const run:import('./experimentContract').MethodLabExperimentRun={contractVersion:v,canonicalMutation:false,observationBoundary:'SIMULATION_NEVER_INHERITS_OBSERVED',
    artifacts:{PREREGISTERED:{preregistrationRef:'p',preregistrationHash:'p-hash'},EXECUTED:{runId:'r',experimentId:'QA',experimentType:'SIMULATION',startedAt:t1,finishedAt:t1,provider:null,model:null,passportRef:null,twinStateRef:null,seed:null},
      RESULT:{epistemicClass:'SIMULATED',payload:{},evidenceRefs:['owned','other'],resultHash:'r-hash'},
      CONTRAST:{status:'PENDING_RETURN',payload:null,realityReturn:null},LIMITATIONS:['QA only'],REPRODUCIBILITY_RECEIPT:{contractVersion:v,codeRef:'qa-code',preregistrationHash:'p-hash',inputHash:'i-hash',resultHash:'r-hash',executorRefs:['qa-agent'],createdAt:t1}}};
  const x=previewMethodLabExperimentReconstruction({plan,run,planRecordId:'p',planRecordedAt:t0,runRecordId:'r',runRecordedAt:t1,caseId:'c',ownedEvidence:[{id:'owned',caseId:'c',createdAt:t1,observedAt:t0},{id:'other',caseId:'other-case',createdAt:t0,observedAt:t0}]});
  assert.deepEqual(x.unresolvedEvidenceRefs,['other']);
  assert.deepEqual(x.evidenceRegisteredAfterCutoff,['owned']);
  assert.equal(x.horizon.status,'READ_INCOMPLETE');
  assert.equal(x.horizon.horizonCrossedAt,null);
  assert.equal(x.groundTruthValidated,false);
  assert.equal(x.canonicalGraphPersisted,false);
  assert(x.passports.some(p=>p.nodeId==='evidence:other'&&p.epistemicState==='MISSING'));
  assert(x.passports.some(p=>p.nodeId==='run:r'&&p.epistemicState==='SIMULATED'));
  assert(x.passports.every(p=>p.authority.mayMintReturn===false));
  assert(!x.realityChain.nodes.some(n=>n.ontologyType==='RETURN'));
});
