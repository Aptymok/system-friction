import type { WorldSpectSource } from '../../../packages/api-contracts/src'
import { legacyWorldSpectNormalization, type SourceObservation } from './source-adapter-contract'
import { deriveWorldSpectSourceHealth } from './contract'
import { recordWorldSpectPostObservationCognitiveSpineContrast } from './cognitiveSpineContrast'
import { upsertWorldSpectSnapshot } from './snapshotStore'
import { aggregateWorldSpect } from './vector-aggregator'
import { WORLDSPECT_SOURCE_ADMISSION_CONTRACT, isAdmittedWorldContext, isRetrospectiveWorldPayload } from './source-registry'
import { getWorldSpectPublicAdapters } from './adapters/publicAdapters'
import { readWorldSpectTemporalScreen } from './vector-store'
import { deriveWorldObserverAttention } from './persisted-source-aggregator'
import { appendEpistemicEvent } from '@/memory/events/eventStore'
import { createServiceSupabaseClient } from '@/integrations/supabase/server'
import { executeAbortableQuery } from '@/integrations/supabase/abortableQuery'
import { createHash } from 'node:crypto'

import { WORLDSPECT_ATTENTION_EVENT as WORLD_ATTENTION_EVENT } from './vector-contract';

function attentionEventId(hash:string,signature:string) {
  const h=createHash('sha256').update(JSON.stringify([WORLD_ATTENTION_EVENT,hash,signature])).digest('hex').slice(0,32);
  return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
}

/** Follow the committed observation, not a timer or a visitor's read.
 * Same snapshot/attention class: no duplicate event or new model usage. */
async function observeWorldAttention(snapshotId:string,snapshotHash:string,observedAt:string) {
  const history=await readWorldSpectTemporalScreen();
  if(history.readPlane!=='SUPABASE'||history.screen.snapshotId!==snapshotId||history.snapshotHash!==snapshotHash)
    return {status:'MATCHING_PRIMARY_HISTORY_UNAVAILABLE',persisted:false};
  const attention=deriveWorldObserverAttention(history.screen,history.vectors);
  const db=createServiceSupabaseClient();
  const previous=await executeAbortableQuery(db.from('epistemic_events')
    .select('event_id,occurred_at,signature:payload->>signature').eq('event_name',WORLD_ATTENTION_EVENT)
    .order('sequence',{ascending:false}).limit(1).maybeSingle());
  if(previous.error)return {status:'ATTENTION_HISTORY_UNAVAILABLE',persisted:false};
  if(previous.data&&Date.parse(previous.data.occurred_at)>Date.parse(observedAt))
    return {status:'OLDER_MEASUREMENT_SKIPPED',persisted:false};
  if(previous.data?.signature===attention.signature)
    return {status:'UNCHANGED',persisted:false,eventId:previous.data.event_id};
  const eventId=attentionEventId(snapshotHash,attention.signature);
  const event=await appendEpistemicEvent({
    eventId,eventName:WORLD_ATTENTION_EVENT,logbookId:'WORLDSPECT',returnMode:'receipt',
    occurredAt:observedAt,epistemicClass:'derived',confidence:null,
    source:{sourceId:'WorldSpect',sourceType:'post_observation_screen'},
    lineage:[...new Set([snapshotId,...history.screen.signals.flatMap(signal=>signal.snapshotIds)])],
    payload:{contract:'SFI-WORLDSPECT-ATTENTION-1.0',snapshotId,snapshotHash,observedAt,
      ...attention,screen:history.screen,requiresRootDecision:false,externalAction:false,
      boundary:'Declared temporal screen and scale-limit diagnostics. No calibration, confirmed phenomenon, intervention, evidence admission, canon or empirical RETURN.'},
  });
  if(event.ok&&event.data.event_id===eventId)return {status:'RECORDED',persisted:true,eventId};
  // A concurrent retry may have recorded this deterministic ID.
  const confirmed=await executeAbortableQuery(db.from('epistemic_events').select('event_id').eq('event_id',eventId).maybeSingle());
  return confirmed.data?.event_id===eventId?{status:'ALREADY_RECORDED',persisted:false,eventId}:{status:'NOTICE_WRITE_UNCONFIRMED',persisted:false};
}


type WorldSpectIngestMode = 'daily_cron' | 'manual' | 'diagnostic' | 'fallback_runtime'

function clamp01(value: number) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
}

