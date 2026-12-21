import test from 'node:test';
import assert from 'node:assert/strict';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import { SFI_AGENT_EXECUTION_MAP } from './agentExecutionMap';
import { institutionalAssignmentsFor } from './institutionalAssignments';

const registryIds = SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map((agent) => agent.id).sort();
const executorIds = Object.keys(SFI_AGENT_EXECUTION_MAP).sort();

test('canonical cognitive runtime has 21 uniquely registered agents', () => {
  assert.equal(registryIds.length, 21);
  assert.equal(new Set(registryIds).size, 21);
});

test('every registered cognitive agent has exactly one executor binding', () => {
  assert.deepEqual(executorIds, registryIds);
});

test('all agent contracts declare authority, memory and events', () => {
  for (const agent of SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY) {
    assert.ok(agent.purpose.trim());
    assert.ok(agent.authorityLevel);
    assert.ok(agent.listensTo.length > 0, `${agent.id}: listensTo empty`);
    assert.ok(agent.emits.length > 0, `${agent.id}: emits empty`);
    assert.ok(agent.readsMemory.length > 0, `${agent.id}: readsMemory empty`);
    assert.ok(agent.writesMemory.length > 0, `${agent.id}: writesMemory empty`);
  }
});

test('every cognitive agent has at least one explicit institutional duty in its passport', () => {
  for (const id of registryIds) {
    assert.ok(institutionalAssignmentsFor(id).length > 0, `${id}: institutional duty missing`);
  }
});

import type { KernelContext, KernelEvidence } from './kernelContext';

function economicContext(evidence: KernelEvidence[], parameters: Record<string,unknown>) {
  const context: KernelContext = {cycleId:'qa',logbookId:'qa',currentEvent:'qa',evidence,
    hypotheses:[],contradictions:[],predictions:[],risks:[],opportunities:[],simulations:[],
    metadata:{parameters,economicKnowledgeCutoff:'2026-12-20T23:00:00Z'}};
  const result = SFI_AGENT_EXECUTION_MAP.economic_field_simulator(context);
  assert.deepEqual(result.evidence,evidence);
  assert.equal(result.predictions.length,0,'simulation cannot manufacture a prediction registry entry');
  return result.simulations[0].output as any;
}

function economicEvidence(values:number[],scope='MEX',availableAt='2026-12-20T20:00:00Z'):KernelEvidence{
  return {id:'series-'+scope,source:'root_evidence_entries:dataset',confidence:0.8,payload:{
    epistemicClass:'IMPORTED',availableAt,payload:{economicObservations:values.map((value,i)=>({
      seriesId:'labor-rate',indicator:'unemployment',scope,unit:'percent',frequency:'MONTHLY',
      period:`2026-${String(i+1).padStart(2,'0')}`,value
    }))}}};
}

test('economic simulator rejects lexical mentions, insufficient history, future evidence and mismatched geographic scope',()=>{
  const prose:KernelEvidence={id:'prose',source:'qa',confidence:0.8,payload:{content:'inversión empleo talento mercado precio capital',epistemicClass:'OBSERVED',availableAt:'2026-12-20T20:00:00Z'}};
  for(const evidence of [[prose],[economicEvidence([1,2,3])],[economicEvidence([1,2,3,4,5,6],'MEX','2026-12-21T00:00:00Z')],[economicEvidence([1,2,3,4,5,6],'WLD')]]){
    const result=economicContext(evidence,{scope:'MEX',horizonPeriods:3});
    assert.equal(result.projectionProduced,false);
    assert.equal(result.status,'ABSTAIN');
    assert.equal(result.economicPressureIndex,undefined);
  }
});

test('numeric temporal model selects lower-error baseline, preserves scope/unit and does not invent causal effects',()=>{
  const linear=economicContext([economicEvidence([1,2,3,4,5,6])],{scope:'MEX',horizonPeriods:3});
  assert.equal(linear.projectionProduced,true);
  assert.equal(linear.series[0].scope,'MEX');
  assert.equal(linear.series[0].unit,'percent');
  assert.equal(linear.series[0].retrospective.selected,'LINEAR_TREND');
  assert.deepEqual(linear.series[0].forecast.map((p:any)=>p.value),[7,8,9]);
  assert.equal(linear.series[0].retrospective.trendMae,0);
  const constant=economicContext([economicEvidence([2,2,2,2,2,2])],{scope:'MEX',horizonPeriods:2});
  assert.equal(constant.series[0].retrospective.selected,'LAST_OBSERVATION');
  assert.deepEqual(constant.series[0].forecast.map((p:any)=>p.value),[2,2]);
  assert.equal(economicContext([economicEvidence([1,2,3,4,5,6])],{scope:'MEX'}).projectionProduced,false);
});

test('World Bank same reference-period versions are revisions, never additional time steps',()=>{
  const records=[3.04,3.17].map((value,i):KernelEvidence=>({id:'revision-'+i,source:'world_source_observations:worldbank',confidence:0.9,payload:{
    persistenceSource:'world_source_observations',publisher:'World Bank',observationKind:'measurement',
    sourceUrl:'https://api.worldbank.org/v2/country/WLD/indicator/FP.CPI.TOTL.ZG',
    epistemicClass:'IMPORTED',availableAt:`2026-12-${10+i}T00:00:00Z`,payload:{indicator:'FP.CPI.TOTL.ZG',date:'2025',value}
  }}));
  const result=economicContext(records,{scope:'WLD',horizonPeriods:1});
  assert.equal(result.series[0].observationCount,1);
  assert.equal(result.series[0].observations[0].value,3.17);
  assert.equal(result.projectionProduced,false);
});

test('public OECD/FRED Mexican unemployment replay: compare withheld three-month outcomes against persistence',()=>{
  // LRHUTTTTMXM156S, retrieved 2026-12-20, latest-vintage historical replay.
  // https://fred.stlouisfed.org/data/LRHUTTTTMXM156S
  const training=[2.628605,2.588009,2.549928,2.664865,2.749372,2.654884,2.605247,2.671293,2.762351,2.569281,2.717872,2.595250,2.622113,2.679237,2.768161,2.579261];
  const withheld=[2.770563,2.850954,2.709207];
  const evidence:KernelEvidence={id:'PUBLIC_SERIES_LOCAL_TEST:LRHUTTTTMXM156S',source:'OECD/FRED',confidence:0.8,payload:{
    epistemicClass:'IMPORTED',availableAt:'2026-12-20T20:00:00Z',payload:{economicObservations:training.map((value,i)=>({
      seriesId:'OECD:FRED:LRHUTTTTMXM156S',indicator:'unemployment_15_plus_adjusted',scope:'MEX',unit:'percent',frequency:'MONTHLY',
      period:`${2025+Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`,value
    }))}}};
  const result=economicContext([evidence],{scope:'MEX',horizonPeriods:3});
  const forecast=result.series[0].forecast.map((x:any)=>x.value);
  const mae=(predictions:number[])=>withheld.reduce((sum,actual,i)=>sum+Math.abs(actual-predictions[i]),0)/withheld.length;
  assert.equal(result.series[0].latestPeriod,'2026-04');
  assert.equal(result.series[0].forecast[2].period,'2026-07');
  assert.equal(result.series[0].retrospective.selected,'LINEAR_TREND');
  assert.ok(mae(forecast)<mae(withheld.map(()=>training[training.length-1])),'this one replay beats persistence; it is not general prospective proof');
});
