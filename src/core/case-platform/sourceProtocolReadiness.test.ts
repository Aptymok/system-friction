import test from 'node:test';
import assert from 'node:assert/strict';
import {computeCaseSourceReadiness, type CaseSourceProtocolObject} from './sourceProtocolReadiness';
import {getSfiServiceProfile} from './serviceProfiles';

const hash = 'a'.repeat(64);
const ref = (id:string) => ({id,version:'1.0',hash});
const cutoff='2026-11-21T05:18:02Z';
const end='2026-11-28T05:00:00Z';
const target='2026-11-25T05:00:00Z';
const service = getSfiServiceProfile('SERVICE_OBSERVABILITY')!.requiredSources;
const custom = getSfiServiceProfile('CUSTOM_RESEARCH')!.requiredSources;
const context = {serviceProfileId:'SERVICE_OBSERVABILITY',temporalMode:'PROSPECTIVE',end};
const source=(id:string,sourceType:string):CaseSourceProtocolObject => ({kind:'SOURCE',canonicalRef:ref(id),payload:{sourceType}});
function nycHypothesis() {
  return {kind:'HYPOTHESIS',canonicalRef:ref('hyp'),createdAt:'2026-11-21T05:21:04.199643+00:00',sourceRefs:[ref('archive')],payload:{
    contract:'SFI-MIHM-P4-FALSIFIABLE-CANDIDATE-1.0',targetAt:target,hypothesis:'Compare fixed baselines',groundTruthSource:'https://data.cityofnewyork.us/resource/erm2-nwe9.json',
    groundTruthQuery:"borough='MANHATTAN'",sourceSampleAsOf:'2026-09-30',predictionTargetDate:'2026-11-24',verificationNoEarlierThan:end,externalIntervention:false,
  }};
}
function usgsHypothesis() {
  return {kind:'HYPOTHESIS',canonicalRef:ref('hyp-usgs'),createdAt:'2026-11-21T05:33:59.884969+00:00',sourceRefs:[ref('day'),ref('week')],payload:{
    contract:'SFI-MIHM-P4-AUXILIARY-HOURLY-CONTROL-1.0',targetAt:'2026-11-21T10:00:00Z',windowStart:'2026-11-21T07:00:00Z',
    hypothesis:'Compare baseline rate',sourceDayRef:'day',sourceWeekRef:'week',referenceQuery:'https://earthquake.usgs.gov/fdsnws/event/1/query?minmagnitude=2.5'
  }};
}
const protocol=(types:string[],when=cutoff):CaseSourceProtocolObject=>({kind:'RECORD',canonicalRef:ref('protocol'),payload:{
  contract:'SFI-CASE-SOURCE-PROTOCOL-1.0',requiredSourceTypes:types,caseCutoff:when,observationMode:'READ_ONLY',question:'Which sources can answer this question?'
}});

