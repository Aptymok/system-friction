import assert from 'node:assert/strict';
import test from 'node:test';
import {projectCaseEvidenceGap} from './caseEvidenceGap.ts';

const base={caseRecord:{id:'case',sourceRefs:[{id:'s1'},{id:'s2'},{id:'s3'}], evidenceRefs:[],returnRefs:[]},objects:[
 {kind:'SOURCE',payload:{rawContentPersisted:false}},
 {kind:'SOURCE',payload:{rawContentPersisted:true}},
 {kind:'SOURCE',payload:{}},
 {kind:'ANALYSIS',payload:{}}
],readiness:{requiredSources:['OFFICIAL_REPORT','INDEPENDENT_MEASUREMENT'],presentSourceTypes:['OFFICIAL_REPORT'],missingSources:['INDEPENDENT_MEASUREMENT'],sourceCoverage:.5,readyForAnalysis:false}};
test('source references do not constitute formal evidence or RETURN',()=>{
 const g=projectCaseEvidenceGap(base);
 assert.deepEqual(g.references,{source:3,evidence:0,return:0});
 assert.deepEqual(g.sourceCaptureDeclarations,{declaredPersisted:1,declaredNotPersisted:1,unspecified:1});
 assert.equal(g.evidenceState,'NO_LINKED_EVIDENCE_REF');
 assert.equal(g.returnState,'NO_LINKED_RETURN_REF');
 assert.equal(g.sourceReadiness,'MISSING_REQUIRED_SOURCE_TYPES');
 assert.deepEqual(g.missingSourceTypes,['INDEPENDENT_MEASUREMENT']);
 assert.equal(g.sourceTruthVerified,false);assert.equal(g.materialActionAuthorized,false);
});
test('missing protocol differs from an absent required source',()=>{
 const g=projectCaseEvidenceGap({...base,readiness:{...base.readiness,requiredSources:['SOURCE_PROTOCOL_UNAVAILABLE'],missingSources:['SOURCE_PROTOCOL_UNAVAILABLE'],readyForAnalysis:false}});
 assert.equal(g.sourceReadiness,'SOURCE_PROTOCOL_UNAVAILABLE');assert.deepEqual(g.missingSourceTypes,[]);
});
test('ready for analysis does not mean evidence or intervention approval',()=>{
 const g=projectCaseEvidenceGap({...base,readiness:{...base.readiness,missingSources:[],readyForAnalysis:true,sourceCoverage:1}});
 assert.equal(g.sourceReadiness,'SOURCE_TYPES_READY_FOR_ANALYSIS');assert.equal(g.evidenceState,'NO_LINKED_EVIDENCE_REF');assert.equal(g.sourceTruthVerified,false);
});
test('existing links are references only, not proof of validity or observed return',()=>{
 const g=projectCaseEvidenceGap({...base,caseRecord:{...base.caseRecord,evidenceRefs:[{id:'e'}],returnRefs:[{id:'r'}]}});
 assert.equal(g.evidenceState,'LINKED_REFS_REQUIRE_VERIFICATION');assert.equal(g.returnState,'LINKED_REFS_REQUIRE_VERIFICATION');assert.equal(g.observedReturnVerified,false);
});
test('missing arrays or unrecognized source capture remain unknown, never zero',()=>{
 const g=projectCaseEvidenceGap({caseRecord:{id:'case'},objects:null,readiness:null});
 assert.deepEqual(g.references,{source:null,evidence:null,return:null});assert.equal(g.sourceCaptureDeclarations,null);assert.equal(g.sourceReadiness,'NOT_OBSERVED');
 assert.equal(g.evidenceState,'NOT_OBSERVED');assert.equal(g.returnState,'NOT_OBSERVED');
});

test('invalid and conflicting protocols are not imaginary source types to search',()=>{
 for(const [protocolStatus,sentinel,expected] of [
  ['DECLARATION_INVALID','SOURCE_PROTOCOL_INVALID','SOURCE_PROTOCOL_INVALID'],
  ['DECLARATION_CONFLICT','SOURCE_PROTOCOL_UNAVAILABLE','SOURCE_PROTOCOL_CONFLICT'],
  ['DECLARATION_MISSING','SOURCE_PROTOCOL_UNAVAILABLE','SOURCE_PROTOCOL_UNAVAILABLE'],
 ]) {
  const g=projectCaseEvidenceGap({...base,readiness:{...base.readiness,missingSources:[sentinel]},sourceProtocolReadiness:{protocolStatus}});
  assert.equal(g.sourceReadiness,expected);assert.deepEqual(g.missingSourceTypes,[]);
 }
});
