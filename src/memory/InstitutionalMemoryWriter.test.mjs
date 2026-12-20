/**
 * Offline regression of institutional admission through the actual writer and
 * its ROOT, Prediction and ScoreFriction callers. Node >= 22.15; no network:
 * node --test src/memory/InstitutionalMemoryWriter.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = new URL('../', import.meta.url);
const state = { writes: [], memoryReceipt: true, originalReceipt: true, agentReceipt: true, unassessedEvidence: false };
const reset = (options = {}) => Object.assign(state, {
  writes: [], memoryReceipt: true, originalReceipt: true, agentReceipt: true, unassessedEvidence: false, ...options,
});
function client() {
  return {
    from(table) {
      let row;
      let action;
      const query = {
        insert(value) { row = value; action = 'insert'; state.writes.push({ table, action, value }); return query; },
        update(value) { row = value; action = 'update'; state.writes.push({ table, action, value }); return query; },
        eq(key, value) { query.key = value; return query; },
        select() { return query; },
        single() { return query; },
        maybeSingle() { return query; },
        then(resolve, reject) {
          let data = row;
          if (table === 'sfi_amv_memory') data = state.memoryReceipt ? { id: 'memory-id', created_at: '2026-12-20T00:00:00Z' } : null;
          else if (table === 'root_agents') data = state.agentReceipt ? { agent_key: query.key } : null;
          else if (table === 'sfi_evidence_ledger') data = state.originalReceipt ? { id: 'evidence-id' } : null;
          else if (table === 'root_observation_events' || table === 'sfi_prediction_entries') data = state.originalReceipt ? row : null;
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}
globalThis.__sfiO04Test = { state, client };
const mockSources = {
  'server-only': '',
  '@/integrations/supabase/server': 'export const createServiceSupabaseClient = globalThis.__sfiO04Test.client;',
  '@/agents/runtime/convergedRegistry': 'export const SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY = [];',
  '@/agents/runtime/observedRuntime': 'export const readObservedSfiCognitiveRuntime = async () => ({agents:[]});',
  '@/methods/mihm/institutionalPhiState': "export const readInstitutionalPhiState = async () => ({status:'UNRESOLVED',warnings:[]});",
  '@/core/repositories': 'export class InMemoryEventRepository { async save() {} }',
  '@/core/runtime': 'export class CanonicalEventBuilder { build() { return {}; } } export class CanonicalEventValidator { validate() { return true; } } export class InMemoryEventBus { publish() {} }',
  './agents': 'export const runEvidenceStateAgent = () => ({}); export const runReturnWindowAgent = () => ({});',
  'next/server': 'export const NextResponse = { json: (body, options) => ({body,status:options?.status??200}) };',
  '@/root/server': 'export const requireRootActor = async () => ({ok:true,ctx:{user:{id:"authorized-actor"}}});',
  '@/memory/evidence/evidence': 'export const createEvidenceEnvelope = input => { const t = globalThis.__sfiO04Test; const envelope = t.createEvidenceEnvelope(input); return t.state.unassessedEvidence ? {...envelope, trustScore: undefined} : envelope; };',
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(mockSources, specifier)) return {url:'data:text/javascript,'+encodeURIComponent(mockSources[specifier]), shortCircuit:true};
    if (specifier.startsWith('@/') || specifier.startsWith('.')) {
      const u = specifier.startsWith('@/') ? new URL(specifier.slice(2), src) : new URL(specifier, context.parentURL);
      for (const candidate of [u.href, u.href+'.ts', u.href+'/index.ts']) {
        if (candidate.endsWith('.ts') && existsSync(fileURLToPath(candidate))) return nextResolve(candidate, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
const { writeInstitutionalMemory } = await import('./InstitutionalMemoryWriter.ts');
const { recordObservationEvent } = await import('../root/telemetry/agentRegistry.ts');
const { createPredictionEntry, normalizeCreatePredictionInput } = await import('../methods/predictions/service.ts');
const { createEvidenceEnvelope } = await import('./evidence/evidence.ts');
globalThis.__sfiO04Test.createEvidenceEnvelope = createEvidenceEnvelope;
const { POST: ingest } = await import('../app/api/scorefriction/evidence/ingest/route.ts');
const writes = table => state.writes.filter(x => x.table === table);
const prediction = {
  case_id: 'case-1', hypothesis_id: 'hypothesis-1', fenotipo_estimado: 'candidate',
  ep_estado_inicial: 'initial', ssp_esperada: 'expected', perturbacion_tipo: 'test',
  perturbacion_aplicada: 'declared', prediccion_explicita: 'forecast', probabilidad_estimativa: .75,
};
const postEvidence = () => ingest(new Request('https://example.test', {method:'POST', body: JSON.stringify({caseId:'test-case', raw:'bounded synthetic input'})}));

test('writer rejects missing, non-finite and out-of-domain confidence without any insert', async () => {
  for (const confidence of [undefined, null, NaN, Infinity, -0.1, 1.1]) {
    reset();
    assert.equal((await writeInstitutionalMemory({confidence})).error, 'memory_confidence_unassessed');
    assert.equal(state.writes.length, 0);
  }
});
test('writer accepts zero and preserves an unknown session; missing receipt is not success', async () => {
  reset();
  assert.equal((await writeInstitutionalMemory({confidence:0})).ok, true);
  assert.equal(writes('sfi_amv_memory')[0].value.source_trust, 0);
  assert.equal(writes('sfi_amv_memory')[0].value.session_id, null);
  reset({memoryReceipt:false});
  assert.equal((await writeInstitutionalMemory({confidence:.5})).ok, false);
});
test('ROOT assessed observation reaches memory and registry with the same confidence', async () => {
  reset();
  const r = await recordObservationEvent({agentKey:'agent',signal:'test',confidence:.6});
  assert.equal(r.ok,true); assert.equal(r.observation_persisted,true); assert.equal(r.agent_updated,true); assert.equal(r.memory_persisted,true);
  assert.equal(writes('sfi_amv_memory')[0].value.source_trust,.6);
  assert.equal(writes('root_agents')[0].value.last_confidence,.6);
});
test('ROOT unassessed observation remains recorded and updates registry without false admission', async () => {
  reset();
  const r=await recordObservationEvent({agentKey:'agent',signal:'test'});
  assert.equal(r.ok,false); assert.equal(r.observation_persisted,true); assert.equal(r.agent_updated,true); assert.equal(r.memory_persisted,false);
  assert.equal(writes('sfi_amv_memory').length,0);
  assert.equal(writes('root_agents')[0].value.last_confidence,null);
});
test('ROOT missing memory receipt does not prevent updating the observation state', async () => {
  reset({memoryReceipt:false});
  const r=await recordObservationEvent({agentKey:'agent',signal:'test',confidence:.5});
  assert.equal(r.ok,false); assert.equal(r.agent_updated,true); assert.equal(r.memory_persisted,false);
  assert.equal(writes('root_telemetry_incidents').length,1);
});
test('ROOT missing original or registry receipt is not reported as success', async () => {
  reset({originalReceipt:false});
  assert.equal((await recordObservationEvent({agentKey:'agent',signal:'test',confidence:.5})).observation_persisted,false);
  assert.equal(writes('sfi_amv_memory').length,0);
  reset({agentReceipt:false});
  const r=await recordObservationEvent({agentKey:'agent',signal:'test',confidence:.5});
  assert.equal(r.ok,false); assert.equal(r.observation_persisted,true); assert.equal(r.agent_updated,false);
});
test('prediction probability is not substituted for confidence of memory admission', async () => {
  reset();
  const r=await createPredictionEntry(prediction);
  assert.equal(r.ok,true); assert.equal(r.memory_persisted,false); assert.equal(r.memory_error,'memory_confidence_unassessed');
  assert.equal(writes('sfi_prediction_entries').length,1); assert.equal(writes('sfi_amv_memory').length,0);
});
test('prediction with a distinct declared assessment admits only a reference', async () => {
  reset();
  const r=await createPredictionEntry({...prediction,memory_confidence:.4});
  assert.equal(r.ok,true); assert.equal(r.memory_persisted,true);
  const m=writes('sfi_amv_memory')[0].value;
  assert.equal(m.source_trust,.4); assert.equal(m.session_id,'case-1');
  assert.equal(m.memory_delta.storagePolicy,'REFERENCE_ONLY');
  assert.equal(m.inference.provenance.confidenceBasis,'DECLARED_MEMORY_ASSESSMENT');
  assert.equal(normalizeCreatePredictionInput({...prediction,memory_confidence:2}).ok,false);
});
test('prediction missing admission receipt returns original identity and explicit warning', async () => {
  reset({memoryReceipt:false});
  const r=await createPredictionEntry({...prediction,memory_confidence:.4});
  assert.equal(r.ok,true); assert.equal(r.memory_persisted,false); assert.ok(r.data.id); assert.ok(r.warnings.length);
});
test('ScoreFriction passes its evaluated score unchanged', async () => {
  reset();
  const {body}=await postEvidence();
  assert.equal(body.ok,true); assert.equal(body.evidence_persisted,true); assert.equal(body.memory_persisted,true);
  assert.equal(writes('sfi_amv_memory')[0].value.source_trust,body.evidence.trustScore);
});
test('ScoreFriction without an assessment or receipt is explicitly degraded', async () => {
  for (const config of [{unassessedEvidence:true},{memoryReceipt:false}]) {
    reset(config);
    const {body}=await postEvidence();
    assert.equal(body.evidence_persisted,true); assert.equal(body.memory_persisted,false); assert.equal(body.status,'DEGRADED_BLOCKING');
  }
  reset({originalReceipt:false});
  const {body}=await postEvidence();
  assert.equal(body.ok,false); assert.equal(writes('sfi_amv_memory').length,0);
});
test.after(() => { hooks.deregister(); delete globalThis.__sfiO04Test; });
