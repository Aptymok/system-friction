import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATLAS_INDICATORS, validateAtlasObservationAdmission } from './atlas/indicator-registry';
import { aggregateDomain, aggregateWorldSpect, selectPersistedDomainReading } from './vector-aggregator';
import { calculateWorldSpectSnapshot, type WorldSpectVectorCell as LegacyWorldSpectVectorCell } from './worldspect';
import { legacyWorldSpectNormalization, type SourceObservation } from './source-adapter-contract';
import { aggregatePersistedWorldSpectSources, derivePersistedWorldSpectIndexes, derivePersistedWorldSpectSnapshot, screenWorldSpectTemporalSignals, deriveWorldObserverAttention, type TemporalSnapshotInput } from './persisted-source-aggregator';

function observation(overrides: Partial<SourceObservation> = {}): SourceObservation {
  return {
    sourceId: 'test_source',
    domain: 'AFFECTIVE',
    layer: 'ATTENTION',
    meaning: {
      indicator: 'test',
      description: 'Test attention proxy',
      high_means: 'More attention',
      low_means: 'Less attention',
    },
    normalization: legacyWorldSpectNormalization(0.8),
    observedAt: '2026-12-13T00:00:00.000Z',
    accessKind: 'public-api',
    status: 'ACTIVE',
    value: 0.8,
    velocity: 0.2,
    volatility: 0.3,
    persistence: 0.4,
    rawCount: 1,
    sourceCount: 1,
    trust: 0.8,
    degradation: 0.2,
    signal: {},
    ...overrides,
  };
}

test('Atlas registry contains 17 candidate families and does not claim active adapters', () => {
  assert.equal(ATLAS_INDICATORS.length, 17);
  assert.ok(ATLAS_INDICATORS.every((item) => item.admission === 'CANDIDATE_ONLY'));
});

test('Atlas indicators with unresolved ontology gaps cannot be admitted', () => {
  const input = {
    indicatorId: 'V17',
    sourceId: 'atlas_migration_test',
    sourceVersion: '2026-12',
    accessBasis: 'public official source',
    observedAt: '2026-12-13T00:00:00.000Z',
    publishedAt: '2026-12-13T00:00:00.000Z',
    ingestedAt: '2026-12-13T00:00:00.000Z',
    geography: 'country:XX',
    nativeValue: 10,
    nativeUnit: 'persons',
    denominator: 'population',
    polarity: 'NON_DIRECTIONAL' as const,
    transformId: 'test-transform',
    transformVersion: '1',
    referenceBaseline: 'test baseline',
    normalizedValue: 0.5,
    status: 'OBSERVED' as const,
    evidenceRef: 'test:evidence',
  };
  const result = validateAtlasObservationAdmission(input);
  assert.equal(result.admissible, false);
  assert.ok(result.errors.includes('ATLAS_PRIMARY_DOMAIN_UNRESOLVED'));
});

test('Atlas admission requires native semantics, versioned normalization and direct observation', () => {
  const input = {
    indicatorId: 'V01',
    sourceId: 'atlas_precipitation_test',
    sourceVersion: '2026-12',
    accessBasis: 'public official source',
    observedAt: '2026-12-13T00:00:00.000Z',
    publishedAt: '2026-12-13T00:00:00.000Z',
    ingestedAt: '2026-12-13T00:00:00.000Z',
    geography: 'country:XX',
    nativeValue: 42,
    nativeUnit: 'mm/month',
    denominator: null,
    polarity: 'NON_DIRECTIONAL' as const,
    transformId: 'precipitation-baseline-deviation',
    transformVersion: '1',
    referenceBaseline: '1991-2020 monthly climatology',
    normalizedValue: 0.5,
    status: 'OBSERVED' as const,
    evidenceRef: 'test:evidence',
  };
  assert.equal(validateAtlasObservationAdmission(input).admissible, true);
  assert.equal(validateAtlasObservationAdmission({ ...input, status: 'FORECAST' }).admissible, false);
});

test('AFFECTIVE does not substitute attention-only observations for affective evidence', () => {
  const result = aggregateDomain('AFFECTIVE', [observation()]);
  assert.equal(result.value, null);
  assert.equal(result.status, 'BOOTSTRAPPED');
  assert.equal(result.layers?.ATTENTION?.value, 0.8);
  assert.equal(result.selectedLayer, null);
});

