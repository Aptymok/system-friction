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
      period:`2026-${String(i+6).padStart(2,'0')}`,value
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

test('INEGI Aguascalientes ENOE quarterly replay with observed release boundaries; withheld 2026 quarters are not fitted',()=>{
  // State, all persons, unadjusted unemployment rate (% of PEA).
  // 2024 comparison values are published in 2025 bulletins and 2026-02 bulletin;
  // not treated as known in 2024. All training bulletin releases precede 2026-03-01.
  const records=[
    ['2024-Q1',3.0,'2025-05-27','2025/enoe/enoe2025_05_Ags.pdf'],
    ['2024-Q2',3.4,'2025-08-26','2025/enoe/enoe2025_08_Ags.pdf'],
    ['2024-Q3',4.2,'2025-11-26','2025/enoe/enoe2025_11_Ags.pdf'],
    ['2024-Q4',2.3,'2026-02-24','2026/enoe/enoe2026_02_Ags.pdf'],
    ['2025-Q1',2.1,'2025-05-27','2025/enoe/enoe2025_05_Ags.pdf'],
    ['2025-Q2',3.0,'2025-08-26','2025/enoe/enoe2025_08_Ags.pdf'],
    ['2025-Q3',3.2,'2025-11-26','2025/enoe/enoe2025_11_Ags.pdf'],
    ['2025-Q4',2.7,'2026-02-24','2026/enoe/enoe2026_02_Ags.pdf'],
    ['2026-Q1',2.2,'2026-05-26','2026/enoe/enoe2026_05_Ags.pdf'],
    ['2026-Q2',2.6,'2026-08-25','2026/enoe/enoe2026_08_Ags.pdf'],
    ['2026-Q3',2.8,'2026-11-25','2026/enoe/enoe2026_11.pdf'],
  ] as const;
  // Offline test uses a release-vintage reconstruction, not a claim of SFI's
  // own historical ingestion or an institutional persisted forecast.
  const evidence:KernelEvidence[]=records.map(([period,value,released,path])=>({
    id:'LOCAL_PUBLIC_RELEASE:'+period,source:'INEGI ENOE',confidence:1,payload:{
      epistemicClass:'IMPORTED',availableAt:released+'T23:59:59Z',
      sourceUrl:'https://www.inegi.org.mx/contenidos/saladeprensa/boletines/'+path,
      payload:{economicObservations:[{seriesId:'INEGI:ENOE:AGS:TD',indicator:'unemployment_rate',scope:'MX-AGS',unit:'percent_of_labor_force',frequency:'QUARTERLY',period,value}]}
    }
  }));
  const output=economicContext(evidence,{scope:'MX-AGS',knowledgeCutoff:'2026-03-01T00:00:00Z',horizonPeriods:3});
  const series=output.series[0];
  assert.equal(series.observationCount,8);
  assert.equal(series.latestPeriod,'2025-Q4');
  assert.deepEqual(series.forecast.map((x:any)=>x.period),['2026-Q1','2026-Q2','2026-Q3']);
  assert.ok(series.forecast.every((x:any)=>x.epistemicClass==='SIMULATED'));
  const actual=records.slice(8).map(r=>r[1]);
  const mae=actual.reduce((sum,a,i)=>sum+Math.abs(a-series.forecast[i].value),0)/3;
  const persistenceMae=actual.reduce((sum,a)=>sum+Math.abs(a-2.7),0)/3;
  console.log('INEGI regional replay',JSON.stringify({selected:series.retrospective.selected,forecast:series.forecast,actual,mae,persistenceMae}));
  assert.ok(Number.isFinite(mae));
  assert.equal(economicContext(evidence,{scope:'MEX',horizonPeriods:3}).status,'ABSTAIN');
});

test('INEGI ledger adapter preserves geography, period and units; ambiguous frequency and future quarter abstain',()=>{
  const point=(referencePeriod:string,frequency:string):KernelEvidence=>({
    id:'regional-point',source:'world_source_observations:inegi-indicators',confidence:.8,payload:{
      persistenceSource:'world_source_observations',publisher:'INEGI',observationKind:'statistical_series_point',epistemicClass:'IMPORTED',
      availableAt:'2026-12-20T20:00:00Z',payload:{indicatorId:'QA',geography:'01',unit:'percent',referencePeriod,frequency,value:2.8}
    }
  });
  const result=economicContext([point('2026/03','TRIMESTRAL')],{scope:'MX-INEGI:01',horizonPeriods:1});
  assert.equal(result.series[0].latestPeriod,'2026-Q3');
  assert.equal(result.series[0].observationCount,1);
  for(const bad of [point('2026/03','unknown'),point('2026/04','TRIMESTRAL')])assert.equal(economicContext([bad],{scope:'MX-INEGI:01',horizonPeriods:1}).series.length,0);
});


test('historical degradation is explicit and forecast horizons do not advance with the request date',()=>{
  const stale=economicEvidence([1,2,3,4,5,6]);
  const points=(stale.payload as any).payload.economicObservations;
  points.forEach((p:any,i:number)=>p.period=`2026-${String(i+1).padStart(2,'0')}`);
  const result=economicContext([stale],{scope:'MEX',horizonPeriods:6});
  const series=result.series[0];
  assert.equal(result.projectionProduced,false);
  assert.equal(series.status,'STALE_BASELINE');
  assert.equal(series.temporalCoverage.missingClosedPeriods,5);
  assert.equal(series.forecast[0].period,'2026-07');
  assert.equal(series.retrospective.errorByHorizon[0].sampleCount,3);
  assert.equal(series.retrospective.errorByHorizon[3].trendMae,null);
  assert.equal(result.unobservedContext.status,'UNKNOWN');
});

