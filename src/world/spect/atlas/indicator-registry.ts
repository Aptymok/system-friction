import type { WorldSpectDomain, WorldSpectLayer, WorldSpectNormalization } from '../source-adapter-contract';

export type AtlasIndicatorDefinition = {
  id: `V${string}`;
  label: string;
  primaryDomain: WorldSpectDomain | null;
  candidateDomains: WorldSpectDomain[];
  candidateLayer: WorldSpectLayer | null;
  ontologyGap: string | null;
  admission: 'CANDIDATE_ONLY';
  note: string;
};

/**
 * The Atlas is a catalogue of candidate observable families, not 17 calibrated
 * WorldSpect axes. No entry is an active adapter or an approved threshold.
 */
export const ATLAS_INDICATORS: readonly AtlasIndicatorDefinition[] = [
  { id: 'V01', label: 'Precipitation and drought', primaryDomain: 'CLIMATE', candidateDomains: ['CLIMATE'], candidateLayer: 'PHYSICAL', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Keep precipitation, SPI/SPEI, geography, period and native units distinct.' },
  { id: 'V02', label: 'River and reservoir levels', primaryDomain: 'CLIMATE', candidateDomains: ['CLIMATE'], candidateLayer: 'PHYSICAL', ontologyGap: 'HYDROLOGY_LAYER_NOT_DEFINED', admission: 'CANDIDATE_ONLY', note: 'Hydrology must remain distinguishable from meteorological climate.' },
  { id: 'V03', label: 'Physical hazards', primaryDomain: null, candidateDomains: ['CLIMATE', 'BIO'], candidateLayer: 'PHYSICAL', ontologyGap: 'GENERAL_PHYSICAL_HAZARD_CLASS_NOT_DEFINED', admission: 'CANDIDATE_ONLY', note: 'Do not collapse earthquakes, fires, cyclones and heatwaves into one scalar.' },
  { id: 'V04', label: 'Crop condition and yield', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY', 'CLIMATE', 'BIO'], candidateLayer: 'MARKET', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve crop, region, season and forecast-versus-observed status.' },
  { id: 'V05', label: 'Outbreaks and health alerts', primaryDomain: 'BIO', candidateDomains: ['BIO'], candidateLayer: 'BIO_HEALTH', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve case definition, reporting delay, geography and alert level.' },
  { id: 'V06', label: 'Food and fertilizer prices', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY'], candidateLayer: 'MARKET', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve commodity, currency, market, frequency and nominal/real basis.' },
  { id: 'V07', label: 'Energy prices and differentials', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY'], candidateLayer: 'MARKET', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve benchmark, delivery point, units and differential.' },
  { id: 'V08', label: 'Bilateral product trade', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY', 'GEOPOLITICAL'], candidateLayer: 'MACRO', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve reporter, partner, product code, flow direction and revision vintage.' },
  { id: 'V09', label: 'Reserves, FX and financial buffers', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY'], candidateLayer: 'MACRO', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Separate stocks from flows and nominal levels from adequacy ratios.' },
  { id: 'V10', label: 'Maritime chokepoint transit and port calls', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY', 'GEOPOLITICAL'], candidateLayer: 'PHYSICAL', ontologyGap: 'LOGISTICS_LAYER_NOT_DEFINED', admission: 'CANDIDATE_ONLY', note: 'Transit is a logistics observation; political cause requires independent evidence.' },
  { id: 'V11', label: 'Port congestion, dwell and freight', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY'], candidateLayer: 'PHYSICAL', ontologyGap: 'LOGISTICS_LAYER_NOT_DEFINED', admission: 'CANDIDATE_ONLY', note: 'Keep port, route, measure definition and observation cadence.' },
  { id: 'V12', label: 'Inventories and stocks-to-use', primaryDomain: 'ECONOMY', candidateDomains: ['ECONOMY'], candidateLayer: 'MARKET', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve commodity, geography, reporting period and stock definition.' },
  { id: 'V13', label: 'Conflict and protest events', primaryDomain: 'GEOPOLITICAL', candidateDomains: ['GEOPOLITICAL', 'INSTITUTIONAL'], candidateLayer: 'GOVERNANCE', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Separate occurrence, event coding, actor attribution and intensity.' },
  { id: 'V14', label: 'Trade restrictions, sanctions and export controls', primaryDomain: 'INSTITUTIONAL', candidateDomains: ['INSTITUTIONAL', 'GEOPOLITICAL'], candidateLayer: 'GOVERNANCE', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Preserve issuing authority, legal status, scope and effective dates.' },
  { id: 'V15', label: 'Diplomatic interactions by dyad', primaryDomain: 'GEOPOLITICAL', candidateDomains: ['GEOPOLITICAL'], candidateLayer: 'GOVERNANCE', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Reported interaction is not a direct measure of intent or hostility.' },
  { id: 'V16', label: 'Attention and narrative tone', primaryDomain: 'MEMETIC', candidateDomains: ['MEMETIC'], candidateLayer: 'ATTENTION', ontologyGap: null, admission: 'CANDIDATE_ONLY', note: 'Not a measure of individual affect, belief, comprehension or exposure.' },
  { id: 'V17', label: 'Displacement and migration', primaryDomain: null, candidateDomains: ['BIO', 'CULTURAL', 'INSTITUTIONAL'], candidateLayer: 'PHYSICAL', ontologyGap: 'SOCIAL_DEMOGRAPHIC_DOMAIN_NOT_DEFINED', admission: 'CANDIDATE_ONLY', note: 'Preserve flow versus stock, origin/destination and population denominator.' },
];

export type AtlasObservationStatus = 'OBSERVED' | 'ESTIMATED' | 'FORECAST' | 'STALE' | 'MISSING' | 'DEGRADED' | 'SIMULATED';

export type AtlasObservationAdmissionInput = {
  indicatorId: string;
  sourceId: string;
  sourceVersion: string;
  accessBasis: string;
  observedAt: string;
  publishedAt: string;
  ingestedAt: string;
  geography: string;
  nativeValue: number;
  nativeUnit: string;
  denominator: string | null;
  polarity: 'HIGHER_IS_MORE_PRESSURE' | 'HIGHER_IS_LESS_PRESSURE' | 'NON_DIRECTIONAL';
  transformId: string;
  transformVersion: string;
  referenceBaseline: string;
  normalizedValue: number;
  status: AtlasObservationStatus;
  evidenceRef: string;
};

export function validateAtlasObservationAdmission(input: AtlasObservationAdmissionInput) {
  const indicator = ATLAS_INDICATORS.find((item) => item.id === input.indicatorId);
  const errors: string[] = [];

  if (!indicator) errors.push('ATLAS_INDICATOR_UNKNOWN');
  if (indicator && !indicator.primaryDomain) errors.push('ATLAS_PRIMARY_DOMAIN_UNRESOLVED');
  if (indicator?.ontologyGap) errors.push(`ATLAS_ONTOLOGY_GAP:${indicator.ontologyGap}`);
  if (!input.sourceId.trim()) errors.push('ATLAS_SOURCE_ID_MISSING');
  if (!input.sourceVersion.trim()) errors.push('ATLAS_SOURCE_VERSION_MISSING');
  if (!input.accessBasis.trim()) errors.push('ATLAS_ACCESS_BASIS_MISSING');
  if (!input.observedAt.trim() || !Number.isFinite(Date.parse(input.observedAt))) errors.push('ATLAS_OBSERVED_AT_INVALID');
  if (!input.publishedAt.trim() || !Number.isFinite(Date.parse(input.publishedAt))) errors.push('ATLAS_PUBLISHED_AT_INVALID');
  if (!input.ingestedAt.trim() || !Number.isFinite(Date.parse(input.ingestedAt))) errors.push('ATLAS_INGESTED_AT_INVALID');
  if (!input.geography.trim()) errors.push('ATLAS_GEOGRAPHY_MISSING');
  if (!Number.isFinite(input.nativeValue)) errors.push('ATLAS_NATIVE_VALUE_INVALID');
  if (!input.nativeUnit.trim()) errors.push('ATLAS_NATIVE_UNIT_MISSING');
  if (!input.transformId.trim() || !input.transformVersion.trim()) errors.push('ATLAS_TRANSFORM_UNVERSIONED');
  if (!input.referenceBaseline.trim()) errors.push('ATLAS_REFERENCE_BASELINE_MISSING');
  if (!Number.isFinite(input.normalizedValue) || input.normalizedValue < 0 || input.normalizedValue > 1) errors.push('ATLAS_NORMALIZED_VALUE_OUT_OF_RANGE');
  if (input.status !== 'OBSERVED') errors.push('ATLAS_NON_OBSERVED_STATUS_NOT_ADMITTED');
  if (!input.evidenceRef.trim()) errors.push('ATLAS_EVIDENCE_REFERENCE_MISSING');

  const normalization: WorldSpectNormalization | null = errors.length === 0
    ? {
        nativeValue: input.nativeValue,
        nativeUnit: input.nativeUnit,
        normalizedValue: input.normalizedValue,
        normalizedUnit: '0..1',
        transformId: input.transformId,
        transformVersion: input.transformVersion,
        referenceBaseline: input.referenceBaseline,
        polarity: input.polarity,
        status: 'VERIFIED',
      }
    : null;

  return {
    admissible: errors.length === 0,
    errors,
    indicator: indicator ?? null,
    primaryDomain: indicator?.primaryDomain ?? null,
    normalization,
    epistemicStatus: 'CONTRACT_VALIDATION_ONLY' as const,
  };
}
