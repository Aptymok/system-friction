import { NextResponse } from 'next/server';
import { readWorldSpectTemporalScreen } from '@/world/spect/vector-store';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { WORLDSPECT_DOMAINS, type WorldSpectVector } from '@/world/spect/vector-contract';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';
import { derivePersistedWorldSpectSnapshot, screenWorldSpectTemporalSignals, comparableWorldVectors, type PersistedWorldSpectSource } from '@/world/spect/persisted-source-aggregator';

export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;

type SourceLike = PersistedWorldSpectSource;

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}

function numeric(value: unknown): number | null {
  if (value === null || typeof value === 'undefined') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function toSources(value: unknown): SourceLike[] {
  return rows(value).map((source) => ({
    key: String(source.key ?? source.id ?? 'unknown_source'),
    label: typeof source.label === 'string' ? source.label : undefined,
    value: numeric(source.value),
    nti: numeric(source.nti),
    weight: numeric(source.weight),
    simulated: source.simulated === true,
    error: typeof source.error === 'string' ? source.error : null,
    mihm_var: typeof source.mihm_var === 'string' ? source.mihm_var : null,
  }));
}

function classifyRegime(wsi: number, nti: number) {
  if (wsi >= 0.65 || nti >= 0.7) return 'CRITICAL';
  if (wsi >= 0.38 || nti >= 0.42) return 'TENSION';
  return 'LOW';
}

function opportunityFor(vector: WorldSpectVector) {
  const trust = clamp01(Number(vector.trust));
  const persistence = clamp01(Number(vector.persistence));
  const degradation = clamp01(Number(vector.degradation));
  const value = clamp01(Number(vector.value));
  return Number((trust * 0.28 + persistence * 0.34 + value * 0.2 + (1 - degradation) * 0.18).toFixed(4));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const compact=url.searchParams.get('view')==='field';
  if(compact){
    const history=await readWorldSpectTemporalScreen();
    return NextResponse.json({ok:history.readPlane!=='UNAVAILABLE',screen:history.screen},{headers:{'cache-control':'no-store'}});
  }
  const requested=Number(url.searchParams.get('limit')??60);
  const limit=Math.min(120,Math.max(5,Number.isFinite(requested)?Math.floor(requested):60));
  const service = createServiceSupabaseClient();

  const { data, error } = await service
    .from('worldspect_snapshots')
    .select('id, observed_at, created_at, sources, raw_payload, degraded_sources, wsi, nti, source_state, adapter_status, ingest_mode, snapshot_hash')
    .order('observed_at', { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ ok: false, status: 'history_unavailable', reason: error.message, timeline: [] }, { status: 200 });
  }

  const timeline = rows(data).filter(row=>typeof row.id==='string'&&typeof row.observed_at==='string'&&Number.isFinite(Date.parse(row.observed_at))).map((row) => {
    const observedAt = String(row.observed_at);
    const sources = toSources(row.sources);
    const withheld=isWorldPressureWithheld(sources,row.raw_payload);
    if(withheld)return {id:String(row.id),observed_at:observedAt,created_at:row.created_at??null,snapshot_hash:row.snapshot_hash??null,
      derivation_basis:null,pressure_admission:'WITHHELD_PENDING_VALIDATION',regime:'UNAVAILABLE',wsi:null,nti:null,sourceCoverage:0,activeCount:0,dominant_attractor:null,emergent:[],degraded:[],opportunities:[],vectors:[] as WorldSpectVector[]};
    const rawObservations = record(row.raw_payload).observations;
    const derivation = derivePersistedWorldSpectSnapshot({ sources, observedAt, rawObservations });
    // Preserve source history in storage; do not reuse unvalidated numeric fields as longitudinal evidence.
    const { indexes } = derivation;
    const vectors=derivation.vectors;
    const active = vectors.filter((vector) => vector.source_count > 0);
    const wsi = clamp01(derivation.basis === 'CANONICAL_RAW_OBSERVATIONS' ? indexes.wsi : numeric(row.wsi) ?? indexes.wsi);
    const nti = clamp01(derivation.basis === 'CANONICAL_RAW_OBSERVATIONS' ? indexes.nti : numeric(row.nti) ?? indexes.nti);
    const dominant = [...active].sort((a, b) => b.persistence - a.persistence)[0] ?? null;
    const opportunities = active
      .map((vector) => ({
        domain: vector.domain,
        score: opportunityFor(vector),
        basis: {
          value: vector.value,
          trust: vector.trust,
          persistence: vector.persistence,
          degradation: vector.degradation,
          source_count: vector.source_count,
        },
      }))
      .sort((a, b) => b.score - a.score);
    const emergent = active.filter((vector) => vector.persistence >= 0.45 && vector.trust < 0.58).map((vector) => vector.domain);
    const degraded = vectors.filter((vector) => vector.source_count === 0 || vector.degradation >= 0.55).map((vector) => vector.domain);
    return {
      id: String(row.id ?? ''),
      observed_at: observedAt,
      derivation_basis: derivation.basis,
      created_at:row.created_at??null,snapshot_hash:row.snapshot_hash??null,
      pressure_admission:'SOURCE_PANEL_NOT_SUBJECT_TO_THIS_GATE',
      regime: active.length ? classifyRegime(wsi, nti) : 'UNAVAILABLE',
      wsi: active.length ? Number(wsi.toFixed(4)) : null,
      nti: active.length ? Number(nti.toFixed(4)) : null,
      sourceCoverage: Number((active.length / Math.max(1, WORLDSPECT_DOMAINS.length)).toFixed(4)),
      activeCount: active.length,
      dominant_attractor: dominant ? {
        domain: dominant.domain,
        persistence: dominant.persistence,
        trust: dominant.trust,
        value: dominant.value,
      } : null,
      emergent,
      degraded,
      opportunities: opportunities.slice(0, 5),
      vectors,
    };
  }).reverse();

  const latest = timeline[timeline.length - 1] ?? null;
  const previous = timeline[timeline.length - 2] ?? null;
  const temporalScreen=screenWorldSpectTemporalSignals(timeline.flatMap(item=>item.derivation_basis?[{...item,derivation_basis:item.derivation_basis}]:[]));
  const regimeChanged = Boolean(latest && previous && latest.activeCount && previous.activeCount && latest.regime !== previous.regime);
  const vectorDeltas = latest && previous
    ? latest.vectors.map((vector) => {
      const old = previous.vectors.find((item) => item.domain === vector.domain);
      const comparable=latest.derivation_basis===previous.derivation_basis&&Date.parse(latest.observed_at)>Date.parse(previous.observed_at)&&comparableWorldVectors(vector,old);
      return {
        domain: vector.domain,
        persistence_delta: comparable&&old?Number((vector.persistence-old.persistence).toFixed(4)):null,
        degradation_delta: comparable&&old?Number((vector.degradation-old.degradation).toFixed(4)):null,
        opportunity_delta: comparable&&old?Number((opportunityFor(vector)-opportunityFor(old)).toFixed(4)):null,
      };
    })
    : [];

  return NextResponse.json({
    ok: true,
    status: timeline.some(item=>item.activeCount>0)?'observed':timeline.length?'recorded_history_pressure_withheld':'no_history',
    count: timeline.length,
    latest,
    previous,
    regimeChanged,
    vectorDeltas,
    temporalScreen,
    timeline,
    explanation: 'Longitudinal archive identities are persisted records, not proof of historical version availability. Pressure is withheld without admitted inputs; no synthetic snapshots are generated.',
  });
}