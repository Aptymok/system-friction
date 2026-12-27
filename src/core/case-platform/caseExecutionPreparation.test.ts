import test from 'node:test';
import assert from 'node:assert/strict';
import {SFI_CASE_EXECUTION_POLICY} from './caseExecutionPolicy';

test('new clients receive the actual project and attractor admission rule',()=>{
 const p=(SFI_CASE_EXECUTION_POLICY as unknown as {executionPreparation:{caseAdmission:Record<string,unknown>}}).executionPreparation;
 assert.ok(p,'bootstrap case policy must expose executable preparation');
 assert.equal(p.caseAdmission.activeProjectRequired,true);
 assert.equal(p.caseAdmission.declaredAttractorRequired,true);
 assert.equal(p.caseAdmission.sameTenantRequired,true);
 assert.equal(p.caseAdmission.missingProject,'EXPLICIT_AUTHORIZED_PROJECT_OR_EXISTING_SFI_UMBRELLA');
});
test('evidence search requires an explicit scoped question and distinguishes acquisition from admission',()=>{
 const p=(SFI_CASE_EXECUTION_POLICY as unknown as {executionPreparation:{sourceAcquisition:{requiredSearchDescription:string[];candidateIsEvidence:boolean;missingIsZero:boolean}}}).executionPreparation;
 assert.ok(p);for(const v of ['question','measurand','unit','locationAndSystemBoundary','temporalWindowAndCutoff','requiredSourceTypes','inclusionCriteria','exclusionCriteria','sourcePolicy','stopCondition'])assert.ok(p.sourceAcquisition.requiredSearchDescription.includes(v),v);
 assert.equal(p.sourceAcquisition.candidateIsEvidence,false);assert.equal(p.sourceAcquisition.missingIsZero,false);
});
test('lab preparation does not proceed without persisted evidence IDs or fabricate RETURN',()=>{
 const p=(SFI_CASE_EXECUTION_POLICY as unknown as {executionPreparation:{methodLab:{requiredRunFields:string[];onMissingEvidence:string;simulationIsObservedReturn:boolean}}}).executionPreparation;
 assert.ok(p);assert.deepEqual(p.methodLab.requiredRunFields,['protocolId','evidenceIds']);assert.equal(p.methodLab.onMissingEvidence,'DO_NOT_RUN_RESOLVE_MISSING_INPUTS');assert.equal(p.methodLab.simulationIsObservedReturn,false);
});
