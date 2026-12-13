import { WORLDSPECT_DOMAINS, type WorldSpectDomain, type WorldSpectVector } from './vector-contract';
import { aggregateWorldSpect } from './vector-aggregator';
import type { SourceObservation } from './source-adapter-contract';

export type PersistedWorldSpectSource = {
  key: string;
  label?: string;
  value: number | null;
  nti?: number | null;
  weight?: number | null;
  mihm_var?: string | null;
  simulated?: boolean;
  error?: string | null;
};

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function normalizeDomain(value: unknown): WorldSpectDomain | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  return (WORLDSPECT_DOMAINS as readonly string[]).includes(normalized)
    ? normalized as WorldSpectDomain
    : null;
}

function domainForSource(source: PersistedWorldSpectSource): WorldSpectDomain | null {
  const explicit = normalizeDomain(source.mihm_var);
  if (explicit) return explicit;

  const key = source.key.toLowerCase();
  const prefixes: Array<[string, WorldSpectDomain]> = [
    ['cultural_', 'CULTURAL'], ['economy_', 'ECONOMY'], ['geo_digital_', 'GEO_DIGITAL'],
    ['geopolitical_', 'GEOPOLITICAL'], ['bio_', 'BIO'], ['climate_', 'CLIMATE'],
    ['institutional_', 'INSTITUTIONAL'], ['memetic_', 'MEMETIC'],
    ['tech_', 'TECH'], ['affective_', 'AFFECTIVE'],
  ];
  const prefix = prefixes.find(([value]) => key.startsWith(value));
  if (prefix) return prefix[1];

  const text = `${source.key} ${source.label ?? ''}`.toLowerCase();
  if (/music|culture|cultural|score|song|artist|media|film|cinema|writing|art/.test(text)) return 'CULTURAL';
  if (/market|econom|price|inflation|finance|gdp|worldbank/.test(text)) return 'ECONOMY';
  if (/geo.?digital|platform|network|search|social|traffic/.test(text)) return 'GEO_DIGITAL';
  if (/tech|github|hn|ai|model|compute|software|code|hacker/.test(text)) return 'TECH';
  if (/war|policy|geopolit|state|border|election|government/.test(text)) return 'GEOPOLITICAL';
  if (/bio|health|medical|organism|species|clinical/.test(text)) return 'BIO';
  if (/climate|weather|carbon|temperature|water|meteo/.test(text)) return 'CLIMATE';
  if (/meme|trend|attention|viral|narrative/.test(text)) return 'MEMETIC';
  if (/affect|sentiment|emotion|mood|feeling|anger|fear|hope/.test(text)) return 'AFFECTIVE';
  if (/institution|governance|law|regulat/.test(text)) return 'INSTITUTIONAL';
  return null;
}

function aggregateDomain(
  domain: WorldSpectDomain,
  sources: PersistedWorldSpectSource[],
  observedAt: string,
): WorldSpectVector {
  const usable = sources.filter((source) =>
    domainForSource(source) === domain
    && typeof source.value === 'number'
    && Number.isFinite(source.value)
    && source.simulated !== true
    && !source.error,
  );

  if (usable.length === 0) {
    return {
      domain, value: 0, velocity: 0, volatility: 0, persistence: 0,
      source_count: 0, trust: 0, degradation: 1, observed_at: observedAt,
      status: 'BOOTSTRAPPED', sources: [],
    };
  }

  const values = usable.map((source) => clamp01(source.value as number));
  const trustValues = usable.map((source) => clamp01(
    source.nti ?? source.weight ?? source.value ?? 0,
  ));
  const value = values.reduce((sum, item) => sum + item, 0) / values.length;
  const trust = trustValues.reduce((sum, item) => sum + item, 0) / trustValues.length;
  const volatility = values.reduce((sum, item) => sum + Math.abs(item - value), 0) / values.length;

  return {
    domain,
    value: Number(value.toFixed(4)),
    velocity: Number(volatility.toFixed(4)),
    volatility: Number(volatility.toFixed(4)),
    persistence: Number((trust * (1 - volatility)).toFixed(4)),
    source_count: usable.length,
    trust: Number(trust.toFixed(4)),
    degradation: Number((1 - trust).toFixed(4)),
    observed_at: observedAt,
    status: 'ACTIVE',
    sources: usable.map((source) => source.key),
  };
}