function observationToSource(obs: SourceObservation): WorldSpectSource {
  return {
    key: obs.sourceId,
    label: `${obs.domain} · ${obs.sourceId}`,
    value: obs.status === 'ACTIVE' ? obs.value : null,
    raw: obs.raw,
    unit: 'normalized_0_1',
    nti: obs.trust,
    weight: obs.persistence,
    mihm_var: obs.domain,
    simulated: false,
    ts: obs.observedAt,
    error: obs.error ?? undefined,

    // SEM-01: semantic metadata for public canonical API.
    layer: obs.layer,
    status: obs.status,
    meaning: obs.meaning,
  } as WorldSpectSource
}

export async function persistWorldSpectObservations(
  observations: SourceObservation[],
  ingestMode: WorldSpectIngestMode = 'manual',
  rawPayload: Record<string, unknown> = {},
  options: {
    priorCognitiveStateCutoff?: string;
    snapshotObservedAt?: string;
    skipCognitiveSpineContrast?: boolean;
  } = {},
) {
  const admissionError = options.snapshotObservedAt!==undefined||isRetrospectiveWorldPayload(rawPayload)
    ? 'retrospective_snapshot_persistence_withheld'
    : observations.some(obs=>!isAdmittedWorldContext(obs))?'unadmitted_world_context':null;
  if(admissionError) observations=[];
  const aggregated = aggregateWorldSpect(observations)
  const hasPressureReading = aggregated.vectors.some(vector=>vector.status==='ACTIVE' && vector.value!==null)
  const contextOnlyCount = observations.filter(obs=>obs.status==='CONTEXT_ONLY').length
  // No aggregate number is reported or persisted when no scored input is admitted.
  // Historical source records and the existing arithmetic remain intact.
  const snapshot = {...aggregated,
    wsi:hasPressureReading?aggregated.wsi:null,
    nti:hasPressureReading?aggregated.nti:null,
  }
  const ts = new Date().toISOString()
  const sources = observations.map(observationToSource)
  const degraded_sources = observations
    .filter((obs) => obs.status === 'DEGRADED_BLOCKING' || obs.status === 'RATE_LIMITED' || obs.status === 'AWAITING_CREDENTIALS')
    .map((obs) => obs.sourceId)

  const sourceHealth = deriveWorldSpectSourceHealth(sources, degraded_sources, ts)
  const activeSources = observations.filter((obs) => obs.status === 'ACTIVE')
  const totalSources = Math.max(1, observations.length)
  const sourceCoverage = clamp01(activeSources.length / totalSources)
  const degradationRatio = clamp01(degraded_sources.length / totalSources)
  const sourceState =
    activeSources.length === 0
      ? 'degraded'
      : sourceCoverage >= 0.75 && degradationRatio < 0.35
        ? 'observed'
        : 'degraded'
  const confidence = clamp01(activeSources.reduce((sum, obs) => sum + obs.trust, 0) / totalSources)
  const adapterError = !hasPressureReading && contextOnlyCount>0 ? 'pressure_admission_withheld_context_only' : degraded_sources.length > 0 ? `degraded_sources:${degraded_sources.join(',')}` : null

  // Canonical WorldSpect observation is persisted before any Cognitive Spine
  // context is materialized. This preserves observation independence.
  const persistence = admissionError ? {ok:false as const,error:admissionError,details:'No snapshot write attempted'} : await upsertWorldSpectSnapshot({
    sourceState,
    evidenceLevel: 'direct',
    confidence,
    wsi: snapshot.wsi,
    nti: snapshot.nti,
    ts,
    sources,
    degraded_sources,
    sourceHealth,
    fieldStateSignal: null,
    rawPayload: {
      ...rawPayload,
      sources,
      wsi: snapshot.wsi,
      nti: snapshot.nti,
      ts,
      degraded_sources,
      source_health: sourceHealth,
      observations,
      source_coverage: sourceCoverage,
      degradation_ratio: degradationRatio,
      active_source_count: activeSources.length,
      total_source_count: observations.length,
      context_only_count: contextOnlyCount,
      pressure_admission: hasPressureReading?'SCORED_INPUT_PRESENT':'WITHHELD_NO_ADMITTED_INPUT',
      source_state_reason: sourceState === 'observed'
        ? 'coverage_above_threshold'
        : activeSources.length === 0
          ? (contextOnlyCount>0?'context_available_pressure_not_admitted':'no_active_sources')
          : 'coverage_or_degradation_below_threshold',
    },
    adapterStatus: sourceState === 'observed' ? 'observed' : 'degraded',
    adapterError,
    ingestMode,
  })

  let cognitiveSpineContrast: Awaited<ReturnType<typeof recordWorldSpectPostObservationCognitiveSpineContrast>> | null = null
  let cognitiveSpineContrastWarning: string | null = null
  if (hasPressureReading && persistence.ok && persistence.data?.id && options.skipCognitiveSpineContrast !== true) {
    const observationTimes = observations
      .map((observation) => new Date(observation.observedAt).valueOf())
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => a - b)
    const derivedPriorCutoff = observationTimes.length
      ? new Date(observationTimes[0]).toISOString()
      : ts
    const priorStateCutoff = options.priorCognitiveStateCutoff ?? derivedPriorCutoff

    try {
      cognitiveSpineContrast = await recordWorldSpectPostObservationCognitiveSpineContrast({
        worldspectSnapshotId: String(persistence.data.id),
        worldspectSnapshotHash: String(persistence.data.snapshot_hash ?? ''),
        observedAt: String(persistence.data.observed_at ?? ts),
        priorStateCutoff,
        sourceState,
        confidence,
        wsi: aggregated.wsi,
        nti: aggregated.nti,
        degradedSources: degraded_sources,
      })
    } catch (error) {
      cognitiveSpineContrastWarning = `worldspect_post_observation_ct_contrast_unavailable:${error instanceof Error ? error.message : String(error)}`
    }
  }

  let worldAttention:Awaited<ReturnType<typeof observeWorldAttention>>|null=null
  if(hasPressureReading&&persistence.ok&&persistence.data?.id&&persistence.data?.snapshot_hash&&!options.snapshotObservedAt&&rawPayload.retrospective_recovery!==true){
    try{worldAttention=await observeWorldAttention(String(persistence.data.id),String(persistence.data.snapshot_hash),String(persistence.data.observed_at))}
    catch{worldAttention={status:'ATTENTION_UNAVAILABLE',persisted:false}}
  }

  return {
    ok: persistence.ok,
    status: snapshot.status,
    measurementQualification:{contract:WORLDSPECT_SOURCE_ADMISSION_CONTRACT,contextOnlyCount,scoredSourceCount:activeSources.length,pressureAdmission:hasPressureReading?'SCORED_INPUT_PRESENT':'WITHHELD_NO_ADMITTED_INPUT'},
    snapshot,
    observations,
    sources,
    degraded_sources,
    sourceHealth,
    persistence,
    cognitiveSpineContrast,
    cognitiveSpineContrastWarning,
    worldAttention,
  }
}