test('AFFECTIVE uses an explicitly classified affective proxy and exposes selected layer', () => {
  const result = aggregateDomain('AFFECTIVE', [observation({
    sourceId: 'test_affective_proxy',
    layer: 'AFFECTIVE_PROXY',
  })]);
  assert.equal(result.value, 0.8);
  assert.equal(result.selectedLayer, 'AFFECTIVE_PROXY');
});


test('domain weighted metrics divide by total effective source weight', () => {
  const result = aggregateDomain('AFFECTIVE', [
    observation({ sourceId: 'high_weight', layer: 'AFFECTIVE_PROXY', trust: 0.9, degradation: 0, velocity: 0.2, volatility: 0.2, persistence: 0.2 }),
    observation({ sourceId: 'low_weight', layer: 'AFFECTIVE_PROXY', trust: 0.3, degradation: 0, velocity: 0.8, volatility: 0.8, persistence: 0.8 }),
  ]);
  assert.ok(Math.abs(result.velocity - 0.35) < 1e-9);
  assert.ok(Math.abs(result.volatility - 0.35) < 1e-9);
  assert.ok(Math.abs(result.persistence - 0.35) < 1e-9);
});

test('NTI divides by the sum of its effective domain weights', () => {
  const result = aggregateWorldSpect([
    observation({ sourceId: 'high_weight', layer: 'AFFECTIVE_PROXY', trust: 0.8, degradation: 0, velocity: 0.2, volatility: 0.4 }),
    observation({ sourceId: 'low_weight', layer: 'AFFECTIVE_PROXY', trust: 0.2, degradation: 0, velocity: 0.6, volatility: 0.8 }),
  ]);
  assert.ok(Math.abs(result.nti - 0.38) < 1e-9);
});


test('persisted WorldSpect readers share one aggregation and normalized WSI denominator', () => {
  const vectors = aggregatePersistedWorldSpectSources([
    { key: 'culture_signal', mihm_var: 'CULTURAL', value: 0.8, nti: 0.9 },
    { key: 'economy_signal', mihm_var: 'ECONOMY', value: 0.2, nti: 0.3 },
  ], '2026-12-13T00:00:00.000Z');
  const indexes = derivePersistedWorldSpectIndexes(vectors);
  assert.equal(vectors.filter((vector) => vector.source_count > 0).length, 2);
  assert.ok(Math.abs(indexes.wsi - 0.629) < 1e-9);
  assert.equal(indexes.nti, 0);
});


test('persisted snapshot derivation preserves canonical source-level dynamics', () => {
  const sourceObservation = observation({
    sourceId: 'canonical_affect',
    layer: 'AFFECTIVE_PROXY',
    velocity: 0.2,
    volatility: 0.3,
    persistence: 0.4,
    trust: 0.8,
    degradation: 0.2,
  });
  const result = derivePersistedWorldSpectSnapshot({
    sources: [{ key: 'canonical_affect', mihm_var: 'AFFECTIVE', value: 0.8, nti: 0.8 }],
    observedAt: '2026-12-13T00:00:00.000Z',
    rawObservations: [sourceObservation],
  });
  const affective = result.vectors.find((vector) => vector.domain === 'AFFECTIVE');
  assert.equal(result.basis, 'CANONICAL_RAW_OBSERVATIONS');
  assert.equal(affective?.observed_at, '2026-12-13T00:00:00.000Z');
  assert.equal(affective?.velocity, 0.2);
  assert.equal(affective?.volatility, 0.3);
  assert.equal(affective?.persistence, 0.4);
  assert.equal(affective?.trust, 0.8);
  assert.equal(affective?.degradation, 0.2);
});

test('unclassified legacy sources are not silently assigned to INSTITUTIONAL', () => {
  const vectors = aggregatePersistedWorldSpectSources([
    { key: 'opaque_unknown_feed_01', value: 0.9, nti: 0.8 },
  ], '2026-12-13T00:00:00.000Z');
  const institutional = vectors.find((vector) => vector.domain === 'INSTITUTIONAL');
  assert.equal(institutional?.source_count, 0);
});