test('a newer admissible vintage supersedes an older conflict without fabricating observations',()=>{
  const v1=economicEvidence([1,2,3,4,5,6],'MEX','2026-12-10T00:00:00Z');
  const v2=economicEvidence([1,2,3,4,5,5],'MEX','2026-12-10T00:00:00Z');
  const v3=economicEvidence([1,2,3,4,5,7],'MEX','2026-12-19T00:00:00Z');
  const result=economicContext([v1,v2,v3],{scope:'MEX',horizonPeriods:3});
  assert.equal(result.series[0].observationCount,6);
  assert.equal(result.series[0].observations[5].value,7);
  assert.equal(result.series[0].temporalCoverage.revisedPeriods,1);
  const earlier=economicContext([v3,v2,v1],{scope:'MEX',horizonPeriods:3,knowledgeCutoff:'2026-12-18T00:00:00Z'});
  assert.equal(earlier.series[0].reason,'CONFLICTING_SAME_VINTAGE');
});

test('reality calibration never equates an evidence confidence with observed prediction outcome',()=>{
 const c:KernelContext={cycleId:'test-only',logbookId:'test-only',currentEvent:'test-only',
 evidence:[{id:'candidate',source:'test-only',confidence:0.1,payload:{epistemicClass:'OBSERVED',predictionId:'p'}}],
 hypotheses:[],contradictions:[],predictions:[{id:'p',description:'Declared test prediction',confidence:0.9}],risks:[],opportunities:[],simulations:[],metadata:{}};
 const r=SFI_AGENT_EXECUTION_MAP.reality_calibration(c).metadata.realityCalibration as any;
 assert.equal(r.evaluated,0);assert.equal(r.adjustmentsRequired,0);assert.equal(r.linkedObservedReturnCandidates,1);
 assert.equal(r.learningTransferStatus,'NOT_ESTABLISHED');
});

test('missing field measurements remain null even when unrelated material contains every lexical token',()=>{
 const roles=['social_field_simulator','cultural_simulator','psychological_simulator','policy_simulator','multi_stakeholder_bootstrap','friction_field_simulator'];
 for(const role of roles){
  const context:KernelContext={cycleId:'test-only',logbookId:'test-only',currentEvent:'test-only',evidence:[{id:'fixture',source:'test-only',confidence:1,payload:{epistemicClass:'OBSERVED',text:'población confianza legitimidad comunidad cultura narrativa símbolo significado atención interacción deseo miedo memoria recompensa política ley gobierno auditoría operador participante sistema'}}],hypotheses:[],contradictions:[],simulations:[],predictions:[],risks:[],opportunities:[],metadata:{}};
  SFI_AGENT_EXECUTION_MAP[role](context);
  const result=context.simulations[0].output as any;
  assert.equal(result.status,'ABSTAIN',role);
  assert.equal(result.measurementStatus??'NOT_OBSERVED','NOT_OBSERVED',role);
  const indexValues=['stabilityIndex','culturalPropagationIndex','psychologicalTensionIndex','policyStabilityIndex','divergenceIndex','totalFrictionIndex'].filter(k=>k in result).map(k=>result[k]);
  assert.deepEqual(indexValues,[null],role);
 }
});
test('explicit comparable normalized vector supports descriptive computation and a genuine measured zero survives',()=>{
 const payload={epistemicClass:'OBSERVED',normalizedFieldMeasurement:{domain:'social',unit:'NORMALIZED_0_1',methodId:'fixture-method',scope:'fixture-scope',observedAt:'2026-12-01T00:00:00Z',values:{populationSignal:0,trustSignal:0,interactionSignal:0,culturalSignal:0}}};
 const context:KernelContext={cycleId:'test-only',logbookId:'test-only',currentEvent:'test-only',evidence:[{id:'fixture',source:'test-only',confidence:1,payload}],hypotheses:[],contradictions:[],simulations:[],predictions:[],risks:[],opportunities:[],metadata:{sourceCutoff:'2026-12-02T00:00:00Z',parameters:{scope:'fixture-scope'}}};
 SFI_AGENT_EXECUTION_MAP.social_field_simulator(context);
 const result=context.simulations[0].output as any;
 assert.equal(result.status,'DESCRIPTIVE_AGGREGATE');
 assert.equal(result.stabilityIndex,0);
 assert.deepEqual(result.evidenceRefs,['fixture']);
 context.metadata.parameters={scope:'different-scope'};
 SFI_AGENT_EXECUTION_MAP.social_field_simulator(context);
 assert.equal((context.simulations[1].output as any).stabilityIndex,null);
});
test('project readiness and entropy cannot be increased by generating simulations or metadata',()=>{
 const context:KernelContext={cycleId:'test-only',logbookId:'test-only',currentEvent:'test-only',evidence:[],hypotheses:[],contradictions:[],simulations:[{simulator:'fixture',output:{}}],predictions:[],risks:[],opportunities:[],metadata:{fake:1}};
 SFI_AGENT_EXECUTION_MAP.project_execution_manager(context);
 assert.equal((context.metadata.projectExecutionManager as any).executionReadiness,null);
 assert.equal(context.evidence.length,0);
 SFI_AGENT_EXECUTION_MAP.entropy_redistribution(context);
 assert.equal((context.metadata.entropyRedistribution as any).entropyIndex,null);
});