function failedObservation(adapter: { sourceId: string } | undefined, index: number, reason: unknown): SourceObservation {
  return {
    sourceId: adapter?.sourceId ?? `worldspect_adapter_${index}`,
    domain: 'INSTITUTIONAL',
    observedAt: new Date().toISOString(),
    layer: 'UNKNOWN',
    meaning: {
      indicator: adapter?.sourceId ?? 'worldspect_adapter_' + index,
      description: 'Failed WorldSpect adapter observation.',
      high_means: 'No operational meaning because the adapter failed.',
      low_means: 'No operational meaning because the adapter failed.',
    },
    accessKind: 'public-api',
    normalization: legacyWorldSpectNormalization(null),
    status: 'DEGRADED_BLOCKING',
    value: null,
    velocity: 0,
    volatility: 0,
    persistence: 0,
    rawCount: 0,
    sourceCount: 0,
    trust: 0,
    degradation: 1,
    signal: {},
    raw: { error: reason instanceof Error ? reason.message : String(reason) },
    error: reason instanceof Error ? reason.message : String(reason),
  }
}

export async function runWorldSpectAdapters(ingestMode: WorldSpectIngestMode = 'manual') {
  const observationStartedAt = new Date().toISOString()
  const adapters = getWorldSpectPublicAdapters()
  const settled = await Promise.allSettled(adapters.map(adapter=>adapter.observe()))
  const observations: SourceObservation[] = settled.map((result,index)=>
    result.status==='fulfilled'?result.value:failedObservation(adapters[index],index,result.reason))
  
  return persistWorldSpectObservations(observations, ingestMode, {
    adapter_count: adapters.length,
    adapter_ids: adapters.map((adapter) => adapter.sourceId),
  }, {
    priorCognitiveStateCutoff: observationStartedAt,
  })
}