test('legacy WorldSpect snapshot helper matches canonical WSI and NTI formulas', () => {
  const cells: LegacyWorldSpectVectorCell[] = [
    { key: 'CULTURAL', value: 0.8, velocity: 0.2, volatility: 0.3, persistence: 0.4, sourceCount: 1, trust: 0.8, degradation: 0.2, lastObservedAt: '2026-12-13T00:00:00.000Z' },
    { key: 'ECONOMY', value: 0.2, velocity: 0.6, volatility: 0.8, persistence: 0.5, sourceCount: 1, trust: 0.3, degradation: 0.1, lastObservedAt: '2026-12-13T00:00:00.000Z' },
  ];
  const result = calculateWorldSpectSnapshot(cells);
  assert.ok(Math.abs(result.wsi - 0.6476923076923077) < 1e-9);
  assert.ok(Math.abs(result.nti - 0.37272727272727274) < 1e-9);
});


test('persisted domain projections preserve canonical layer priority and AFFECTIVE abstention', () => {
  const sources = [
    { key: 'attention_proxy', mihm_var: 'AFFECTIVE', layer: 'ATTENTION', status: 'ACTIVE', value: 0.95, nti: 0.9 },
    { key: 'affective_proxy', mihm_var: 'AFFECTIVE', layer: 'AFFECTIVE_PROXY', status: 'ACTIVE', value: 0.35, nti: 0.7 },
  ];
  const affective = selectPersistedDomainReading('AFFECTIVE', sources);
  assert.deepEqual(affective, { value: 0.35, sourceCount: 1, trust: 0.7, selectedLayer: 'AFFECTIVE_PROXY', sourceKeys: ['affective_proxy'] });
  const missing = selectPersistedDomainReading('AFFECTIVE', [sources[0]]);
  assert.equal(missing, null);
});

function temporalHistory(values:number[]):TemporalSnapshotInput[] {
  return values.map((value,i)=>{
    const observed_at=new Date(Date.UTC(2026,11,13,i)).toISOString();
    return {id:`test-${i}`,observed_at,derivation_basis:'CANONICAL_RAW_OBSERVATIONS',vectors:['ECONOMY','TECH'].map(domain=>({
      domain:domain as 'ECONOMY'|'TECH',value,velocity:0.2,volatility:0.1,persistence:0.5,source_count:1,trust:0.8,degradation:0.1,observed_at,status:'ACTIVE',sources:[domain+'-source'],
    }))};
  });
}
test('temporal screening identifies repeated deviations and co-occurrence with provenance',()=>{
  const rows=temporalHistory([.30,.30,.31,.29,.30,.48,.64]);
  const screen=screenWorldSpectTemporalSignals(rows);
  assert.equal(screen.snapshotId,'test-6');
  assert.equal(screen.signals.length,2);
  assert.equal(screen.signals[0].state,'REPEATED_DEVIATION');
  assert.equal(screen.signals[0].delta,.34);
  assert.equal(screen.signals[0].baseline,.3);
  assert.deepEqual(screen.signals[0].snapshotIds,rows.map(row=>row.id));
  assert.equal(screen.configurations.length,1);
  assert.equal(screen.configurations[0].epistemicClass,'DERIVED');
});
test('stable and insufficient time series do not produce signal candidates',()=>{
  const rows=temporalHistory([.30,.30,.31,.29,.30,.31,.32]);
  assert.equal(screenWorldSpectTemporalSignals(rows).status,'NO_DEVIATION_DETECTED');
  assert.equal(screenWorldSpectTemporalSignals(rows.slice(1)).status,'INSUFFICIENT_COMPARABLE_HISTORY');
});
test('source-panel changes, degradation, and conflicting snapshot times break comparability',()=>{
  const rows=temporalHistory([.30,.30,.31,.29,.30,.48,.64]);
  rows[5].vectors[0].sources=['new-source'];
  rows[5].vectors[1].degradation=.9;
  assert.equal(screenWorldSpectTemporalSignals(rows).status,'INSUFFICIENT_COMPARABLE_HISTORY');
  const clean=temporalHistory([.30,.30,.31,.29,.30,.48,.64]);
  assert.equal(screenWorldSpectTemporalSignals([...clean,{...clean[3],id:'conflict'}]).status,'INSUFFICIENT_COMPARABLE_HISTORY');
  const ambiguous=screenWorldSpectTemporalSignals([...clean,{...clean[6],id:'conflict'}]);
  assert.equal(ambiguous.snapshotId,null);
  assert.equal(ambiguous.signals.length,0);
});

