import { getLatestWorldSpectSnapshot, getRecentWorldSpectSnapshotsRead } from './snapshotStore';
import { isWorldPressureWithheld, readPublicSourceContext } from './source-registry';
import { createBootstrappedWorldSpectSnapshot } from './bootstrap';
import { type WorldSpectVectorSnapshot } from './vector-contract';
import { derivePersistedWorldSpectSnapshot, screenWorldSpectTemporalSignals } from './persisted-source-aggregator';

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function numeric(value: unknown): number | null {
  if (value === null || typeof value === 'undefined') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function readWorldSpectVectorSnapshot(): Promise<{ ok: true; status: 'ACTIVE' | 'BOOTSTRAPPED'; snapshot: WorldSpectVectorSnapshot; measurementAdmission?: 'WITHHELD_PENDING_VALIDATION'; sourceContext?: ReturnType<typeof readPublicSourceContext> }> {
  const row = await getLatestWorldSpectSnapshot();
  if (!row) return { ok: true, status: 'BOOTSTRAPPED', snapshot: createBootstrappedWorldSpectSnapshot() };

  if(isWorldPressureWithheld(row.sources,row.raw_payload)) {
    const empty=createBootstrappedWorldSpectSnapshot();
    return {ok:true,status:'BOOTSTRAPPED',measurementAdmission:'WITHHELD_PENDING_VALIDATION',sourceContext:readPublicSourceContext(row.raw_payload),snapshot:{...empty,id:row.id,observed_at:row.observed_at,
      vectors:empty.vectors.map(vector=>({...vector,observed_at:row.observed_at})),degradedSources:row.degraded_sources}};
  }
  const sources = row.sources.map((source) => ({
    key: source.key,
    label: source.label,
    value: numeric(source.value),
    nti: numeric(source.nti) ?? undefined,
    weight: numeric(source.weight) ?? undefined,
    mihm_var: typeof source.mihm_var === 'string' ? source.mihm_var : undefined,
    simulated: source.simulated,
    error: source.error,
  }));

  const rawObservations = (row.raw_payload as unknown as Record<string, unknown> | null)?.observations;
  const derivation = derivePersistedWorldSpectSnapshot({ sources, observedAt: row.observed_at, rawObservations });
  const { vectors, indexes } = derivation;
  const active = vectors.filter((vector) => vector.source_count > 0);

  if (active.length === 0 && row.wsi === null && row.nti === null) {
    return { ok: true, status: 'BOOTSTRAPPED', snapshot: {...createBootstrappedWorldSpectSnapshot(), id:row.id, observed_at:row.observed_at, vectors, degradedSources:row.degraded_sources} };
  }

  const wsi = clamp01(derivation.basis === 'CANONICAL_RAW_OBSERVATIONS' ? indexes.wsi : numeric(row.wsi) ?? indexes.wsi);
  const nti = clamp01(derivation.basis === 'CANONICAL_RAW_OBSERVATIONS' ? indexes.nti : numeric(row.nti) ?? indexes.nti);
  const regime = wsi >= 0.65 || nti >= 0.70 ? 'CRITICAL' : wsi >= 0.38 || nti >= 0.42 ? 'TENSION' : 'LOW';

  return {
    ok: true,
    snapshot: {
      id: row.id,
      observed_at: row.observed_at,
      vectors,
      wsi: Number(wsi.toFixed(4)),
      nti: Number(nti.toFixed(4)),
      regime,
      status: active.length > 0 ? 'ACTIVE' : 'BOOTSTRAPPED',
      sourceCoverage: active.length / Math.max(1, vectors.length),
      degradedSources: [],
    },
    status: active.length > 0 ? 'ACTIVE' : 'BOOTSTRAPPED',
  };
}

/** One compact history reader for the field and the post-observation owner.
 * The existing read-plane coalescer handles concurrent readers and cache
 * invalidation; neither reader performs measurement or a database write. */
export async function readWorldSpectTemporalScreen() {
  const history=await getRecentWorldSpectSnapshotsRead({days:3650,limit:16});
  const inputs=history.data.map(row=>{
    if(isWorldPressureWithheld(row.sources,row.raw_payload)) return {id:row.id,observed_at:row.observed_at,derivation_basis:'CANONICAL_RAW_OBSERVATIONS' as const,vectors:[]};
    const derived=derivePersistedWorldSpectSnapshot({sources:row.sources,observedAt:row.observed_at,
      rawObservations:(row.raw_payload as unknown as Record<string,unknown>|null)?.observations});
    return {id:row.id,observed_at:row.observed_at,derivation_basis:derived.basis,vectors:derived.vectors};
  });
  const screen=screenWorldSpectTemporalSignals(inputs);
  const current=history.data.find(row=>row.id===screen.snapshotId&&Date.parse(row.observed_at)===Date.parse(screen.observedAt??''));
  const vectors=inputs.find(row=>row.id===current?.id&&row.observed_at===current?.observed_at)?.vectors??[];
  return {screen,vectors,readPlane:history.readPlane,snapshotHash:current?.snapshot_hash??null};
}
