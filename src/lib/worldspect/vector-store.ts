import { getLatestWorldSpectSnapshot } from './snapshotStore';
import { createBootstrappedWorldSpectSnapshot } from './bootstrap';
import { type WorldSpectVectorSnapshot } from './vector-contract';
import { derivePersistedWorldSpectSnapshot } from './persisted-source-aggregator';

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function numeric(value: unknown): number | null {
  if (value === null || typeof value === 'undefined') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function readWorldSpectVectorSnapshot(): Promise<{ ok: true; status: 'ACTIVE' | 'BOOTSTRAPPED'; snapshot: WorldSpectVectorSnapshot }> {
  const row = await getLatestWorldSpectSnapshot();
  if (!row) return { ok: true, status: 'BOOTSTRAPPED', snapshot: createBootstrappedWorldSpectSnapshot() };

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
    return { ok: true, status: 'BOOTSTRAPPED', snapshot: createBootstrappedWorldSpectSnapshot() };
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