test('attention state identifies scale limits and is stable through minor value changes',()=>{
  const data=temporalHistory([.30,.30,.31,.29,.30,.48,.64]);
  const first=screenWorldSpectTemporalSignals(data);
  const notice=deriveWorldObserverAttention(first,data.at(-1)!.vectors);
  data.at(-1)!.vectors[0].value=.65;
  const moved=deriveWorldObserverAttention(screenWorldSpectTemporalSignals(data),data.at(-1)!.vectors);
  assert.equal(notice.signature,moved.signature);
  data.at(-1)!.vectors[0].value=1;
  const capped=deriveWorldObserverAttention(screenWorldSpectTemporalSignals(data),data.at(-1)!.vectors);
  assert.ok(capped.saturatedDomains.includes('ECONOMY'));
  assert.notEqual(notice.signature,capped.signature);
});
test('attention changes when source comparability fails instead of calling missing data unchanged',()=>{
  const stable=temporalHistory([.30,.30,.31,.29,.30,.31,.32]);
  const before=deriveWorldObserverAttention(screenWorldSpectTemporalSignals(stable),stable.at(-1)!.vectors);
  stable[5].vectors[0].sources=['replacement'];
  const after=deriveWorldObserverAttention(screenWorldSpectTemporalSignals(stable),stable.at(-1)!.vectors);
  assert.notEqual(before.signature,after.signature);
  assert.ok(after.insufficientDomains.includes('ECONOMY'));
});

// Source semantics regression: query result counts are not pressure measurements.
test('scheduled public adapter panel has one semantic definition per source and no unreviewed pressure admission', async () => {
  const { getWorldSpectPublicAdapters } = await import('./adapters/publicAdapters');
  const { WORLDSPECT_SOURCE_REGISTRY, qualifyPublicSourceObservation } = await import('./source-registry');
  const adapterIds = getWorldSpectPublicAdapters().map(adapter => adapter.sourceId).sort();
  assert.deepEqual(WORLDSPECT_SOURCE_REGISTRY.map(source => source.sourceId).sort(), adapterIds);
  assert.equal(new Set(adapterIds).size, adapterIds.length);
  for (const source of WORLDSPECT_SOURCE_REGISTRY) {
    const result = qualifyPublicSourceObservation(observation({sourceId:source.sourceId,domain:source.domain,layer:'AFFECTIVE_PROXY',signal:{affect:1},value:1,raw:{count:10}}));
    assert.equal(result.status, 'CONTEXT_ONLY');
    assert.equal(result.value, null);
    assert.equal(result.normalization.normalizedValue, null);
    assert.deepEqual(result.signal, {});
    assert.equal(result.raw && typeof result.raw === 'object' && 'count' in result.raw && result.raw.count, 10);
    assert.equal(aggregateDomain(source.domain, [result]).value, null);
  }
});

test('source qualification preserves actual failures instead of treating them as valid context', async () => {
  const { qualifyPublicSourceObservation } = await import('./source-registry');
  const result = qualifyPublicSourceObservation(observation({sourceId:'bio_clinicaltrials_public',domain:'BIO',status:'DEGRADED_BLOCKING',value:null,error:'http_429'}));
  assert.equal(result.status,'DEGRADED_BLOCKING');
  assert.equal(result.error,'http_429');
});

test('legacy scheduled panel scores cannot be promoted by rereading a stored value', async ()=>{
  const {isWorldPressureWithheld}=await import('./source-registry');
  assert.equal(isWorldPressureWithheld([{key:'bio_clinicaltrials_public',value:1} as {key:string}],{}),true);
  assert.equal(isWorldPressureWithheld([{key:'unrelated_manual_measurement'}],{pressure_admission:'WITHHELD_NO_ADMITTED_INPUT'}),true);
  assert.equal(isWorldPressureWithheld([{key:'unrelated_manual_measurement'}],{}),true);
  assert.equal(isWorldPressureWithheld([],{}),true);
});

