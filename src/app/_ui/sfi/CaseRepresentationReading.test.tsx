import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {CaseRepresentationContent, acceptCaseRepresentation, acceptLabRepresentation, RegistrationTimeStrip} from './CaseRepresentationReading';

test('case reading never accepts a different case or an unsuccessful read',()=>{
  assert.equal(acceptCaseRepresentation({ok:true,caseRecord:{id:'other'},realityChain:{caseId:'other'}},'case'),null);
  assert.equal(acceptCaseRepresentation({ok:false,caseRecord:{id:'case'},realityChain:{caseId:'case'}},'case'),null);
  assert.equal(acceptLabRepresentation({principal:{subjectId:'other',ownerScoped:true},projection:{ownerScope:'other'}},'owner','case'),null);
});
test('selected case reading distinguishes registered hypotheses and chronology from world measurement',()=>{
 const html=renderToStaticMarkup(createElement(CaseRepresentationContent,{
   read:{caseRecord:{id:'case',subject:'Test fixture',createdAt:'2026-01-01T00:00:00Z',temporalWindow:{cutoff:'2026-01-02T00:00:00Z'}},realityChain:{caseId:'case',inputHash:'sha',temporal:{comparison:'INSUFFICIENT_TEMPORAL_EVIDENCE',t0:{cutoff:null},t1:{cutoff:null}},timeline:[{kind:'HYPOTHESIS',epistemicRole:'HYPOTHESIS',description:'Candidate',ref:{id:'h'},recordedAt:'2026-01-03T00:00:00Z',observedAt:null}],components:[{name:'Passport & Closure',state:'NOT_VERIFIED'}],gaps:['T0_T1_BASELINE_MISSING']},reconstructionHorizon:{status:'NOT_ESTABLISHED',horizonCrossedAt:null,counts:{evidence:0,missingReferences:0,removed:0}},readiness:{missingSources:['thermal-reference']}},
   lab:null,labState:'unavailable',observerFocus:'All recorded contexts',hypothesesVisible:true,evidenceVisible:true
 } as never));
 assert.match(html,/Candidate/);assert.match(html,/2026-01-03/);assert.match(html,/NOT ESTABLISHED/);assert.match(html,/thermal-reference/);assert.match(html,/require matched measurements/);assert.match(html,/Hypotheses recorded for subsequent contrast/);
});

test('timestamp strip is based on real recorded dates, not generated movement',()=>{
 const html=renderToStaticMarkup(createElement(RegistrationTimeStrip,{timeline:[{recordedAt:'2026-01-03T00:00:00Z'},{recordedAt:'2026-01-03T00:00:00Z'},{recordedAt:'2026-01-01T00:00:00Z'}] as never,cutoff:'2026-01-02T00:00:00Z'}));
 assert.match(html,/3 dated records/);assert.match(html,/2 distinct registration instants/);assert.match(html,/dashed cutoff/);assert.match(html,/Timestamp distribution of currently visible registered records/);
 assert.equal(renderToStaticMarkup(createElement(RegistrationTimeStrip,{timeline:[],cutoff:'2026-01-02T00:00:00Z'})),'');
});
