/**
 * Offline regression of institutional admission through the actual writer and
 * its ROOT, Prediction and ScoreFriction callers. Node >= 22.15; no network:
 * node --experimental-transform-types --test src/memory/InstitutionalMemoryWriter.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fileURLToPath } from 'node:url';

const src = new URL('../', import.meta.url);
const state = { writes: [], memoryReceipt: true, originalReceipt: true, agentReceipt: true, unassessedEvidence: false };
const reset = (options = {}) => Object.assign(state, {
  writes: [], memoryReceipt: true, originalReceipt: true, agentReceipt: true, unassessedEvidence: false, database: null, ...options,
});
function client() {
  return {
    async rpc(name, args) {
      assert.equal(name, 'sfi_append_epistemic_event_v2');
      state.writes.push({table:'epistemic_events', action:'insert', value:args});
      if (state.database) {
        try {
          const types = ['text','text','text','text','text','jsonb','text','uuid','numeric','jsonb','text','text[]','text','timestamptz','jsonb','text','boolean'];
          const values = Object.values(args).map((value,i) => types[i] === 'jsonb' ? JSON.stringify(value) : value);
          const {rows} = await state.database.query('select sfi_append_epistemic_event_v2('+types.map((t,i)=>'$'+(i+1)+'::'+t).join(',')+') as receipt', values);
          return {data:rows[0].receipt,error:null};
        } catch(error) { return {data:null,error:{message:error.message}}; }
      }
      const data = state.originalReceipt ? {id:'epistemic-id', event_id:args.p_event_id, event_name:args.p_event_name,
        logbook_id:args.p_logbook_id, epistemic_class:args.p_epistemic_class, confidence:args.p_confidence,
        payload:args.p_payload, hash_self:'hash-receipt', created_at:args.p_occurred_at, occurred_at:args.p_occurred_at} : null;
      return {data,error:null};
    },
    from(table) {
      let row;
      let action;
      const query = {
        insert(value) { row = value; action = 'insert'; state.writes.push({ table, action, value }); return query; },
        update(value) { row = value; action = 'update'; state.writes.push({ table, action, value }); return query; },
        eq(key, value) { query.field = key; query.key = value; return query; },
        select() { return query; },
        gte(key,value) { query.field=key; query.key=value; query.operator='>='; return query; },
        order(key) { query.orderBy=key; return query; },
        limit(n) { query.maxRows=n; return query; },
        single() { query.one=true; return query; },
        maybeSingle() { query.one=true; return query; },
        then(resolve, reject) {
          if (state.database) {
            const quote = key => '"'+key.replaceAll('"','""')+'"';
            const fields = row ? Object.keys(row) : [];
            const values = row ? Object.values(row).map(value => value !== null && typeof value === 'object' ? JSON.stringify(value) : value) : [];
            const params = fields.map((_,i)=>'$'+(i+1));
            let sql;
            if (action === 'insert') sql = 'insert into '+quote(table)+' ('+fields.map(quote).join(',')+') values ('+params.join(',')+') returning *';
            else if (action === 'update') {
              sql = 'update '+quote(table)+' set '+fields.map((f,i)=>quote(f)+'='+params[i]).join(',')+' where '+quote(query.field)+'=$'+(values.length+1)+' returning *';
              values.push(query.key);
            } else {
              sql = 'select * from '+quote(table)+' where '+quote(query.field)+(query.operator??'=')+'$1'+(query.orderBy?' order by '+quote(query.orderBy)+' desc':'')+(query.maxRows?' limit '+Number(query.maxRows):'');
              values.push(query.key);
            }
            return state.database.query(sql,values).then(r=>({data:query.one?r.rows[0]??null:r.rows,error:null}),error=>({data:null,error:{message:error.message}})).then(resolve,reject);
          }
          let data = row;
          if (table === 'sfi_amv_memory') data = state.memoryReceipt ? { id: 'memory-id', created_at: '2026-12-20T00:00:00Z' } : null;
          else if (table === 'root_agents') data = state.agentReceipt ? { agent_key: query.key } : null;
          else if (table === 'sfi_evidence_ledger') data = state.originalReceipt ? { id: 'evidence-id' } : null;
          else if (table === 'sfi_prediction_entries') data = state.originalReceipt ? row : null;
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
const { recordObservationEvent, getTelemetryIntegrity } = await import('../root/telemetry/agentRegistry.ts');
const { EntityGraphBuilder } = await import('../core/entity-graph/EntityGraphBuilder.ts');
const { resolverForEntityType } = await import('../core/entity-graph/EntitySourceCapabilityRegistry.ts');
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
  assert.equal(writes('epistemic_events')[0].value.p_confidence,.6);
  assert.equal(writes('sfi_amv_memory')[0].value.inference.provenance.originTable,'epistemic_events');
});
test('ROOT unassessed observation remains recorded and updates registry without false admission', async () => {
  reset();
  const r=await recordObservationEvent({agentKey:'agent',signal:'test'});
  assert.equal(r.ok,false); assert.equal(r.observation_persisted,true); assert.equal(r.agent_updated,true); assert.equal(r.memory_persisted,false);
  assert.equal(writes('sfi_amv_memory').length,0);
  assert.equal(writes('root_agents')[0].value.last_confidence,null);
  assert.equal(writes('epistemic_events')[0].value.p_confidence,0);
  assert.equal(writes('epistemic_events')[0].value.p_payload.confidence,null);
  assert.match(writes('epistemic_events')[0].value.p_uncertainty,/unassessed/);
  assert.equal(writes('root_telemetry_incidents')[0].value.kind,'write_error');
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
test('isolated PostgreSQL: actual atomic ROOT append, prediction/ledger rows and AMV references survive', async () => {
  const db = new PGlite({extensions:{pgcrypto}});
  const migration = filename => readFileSync(new URL('../../supabase/migrations/'+filename,import.meta.url),'utf8');
  const table = (sql,name) => {
    const start = sql.indexOf('create table if not exists '+name+' (');
    assert.ok(start>=0, name);
    return sql.slice(start,sql.indexOf('\n);',start)+3);
  };
  try {
    await db.exec('create extension pgcrypto; create role anon; create role authenticated; create role service_role;');
    await db.exec(migration('20260527082000_create_epistemic_events.sql'));
    await db.exec('alter table epistemic_events add column actor_id text, add column node_id uuid;');
    await db.exec(migration('20261014193000_mem002_atomic_epistemic_append.sql'));
    const kernel=migration('20260721090000_root_telemetry_kernel.sql');
    const lifecycle=migration('20260721110000_root_telemetry_integrity_lifecycle.sql');
    await db.exec(table(kernel,'public.root_agents'));
    await db.exec("alter table root_agents add column entity_kind text not null default 'service', add column lifecycle_state text not null default 'created';");
    await db.exec(table(lifecycle,'public.root_telemetry_incidents'));
    const core=migration('20260610000100_sfi_final_convergence_core.sql');
    await db.exec(table(core,'sfi_amv_memory')); await db.exec(table(core,'sfi_evidence_ledger'));
    await db.exec(table(migration('20260629100000_create_sfi_prediction_entries.sql'),'public.sfi_prediction_entries'));
    await db.exec("insert into root_agents(agent_key,name,agent_type,capability) values('agent','Synthetic','IDENTITY','test');");
    reset({database:db});
    const root = await recordObservationEvent({agentKey:'agent',signal:'assessed',confidence:.6});
    assert.equal(root.ok,true,root.error);
    const unknown = await recordObservationEvent({agentKey:'agent',signal:'unassessed'});
    assert.equal(unknown.observation_persisted,true,unknown.error);
    assert.equal(unknown.memory_persisted,false);
    assert.equal(unknown.agent_updated,true);
    const forecast = await createPredictionEntry({...prediction,memory_confidence:.4});
    assert.equal(forecast.ok,true); assert.equal(forecast.memory_persisted,true,forecast.memory_error);
    const unassessed = await createPredictionEntry({...prediction,hypothesis_id:'hypothesis-2'});
    assert.equal(unassessed.ok,true); assert.equal(unassessed.memory_persisted,false);
    const result = await postEvidence(); assert.equal(result.body.memory_persisted,true,result.body.memory_error);
    const events=(await db.query('select id,payload,confidence,hash_self,hash_prev from epistemic_events order by sequence')).rows;
    assert.equal(events.length,2); assert.equal(events[1].hash_prev,events[0].hash_self);
    assert.equal(events[1].payload.confidence,null); assert.equal(Number(events[1].confidence),0);
    assert.equal((await db.query('select last_confidence from root_agents')).rows[0].last_confidence,null);
    assert.equal(Number((await db.query('select count(*) as n from sfi_amv_memory')).rows[0].n),3);
    assert.equal(Number((await db.query('select count(*) as n from sfi_prediction_entries')).rows[0].n),2);
    assert.equal(Number((await db.query('select count(*) as n from sfi_evidence_ledger')).rows[0].n),1);
    assert.equal(Number((await db.query('select count(*) as n from root_telemetry_incidents')).rows[0].n),1);
    const integrity=await getTelemetryIntegrity();
    assert.equal(integrity.estadoPipeline,'degradado'); assert.equal(integrity.erroresEscritura24h,1); assert.ok(integrity.ultimaSincronizacion);
  } finally { reset(); await db.close(); }
});
test('entity graph distinguishes telemetry observations from other canonical events', () => {
  const builder=new EntityGraphBuilder();
  const row={sourceTable:'epistemic_events',sourceId:'observed-id',payload:{event_name:'root.telemetry.observation.recorded'},matchedBy:'id',confidence:.4};
  const other={...row,payload:{event_name:'governance.acp.seen'}};
  assert.equal(builder.resolveEntityFromRows(row.sourceId,[row],[],[],[]).entity.type,'OBSERVATION');
  assert.equal(builder.resolveEntityFromRows(row.sourceId,[other],[],[],[],resolverForEntityType('OBSERVATION')).ok,false);
});
test.after(() => { hooks.deregister(); delete globalThis.__sfiO04Test; });