test('public source context projects only corroborated native fields, not historical scores or private raw payloads', async ()=>{
  const {readPublicSourceContext,qualifyPublicSourceObservation}=await import('./source-registry');
  const candidate=qualifyPublicSourceObservation(observation({sourceId:'economy_worldbank_public',domain:'ECONOMY',
    raw:{raw_value:2.95,referenceYear:'2025',privateField:'must not be projected'}}));
  const result=readPublicSourceContext({observations:[candidate,observation({sourceId:'legacy_unqualified'})]});
  assert.equal(result.length,1);
  assert.equal(result[0].nativeValue,2.95);
  assert.equal(result[0].referencePeriod,'2025');
  assert.equal(result[0].pressureAdmission,'WITHHELD_PENDING_VALIDATION');
  assert.equal(JSON.stringify(result).includes('privateField'),false);
});

test('native-source topography represents the entire declared domain schema even without observations', async () => {
  const registry = await import('./source-registry');
  assert.equal(typeof registry.projectNativeSourceTopography,'function');
  const terrain = registry.projectNativeSourceTopography([]);
  assert.equal(terrain.domains.length,10);
  assert.equal(terrain.sourceCount,0);
  assert.equal(terrain.observedDomainCount,0);
  assert.equal(terrain.pressure, null);
  assert.equal(terrain.domains.find(d=>d.domain==='CLIMATE')?.status,'AWAITING_CONTEXT');
  assert(terrain.domains.every(d=>d.status===(d.registeredSourceCount?'AWAITING_CONTEXT':'NO_REGISTERED_SOURCE')));
  assert.ok(terrain.domains.every(d=>d.sourceCount===0&&d.sources.length===0));
});

test('native-source topography retains native units, rejects mismatched identities and counts a source once',async()=>{
  const registry=await import('./source-registry');
  const candidate=registry.qualifyPublicSourceObservation(observation({sourceId:'climate_nasa_gistemp_global_public',domain:'CLIMATE',raw:{raw_value:1.2,referencePeriod:'2026-11'}}));
  const context=registry.readPublicSourceContext({observations:[candidate]});
  assert.equal(context.length,1);
  const terrain=registry.projectNativeSourceTopography([...context,{...context[0],nativeValue:1.3,retrievedAt:'2026-12-14T00:00:00Z'}, {...context[0],domain:'BIO'}, {...context[0],sourceId:'unregistered'}, {...context[0],nativeUnit:'pressure'}, {...context[0],retrievedAt:'invalid-clock'}]);
  const climate=terrain.domains.find(d=>d.domain==='CLIMATE');
  assert.equal(terrain.sourceCount,1);
  assert.equal(climate?.sourceCount,1);
  assert.equal(climate?.status,'NATIVE_CONTEXT_AVAILABLE');
  assert.equal(climate?.sources[0].nativeUnit,'°C');
  assert.equal(climate?.sources[0].nativeValue,1.3);
  assert.equal(terrain.domains.find(d=>d.domain==='BIO')?.sourceCount,0);
  assert.equal(terrain.pressure,null);
});

test('native source coverage elevation depends on receipts and never raw magnitude or unavailable categories',async()=>{
  const registry=await import('./source-registry');
  const candidate=registry.qualifyPublicSourceObservation(observation({sourceId:'climate_nasa_gistemp_global_public',domain:'CLIMATE',raw:{raw_value:1.2}}));
  const context=registry.readPublicSourceContext({observations:[candidate]});
  const positions={CLIMATE:[.5,.5] as const};
  const empty=registry.projectNativeSourceTopography([]);
  assert.equal(registry.sampleNativeSourceCoverage(empty,positions,{x:.5,y:.5},1),0);
  const terrain=registry.projectNativeSourceTopography(context);
  const changed=registry.projectNativeSourceTopography(context.map(source=>({...source,nativeValue:2000})));
  assert.equal(registry.sampleNativeSourceCoverage(terrain,positions,{x:.5,y:.5},1),1);
  assert.equal(registry.sampleNativeSourceCoverage(changed,positions,{x:.5,y:.5},1),1);
  assert(registry.sampleNativeSourceCoverage(terrain,positions,{x:.9,y:.9},1)<1);
});

