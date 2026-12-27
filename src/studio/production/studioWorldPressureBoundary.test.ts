import assert from 'node:assert/strict';
import test from 'node:test';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { WorldSpectSnapshotInput } from '@/world/spect/snapshotStore';
import { legacyWorldSpectNormalization } from '@/world/spect/source-adapter-contract';
import { WORLDSPECT_SOURCE_REGISTRY, qualifyPublicSourceObservation } from '@/world/spect/source-registry';


const def = WORLDSPECT_SOURCE_REGISTRY.find(x => x.domain === 'AFFECTIVE')!;
async function fixture(score: number | null, i = 0) {
  const {hashSnapshot}=await import('@/world/spect/snapshotStore');
  // Controlled offline fixture: historical ACTIVE score is deliberately inadmissible.
  const ts = new Date(Date.UTC(2026, 11, 25, 0, i)).toISOString();
  const sources = [{key:def.sourceId, domain:def.domain, layer:'AFFECTIVE_PROXY', status:'ACTIVE', value:score, trust:.8, degradation:0}];
  const observation=qualifyPublicSourceObservation({sourceId:def.sourceId,domain:def.domain,layer:def.layer,meaning:{indicator:def.metric,description:def.scope,high_means:'native only',low_means:'native only'},normalization:legacyWorldSpectNormalization(.5),observedAt:ts,accessKind:'public-api',status:'ACTIVE',value:.5,velocity:0,volatility:0,persistence:0,rawCount:1,sourceCount:1,trust:.8,degradation:0,signal:{},raw:{raw_value:3.1,referencePeriod:'2026-Q2',sourcePublishedAt:'2026-11-17',sourceVersion:'2026-Q2@2026-11-17',responseSha256:'a'.repeat(64),qualityResponseSha256:'b'.repeat(64),nativeUncertainty:{low:3.0,high:3.2},nativeSampleSize:23000}});
  const input = {
    sourceState:'observed',evidenceLevel:'direct',confidence:.8,wsi:.7,nti:.8,ts,sources,degraded_sources:[],sourceHealth:[],
    rawPayload:{ts,pressure_admission:'WITHHELD_NO_ADMITTED_INPUT',observations:[observation]},
    fieldStateSignal:null,adapterStatus:'observed',adapterError:null,ingestMode:'daily_cron',
  } as unknown as WorldSpectSnapshotInput;
  return {id:'fixture-snapshot-'+i, observed_at:ts, created_at:ts, source_state:input.sourceState,evidence_level:input.evidenceLevel,confidence:input.confidence,wsi:input.wsi,nti:input.nti,sources:input.sources,degraded_sources:input.degraded_sources,source_health:input.sourceHealth,raw_payload:input.rawPayload,adapter_status:input.adapterStatus,adapter_error:input.adapterError,ingest_mode:input.ingestMode,snapshot_hash:hashSnapshot(input)};
}
type Row=Awaited<ReturnType<typeof fixture>>;
const ref=(row: Row)=>`worldspect_snapshot:${row.id}:${row.snapshot_hash}`;

async function offlineSnapshotTransport(t: import('node:test').TestContext, tampered=false, studio=false) {
  const runtime=globalThis as unknown as {AsyncLocalStorage?:unknown};
  const previousStorage=runtime.AsyncLocalStorage; runtime.AsyncLocalStorage=AsyncLocalStorage;
  t.after(()=>{runtime.AsyncLocalStorage=previousStorage;});
  const rows=await Promise.all([fixture(null,0),fixture(.4,1),fixture(.8,2)]);
  if(tampered) rows[2].wsi=.99;
  const cacheGlobal=globalThis as unknown as {__incrementalCache?:unknown};
  const previousCache=cacheGlobal.__incrementalCache;
  cacheGlobal.__incrementalCache={generateSimpleCacheKey:async(key:string)=>key,get:async()=>null,set:async()=>{}};
  t.after(()=>{cacheGlobal.__incrementalCache=previousCache;});
  const prevUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,prevKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL='https://fixture.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY='offline-test-key';
  t.after(()=>{if(prevUrl===undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL=prevUrl;if(prevKey===undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY=prevKey;});
  t.mock.method(globalThis,'fetch',async(input:RequestInfo|URL)=>{
    const url=new URL(input instanceof Request?input.url:String(input));
    assert.equal(url.hostname,'fixture.supabase.co');
    const result=url.pathname.endsWith('/worldspect_snapshots')
      ? url.searchParams.get('limit')==='1'||url.searchParams.has('id')?[rows[2]]:[...rows].reverse()
      : studio && url.pathname.endsWith('/studio_sessions')?[{id:'session-fixture',title:'Fixture',status:'active',owner_id:'owner-fixture',created_at:rows[2].observed_at,updated_at:rows[2].observed_at}]
      : studio && url.pathname.endsWith('/studio_objects')?[{id:'object-fixture',session_id:'session-fixture',owner_id:'owner-fixture',title:'Object fixture',object_type:'text',status:'stored',metadata:{},created_at:rows[2].observed_at,updated_at:rows[2].observed_at}]
      : [];
    return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}});
  });
  return rows;
}

test('Studio rejects stored pressure even when hash string and numeric receipt match',async(t)=>{
  const rows=await offlineSnapshotTransport(t);
  const {verifyCanonicalAudioMetric}=await import('../audio/canonicalMetricVerifier');
  const receiptRef=ref(rows[2]);
  const evidence={owner:'WORLDSPECT' as const,epistemicClass:'DERIVED' as const,methodRef:'WORLDSPECT:wsi',receiptRef,sourceRef:receiptRef,evidenceRefs:[receiptRef]};
  assert.equal(await verifyCanonicalAudioMetric({metric:'wsv',value:.7,requiredMethodRef:'WORLDSPECT:wsi',evidence}),false,'historical score must remain unadmitted');
});

