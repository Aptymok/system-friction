import { WORLDSPECT_DOMAINS, type WorldSpectDomain, type WorldSpectVector, type WorldTemporalScreen, type WorldTemporalSignal } from './vector-contract';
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
      // The persisted snapshot is the temporal reference, not the time of this read.
      observed_at: input.observedAt,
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

export type TemporalSnapshotInput = {
  id: string;
  observed_at: string;
  derivation_basis: PersistedWorldSpectDerivation['basis'];
  vectors: WorldSpectVector[];
};

function sourceSignature(vector: WorldSpectVector | undefined): string | null {
  if (!vector || vector.status !== 'ACTIVE' || !Number.isFinite(vector.value) || vector.value < 0 || vector.value > 1 ||
      !Number.isFinite(vector.trust) || vector.trust < .35 || vector.trust > 1 ||
      !Number.isFinite(vector.degradation) || vector.degradation > .65 || vector.degradation < 0 ||
      !Number.isInteger(vector.source_count) || vector.source_count < 1 ||
      !vector.sources?.length || vector.sources.some(source=>typeof source!=='string'||!source.trim())) return null;
  const sources = [...vector.sources].sort();
  return JSON.stringify([vector.source_count, sources]);
}

export function comparableWorldVectors(a:WorldSpectVector|undefined,b:WorldSpectVector|undefined) {
  const first=sourceSignature(a),second=sourceSignature(b);
  return first!==null&&first===second;
}

function median(values:number[]) {
  const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
}

/** Longitudinal screen on the same WorldSpect snapshot archive. No source
 * interpolation, fabricated time, external cause, forecast, or persisted
 * hypothesis. Thresholds are declared screening criteria, not calibrated
 * probabilities. Like any aggregate, a matching source identity does not
 * guarantee independent source coverage or invariant measurement semantics. */
export function screenWorldSpectTemporalSignals(input:TemporalSnapshotInput[]):WorldTemporalScreen {
  const byTime=new Map<number,TemporalSnapshotInput>();
  const conflicted=new Set<number>();
  for(const row of input) {
    const time=Date.parse(row.observed_at);
    if(!row.id||!Number.isFinite(time))continue;
    if(byTime.has(time)&&byTime.get(time)!.id!==row.id)conflicted.add(time);
    byTime.set(time,row);
  }
  // Ambiguous same-time snapshots cannot silently choose a historical state.
  const lastConflict=Math.max(-Infinity,...conflicted);
  const ordered=[...byTime.entries()].filter(([time])=>time>lastConflict).sort((a,b)=>a[0]-b[0]).slice(-16).map(([,row])=>row);
  const latest=ordered.at(-1);
  const latestTime=Math.max(-Infinity,...byTime.keys());
  const latestAmbiguous=conflicted.has(latestTime);
  const signals:WorldTemporalSignal[]=[],comparableDomains:WorldSpectDomain[]=[],insufficientDomains:WorldSpectDomain[]=[];
  const round=(n:number)=>Number(n.toFixed(4));
  for(const domain of WORLDSPECT_DOMAINS){
    const current=latest?.vectors.find(v=>v.domain===domain);
    if(!latest||latestAmbiguous||!sourceSignature(current)){insufficientDomains.push(domain);continue}
    const series:Array<{row:TemporalSnapshotInput;vector:WorldSpectVector}>=[];
    // Require a contiguous suffix: a source-panel/basis break blocks the
    // comparison instead of stitching incompatible observations together.
    for(let i=ordered.length-1;i>=0;i--){
      const row=ordered[i],vector=row.vectors.find(v=>v.domain===domain);
      if(row.derivation_basis!==latest.derivation_basis||!comparableWorldVectors(current,vector)||!vector)break;
      series.unshift({row,vector});
    }
    if(series.length<7){insufficientDomains.push(domain);continue;}
    const now=series.at(-1)!,prior=series.at(-2)!,base=series.slice(0,-2);
    const baseline=median(base.map(item=>item.vector.value));
    const mad=median(base.map(item=>Math.abs(item.vector.value-baseline)));
    const threshold=Math.max(.08,3*1.4826*mad);
    comparableDomains.push(domain);
    const delta=now.vector.value-baseline,priorDelta=prior.vector.value-baseline;
    if(Math.abs(delta)<threshold)continue;
    signals.push({
      domain,direction:delta>0?'RISING':'FALLING',
      state:Math.sign(delta)===Math.sign(priorDelta)&&Math.abs(priorDelta)>=threshold?'REPEATED_DEVIATION':'DEVIATION',
      value:round(now.vector.value),baseline:round(baseline),delta:round(delta),threshold:round(threshold),
      sampleCount:series.length,sourceIds:[...new Set(now.vector.sources)].sort(),windowStart:series[0].row.observed_at,
      observedAt:now.row.observed_at,snapshotIds:series.map(item=>item.row.id),
    });
  }
  signals.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  const configurations=(['RISING','FALLING'] as const).flatMap(direction=>{
    const domains=signals.filter(s=>s.direction===direction).map(s=>s.domain);
    return domains.length>=2?[{direction,domains,epistemicClass:'DERIVED' as const}]:[];
  });
  return {
    status:signals.length?'SIGNAL_CANDIDATES':comparableDomains.length?'NO_DEVIATION_DETECTED':'INSUFFICIENT_COMPARABLE_HISTORY',
    snapshotId:latestAmbiguous?null:latest?.id??null,observedAt:latestAmbiguous?null:latest?.observed_at??null,
    inspectedSnapshots:ordered.length,comparableDomains,insufficientDomains,signals,configurations,
    criterion:'Declared screen: last 2 samples versus median of ≥5 prior comparable snapshots; absolute deviation ≥ max(0.08, 3 × 1.4826 × MAD). Same source IDs/count and derivation mode; trust ≥ 0.35, degradation ≤ 0.65. Co-occurrence is not correlation or causation; a repeated deviation is not proof of persistence or RETURN.',
  };
}

/** Stable attention state, not a diagnosis. Changes in magnitude within the
 * same candidate class do not trigger a new notification. */
export function deriveWorldObserverAttention(screen:WorldTemporalScreen, vectors:WorldSpectVector[]) {
  const saturatedDomains=vectors.filter(v=>v.status==='ACTIVE'&&v.source_count>0&&Number.isFinite(v.value)&&(v.value===0||v.value===1))
    .map(v=>v.domain).sort();
  const signalClasses=screen.signals.map(s=>[s.domain,s.direction,s.state]).sort((a,b)=>a.join(':').localeCompare(b.join(':')));
  const insufficientDomains=[...screen.insufficientDomains].sort();
  const signature=JSON.stringify([screen.status,signalClasses,insufficientDomains,saturatedDomains]);
  return {signature,saturatedDomains,insufficientDomains,signalClasses,status:screen.status};
}
