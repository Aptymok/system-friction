import { isWorldPressureWithheld } from './source-registry';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { clamp01 } from './vector-aggregator';
import {
  type WorldAttractor,
  type WorldSpectDomain,
} from './vector-contract';
import { derivePersistedWorldSpectSnapshot, type PersistedWorldSpectSource } from './persisted-source-aggregator';

type Row = Record<string, unknown>;

type SnapshotVector = {
  domain: WorldSpectDomain;
  value: number;
  trust: number;
  persistence: number;
  degradation: number;
  source_count: number;
  evidence_refs: string[];
};

type Snapshot = {
  id: string;
  observed_at: string;
  vectors: SnapshotVector[];
};

const ATTRACTOR_RULES: Array<{ id: string; label: string; vectors: WorldSpectDomain[] }> = [
  { id: 'institutional_digitization', label: 'institutional digitization / computational governance', vectors: ['TECH', 'INSTITUTIONAL', 'GEO_DIGITAL'] },
  { id: 'cultural_affect', label: 'cultural affect / narrative field', vectors: ['CULTURAL', 'MEMETIC', 'AFFECTIVE'] },
  { id: 'macro_pressure', label: 'macro pressure field', vectors: ['GEOPOLITICAL', 'ECONOMY', 'CLIMATE'] },
  { id: 'bio_regulatory_adaptation', label: 'bio-regulatory adaptation field', vectors: ['BIO', 'CLIMATE', 'INSTITUTIONAL'] },
];

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}

export async function loadWorldSpectSnapshots(limit = 80): Promise<{ ok: true; snapshots: Snapshot[] } | { ok: false; error: string; snapshots: [] }> {
  const service = createServiceSupabaseClient();
  const { data, error } = await service
    .from('worldspect_snapshots')
    .select('id, observed_at, created_at, sources, raw_payload')
    .order('observed_at', { ascending: false })
    .limit(Math.max(5, Math.min(160, limit)));

  if (error) return { ok: false, error: error.message, snapshots: [] };

  const snapshots = rows(data).map((row) => {
    const observedAt = String(row.observed_at ?? row.created_at ?? new Date().toISOString());
    const sources = rows(row.sources).map((source): PersistedWorldSpectSource => ({
      key: String(source.key ?? source.id ?? 'unknown_source'),
      label: typeof source.label === 'string' ? source.label : undefined,
      value: typeof source.value === 'number' ? source.value : source.value === null ? null : Number(source.value),
      nti: typeof source.nti === 'number' ? source.nti : source.nti === null ? null : Number(source.nti),
      weight: typeof source.weight === 'number' ? source.weight : source.weight === null ? null : Number(source.weight),
      mihm_var: typeof source.mihm_var === 'string' ? source.mihm_var : null,
      simulated: source.simulated === true,
      error: typeof source.error === 'string' ? source.error : null,
    }));
    const rawPayload = row.raw_payload && typeof row.raw_payload === 'object' && !Array.isArray(row.raw_payload)
      ? row.raw_payload as Record<string, unknown>
      : {};
    if(isWorldPressureWithheld(sources,rawPayload)) return {id:String(row.id??''),observed_at:observedAt,vectors:[]};
    const derivation = derivePersistedWorldSpectSnapshot({
      sources,
      observedAt,
      rawObservations: rawPayload.observations,
    });
    return {
      id: String(row.id ?? observedAt),
      observed_at: observedAt,
      vectors: derivation.vectors.map((vector) => ({
        domain: vector.domain,
        value: vector.value,
        trust: vector.trust,
        persistence: vector.persistence,
        degradation: vector.degradation,
        source_count: vector.source_count,
        evidence_refs: (vector.sources ?? []).map((source) => `worldspect:${observedAt}:${source}`),
      })),
    };
  }).reverse();

  return { ok: true, snapshots };
}

function directionFor(current: number, previous: number, degradation: number): WorldAttractor['direction'] {
  const delta = current - previous;
  if (degradation > 0.72) return 'fragmenting';
  if (delta > 0.04) return 'strengthening';
  if (delta < -0.04) return 'weakening';
  if (current > 0) return 'forming';
  return 'unknown';
}

export function detectWorldAttractors(snapshots: Snapshot[]): WorldAttractor[] {
  if (!snapshots.length) return [];
  const latest = snapshots[snapshots.length - 1];
  const previous = snapshots[snapshots.length - 2] ?? latest;

  return ATTRACTOR_RULES.map((rule) => {
    const currentVectors = rule.vectors.map((domain) => latest.vectors.find((vector) => vector.domain === domain)).filter((vector): vector is SnapshotVector => Boolean(vector));
    const previousVectors = rule.vectors.map((domain) => previous.vectors.find((vector) => vector.domain === domain)).filter((vector): vector is SnapshotVector => Boolean(vector));
    const evidence = currentVectors.flatMap((vector) => vector.evidence_refs);
    if (!evidence.length) return null;
    const persistence = currentVectors.reduce((sum, vector) => sum + vector.persistence, 0) / Math.max(1, currentVectors.length);
    const prevPersistence = previousVectors.reduce((sum, vector) => sum + vector.persistence, 0) / Math.max(1, previousVectors.length);
    const degradation = currentVectors.reduce((sum, vector) => sum + vector.degradation, 0) / Math.max(1, currentVectors.length);
    const trust = currentVectors.reduce((sum, vector) => sum + vector.trust, 0) / Math.max(1, currentVectors.length);
    const duration = snapshots.filter((snapshot) => rule.vectors.every((domain) => {
      const vector = snapshot.vectors.find((item) => item.domain === domain);
      return vector && vector.source_count > 0;
    })).length;
    return {
      id: rule.id,
      label: rule.label,
      vectors: rule.vectors,
      confidence: Number(clamp01((trust * 0.55) + (persistence * 0.45)).toFixed(4)),
      persistence: Number(clamp01(persistence).toFixed(4)),
      degradation: Number(clamp01(degradation).toFixed(4)),
      duration_snapshots: duration,
      direction: directionFor(persistence, prevPersistence, degradation),
      evidence_basis: evidence,
      explanation: `${rule.label} is derived from ${rule.vectors.join(' + ')} across persisted WorldSpect snapshots. Direction is based on persistence delta and degradation.`,
    } satisfies WorldAttractor;
  }).filter((item): item is WorldAttractor => Boolean(item));
}

export async function loadWorldAttractors(limit = 80) {
  const history = await loadWorldSpectSnapshots(limit);
  if (!history.ok) return { ok: false as const, status: 'history_unavailable', error: history.error, attractors: [] };
  return {
    ok: true as const,
    status: history.snapshots.length ? 'observed' : 'no_history',
    count: history.snapshots.length,
    attractors: detectWorldAttractors(history.snapshots),
  };
}
