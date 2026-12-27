import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashSnapshot, verifyPrimaryWorldSpectSnapshot, type WorldSpectSnapshotInput } from './snapshotStore';
import { projectFieldWorldContext } from '@/methods/field/operationalCycle';
import { projectObservatorySnapshotExperience } from '@/core/cognitive-twin/institutionalIntegration';
import { projectCanonicalCognitiveTwinMemoryRow } from '@/core/cognitive-twin/canonicalMemoryView';
import { staticCodePolicySource } from '@/memory/policy/staticCodePolicySource';
import type { EpistemicEventRow } from '@/memory/epistemicEventWriter';

const observedAt = '2026-12-26T21:28:34.157Z';
const createdAt = '2026-12-26T21:28:34.601924+00:00';
const cutoff = '2026-12-26T21:28:35Z';

function historicPressureRow() {
  const i = {sourceState:'degraded', evidenceLevel:'direct', confidence:0.99,wsi:0.94,nti:0.86,
    ts:observedAt,sources:[],degraded_sources:[],sourceHealth:[],rawPayload:{ts:observedAt,observations:[]},
    adapterStatus:'degraded',adapterError:null,ingestMode:'diagnostic',fieldStateSignal:null} as WorldSpectSnapshotInput;
  return {id:'historic-source',observed_at:observedAt,created_at:createdAt,source_state:i.sourceState,
    evidence_level:i.evidenceLevel,confidence:i.confidence,wsi:i.wsi,nti:i.nti,sources:i.sources,
    degraded_sources:i.degraded_sources,source_health:i.sourceHealth,raw_payload:i.rawPayload,
    adapter_status:i.adapterStatus,adapter_error:i.adapterError,ingest_mode:i.ingestMode,snapshot_hash:hashSnapshot(i)};
}

test('FIELD retains exact native identity and linked archival vector, never old pressure or confidence',()=>{
  const row=historicPressureRow();
  const before=JSON.stringify(row);
  const primary=verifyPrimaryWorldSpectSnapshot(row,cutoff);
  assert.equal(primary.status,'RECORDED_NATIVE_CONTEXT_ONLY');
  const vector={id:'linked-vector',source_snapshot_id:row.id,observed_at:observedAt,created_at:createdAt,confidence:1,domain_values:[{pressure:1}],dominant_signal:'HIGH'};
  const projected=projectFieldWorldContext(primary,vector);
  assert.equal(projected.worldspect?.id,row.id);
  assert.equal(projected.worldspect?.snapshot_hash,row.snapshot_hash);
  assert.equal(projected.worldspect?.regime,'WITHHELD_PENDING_VALIDATION');
  assert.equal(projected.worldspect?.wsi,null);
  assert.equal(projected.worldspect?.nti,null);
  assert.equal(projected.confidence,null);
  assert.equal(projected.worldVector?.id,vector.id);
  assert.equal(projected.worldVector?.confidence,null);
  assert.equal(projected.worldVector?.domain_values,undefined);
  assert.equal(projected.worldVector?.dominant_signal,undefined);
  assert.equal(JSON.stringify(row),before);
});

test('FIELD fails closed with absent/hash-invalid primary or unlinked/post-cutoff vector',()=>{
  const row=historicPressureRow();
  const primary=verifyPrimaryWorldSpectSnapshot(row,cutoff);
  const vector={id:'vector',source_snapshot_id:'wrong',observed_at:observedAt,created_at:createdAt};
  assert.equal(projectFieldWorldContext(primary,vector).worldVector,null);
  assert.equal(projectFieldWorldContext(primary,{...vector,source_snapshot_id:row.id,created_at:'2026-12-26T21:28:35.000001Z'}).worldVector,null);
  assert.equal(projectFieldWorldContext(primary,{...vector,source_snapshot_id:row.id,observed_at:'2026-12-26T21:28:34.156999Z'}).worldVector,null);
  assert.equal(projectFieldWorldContext(primary,{...vector,source_snapshot_id:row.id,created_at:'2026-12-26T21:28:34.601923Z'}).worldVector,null);
  const corrupt=verifyPrimaryWorldSpectSnapshot({...row,wsi:0.5},cutoff);
  assert.equal(corrupt.status,'INTEGRITY_UNVERIFIED');
  for(const p of [corrupt,verifyPrimaryWorldSpectSnapshot(null,cutoff)]){
    const projected=projectFieldWorldContext(p,vector);
    assert.equal(projected.worldspect,null);
    assert.equal(projected.worldVector,null);
    assert.equal(projected.observedAt,null);
    assert.equal(projected.confidence,null);
    assert.equal(projected.pressureAdmission,'WITHHELD_PENDING_VALIDATION');
  }
});