// Explicit synthetic parser QA: these values are not observations or receipts.
test('UNHCR aggregate parser selects latest complete annual stock; rejects duplicates, scope and unavailable data',async()=>{
  const {extractUnhcrRefugeeStock}=await import('./adapters/publicAdapters');
  const now=new Date('2026-12-26T01:00:00Z'),old={year:2024,coo:'-',coa:'-',refugees:100},latest={...old,year:2025,refugees:120};
  const payload={page:1,maxPages:1,items:[old,latest]};
  assert.equal(extractUnhcrRefugeeStock(payload,now).raw_value,120);
  assert.equal(extractUnhcrRefugeeStock({...payload,items:[old,{...latest,refugees:null}]},now).referenceYear,'2024');
  assert.deepEqual(extractUnhcrRefugeeStock({...payload,items:[old]},now).unavailableReferenceYears,[2025]);
  for(const invalid of [{...payload,maxPages:2},{...payload,items:[latest,latest]},{...payload,items:[{...latest,coa:'MEX'}]},{...payload,items:[{...latest,year:2022}]},{...payload,items:[{...latest,refugees:null}]}])
    assert.throws(()=>extractUnhcrRefugeeStock(invalid,now));
});

test('CISA KEV parser verifies unique records and catalog release, not attack count',async()=>{
  const {extractCisaKev}=await import('./adapters/publicAdapters');
  const now=new Date('2026-12-26T01:00:00Z'),row={cveID:'CVE-2026-0001',privateTestDetail:'do not retain'};
  const catalog={title:'CISA Catalog of Known Exploited Vulnerabilities',catalogVersion:'2026.12.23',dateReleased:'2026-12-23T00:00:00Z',count:1,vulnerabilities:[row]};
  const result=extractCisaKev(catalog,now);
  assert.equal(result.raw_value,1);
  assert.equal(result.sourceVersion,'2026.12.23');
  assert(!JSON.stringify(result).includes('privateTestDetail'));
  for(const invalid of [{...catalog,count:2},{...catalog,count:2,vulnerabilities:[row,row]},{...catalog,dateReleased:'2023-01-01T00:00:00Z'},{...catalog,dateReleased:'2027-01-01T00:00:00Z'}])
    assert.throws(()=>extractCisaKev(invalid,now));
});

test('WHO TB estimates preserve reference year and bounds without inferring observed case counts',async()=>{
  const {extractWhoTbIncidence}=await import('./adapters/publicAdapters');
  const {qualifyPublicSourceObservation,readPublicSourceContext,projectNativeSourceTopography}=await import('./source-registry');
  const now=new Date('2026-12-26T01:00:00Z');
  const good={IndicatorCode:'MDG_0000000020',SpatialDimType:'GLOBAL',SpatialDim:'GLOBAL',TimeDimType:'YEAR',TimeDim:2025,Dim1:null,Dim2:null,Dim3:null,
    NumericValue:123,Low:100,High:150,Date:'2026-11-11T12:00:00Z',TimeDimensionBegin:'2025-01-01T00:00:00Z',TimeDimensionEnd:'2025-12-31T00:00:00Z'};
  const result=extractWhoTbIncidence({value:[good]},now);
  assert.equal(result.referenceYear,'2025');assert.equal(result.raw_value,123);
  const q=qualifyPublicSourceObservation(observation({sourceId:'bio_who_tb_incidence_public',domain:'BIO',raw:result}));
  assert.equal(q.value,null);assert.equal(q.status,'CONTEXT_ONLY');
  const c=readPublicSourceContext({observations:[q]});
  assert.equal(c[0].nativeKind,'ESTIMATED_ANNUAL_RATE');assert.equal(c[0].sourcePublishedAt,null);assert.equal(c[0].sourceUpdatedAt,good.Date);
  assert.deepEqual(c[0].nativeUncertainty,{low:100,high:150,label:'Provider-reported uncertainty bounds'});
  const t=projectNativeSourceTopography(c);
  assert.equal(t.pressure,null);assert.equal(t.domains.find(d=>d.domain==='BIO')?.sources[0].nativeUncertainty?.low,100);
  for(const bad of [{...good,SpatialDim:'MEX'},{...good,IndicatorCode:'MDG_0000000026'},{...good,Low:125},{...good,NumericValue:null},{...good,High:null},{...good,TimeDim:2022}])
    assert.throws(()=>extractWhoTbIncidence({value:[bad]},now));
  assert.throws(()=>extractWhoTbIncidence({value:[good,good]},now));
});

