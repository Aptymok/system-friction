import type {
  SourceObservation,
  WorldSpectDomain,
  WorldSpectLayer,
  WorldSpectVectorCell,
  WorldSpectVectorSnapshot,
} from './source-adapter-contract'

export function clamp01(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
}

export const AGGREGATOR_DOMAINS: WorldSpectDomain[] = [
  'CULTURAL', 'ECONOMY', 'GEO_DIGITAL', 'GEOPOLITICAL', 'BIO',
  'CLIMATE', 'INSTITUTIONAL', 'MEMETIC', 'TECH', 'AFFECTIVE',
]

function average(values: number[]) {
  if (values.length === 0) return null
  return clamp01(values.reduce((sum, value) => sum + value, 0) / values.length)
}

function effectiveObservationWeight(obs: SourceObservation) {
  return clamp01(obs.trust) * (1 - clamp01(obs.degradation))
}

function usableObservation(obs: SourceObservation) {
  return obs.status === 'ACTIVE'
    && typeof obs.value === 'number'
    && Number.isFinite(obs.value)
    && obs.trust > 0
    && obs.degradation < 1
}

function buildLayerSummary(observations: SourceObservation[]) {
  const byLayer = new Map<WorldSpectLayer, SourceObservation[]>()

  for (const obs of observations) {
    const list = byLayer.get(obs.layer) ?? []
    list.push(obs)
    byLayer.set(obs.layer, list)
  }

  const result: WorldSpectVectorCell['layers'] = {}

  for (const [layer, layerObs] of byLayer.entries()) {
    const usable = layerObs.filter(usableObservation)
    result[layer] = {
      value: average(usable.map((obs) => obs.value as number)),
      sourceCount: usable.length,
      sources: usable.map((obs) => obs.sourceId),
      status: usable.length > 0 ? 'ACTIVE' : 'MISSING',
      meaning: layerObs.map((obs) => `${obs.meaning.indicator}: ${obs.meaning.description}`),
      normalizationStatusCounts: layerObs.reduce((counts, obs) => {
        counts[obs.normalization.status] += 1
        return counts
      }, { VERIFIED: 0, DECLARED: 0, LEGACY_UNSPECIFIED: 0 }),
    }
  }

  return result
}

export function priorityLayers(domain: WorldSpectDomain): WorldSpectLayer[] {
  if (domain === 'ECONOMY') return ['MACRO', 'MARKET', 'ATTENTION', 'DIGITAL_ACTIVITY']
  if (domain === 'CLIMATE') return ['PHYSICAL', 'ATTENTION']
  if (domain === 'BIO') return ['BIO_HEALTH', 'INSTITUTIONAL_R_AND_D', 'ATTENTION']
  if (domain === 'TECH') return ['DIGITAL_ACTIVITY', 'ATTENTION']
  if (domain === 'AFFECTIVE') return ['AFFECTIVE_PROXY']
  if (domain === 'INSTITUTIONAL') return ['GOVERNANCE', 'ATTENTION']
  if (domain === 'MEMETIC') return ['ATTENTION', 'DIGITAL_ACTIVITY']
  if (domain === 'GEO_DIGITAL') return ['DIGITAL_ACTIVITY', 'ATTENTION']
  if (domain === 'GEOPOLITICAL') return ['GOVERNANCE', 'ATTENTION']
  if (domain === 'CULTURAL') return ['ATTENTION']
  return ['UNKNOWN', 'ATTENTION']
}