test('prospective NYC311 case uses explicit P4 hypothesis contract rather than helpdesk checklist',()=>{
  const actual=computeCaseSourceReadiness(service,[source('archive','PUBLIC_ARCHIVED_DAILY_PANEL'),nycHypothesis(),
    {kind:'RECORD',payload:{sourceType:'OFFICIAL_PUBLIC_DATA_API',contract:'SFI-P4-EXTERNAL-SOURCE-READ-1.0'}}],cutoff,context);
  assert.deepEqual(actual.requiredSources,['PUBLIC_ARCHIVED_DAILY_PANEL','OFFICIAL_PUBLIC_DATA_API']);
  assert.deepEqual(actual.missingSources,['OFFICIAL_PUBLIC_DATA_API']);
  assert.equal(actual.sourceCoverage,0.5);assert.equal(actual.readyForAnalysis,false);
  assert.equal(actual.protocolStatus,'CASE_CONTRACT_DEFINED');assert.equal(actual.sourceProtocolRef,'hyp');
  assert.equal(actual.boundary,'SOURCE_TYPES_PRESENT_NOT_ACCEPTED_EVIDENCE_OR_ROOT_AUTHORITY');
});
test('USGS auxiliary P4 protocol needs both baseline refs; RECORD is not independent outcome source',()=>{
  const t0='2026-11-21T05:33:06Z', ctx={...context,end:'2026-11-21T11:30:00Z'};
  const inputs=[source('day','OFFICIAL_PUBLIC_FEED_METADATA'),source('week','OFFICIAL_PUBLIC_FEED_METADATA'),usgsHypothesis()];
  const actual=computeCaseSourceReadiness(service,inputs,t0,ctx);
  assert.deepEqual(actual.requiredSources,['OFFICIAL_PUBLIC_FEED_METADATA','OFFICIAL_PUBLIC_DATA_API']);
  assert.deepEqual(actual.missingSources,['OFFICIAL_PUBLIC_DATA_API']);
  const unrelated=computeCaseSourceReadiness(service,[inputs[0],source('other','OFFICIAL_PUBLIC_FEED_METADATA'),inputs[2]],t0,ctx);
  assert.deepEqual(unrelated.missingSources,['OFFICIAL_PUBLIC_FEED_METADATA','OFFICIAL_PUBLIC_DATA_API']);
});
test('ordinary retrospective service remains on actual service profile',()=>{
  const r=computeCaseSourceReadiness(service,[source('tickets','TICKETS'),source('assets','ASSETS'),source('sla','SLA_RECORDS')],cutoff,{...context,temporalMode:'LONGITUDINAL'});
  assert.deepEqual(r.requiredSources,['TICKETS','ASSETS','SLA_RECORDS']);assert.equal(r.readyForAnalysis,true);
});
test('unknown prospective service and custom research remain fail-closed',()=>{
  for (const requirements of [service,custom,[]]) {
    const r=computeCaseSourceReadiness(requirements,[source('sentinel','SOURCE_PROTOCOL_UNAVAILABLE')],cutoff,context);
    assert.equal(r.protocolStatus,'DECLARATION_MISSING');
    assert.deepEqual(r.missingSources,['SOURCE_PROTOCOL_UNAVAILABLE']);assert.equal(r.sourceCoverage,0);assert.equal(r.readyForAnalysis,false);
  }
  const unknown=computeCaseSourceReadiness([], [protocol(['TICKETS','ASSETS']),source('t','TICKETS'),source('a','ASSETS')],cutoff,{...context,serviceProfileId:'UNKNOWN'});
  assert.equal(unknown.readyForAnalysis,false);assert.equal(unknown.sourceCoverage,0);
});
test('hypothesis marker must have exact linked refs, valid window and one unambiguous case contract',()=>{
  const h=nycHypothesis();
  for(const hypotheses of [
    [{...h,createdAt:target}],
    [{...h,canonicalRef:{id:'hyp'}}],
    [{...h,sourceRefs:[]}],
    [{...h,payload:{...h.payload,groundTruthSource:'https://example.org/not-authoritative'}}],
  ]) {
    const r=computeCaseSourceReadiness(service,[source('archive','PUBLIC_ARCHIVED_DAILY_PANEL'),...hypotheses],cutoff,context);
    assert.equal(r.protocolStatus,'DECLARATION_INVALID');assert.equal(r.readyForAnalysis,false);assert.equal(r.sourceCoverage,0);
  }
  const conflict=computeCaseSourceReadiness(service,[h,{...h,canonicalRef:ref('other-hyp')}],cutoff,context);
  assert.equal(conflict.protocolStatus,'DECLARATION_CONFLICT');assert.equal(conflict.readyForAnalysis,false);
});
test('existing custom declaration remains exact; declaration cannot silently override conflicting P4 source requirements',()=>{
  const types=['GOVERNMENT_TECHNICAL_REPORT','INDEPENDENT_MEASURED_PUMPING_SERIES'];
  const r=computeCaseSourceReadiness(custom,[source('technical',types[0]),protocol(types)],cutoff,{...context,serviceProfileId:'CUSTOM_RESEARCH'});
  assert.deepEqual(r.requiredSources,types);assert.deepEqual(r.missingSources,[types[1]]);assert.equal(r.protocolStatus,'DECLARED');
  const p=computeCaseSourceReadiness(service,[nycHypothesis(),protocol(['TICKETS','ASSETS'])],cutoff,context);
  assert.equal(p.protocolStatus,'DECLARATION_CONFLICT');assert.equal(p.readyForAnalysis,false);
});
test('prospective service with explicit read-only protocol but no P4 marker does not inherit unrelated generic source types',()=>{
  const types=['OFFICIAL_PUBLIC_DOCUMENT','PUBLIC_BENCHMARK_SCHEMA'];
  const r=computeCaseSourceReadiness(service,[protocol(types),source('official',types[0])],cutoff,context);
  assert.deepEqual(r.requiredSources,types);assert.deepEqual(r.missingSources,[types[1]]);assert.equal(r.protocolStatus,'DECLARED');
});

test('P4 outcome source must name the declared official endpoint, not arbitrary source type',()=>{
 const baseline=source('archive','PUBLIC_ARCHIVED_DAILY_PANEL');
 const h=nycHypothesis();
 const arbitrary={...source('outcome','OFFICIAL_PUBLIC_DATA_API'),payload:{sourceType:'OFFICIAL_PUBLIC_DATA_API',externalRef:'https://example.org/not-nyc'}};
 const wrong=computeCaseSourceReadiness(service,[baseline,h,arbitrary],cutoff,context);
 assert.deepEqual(wrong.missingSources,['OFFICIAL_PUBLIC_DATA_API']);assert.equal(wrong.readyForAnalysis,false);
 const valid={...arbitrary,payload:{...arbitrary.payload,externalRef:'https://data.cityofnewyork.us/resource/erm2-nwe9.json?borough=MANHATTAN'}};
 const right=computeCaseSourceReadiness(service,[baseline,h,valid],cutoff,context);
 assert.deepEqual(right.missingSources,[]);assert.equal(right.readyForAnalysis,true);
 assert.equal(right.boundary,'SOURCE_TYPES_PRESENT_NOT_ACCEPTED_EVIDENCE_OR_ROOT_AUTHORITY');
});