test('Twin preserves watermark identity but no operative numeric pressure; corrupted rows are not native evidence',()=>{
  const row=historicPressureRow();
  const before=JSON.stringify(row);
  const good=projectObservatorySnapshotExperience(row,cutoff);
  assert.equal(good.snapshotId,row.id);
  assert.equal(good.snapshotHash,row.snapshot_hash);
  assert.equal(good.contextStatus,'RECORDED_NATIVE_CONTEXT_ONLY');
  assert.equal(good.epistemicClass,'MISSING_PRESSURE_ADMISSION');
  assert.equal(good.wsi,null);assert.equal(good.nti,null);assert.equal(good.confidence,null);
  const corrupt=projectObservatorySnapshotExperience({...row,wsi:0.7},cutoff);
  assert.equal(corrupt.snapshotId,row.id);
  assert.equal(corrupt.snapshotHash,null);
  assert.equal(corrupt.contextStatus,'INTEGRITY_UNVERIFIED');
  assert.deepEqual(corrupt.nativeContext,[]);
  assert.equal(corrupt.wsi,null);
  assert.equal(JSON.stringify(row),before);
});

test('static memory policy denies current and legacy unqualified WorldSpect experience even with numeric confidence or sentinel',async()=>{
  const event={event_name:'cognitive_twin.experience.recorded',payload:{memoryType:'STATE'},source:{sourceType:'worldspect_snapshots'},confidence:0.99} as unknown as EpistemicEventRow;
  for(const e of [event,{...event,confidence:0,payload:{...event.payload,sourceKind:'worldspect_snapshots',confidenceState:'UNASSESSED'}},
    {...event,source:{sourceType:'other'},payload:{...event.payload,sourceKind:'worldspect_snapshots'}}]){
    const policy=await staticCodePolicySource.resolve(e);
    assert.equal(policy.shouldWrite,false);
    assert.equal(policy.reason,'worldspect_native_context_ledger_only_pressure_not_admitted');
  }
  const control=await staticCodePolicySource.resolve({...event,source:{sourceType:'field_outcomes'},payload:{memoryType:'STATE',sourceKind:'field_outcomes'}});
  assert.equal(control.shouldWrite,true);
});


test('legacy promoted WorldSpect row cannot appear in either canonical or candidate-inclusive shared memory projection',()=>{
  for(const status of ['CANONICAL','VERIFIED','CANDIDATE']){
    const row = {id:'legacy-id',created_at:createdAt,memory_delta:{raw:{memoryKey:'SFI:OBSERVATORY:WORLDSPECT:historic-source',memoryType:'STATE',sourceKind:'worldspect_snapshots',sourceRef:'historic-source',content:{memoryStatus:status,wsi:0.94,nti:0.86,confidence:0.99}}}};
    const before=JSON.stringify(row);
    for(const includeCandidates of [false,true]){
      assert.deepEqual(projectCanonicalCognitiveTwinMemoryRow(row,{includeCandidates}),{memory:null,excluded:true});
      // Legacy producer missing sourceKind still has the established WorldSpect key namespace.
      const incomplete={...row,memory_delta:{raw:{...row.memory_delta.raw,sourceKind:undefined}}};
      assert.equal(projectCanonicalCognitiveTwinMemoryRow(incomplete,{includeCandidates}).excluded,true);
    }
    assert.equal(JSON.stringify(row),before);
  }
  const control={id:'other',created_at:createdAt,memory_delta:{raw:{memoryKey:'SFI:FIELD:RETURN:other',memoryType:'STATE',sourceKind:'field_outcomes',content:{memoryStatus:'CANONICAL'}}}};
  assert.equal(projectCanonicalCognitiveTwinMemoryRow(control).memory?.id,'other');
  assert.equal(projectCanonicalCognitiveTwinMemoryRow(control).excluded,false);
});
