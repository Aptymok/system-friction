import 'server-only';

import { readObservatoryGoldState } from '@/world/observatory/gold/observatoryGoldAdapter';
import type { ObservatoryGoldState, ObservatoryGoldTrend } from '@/world/observatory/gold/observatoryGoldState';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';
import { getWorldSpectPublicHistoryRead, readWorldSpectContextAtCutoff } from '@/world/spect/snapshotStore';
import { selectPersistedDomainReading } from '@/world/spect/vector-aggregator';
import type { WorldSpectDomain } from '@/world/spect/vector-contract';

const HORIZON_DAYS = 90;
const HISTORY_LIMIT = 120;

const DOMAIN_LABELS: Record<string, string> = {
  CULTURAL: 'cultural',
  MEMETIC: 'memética',
  AFFECTIVE: 'afectiva',
  TECH: 'tecnológica',
  GEO_DIGITAL: 'geodigital',
  ECONOMY: 'económica',
  GEOPOLITICAL: 'geopolítica',
  INSTITUTIONAL: 'institucional',
  CLIMATE: 'climática',
  BIO: 'biológica',
};

type Row = Record<string, unknown>;

type PublicHistoryRow = {
  observedAt: string;
  createdAt: string;
  sourceState: string;
  confidence: number | null;
  wsi: number | null;
  nti: number | null;
  ingestMode: string;
  sources: Row[];
};

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : [];
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function numeric(value: unknown): number | null {
  if (value === null || typeof value === 'undefined' || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function normalize(value: unknown): number | null {
  const parsed = numeric(value);
  if (parsed === null) return null;
  return clamp01(parsed > 1 ? parsed / 100 : parsed);
}

function sourceDomain(source: Row) {
  const explicit = text(source.domain ?? source.mihm_var).toUpperCase().replace(/[\s-]+/g, '_');
  if (DOMAIN_LABELS[explicit]) return explicit;

  const key = text(source.key).toLowerCase();
  if (key.startsWith('cultural_')) return 'CULTURAL';
  if (key.startsWith('memetic_')) return 'MEMETIC';
  if (key.startsWith('affective_')) return 'AFFECTIVE';
  if (key.startsWith('tech_')) return 'TECH';
  if (key.startsWith('geo_digital_')) return 'GEO_DIGITAL';
  if (key.startsWith('economy_')) return 'ECONOMY';
  if (key.startsWith('geopolitical_')) return 'GEOPOLITICAL';
  if (key.startsWith('institutional_')) return 'INSTITUTIONAL';
  if (key.startsWith('climate_')) return 'CLIMATE';
  if (key.startsWith('bio_')) return 'BIO';

  const label = `${key} ${text(source.label)}`.toLowerCase();
  if (/meme|viral|attention|narrative/.test(label)) return 'MEMETIC';
  if (/affect|sentiment|emotion|mood/.test(label)) return 'AFFECTIVE';
  if (/music|culture|artist|media/.test(label)) return 'CULTURAL';
  if (/geo.?digital|platform|network|traffic|search/.test(label)) return 'GEO_DIGITAL';
  if (/tech|ai|model|compute|software|code/.test(label)) return 'TECH';
  if (/market|econom|price|inflation|finance|gdp/.test(label)) return 'ECONOMY';
  if (/war|geopolit|border|election/.test(label)) return 'GEOPOLITICAL';
  if (/institution|governance|law|regulat/.test(label)) return 'INSTITUTIONAL';
  if (/climate|weather|carbon|temperature|water/.test(label)) return 'CLIMATE';
  if (/bio|health|medical|organism|species/.test(label)) return 'BIO';
  return null;
}

function publicSourceObservation(snapshotObservedAt: string, source: Row) {
  const key = text(source.key);
  const domain = sourceDomain(source);
  const value = normalize(source.value);
  if (!key || !domain || value === null || source.simulated === true || text(source.error)) return null;
  const raw = record(source.raw);
  return {
    ref: `worldspect-source:${snapshotObservedAt}:${key}`,
    key,
    label: text(source.label) || null,
    domain,
    provider: text(raw.provider) || null,
    value,
    unit: text(source.unit) || null,
    nti: normalize(source.nti),
    weight: normalize(source.weight),
    layer: text(source.layer) || null,
    status: text(source.status) || null,
    trust: normalize(source.trust ?? source.nti),
    degradation: normalize(source.degradation),
    observedAt: text(source.ts, snapshotObservedAt),
  };
}

function buildPublicWorldReconstructibility(
  vectors: ObservatoryGoldState['vectors'],
  history: PublicHistoryRow[],
): NonNullable<ObservatoryGoldState['reconstructibility']> {
  const latest = history.at(-1) ?? null;
  const tolerance = 0.0001;
  const vectorResults = vectors.map((vector) => {
    const readings = latest
      ? vector.domainKeys
        .map((domain) => selectPersistedDomainReading(domain as WorldSpectDomain, latest.sources))
        .filter((reading): reading is NonNullable<typeof reading> => reading !== null)
      : [];
    const selectedSourceKeys = new Set(readings.flatMap((reading) => reading.sourceKeys));
    const observations = latest
      ? latest.sources
        .filter((source) => selectedSourceKeys.has(text(source.key)))
        .map((source) => publicSourceObservation(latest.observedAt, source))
        .filter((item): item is NonNullable<ReturnType<typeof publicSourceObservation>> => item !== null)
      : [];
    const reconstructedValue = readings.length
      ? Number((readings.reduce((sum, reading) => sum + reading.value, 0) / readings.length).toFixed(4))
      : null;
    const matchesPublishedValue = reconstructedValue === null
      ? null
      : Math.abs(reconstructedValue - vector.value) <= tolerance;
    const sourceCountsMatch = readings.reduce((sum, reading) => sum + reading.sourceCount, 0) === vector.sourceCount;
    const state = vector.active
      && observations.length > 0
      && sourceCountsMatch
      && matchesPublishedValue === true
      ? 'RECONSTRUCTIBLE_TO_NORMALIZED_SOURCE' as const
      : 'EVIDENCE_NOT_PUBLICLY_RECONSTRUCTIBLE' as const;

    return {
      vectorId: vector.id,
      state,
      derivation: 'CANONICAL_LAYER_PRIORITY_MEAN' as const,
      publishedValue: vector.value,
      reconstructedValue,
      tolerance,
      matchesPublishedValue,
      declaredSourceCount: vector.sourceCount,
      publicSourceCount: observations.length,
      observations,
      upstreamRawState: 'NOT_PUBLICLY_EXPOSED' as const,
      limitations: [
        'The published vector is reconstructible only to normalized usable source inputs exposed here.',
        'Provider raw payloads and provider-specific normalization transforms are not exposed by this public projection.',
      ],
    };
  });
  const activeResults = vectorResults.filter((item) => vectors.find((vector) => vector.id === item.vectorId)?.active);
  const reconstructibleCount = activeResults.filter((item) => item.state === 'RECONSTRUCTIBLE_TO_NORMALIZED_SOURCE').length;

  return {
    contract: 'SFI-PUBLIC-WORLD-RECONSTRUCTIBILITY-1.0',
    state: reconstructibleCount > 0 ? 'PARTIAL' : 'EVIDENCE_NOT_PUBLICLY_RECONSTRUCTIBLE',
    sourceSnapshotObservedAt: latest?.observedAt ?? null,
    vectors: vectorResults,
    limitations: [
      'Normalized source inputs are public evidence for the vector calculation; they are not the providers raw payloads.',
      'Where a vector cannot be reproduced from the exposed normalized inputs, the state remains EVIDENCE_NOT_PUBLICLY_RECONSTRUCTIBLE rather than being inferred.',
    ],
  };
}

function domainValue(snapshot: PublicHistoryRow, domains: string[]) {
  const values = domains
    .map((domain) => selectPersistedDomainReading(domain as WorldSpectDomain, snapshot.sources)?.value ?? null)
    .filter((value): value is number => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function firstAndLast(values: Array<number | null>) {
  const observed = values.filter((value): value is number => value !== null);
  return observed.length > 1 ? { first: observed[0], last: observed.at(-1) as number } : null;
}

function delta(values: Array<number | null>) {
  const pair = firstAndLast(values);
  return pair ? Number((pair.last - pair.first).toFixed(4)) : null;
}

function trendFromDelta(value: number | null): ObservatoryGoldTrend | 'unavailable' {
  if (value === null) return 'unavailable';
  if (value > 0.025) return 'up';
  if (value < -0.025) return 'down';
  return 'stable';
}

function joinSpanish(items: string[]) {
  if (!items.length) return 'ningún dominio verificable';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} y ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

function pressureBand(value: number) {
  if (value >= 0.8) return 'muy alta';
  if (value >= 0.65) return 'alta';
  if (value >= 0.45) return 'moderada';
  return 'baja';
}

function tensionMeaning(value: number) {
  if (value >= 0.78) return 'crítica';
  if (value >= 0.56) return 'alta';
  if (value >= 0.32) return 'media';
  return 'baja';
}

function metricMovement(label: string, value: number | null) {
  if (value === null) return `${label} todavía no tiene dos puntos comparables`;
  if (Math.abs(value) < 0.01) return `${label} se mantiene prácticamente estable`;
  return `${label} ${value > 0 ? 'aumentó' : 'disminuyó'} ${Math.abs(value).toFixed(3)}`;
}

function buildPlainLanguageSummary(state: ObservatoryGoldState) {
  const active = state.vectors
    .filter((vector) => vector.active)
    .sort((a, b) => b.value - a.value);
  const leaders = active.slice(0, 3);
  const leaderText = joinSpanish(leaders.map((vector) => `${vector.label.toLowerCase()} (${vector.value.toFixed(3)})`));
  const tensionLabel = tensionMeaning(state.wsv.tension);
  const confidence = state.dailyReading.confidence;
  const confidenceText = confidence === null
    ? 'La confianza de la lectura no está disponible.'
    : `La confianza observable es ${(confidence * 100).toFixed(0)}%, por lo que la lectura debe usarse como orientación del campo y no como pronóstico.`;
  const longitudinalText = state.longitudinal.sampleCount > 1
    ? `En ${state.longitudinal.sampleCount} observaciones del horizonte, ${metricMovement('el WSV', state.longitudinal.deltas.wsi)} y ${metricMovement('la tensión NTI', state.longitudinal.deltas.nti)}.`
    : 'Existe una observación actual, pero aún no hay dos puntos accesibles para comparar su trayectoria.';

  return `En lenguaje normal: un WSV de ${state.wsv.globalIndex.toFixed(3)} indica que la configuración actual del mundo presenta una persistencia elevada; no significa ${Math.round(state.wsv.globalIndex * 100)}% de bienestar ni ${Math.round(state.wsv.globalIndex * 100)}% de probabilidad de crisis. El régimen ${state.wsv.regime} corresponde a una tensión ${tensionLabel}: varias presiones relevantes coexisten sin una resolución estable. La mayor concentración observable está en las capas ${leaderText}. ${longitudinalText} ${confidenceText}`;
}

function goldDomain(domainKey: string): ObservatoryGoldState['highlightedSignals'][number]['domain'] {
  if (/TECH|DIGITAL/.test(domainKey)) return 'tec';
  if (/GEO/.test(domainKey)) return 'geo';
  if (/ECON/.test(domainKey)) return 'eco';
  if (/AFFECT|MEMETIC/.test(domainKey)) return 'soc';
  if (/INSTITUTION/.test(domainKey)) return 'pol';
  if (/BIO/.test(domainKey)) return 'bio';
  if (/CLIMATE/.test(domainKey)) return 'clima';
  return 'cultural';
}

async function readLightweightHistory(): Promise<PublicHistoryRow[]> {
  const read = await getWorldSpectPublicHistoryRead({ days: HORIZON_DAYS, limit: HISTORY_LIMIT });
  if (read.readPlane === 'UNAVAILABLE') {
    throw new Error(`worldspect_public_history_failed:${read.primaryDiagnostic ?? 'read_plane_unavailable'}`);
  }

  return read.data
    .map((item): PublicHistoryRow => {
      const withheld=isWorldPressureWithheld(rows(item.sources));
      return ({
      observedAt: text(item.observed_at ?? item.created_at),
      createdAt: text(item.created_at),
      sourceState: text(item.source_state, 'unknown'),
      confidence: withheld?null:normalize(item.confidence),
      wsi: withheld?null:normalize(item.wsi),
      nti: withheld?null:normalize(item.nti),
      ingestMode: text(item.ingest_mode, 'unknown'),
      sources: withheld?[]:rows(item.sources),
    });})
    .filter((item) => item.observedAt)
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt));
}

// The legacy Gold presentation contract uses numerical placeholders. Its
// public scientific projection must explicitly admit or withhold pressure.
type NullablePressure<T> = { [K in keyof T]: T[K] extends number ? number|null : T[K] };
type PublicObservatoryState=Omit<ObservatoryGoldState,'wsv'|'dailyReading'|'vectors'|'reconstructibility'|'globalMap'|'longitudinal'> & {
  wsv:NullablePressure<ObservatoryGoldState['wsv']>;
  dailyReading:Omit<ObservatoryGoldState['dailyReading'],'stability'|'tensionIndex'>&{stability:ObservatoryGoldState['dailyReading']['stability']|null;tensionIndex:number|null};
  vectors:Array<Omit<ObservatoryGoldState['vectors'][number],'value'>&{value:number|null}>;
  reconstructibility?:Omit<NonNullable<ObservatoryGoldState['reconstructibility']>,'vectors'>&{vectors:Array<Omit<NonNullable<ObservatoryGoldState['reconstructibility']>['vectors'][number],'publishedValue'>&{publishedValue:number|null}>};
  globalMap:Omit<ObservatoryGoldState['globalMap'],'tensionIntensityMin'|'tensionIntensityMax'>&{tensionIntensityMin:number|null;tensionIntensityMax:number|null};
  longitudinal:ObservatoryGoldState['longitudinal']&{storedFrameCount:number};
  pressureAdmission?:'WITHHELD_NO_ADMITTED_INPUT';
  nativeContext?:Awaited<ReturnType<typeof readWorldSpectContextAtCutoff>>;
};
export async function readPublicObservatoryState(): Promise<PublicObservatoryState> {
  const [baseState, historyResult] = await Promise.all([
    readObservatoryGoldState(),
    readLightweightHistory()
      .then((history) => ({ history, error: null as string | null }))
      .catch((error) => ({
        history: [] as PublicHistoryRow[],
        error: error instanceof Error ? error.message : 'worldspect_public_history_failed',
      })),
  ]);

  let history = historyResult.history;
  if(isWorldPressureWithheld(history.flatMap(row=>row.sources))){
    const nativeContext=await readWorldSpectContextAtCutoff(new Date().toISOString());
    const points=history.map(row=>({observedAt:row.observedAt,wsi:null,nti:null,confidence:null,sourceState:row.sourceState,ingestMode:row.ingestMode}));
    const message=`${nativeContext.sources.length?'Hay contexto nativo registrado; su autenticidad externa no queda demostrada por este recibo.':'No se recuperó contexto nativo verificable en este corte.'} No hay una medición de presión WSV/NTI admitida; no puede inferirse estabilidad, crisis ni trayectoria de presión.`;
    const vectors=baseState.vectors.map(vector=>({...vector,active:false,value:null,persistence:null,volatility:null,trust:null,confidence:null,sourceCount:0,observedAt:null,sourceState:'PRESSURE_WITHHELD',delta:null,trend:'unavailable' as const}));
    const limits=[...baseState.provenance.limits,'worldspect_pressure_admission_withheld',...(historyResult.error?[historyResult.error]:[])];
    return {...baseState,systemState:'degraded',pressureAdmission:'WITHHELD_NO_ADMITTED_INPUT',nativeContext,publicContract:{...baseState.publicContract,sourceState:nativeContext.sources.length?'NATIVE_CONTEXT_ONLY':'PRESSURE_UNAVAILABLE',observedAt:nativeContext.observedAt},
      wsv:{globalIndex:null,coherence:null,resilience:null,alignment:null,tension:null,regime:'PRESSURE_WITHHELD'},vectors,
      longitudinal:{...baseState.longitudinal,sampleCount:0,storedFrameCount:points.length,points,firstObservedAt:null,lastObservedAt:null,deltas:{wsi:null,nti:null,confidence:null}},
      reconstructibility:{contract:'SFI-PUBLIC-WORLD-RECONSTRUCTIBILITY-1.0',state:'EVIDENCE_NOT_PUBLICLY_RECONSTRUCTIBLE',sourceSnapshotObservedAt:history.at(-1)?.observedAt??null,vectors:vectors.map(v=>({vectorId:v.id,state:'EVIDENCE_NOT_PUBLICLY_RECONSTRUCTIBLE',derivation:'CANONICAL_LAYER_PRIORITY_MEAN',publishedValue:null,reconstructedValue:null,tolerance:0.0001,matchesPublishedValue:null,declaredSourceCount:0,publicSourceCount:0,observations:[],upstreamRawState:'NOT_PUBLICLY_EXPOSED',limitations:['No admitted pressure input.']})),limitations:['Native context is not a pressure measurement.']},
      explanation:{title:'MEDICIÓN DE PRESIÓN NO ADMITIDA',body:message,methodologyAvailable:true},highlightedSignals:[],worldTensions:[],regionalTensions:[],globalMap:{tensionIntensityMin:null,tensionIntensityMax:null,nodes:[],flows:[]},
      dailyReading:{...baseState.dailyReading,title:'Contexto nativo; presión no admitida',summary:message,tensionIndex:null,stability:null,confidence:null,evidenceCount:nativeContext.sources.length,evidence:nativeContext.sources.map(s=>`${s.sourceId}: native context`),limits},
      timeline:points.slice(-8).map((point,index,list)=>({time:point.observedAt.slice(5,10),title:'REGISTRO ARCHIVADO',description:'WSV n/d · NTI n/d · presión no admitida',active:index===list.length-1})),provenance:{...baseState.provenance,limits}};
  }
  if (!history.length && baseState.publicContract.observedAt) {
    history = [{
      observedAt: baseState.publicContract.observedAt,
      createdAt: baseState.generatedAt,
      sourceState: baseState.publicContract.sourceState,
      confidence: baseState.dailyReading.confidence,
      wsi: baseState.wsv.globalIndex,
      nti: baseState.wsv.tension,
      ingestMode: 'current_state_fallback',
      sources: [],
    }];
  }

  const points: ObservatoryGoldState['longitudinal']['points'] = history.map((item) => ({
    observedAt: item.observedAt,
    wsi: item.wsi,
    nti: item.nti,
    confidence: item.confidence,
    sourceState: item.sourceState,
    ingestMode: item.ingestMode,
  }));

  const vectors: ObservatoryGoldState['vectors'] = baseState.vectors.map((vector) => {
    const values = history.map((snapshot) => domainValue(snapshot, vector.domainKeys));
    const historicalDelta = delta(values);
    return {
      ...vector,
      delta: historicalDelta,
      trend: trendFromDelta(historicalDelta),
    };
  });

  const reconstructibility = buildPublicWorldReconstructibility(vectors, history);

  const firstObservedAt = points[0]?.observedAt ?? null;
  const lastObservedAt = points.at(-1)?.observedAt ?? null;
  const longitudinal: PublicObservatoryState['longitudinal'] = {
    horizonDays: HORIZON_DAYS,
    sampleCount: points.length,
    storedFrameCount: points.length,
    firstObservedAt,
    lastObservedAt,
    points,
    deltas: {
      wsi: delta(points.map((point) => point.wsi)),
      nti: delta(points.map((point) => point.nti)),
      confidence: delta(points.map((point) => point.confidence)),
    },
  };

  const stateWithHistory: ObservatoryGoldState = {
    ...baseState,
    longitudinal,
    vectors,
    reconstructibility,
    highlightedSignals: vectors
      .filter((vector) => vector.active)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((vector) => ({
        time: (vector.observedAt ?? baseState.generatedAt).slice(11, 16),
        label: `${vector.label}: presión ${pressureBand(vector.value)} · valor ${vector.value.toFixed(3)} · confianza ${vector.confidence === null ? 'n/d' : vector.confidence.toFixed(2)}`,
        domain: goldDomain(vector.domainKeys[0] ?? ''),
        intensity: vector.value,
      })),
    timeline: points.slice(-8).map((point, index, list) => ({
      time: point.observedAt.slice(5, 10),
      title: point.sourceState.toUpperCase(),
      description: `WSV ${point.wsi === null ? 'n/d' : point.wsi.toFixed(2)} · NTI ${point.nti === null ? 'n/d' : point.nti.toFixed(2)} · confianza ${point.confidence === null ? 'n/d' : point.confidence.toFixed(2)}`,
      active: index === list.length - 1,
    })),
    provenance: {
      ...baseState.provenance,
      basedOn: Array.from(new Set([...baseState.provenance.basedOn, 'worldspect_snapshots:shared_cached_lightweight_public_history'])),
      degradedSources: historyResult.error
        ? Array.from(new Set([...baseState.provenance.degradedSources, 'worldspect_public_history']))
        : baseState.provenance.degradedSources.filter((item) => item !== 'getWorldSpectPublicHistory'),
      limits: Array.from(new Set([
        ...baseState.provenance.limits.filter((item) => item !== 'worldspect_recent_snapshots_unavailable'),
        ...(historyResult.error ? [`La serie longitudinal no pudo recuperarse en esta ejecución: ${historyResult.error}`] : []),
      ])),
    },
  };

  const plainSummary = buildPlainLanguageSummary(stateWithHistory);
  const evidence = stateWithHistory.dailyReading.evidence
    .filter((item) => !item.includes('observaciones persistidas dentro de'));

  return {
    ...stateWithHistory,
    longitudinal,
    explanation: {
      ...stateWithHistory.explanation,
      title: 'EN LENGUAJE NORMAL',
      body: plainSummary,
    },
    dailyReading: {
      ...stateWithHistory.dailyReading,
      title: stateWithHistory.vectors
        .filter((vector) => vector.active)
        .sort((a, b) => b.value - a.value)[0]
        ? `${stateWithHistory.vectors.filter((vector) => vector.active).sort((a, b) => b.value - a.value)[0].label} concentra la mayor presión observable`
        : stateWithHistory.dailyReading.title,
      summary: /Contexto externo disponible|Presiones:|value=|sources=/.test(stateWithHistory.dailyReading.summary)
        ? plainSummary
        : stateWithHistory.dailyReading.summary,
      evidenceCount: stateWithHistory.vectors.reduce((sum, vector) => sum + vector.sourceCount, 0) + longitudinal.sampleCount,
      evidence: [
        ...evidence,
        `${longitudinal.sampleCount} observaciones recuperadas mediante consulta longitudinal ligera dentro de ${HORIZON_DAYS} días`,
      ],
      limits: stateWithHistory.provenance.limits,
    },
  };
}
