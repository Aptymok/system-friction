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

test('MCP contract distinguishes a user-declared RETURN from a model proposal and missing evidence', async()=>{
 const {resolveMaterialWorkIntent}=await import('./caseIntakeResolver');
 const input={objective:'Master an authorized album',signal:{kind:'audio'}};
 const work={mode:'DELIVERABLE',expectedOutput:'24-bit continuous WAV',returnProposal:{required:true,expectation:'Artist confirms requested balance',rationale:'Commissioned acceptance',origin:'AGENT',disposition:'PROPOSED'},evidenceNeeds:[{key:'stems',requirement:'Authorized stems',phase:'BEFORE_EXECUTION',source:'Artist Drive',responsibility:'SFI',reference:null}]};
 const result=resolveMaterialWorkIntent(input,work,{verified:true,id:'project-1'});
 assert.equal(result.returnProposal.state,'PROPOSED');
 assert.equal(result.readyForExecution,false);
 assert.ok(result.missingEvidence.some((x:any)=>x.key==='stems'));
 assert.equal(result.nextOperation,'getSfiExecutionContract');
 const agreed=resolveMaterialWorkIntent(input,{...work,returnProposal:{...work.returnProposal,disposition:'DECLARED',origin:'USER'},evidenceNeeds:[{...work.evidenceNeeds[0],reference:'drive:authorized-stems'}]},{verified:true,id:'project-1'});
 assert.equal(agreed.returnProposal.required,true);
 assert.equal(agreed.readyForExecution,true);
 assert.equal(agreed.nextOperation,'persistSfiStructuredResult');
});

test('completed output without a declared return remains a purpose-bound project delivery',async()=>{
 const {resolveMaterialWorkIntent}=await import('./caseIntakeResolver');
 const result=resolveMaterialWorkIntent({objective:'Deliver report',signal:{kind:'document'}},{mode:'DELIVERABLE',expectedOutput:'PDF'}, {verified:true,id:'project-1'});
 assert.equal(result.returnProposal.state,'NO_NEED_UNDECLARED');
 assert.equal(result.returnProposal.required,false);
 assert.equal(result.readyForExecution,true);
 assert.equal(result.nextOperation,'persistSfiStructuredResult');
 const blocked=resolveMaterialWorkIntent({objective:'Deliver report'},{mode:'DELIVERABLE',expectedOutput:'PDF'},{verified:false,id:null});
 assert.equal(blocked.readyForExecution,false);
});