test('Studio native context cannot become a pressure trend or measured zero',async(t)=>{
  const rows=await offlineSnapshotTransport(t);
  const {buildStudioCulturalLens}=await import('./studioCulturalLens');
  const lens=await buildStudioCulturalLens();
  assert.equal(lens.dataClass,'gated');
  assert.deepEqual(lens.domainValues,[]);
  assert.deepEqual(lens.trends,[]);
  assert.equal(lens.dominantSignal,null);
  assert.equal(lens.observedAt,rows[2].observed_at);
  // Native context must retain its native unit and not become a normalized zero/trend.
  assert.equal(lens.nativeContext?.[0]?.nativeValue,3.1);
  assert.equal(lens.nativeContext?.[0]?.nativeUnit,def.unit);
  assert.equal(lens.nativeContextReceipt?.snapshotHash,rows[2].snapshot_hash);
  assert.equal(lens.nativeContextReceipt?.providerBytesIndependentlyVerified,false);
});


test('Studio does not expose tampered primary context as native evidence',async(t)=>{
  await offlineSnapshotTransport(t,true);
  const {buildStudioCulturalLens}=await import('./studioCulturalLens');
  const lens=await buildStudioCulturalLens();
  assert.equal(lens.dataClass,'gated');
  assert.equal(lens.status,'failed');
  assert.equal(lens.observedAt,null);
  assert.deepEqual(lens.nativeContext,[]);
  assert.deepEqual(lens.domainValues,[]);
  assert.deepEqual(lens.trends,[]);
  assert.ok(lens.warnings.includes('SNAPSHOT_HASH_MISMATCH'));
});


test('gated lens is missing in production metrics and never creates an object graph edge',async(t)=>{
  await offlineSnapshotTransport(t,false,true);
  const {readStudioProductionState}=await import('./studioProductionAdapter');
  const state=await readStudioProductionState({ownerId:'owner-fixture',objectId:'object-fixture'});
  assert.equal(state.activeObject.id,'object-fixture');
  assert.equal(state.culturalLens?.dataClass,'gated');
  const metric=state.metricValues.find(x=>x.key==='cultural_resonance');
  assert.equal(metric?.status,'MISSING');
  assert.equal(metric?.value,null);
  assert.ok(!state.objectFeatures.graph.nodes.some(x=>x.id==='cultural-lens'));
  assert.ok(!state.objectFeatures.graph.edges.some(x=>x.to==='cultural-lens'));
  const {studioHasAttractor}=await import('./hypothesisEngine');
  assert.equal(studioHasAttractor(state),false);
  const lens=state.culturalLens!;
  assert.equal(studioHasAttractor({metricValues:[],culturalLens:{...lens,confidence:.9,domainValues:[{domain:'AFFECTIVE',value:0,sourceCount:1,confidence:.9}]}}),false,'gated state cannot activate a simulator even with malformed stale values');
  assert.equal(studioHasAttractor({metricValues:[],culturalLens:{...lens,dataClass:'real',status:'observed',confidence:.9,domainValues:[{domain:'AFFECTIVE',value:0,sourceCount:1,confidence:.9}]}}),true,'a genuine measured zero is not missing');
  assert.equal(studioHasAttractor({metricValues:[],culturalLens:{...lens,dataClass:'real',status:'observed',confidence:.9,domainValues:[]}}),false);
  const {readFileSync}=await import('node:fs');
  const runtimeSource=readFileSync('src/studio/cognitive/studioCognitiveRuntime.ts','utf8');
  assert.equal((runtimeSource.match(/const hasAttractor = studioHasAttractor\(studio\);/g)??[]).length,2,'both cognitive selection and method context must use the same pure gate');

});

test('object synthesis and field projection withhold confidence instead of measuring zero',async(t)=>{
  await offlineSnapshotTransport(t,false,true);
  const {synthesizeStudioObject}=await import('./objectContextSynthesis');
  const {projectStudioObjectField}=await import('./objectFieldProjection');
  const synthesis=await synthesizeStudioObject('object-fixture',{persist:false});
  assert.equal(synthesis.worldContext.relation,'INDETERMINATE');
  assert.equal(synthesis.worldContext.confidence,null);
  const projection=await projectStudioObjectField('object-fixture',{persist:false});
  assert.equal(projection.world.regime,'INDETERMINATE');
  assert.equal(projection.world.confidence,null);
  assert.deepEqual(projection.world.inferredAttractors,[]);
  assert.equal(projection.opportunityWindow.status,'INDETERMINATE');
  const {studioProjectionFeatures}=await import('@/methods/predictive-engine/adapters/studio');
  const features=studioProjectionFeatures(projection);
  for(const key of ['world_confidence','cultural_pressure','memetic_pressure','affective_pressure','counter_signal']) assert.equal(features.find(x=>x.key===key)?.value,null,key);
  const {buildAmvPredictionGate}=await import('@/memory/amv/epistemicGate');
  const gate=buildAmvPredictionGate({objectType:'text',metadata:{},mihmStatus:'VALID',mihmCoreCoverage:1,fieldCoverage:1,worldConfidence:projection.world.confidence,evidenceIds:['fixture'],missingDimensions:[],externalEvidenceCount:1,externalEvidenceCoverage:1});
  assert.equal(gate.phase2.worldConfidence,null);
  assert.notEqual(gate.state,'READY_PROVISIONAL');
});