test('SFT-0.3 S00 field keeps all ten visual epistemic classes and explicit non-measurement boundaries',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 const grammar=readFileSync('src/app/_ui/sfi/SftVisualMark.tsx','utf8');
 const caseReading=readFileSync('src/app/_ui/sfi/CaseRepresentationReading.tsx','utf8');
 assert(grammar.includes('77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f'));
 assert(field.includes("from './SftVisualMark'"));
 assert(caseReading.includes("from './SftVisualMark'"));
 const styles={OBSERVED:'#1b1713',DECLARED:'#4a6f8f',DERIVED:'#5f7f67',INFERRED:'#7c6b9b',HYPOTHESIZED:'#b8703a',SIMULATED:'#3a7d80',UNKNOWN:'#b09a74',NOT_OBSERVED:'#5d6b80',BLOCKED:'#a5483f',CONTRADICTED:'#a9526c'};
 for(const [status,color] of Object.entries(styles))assert(grammar.includes(`${status}:{color:'${color}'`),`Missing S00 class ${status}`);
 assert(field.includes('SFT quantity families and WorldSpect domains have separate classification schemes'));
 assert(field.includes('Gold contours map source coverage'));
 assert(field.includes('The central SFI node provides a stable institutional reference'));
 assert(field.includes('Load thickness is reserved for calibrated transfer or residual measurements.'));
});

test('case evidence references cannot inherit an observed-content classification without a trusted content class',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 assert(field.includes("status:'Declared reference · content class unknown'"));
 assert(field.includes(`data-epistemic={n.kind==='hypothesis'?'HYPOTHESIZED':'DECLARED'} data-content-epistemic={n.kind==='hypothesis'?'HYPOTHESIZED':n.kind==='evidence'?'UNKNOWN':undefined}`));
 assert(!field.includes("n.kind==='evidence'?'OBSERVED'"));
});

test('canonical representation lens routes remain gated and do not depict unavailable quantities',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 for(const route of ['/world-vector','/reality-chain','/timeline','/method-lab','/studio'])assert(field.includes(`href:'${route}'`));
 assert(field.includes('Field readings distinguish direct source observations, computed quantities and hypotheses.'));
 assert(field.includes('The WorldSpect field, source contours and structural positions stay invariant'));
});

test('field contours stay visible with Sources closed and do not invent relief or pressure',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 // The contour geometry depends only on the admitted field or qualified
 // native coverage, never the transient inspection panel. Its hue can vary.
 assert.match(field,/if\(maximum>0\)\{/,'nonzero data contours must not depend on inspection');
 assert.match(field,/inspectDerived\?hexRgb\(derived\.darkColor\):'184,144,47'/);
 assert(field.includes('DOMAINS · SOURCE COVERAGE'));
 assert(field.includes('Model pressure and transfer projections require compatible calibrated measurements.'));
 assert(field.includes('REFERENCE FIELD · AWAITING OBSERVATIONS'));
});

test('native source inspection exposes survey sample size and response provenance without rendering raw bodies',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 assert.match(field,/source\.nativeSampleSize&&<p>Survey sample:/);
 assert.match(field,/source\.responseSha256&&<p>Data SHA-256:/);
 assert.match(field,/source\.qualityResponseSha256&&<p>Quality SHA-256:/);
});

test('native source admission rejects malformed qualification, future clocks and null quantity without counting coverage',async()=>{const {isAdmittedWorldContext,readPublicSourceContext,projectNativeSourceTopography,qualifyPublicSourceObservation}=await import('./source-registry');const candidate=qualifyPublicSourceObservation(observation({sourceId:'economy_worldbank_public',domain:'ECONOMY',raw:{raw_value:2.95,referenceYear:'2025'}}));assert.equal(isAdmittedWorldContext(candidate),true);for(const altered of [{...candidate,normalization:null},{...candidate,domain:'BIO'},{...candidate,observedAt:'2999-01-01T00:00:00Z'},{...candidate,raw:{measurementQualification:true}},{...candidate,trust:.1},{...candidate,normalization:{...candidate.normalization,nativeValue:null}}]){assert.equal(isAdmittedWorldContext(altered),false);assert.equal(readPublicSourceContext({observations:[altered]}).length,0);}const context=readPublicSourceContext({observations:[candidate]});assert.equal(projectNativeSourceTopography([{...context[0],nativeValue:null}]).sourceCount,0);});