export function aggregatePersistedWorldSpectSources(
  sources: PersistedWorldSpectSource[],
  observedAt: string,
): WorldSpectVector[] {
  return WORLDSPECT_DOMAINS.map((domain) => aggregateDomain(domain, sources, observedAt));
}

export function derivePersistedWorldSpectIndexes(vectors: WorldSpectVector[]) {
  const active = vectors.filter((vector) => vector.source_count > 0);
  const domainWeights = active.map((vector) => vector.trust * (1 - vector.degradation));
  const domainWeightTotal = domainWeights.reduce((sum, weight) => sum + weight, 0);
  const weightedAverage = domainWeightTotal > 0
    ? active.reduce((sum, vector) => sum + vector.value * vector.trust * (1 - vector.degradation), 0) / domainWeightTotal
    : 0;
  const maxSector = active.length > 0 ? Math.max(...active.map((vector) => vector.value)) : 0;
  const persistenceAverage = active.length > 0
    ? active.reduce((sum, vector) => sum + vector.persistence, 0) / active.length
    : 0;
  const volatilityAverage = active.length > 0
    ? active.reduce((sum, vector) => sum + vector.volatility, 0) / active.length
    : 0;
  const wsi = 0.35 * maxSector + 0.35 * weightedAverage
    + 0.15 * persistenceAverage + 0.15 * volatilityAverage;

  const ntiWeights = active.map((vector) => Math.max(0.2, vector.trust));
  const ntiWeightTotal = ntiWeights.reduce((sum, weight) => sum + weight, 0);
  const nti = ntiWeightTotal > 0
    ? active.reduce((sum, vector) =>
      sum + ((vector.velocity + vector.volatility) / 2) * Math.max(0.2, vector.trust), 0) / ntiWeightTotal
    : 0;

  return { wsi: clamp01(wsi), nti: clamp01(nti), activeCount: active.length };
}


export type PersistedWorldSpectDerivation = {
  vectors: WorldSpectVector[];
  indexes: { wsi: number; nti: number; activeCount: number };
  basis: 'CANONICAL_RAW_OBSERVATIONS' | 'LEGACY_SOURCE_RECONSTRUCTION';
};

/**
 * Prefer the exact canonical observations persisted with the snapshot.
 * Reconstruct from the flattened source list only for legacy snapshots that
 * do not contain raw observations. This prevents current readers from
 * substituting cross-source dispersion for source-level velocity/volatility/
 * persistence.
 */
export function derivePersistedWorldSpectSnapshot(input: {
  sources: PersistedWorldSpectSource[];
  observedAt: string;
  rawObservations?: unknown;
}): PersistedWorldSpectDerivation {
  if (Array.isArray(input.rawObservations)) {
    const canonical = aggregateWorldSpect(input.rawObservations as SourceObservation[]);
    const vectors: WorldSpectVector[] = canonical.vectors.map((vector) => ({
      domain: vector.domain,
      value: vector.value ?? 0,
      velocity: vector.velocity,
      volatility: vector.volatility,
      persistence: vector.persistence,
      source_count: vector.sourceCount,
      trust: vector.trust,
      degradation: vector.degradation,
      observed_at: vector.observedAt || input.observedAt,
      status: vector.status === 'ACTIVE' ? 'ACTIVE' : 'BOOTSTRAPPED',
      sources: vector.sources,
    }));
    return {
      vectors,
      indexes: { wsi: canonical.wsi, nti: canonical.nti, activeCount: vectors.filter((v) => v.source_count > 0).length },
      basis: 'CANONICAL_RAW_OBSERVATIONS',
    };
  }

  const vectors = aggregatePersistedWorldSpectSources(input.sources, input.observedAt);
  return {
    vectors,
    indexes: derivePersistedWorldSpectIndexes(vectors),
    basis: 'LEGACY_SOURCE_RECONSTRUCTION',
  };
}