export function selectPersistedDomainReading(
  domain: WorldSpectDomain,
  sources: Array<Record<string, unknown>>,
): { value: number; sourceCount: number; trust: number; selectedLayer: WorldSpectLayer; sourceKeys: string[] } | null {
  for (const layer of priorityLayers(domain)) {
    const usable = sources.filter((source) => {
      const sourceDomain = String(source.domain ?? source.mihm_var ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
      const sourceLayer = String(source.layer ?? '').trim().toUpperCase();
      const status = String(source.status ?? '').trim().toUpperCase();
      const value = typeof source.value === 'number' ? source.value : Number(source.value);
      const trustValue = source.trust ?? source.nti;
      const trust = typeof trustValue === 'number' ? trustValue : Number(trustValue);
      const degradation = source.degradation === null || typeof source.degradation === 'undefined'
        ? null
        : typeof source.degradation === 'number' ? source.degradation : Number(source.degradation);
      return sourceDomain === domain
        && sourceLayer === layer
        && status === 'ACTIVE'
        && source.simulated !== true
        && !source.error
        && Number.isFinite(value)
        && Number.isFinite(trust)
        && trust > 0
        && (degradation === null || (Number.isFinite(degradation) && degradation < 1));
    });
    if (usable.length > 0) {
      const values = usable.map((source) => Number(source.value));
      const trusts = usable.map((source) => Number(source.trust ?? source.nti));
      return {
        value: values.reduce((sum, value) => sum + value, 0) / values.length,
        sourceCount: usable.length,
        trust: trusts.reduce((sum, value) => sum + value, 0) / trusts.length,
        selectedLayer: layer,
        sourceKeys: usable.map((source) => String(source.key ?? source.sourceId ?? '')),
      };
    }
  }
  return null;
}

function chooseDomainValue(domain: WorldSpectDomain, layers: WorldSpectVectorCell['layers']) {
  const priorities = priorityLayers(domain)

  for (const layer of priorities) {
    const found = layers?.[layer]
    if (found && typeof found.value === 'number' && found.sourceCount > 0) {
      return {
        value: found.value,
        selectedLayer: layer,
      }
    }
  }

  return {
    value: null,
    selectedLayer: null,
  }
}

function layerInterpretation(domain: WorldSpectDomain, selectedLayer: WorldSpectLayer | null) {
  if (!selectedLayer) return `${domain}: sin dato usable para este ciclo.`
  if (domain === 'ECONOMY' && selectedLayer === 'MACRO') return 'ECONOMY: lectura basada en dato macro duro.'
  if (domain === 'ECONOMY' && selectedLayer === 'MARKET') return 'ECONOMY: macro ausente; lectura basada en mercado.'
  if (domain === 'ECONOMY' && selectedLayer === 'ATTENTION') return 'ECONOMY: macro/mercado ausente; lectura basada en atencion.'
  if (domain === 'CLIMATE' && selectedLayer === 'PHYSICAL') return 'CLIMATE: lectura fisica prioritaria.'
  if (domain === 'CLIMATE' && selectedLayer === 'ATTENTION') return 'CLIMATE: sin lectura fisica; lectura de atencion.'
  return `${domain}: lectura basada en capa ${selectedLayer}.`
}

export function aggregateDomain(domain: WorldSpectDomain, observations: SourceObservation[]): WorldSpectVectorCell {
  const domainObs = observations.filter((obs) => obs.domain === domain)

  if (domainObs.length === 0) {
    return {
      domain,
      value: null,
      velocity: 0,
      volatility: 0,
      persistence: 0,
      sourceCount: 0,
      trust: 0,
      degradation: 1,
      observedAt: new Date().toISOString(),
      status: 'BOOTSTRAPPED',
      sources: [],
      selectedLayer: null,
      layers: {},
      interpretation: `${domain}: sin fuentes registradas.`,
    }
  }

  const usable = domainObs.filter(usableObservation)
  const layers = buildLayerSummary(domainObs)
  const selected = chooseDomainValue(domain, layers)

  if (usable.length === 0 || selected.value === null) {
    return {
      domain,
      value: null,
      velocity: 0,
      volatility: 0,
      persistence: 0,
      sourceCount: 0,
      trust: 0,
      degradation: 1,
      observedAt: new Date().toISOString(),
      status: 'BOOTSTRAPPED',
      sources: [],
      selectedLayer: null,
      layers,
      interpretation: layerInterpretation(domain, null),
    }
  }

  const denominator = usable.reduce((sum, obs) => sum + effectiveObservationWeight(obs), 0)
  if (!(denominator > 0)) {
    return {
      domain, value: null, velocity: 0, volatility: 0, persistence: 0,
      sourceCount: 0, trust: 0, degradation: 1, observedAt: new Date().toISOString(),
      status: 'BOOTSTRAPPED', sources: [], selectedLayer: null, layers,
      interpretation: layerInterpretation(domain, null),
    }
  }

  const weighted = (key: 'velocity' | 'volatility' | 'persistence') =>
    clamp01(usable.reduce((sum, obs) => sum + clamp01(Number(obs[key])) * effectiveObservationWeight(obs), 0) / denominator)

  const trust = clamp01(usable.reduce((sum, obs) => sum + clamp01(obs.trust), 0) / Math.max(1, usable.length))
  const degradation = clamp01(usable.reduce((sum, obs) => sum + clamp01(obs.degradation), 0) / Math.max(1, usable.length))

  return {
    domain,
    value: selected.value,
    velocity: weighted('velocity'),
    volatility: weighted('volatility'),
    persistence: weighted('persistence'),
    sourceCount: usable.length,
    trust,
    degradation,
    observedAt: new Date().toISOString(),
    status: 'ACTIVE',
    sources: usable.map((obs) => obs.sourceId),
    selectedLayer: selected.selectedLayer,
    layers,
    interpretation: layerInterpretation(domain, selected.selectedLayer),
  }
}

export function aggregateWorldSpect(observations: SourceObservation[]): WorldSpectVectorSnapshot {
  const vectors = AGGREGATOR_DOMAINS.map((domain) => aggregateDomain(domain, observations))
  const activeVectors = vectors.filter((vector) => vector.status === 'ACTIVE' && typeof vector.value === 'number')

  const values = activeVectors.map((vector) => vector.value as number)
  const maxSector = values.length ? Math.max(...values) : 0
  const domainWeights = activeVectors.map((vector) => vector.trust * (1 - vector.degradation))
  const domainWeightTotal = domainWeights.reduce((sum, weight) => sum + weight, 0)
  const weightedAverage = domainWeightTotal > 0
    ? activeVectors.reduce(
      (sum, vector) => sum + (vector.value as number) * vector.trust * (1 - vector.degradation),
      0,
    ) / domainWeightTotal
    : 0

  const persistenceAverage = activeVectors.reduce((sum, vector) => sum + vector.persistence, 0) / Math.max(1, activeVectors.length)
  const volatilityAverage = activeVectors.reduce((sum, vector) => sum + vector.volatility, 0) / Math.max(1, activeVectors.length)

  const wsi = clamp01(
    0.35 * maxSector
    + 0.35 * weightedAverage
    + 0.15 * persistenceAverage
    + 0.15 * volatilityAverage,
  )

  const ntiWeights = activeVectors.map((vector) => Math.max(0.2, vector.trust))
  const ntiWeightTotal = ntiWeights.reduce((sum, weight) => sum + weight, 0)
  const nti = clamp01(ntiWeightTotal > 0
    ? activeVectors.reduce((sum, vector) => sum + ((vector.velocity + vector.volatility) / 2) * Math.max(0.2, vector.trust), 0) / ntiWeightTotal
    : 0)

  const degradedSources = observations
    .filter((obs) => obs.status === 'DEGRADED_BLOCKING' || obs.status === 'RATE_LIMITED')
    .map((obs) => obs.sourceId)

  const hasReading = activeVectors.length > 0

  return {
    observedAt: new Date().toISOString(),
    status: degradedSources.length > 0
      ? (hasReading ? 'PARTIAL_EXTERNAL_FAILURE' : 'DEGRADED_BLOCKING')
      : activeVectors.length > 0
        ? 'ACTIVE'
        : 'BOOTSTRAPPED',
    vectors,
    wsi,
    nti,
    sourceCoverage: clamp01(activeVectors.length / vectors.length),
    degradedSources,
  }
}


