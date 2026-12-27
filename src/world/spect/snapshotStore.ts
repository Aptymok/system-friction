import { createHash } from 'crypto';
import { revalidateTag, unstable_cache } from 'next/cache';
import { createServiceSupabaseClient } from '../../integrations/supabase/server';
import { executeAbortableQuery } from '@/integrations/supabase/abortableQuery';
import { createReadPlaneCoalescer } from '@/memory/data-plane/readPlaneCache';
import {
  isSfiContinuityConfigured,
  readContinuityLatestWorldSpectSnapshot,
  readContinuityRecentWorldSpectSnapshots,
  readContinuityWorldSnapshotTimeline,
  readContinuityWorldSpectSnapshotAtOrBefore,
} from '@/memory/data-plane/continuityPostgres';
import type {
  WorldSpectIngestMode,
  WorldSpectFieldStateSignal,
  WorldSpectResponse,
  WorldSpectSource,
  WorldSpectSourceHealth,
  WorldSpectSourceState,
} from '../../../packages/api-contracts/src';
import type { WorldSpectCanonicalPayload } from './contract';
import { deriveWorldSpectSourceHealth } from './contract';
import { readPublicSourceContext, WORLDSPECT_SOURCE_REGISTRY, isRegisteredWorldContext, isRetrospectiveWorldPayload, isAdmittedWorldContext } from './source-registry';
import { parseExplicitUtcInstant } from '../../core/cycle/universalReturnContrastIdempotency';

type PersistedWorldSpectSourceState = Exclude<WorldSpectSourceState, 'missing'>;
type RecentWorldSpectIngestMode = WorldSpectIngestMode | 'all';

const WORLDSPECT_READ_CACHE_TAG = 'sfi-worldspect-read-plane-v1';
const WORLDSPECT_SHARED_CACHE_TTL_SECONDS = 30;
const WORLDSPECT_PROCESS_CACHE_TTL_SECONDS = 2;

export type WorldSpectSnapshotInput = {
  sourceState: PersistedWorldSpectSourceState;
  evidenceLevel: 'direct';
  confidence: number;
  wsi: number | null;
  nti: number | null;
  ts: string;
  sources: WorldSpectSource[];
  degraded_sources: string[];
  sourceHealth: WorldSpectSourceHealth[];
  fieldStateSignal: Record<string, unknown> | null;
  rawPayload: unknown;
  adapterStatus: 'observed' | 'degraded' | 'failed';
  adapterError?: string | null;
  ingestMode: WorldSpectIngestMode;
};

export type WorldSpectPublicHistoryRow = {
  observed_at: string;
  created_at: string;
  source_state: PersistedWorldSpectSourceState;
  confidence: number;
  wsi: number | null;
  nti: number | null;
  ingest_mode: WorldSpectIngestMode;
  sources: WorldSpectSource[];
  degraded_sources: string[];
  adapter_error: string | null;
};

export type WorldSpectSnapshotIndexRow = {
  observed_at: string;
  created_at: string;
  ingest_mode: WorldSpectIngestMode;
};

export type WorldSpectSnapshotRow = {
  id: string;
  observed_at: string;
  created_at: string;
  source_state: PersistedWorldSpectSourceState;
  evidence_level: 'direct' | 'none';
  confidence: number;
  wsi: number | null;
  nti: number | null;
  degraded_sources: string[];
  sources: WorldSpectSource[];
  source_health: WorldSpectSourceHealth[];
  raw_payload: WorldSpectCanonicalPayload;
  field_state_signal: WorldSpectFieldStateSignal;
  adapter_status: string;
  adapter_error: string | null;
  ingest_mode: WorldSpectIngestMode;
  snapshot_hash: string;
};

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((acc, key) => {
    acc[key] = canonicalize((value as Record<string, unknown>)[key]);
    return acc;
  }, {});
}
export function hashSnapshot(input: WorldSpectSnapshotInput) {
  return createHash('sha256').update(JSON.stringify(canonicalize({
    sourceState: input.sourceState,
    evidenceLevel: input.evidenceLevel,
    confidence: input.confidence,
    wsi: input.wsi,
    nti: input.nti,
    ts: input.ts,
    sources: input.sources,
    degraded_sources: input.degraded_sources,
    sourceHealth: input.sourceHealth,
    rawPayload: input.rawPayload,
    adapterStatus: input.adapterStatus,
    adapterError: input.adapterError ?? null,
    ingestMode: input.ingestMode,
  }))).digest('hex');
}
/** Verify primary persisted snapshot identity only; not the provider's raw bytes. */
export function verifyPrimaryWorldSpectSnapshot(value: unknown, cutoff: string) {
  const base = { cutoff, snapshotId:null as string|null, snapshotHash:null as string|null, observedAt:null as string|null, createdAt:null as string|null,
    sources: [] as ReturnType<typeof readPublicSourceContext>, pressure:null, transfer:null, providerBytesIndependentlyVerified:false as const,versionAvailabilityIndependentlyVerified:false as const,snapshotContentVersionAsOfCutoff:'NOT_ESTABLISHED' as const };
  const unknown=(status:'UNAVAILABLE'|'INTEGRITY_UNVERIFIED'|'UNAVAILABLE_AT_CUTOFF',reason:string)=>({...base,status,reason});
  const row = value && typeof value==='object' && !Array.isArray(value) ? value as Record<string,unknown> : null;
  if(!row) return unknown('UNAVAILABLE','PRIMARY_SNAPSHOT_NOT_AVAILABLE');
  const original = row.raw_payload && typeof row.raw_payload==='object' && !Array.isArray(row.raw_payload) ? row.raw_payload as Record<string,unknown> : null;
  const observed = parseExplicitUtcInstant(row.observed_at)?.microseconds;
  const created = parseExplicitUtcInstant(row.created_at)?.microseconds;
  const cut = parseExplicitUtcInstant(cutoff)?.microseconds;
  if(observed===undefined||created===undefined||cut===undefined||observed>created) return unknown('INTEGRITY_UNVERIFIED','SNAPSHOT_TIMESTAMP_INVALID');
  if(observed>cut||created>cut) return unknown('UNAVAILABLE_AT_CUTOFF','SNAPSHOT_NOT_YET_PERSISTED');
  if(!original||typeof original.ts!=='string'||parseExplicitUtcInstant(original.ts)?.microseconds!==observed||typeof row.id!=='string'||!row.id.trim()||typeof row.snapshot_hash!=='string'||!/^([a-f0-9]{64})$/.test(row.snapshot_hash)||
     !isWorldSpectSourceState(row.source_state)||row.evidence_level!=='direct'||!isWorldSpectIngestMode(row.ingest_mode)||typeof row.confidence!=='number'||!Number.isFinite(row.confidence)||row.confidence<0||row.confidence>1||
     ![row.wsi,row.nti].every(v=>v===null||typeof v==='number'&&Number.isFinite(v))||![row.sources,row.degraded_sources,row.source_health].every(Array.isArray)||
     !['observed','degraded','failed'].includes(String(row.adapter_status))||!(row.adapter_error===null||typeof row.adapter_error==='string'))
    return unknown('INTEGRITY_UNVERIFIED','SNAPSHOT_HASH_INPUT_INCOMPLETE');
  const input={sourceState:row.source_state,evidenceLevel:row.evidence_level,confidence:row.confidence,wsi:row.wsi,nti:row.nti,ts:original.ts,sources:row.sources,degraded_sources:row.degraded_sources,sourceHealth:row.source_health,rawPayload:original,adapterStatus:row.adapter_status,adapterError:row.adapter_error,ingestMode:row.ingest_mode,fieldStateSignal:null} as WorldSpectSnapshotInput;
  if(hashSnapshot(input)!==row.snapshot_hash) return unknown('INTEGRITY_UNVERIFIED','SNAPSHOT_HASH_MISMATCH');
  const rawObservations=Array.isArray(original.observations)?original.observations:[];
  const boundedPeriod=(p:unknown):boolean=>typeof p==='string'&&p.length>0&&p.length<=64&&/^[0-9TQZ:+.\-]+$/.test(p)||typeof p==='number'&&Number.isSafeInteger(p)||!!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===2&&['start','end'].every(k=>typeof (p as Record<string,unknown>)[k]==='string'&&String((p as Record<string,unknown>)[k]).length<=64&&/^[0-9TQZ:+.\-]+$/.test(String((p as Record<string,unknown>)[k])));
  const safeObservations=rawObservations.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)&&item.normalization&&typeof item.normalization==='object'&&!Array.isArray(item.normalization));
  let sources:ReturnType<typeof readPublicSourceContext>;
  try {sources=readPublicSourceContext({...original,observations:safeObservations}).filter(context=>{
    const matches=rawObservations.filter(o=>o&&typeof o==='object'&&o.sourceId===context.sourceId);
    const def=WORLDSPECT_SOURCE_REGISTRY.find(s=>s.sourceId===context.sourceId);
    const instant=parseExplicitUtcInstant(context.retrievedAt)?.microseconds;
    return matches.length===1&&!!def&&matches[0].domain===def.domain&&matches[0].normalization?.nativeUnit===def.unit&&typeof context.nativeValue==='number'&&Number.isFinite(context.nativeValue)&&boundedPeriod(context.referencePeriod)&&instant!==undefined&&instant<=observed;
  });}catch{return unknown('INTEGRITY_UNVERIFIED','SNAPSHOT_NATIVE_CONTEXT_MALFORMED');}
  return {...base,status:'RECORDED_NATIVE_CONTEXT_ONLY' as const,reason:'SNAPSHOT_HASH_RECOMPUTED_NOT_PROVIDER_AUTHENTICITY',snapshotId:row.id,snapshotHash:row.snapshot_hash,observedAt:String(row.observed_at),createdAt:String(row.created_at),sources};
}
/** No fallback or cache: read the current primary row with recorded timestamps at or before cutoff; an upserted row does not prove historical availability of its current content version. */
export async function readWorldSpectContextAtCutoff(cutoff:string){
  if(!parseExplicitUtcInstant(cutoff))return verifyPrimaryWorldSpectSnapshot(null,cutoff);
  try{
    const db=createServiceSupabaseClient();
    const {data,error}=await executeAbortableQuery(db.from('worldspect_snapshots').select('id,observed_at,created_at,source_state,evidence_level,confidence,wsi,nti,degraded_sources,sources,source_health,raw_payload,adapter_status,adapter_error,ingest_mode,snapshot_hash').lte('observed_at',cutoff).lte('created_at',cutoff).order('observed_at',{ascending:false}).order('created_at',{ascending:false}).limit(1).maybeSingle());
    return verifyPrimaryWorldSpectSnapshot(error?null:data,cutoff);
  }catch{return verifyPrimaryWorldSpectSnapshot(null,cutoff);}
}

function clamp01(value: number) { return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)); }
function isWorldSpectSourceState(value: unknown): value is PersistedWorldSpectSourceState { return value === 'observed' || value === 'degraded'; }
function isWorldSpectIngestMode(value: unknown): value is WorldSpectIngestMode { return value === 'daily_cron' || value === 'manual' || value === 'diagnostic' || value === 'fallback_runtime'; }
function withholdSources(sources:WorldSpectSource[]):WorldSpectSource[] {
  return sources.filter(source=>source&&typeof source==='object'&&typeof source.key==='string').map(source=>({...source,value:null,nti:0,nti_base:0,weight:0,trust:0,velocity:0,volatility:0,persistence:0,signal:{},
    ...(String((source as WorldSpectSource&{status?:string}).status??'').trim().toUpperCase()==='ACTIVE'?{status:'DEGRADED_BLOCKING',error:'pressure_admission_withheld'}:{})}));
}
export function normalizeWorldSpectSnapshotRow(data: Record<string, any>): WorldSpectSnapshotRow {
  const ingestMode = isWorldSpectIngestMode(data.ingest_mode) ? data.ingest_mode : 'manual';
  const observedAt = String(data.observed_at);
  const sources = Array.isArray(data.sources) ? data.sources as WorldSpectSource[] : [];
  const degradedSources = Array.isArray(data.degraded_sources) ? data.degraded_sources.filter((source: unknown): source is string => typeof source === 'string') : [];
  return {
    id: String(data.id), observed_at: observedAt, created_at: String(data.created_at), source_state: 'degraded', evidence_level: 'none',
    confidence: 0, wsi: null, nti: null, degraded_sources: degradedSources, sources: withholdSources(sources),
    source_health: deriveWorldSpectSourceHealth(withholdSources(sources), degradedSources, observedAt),
    raw_payload: data.raw_payload as WorldSpectCanonicalPayload,
    field_state_signal: null,
    adapter_status: String(data.adapter_status ?? 'unknown'), adapter_error: typeof data.adapter_error === 'string' ? data.adapter_error : null,
    ingest_mode: ingestMode, snapshot_hash: String(data.snapshot_hash ?? ''),
  } satisfies WorldSpectSnapshotRow;
}

export function normalizeWorldSpectPublicHistoryRow(data: Record<string, any>): WorldSpectPublicHistoryRow {
  const ingestMode = isWorldSpectIngestMode(data.ingest_mode) ? data.ingest_mode : 'manual';
  return {
    observed_at: String(data.observed_at ?? data.created_at ?? ''),
    created_at: String(data.created_at ?? data.observed_at ?? ''),
    source_state: 'degraded',
    confidence: 0,
    wsi: null,
    nti: null,
    ingest_mode: ingestMode,
    sources: Array.isArray(data.sources) ? withholdSources(data.sources as WorldSpectSource[]) : [],
    degraded_sources: Array.isArray(data.degraded_sources) ? data.degraded_sources.filter((source: unknown): source is string => typeof source === 'string') : [],
    adapter_error: typeof data.adapter_error === 'string' ? data.adapter_error : null,
  };
}


async function loadLatestWorldSpectSnapshotRead() {
  const sourceReadAt = new Date().toISOString();
  const service = createServiceSupabaseClient();
  const { data, error } = await executeAbortableQuery(service.from('worldspect_snapshots').select('*').order('observed_at', { ascending: false }).limit(1).maybeSingle());
  if (!error && data) {
    return { data: normalizeWorldSpectSnapshotRow(data), readPlane: 'SUPABASE' as const, primaryDiagnostic: null, sourceReadAt };
  }
  if (error && isSfiContinuityConfigured()) {
    try {
      const fallback = await readContinuityLatestWorldSpectSnapshot();
      if (fallback) {
        return {
          data: normalizeWorldSpectSnapshotRow(fallback),
          readPlane: 'NEON' as const,
          primaryDiagnostic: error.message || 'supabase_worldspect_latest_read_failed',
          sourceReadAt,
        };
      }
    } catch (continuityError) {
      return {
        data: null,
        readPlane: 'UNAVAILABLE' as const,
        primaryDiagnostic: `${error.message || 'supabase_worldspect_latest_read_failed'}; continuity=${continuityError instanceof Error ? continuityError.message : 'continuity_read_failed'}`,
        sourceReadAt,
      };
    }
  }
  return { data: null, readPlane: error ? 'UNAVAILABLE' as const : 'SUPABASE' as const, primaryDiagnostic: error?.message ?? null, sourceReadAt };
}

export async function getWorldSpectSnapshotAtOrBefore(observedAt: string) {
  const service = createServiceSupabaseClient();
  const parsed = new Date(observedAt);
  if (!Number.isFinite(parsed.valueOf())) return null;
  const iso = parsed.toISOString();
  const { data, error } = await executeAbortableQuery(service
    .from('worldspect_snapshots')
    .select('*')
    .lte('observed_at', iso)
    .order('observed_at', { ascending: false })
    .limit(1)
    .maybeSingle());
  if (!error && data) return normalizeWorldSpectSnapshotRow(data);
  if (error && isSfiContinuityConfigured()) {
    const fallback = await readContinuityWorldSpectSnapshotAtOrBefore(iso);
    return fallback ? normalizeWorldSpectSnapshotRow(fallback) : null;
  }
  return null;
}

export async function getWorldSpectSnapshotIndexRead(input?: { days?: number; limit?: number }) {
  const sourceReadAt = new Date().toISOString();
  const days = Number.isFinite(input?.days) ? Math.max(1, Math.min(3650, Number(input?.days))) : 3650;
  const limit = Number.isFinite(input?.limit) ? Math.max(1, Math.min(5000, Number(input?.limit))) : 5000;
  const observedSince = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const service = createServiceSupabaseClient();
  const rows: WorldSpectSnapshotIndexRow[] = [];
  const pageSize = 250;
  let primaryDiagnostic: string | null = null;

  for (let from = 0; from < limit; from += pageSize) {
    const to = Math.min(limit - 1, from + pageSize - 1);
    const { data, error } = await executeAbortableQuery(service
      .from('worldspect_snapshots')
      .select('observed_at,created_at,ingest_mode')
      .gte('observed_at', observedSince)
      .order('observed_at', { ascending: true })
      .range(from, to));
    if (error) {
      primaryDiagnostic = error.message || 'supabase_worldspect_index_read_failed';
      break;
    }
    const page = Array.isArray(data) ? data : [];
    rows.push(...page.map((row) => ({
      observed_at: String(row.observed_at ?? row.created_at ?? ''),
      created_at: String(row.created_at ?? row.observed_at ?? ''),
      ingest_mode: isWorldSpectIngestMode(row.ingest_mode) ? row.ingest_mode : 'manual',
    })));
    if (page.length < pageSize || rows.length >= limit) break;
  }

  if (!primaryDiagnostic) {
    return {
      data: rows,
      readPlane: 'SUPABASE' as const,
      primaryDiagnostic: null,
      sourceReadAt,
      truncated: rows.length >= limit,
    };
  }

  if (isSfiContinuityConfigured()) {
    try {
      const fallback = await readContinuityWorldSnapshotTimeline({ since: observedSince, ingestMode: 'all', limit });
      const data = (Array.isArray(fallback) ? fallback : [])
        .map((row) => ({
          observed_at: String((row as Record<string, unknown>).observed_at ?? (row as Record<string, unknown>).created_at ?? ''),
          created_at: String((row as Record<string, unknown>).created_at ?? (row as Record<string, unknown>).observed_at ?? ''),
          ingest_mode: isWorldSpectIngestMode((row as Record<string, unknown>).ingest_mode)
            ? (row as Record<string, unknown>).ingest_mode as WorldSpectIngestMode
            : 'manual',
        }))
        .sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));
      return {
        data,
        readPlane: 'NEON' as const,
        primaryDiagnostic,
        sourceReadAt,
        truncated: data.length >= limit,
      };
    } catch (continuityError) {
      return {
        data: [] as WorldSpectSnapshotIndexRow[],
        readPlane: 'UNAVAILABLE' as const,
        primaryDiagnostic: `${primaryDiagnostic}; continuity=${continuityError instanceof Error ? continuityError.message : 'continuity_read_failed'}`,
        sourceReadAt,
        truncated: false,
      };
    }
  }

  return {
    data: [] as WorldSpectSnapshotIndexRow[],
    readPlane: 'UNAVAILABLE' as const,
    primaryDiagnostic,
    sourceReadAt,
    truncated: false,
  };
}

async function loadRecentWorldSpectSnapshotsRead(days: number, ingestMode: RecentWorldSpectIngestMode, limit: number) {
  const sourceReadAt = new Date().toISOString();
  const service = createServiceSupabaseClient();
  const observedSince = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  let query = service.from('worldspect_snapshots').select('*').gte('observed_at', observedSince);
  if (ingestMode !== 'all' && isWorldSpectIngestMode(ingestMode)) query = query.eq('ingest_mode', ingestMode);
  const { data, error } = await executeAbortableQuery(query.order('observed_at', { ascending: false }).limit(limit));
  if (!error && Array.isArray(data)) {
    return {
      data: data.slice().reverse().map((row) => normalizeWorldSpectSnapshotRow(row)),
      readPlane: 'SUPABASE' as const,
      primaryDiagnostic: null,
      sourceReadAt,
    };
  }
  if (error && isSfiContinuityConfigured()) {
    try {
      const fallback = await readContinuityRecentWorldSpectSnapshots({
        since: observedSince,
        ingestMode,
        limit,
      });
      return {
        data: Array.isArray(fallback) ? fallback.map((row) => normalizeWorldSpectSnapshotRow(row as Record<string, any>)) : [],
        readPlane: 'NEON' as const,
        primaryDiagnostic: error.message || 'supabase_worldspect_recent_read_failed',
        sourceReadAt,
      };
    } catch (continuityError) {
      return {
        data: [] as WorldSpectSnapshotRow[],
        readPlane: 'UNAVAILABLE' as const,
        primaryDiagnostic: `${error.message || 'supabase_worldspect_recent_read_failed'}; continuity=${continuityError instanceof Error ? continuityError.message : 'continuity_read_failed'}`,
        sourceReadAt,
      };
    }
  }
  return { data: [] as WorldSpectSnapshotRow[], readPlane: error ? 'UNAVAILABLE' as const : 'SUPABASE' as const, primaryDiagnostic: error?.message ?? null, sourceReadAt };
}

async function loadWorldSpectPublicHistoryRead(days: number, ingestMode: RecentWorldSpectIngestMode, limit: number) {
  const sourceReadAt = new Date().toISOString();
  const service = createServiceSupabaseClient();
  const observedSince = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  let query = service
    .from('worldspect_snapshots')
    .select('observed_at,created_at,source_state,confidence,wsi,nti,ingest_mode,sources,degraded_sources,adapter_error')
    .gte('observed_at', observedSince);
  if (ingestMode !== 'all' && isWorldSpectIngestMode(ingestMode)) query = query.eq('ingest_mode', ingestMode);
  // This bounded public history read includes at most 180 snapshots with
  // their source vectors. The generic 1.8s Supabase deadline is too short
  // for this payload and led to a 503 after an otherwise READY deployment.
  // Raise only this lane's deadline; do not increase the row cap, retries,
  // query count, mirror egress, or affect other read-plane owners.
  const { data, error } = await executeAbortableQuery(
    query.order('observed_at', { ascending: false }).limit(limit),
    9000,
  );

  if (!error && Array.isArray(data)) {
    return {
      data: data.slice().reverse().map((row) => normalizeWorldSpectPublicHistoryRow(row)),
      readPlane: 'SUPABASE' as const,
      primaryDiagnostic: null,
      sourceReadAt,
    };
  }

  if (error && isSfiContinuityConfigured()) {
    try {
      const fallback = await readContinuityWorldSnapshotTimeline({ since: observedSince, ingestMode, limit });
      return {
        data: Array.isArray(fallback)
          ? fallback.slice().reverse().map((row) => normalizeWorldSpectPublicHistoryRow(row as Record<string, any>))
          : [],
        readPlane: 'NEON' as const,
        primaryDiagnostic: error.message || 'supabase_worldspect_public_history_read_failed',
        sourceReadAt,
      };
    } catch (continuityError) {
      return {
        data: [] as WorldSpectPublicHistoryRow[],
        readPlane: 'UNAVAILABLE' as const,
        primaryDiagnostic: `${error.message || 'supabase_worldspect_public_history_read_failed'}; continuity=${continuityError instanceof Error ? continuityError.message : 'continuity_read_failed'}`,
        sourceReadAt,
      };
    }
  }

  return {
    data: [] as WorldSpectPublicHistoryRow[],
    readPlane: error ? 'UNAVAILABLE' as const : 'SUPABASE' as const,
    primaryDiagnostic: error?.message ?? null,
    sourceReadAt,
  };
}

const cachedLatestWorldSpectSnapshotRead = unstable_cache(
  loadLatestWorldSpectSnapshotRead,
  ['sfi-worldspect-latest-read-v1'],
  { revalidate: WORLDSPECT_SHARED_CACHE_TTL_SECONDS, tags: [WORLDSPECT_READ_CACHE_TAG] },
);

const cachedRecentWorldSpectSnapshotsRead = unstable_cache(
  loadRecentWorldSpectSnapshotsRead,
  ['sfi-worldspect-recent-read-v1'],
  { revalidate: WORLDSPECT_SHARED_CACHE_TTL_SECONDS, tags: [WORLDSPECT_READ_CACHE_TAG] },
);

const cachedWorldSpectPublicHistoryRead = unstable_cache(
  loadWorldSpectPublicHistoryRead,
  ['sfi-worldspect-public-history-read-v1'],
  { revalidate: WORLDSPECT_SHARED_CACHE_TTL_SECONDS, tags: [WORLDSPECT_READ_CACHE_TAG] },
);

const latestReadCoalescer = createReadPlaneCoalescer({
  namespace: 'worldspect-latest',
  ttlSeconds: WORLDSPECT_PROCESS_CACHE_TTL_SECONDS,
  loader: cachedLatestWorldSpectSnapshotRead,
});

const recentReadCoalescer = createReadPlaneCoalescer({
  namespace: 'worldspect-recent',
  ttlSeconds: WORLDSPECT_PROCESS_CACHE_TTL_SECONDS,
  loader: cachedRecentWorldSpectSnapshotsRead,
});

const publicHistoryReadCoalescer = createReadPlaneCoalescer({
  namespace: 'worldspect-public-history',
  ttlSeconds: WORLDSPECT_PROCESS_CACHE_TTL_SECONDS,
  loader: cachedWorldSpectPublicHistoryRead,
});

export async function getLatestWorldSpectSnapshotRead() {
  const read = await latestReadCoalescer.read();
  const { sourceReadAt, ...value } = read.value;
  return { ...value, cache: { ...read.cache, source_read_at: sourceReadAt } };
}

export async function getLatestWorldSpectSnapshot() {
  return (await getLatestWorldSpectSnapshotRead()).data;
}

export async function getRecentWorldSpectSnapshotsRead(input?: { days?: number; ingestMode?: RecentWorldSpectIngestMode; limit?: number }) {
  const days = Number.isFinite(input?.days) ? Math.max(1, Number(input?.days)) : 90;
  const ingestMode = input?.ingestMode ?? 'all';
  const limit = Number.isFinite(input?.limit) ? Math.max(1, Number(input?.limit)) : 120;
  const read = await recentReadCoalescer.read(days, ingestMode, limit);
  const { sourceReadAt, ...value } = read.value;
  return { ...value, cache: { ...read.cache, source_read_at: sourceReadAt } };
}

export async function getRecentWorldSpectSnapshots(input?: { days?: number; ingestMode?: RecentWorldSpectIngestMode; limit?: number }) {
  return (await getRecentWorldSpectSnapshotsRead(input)).data;
}

export async function getWorldSpectPublicHistoryRead(input?: { days?: number; ingestMode?: RecentWorldSpectIngestMode; limit?: number }) {
  const days = Number.isFinite(input?.days) ? Math.max(1, Number(input?.days)) : 90;
  const ingestMode = input?.ingestMode ?? 'all';
  const limit = Number.isFinite(input?.limit) ? Math.max(1, Number(input?.limit)) : 120;
  const read = await publicHistoryReadCoalescer.read(days, ingestMode, limit);
  const { sourceReadAt, ...value } = read.value;
  return { ...value, cache: { ...read.cache, source_read_at: sourceReadAt } };
}

export async function getWorldSpectPublicHistory(input?: { days?: number; ingestMode?: RecentWorldSpectIngestMode; limit?: number }) {
  return (await getWorldSpectPublicHistoryRead(input)).data;
}

export async function upsertWorldSpectSnapshot(input: WorldSpectSnapshotInput) {
  const stamp=parseExplicitUtcInstant(input.ts), now=parseExplicitUtcInstant(new Date().toISOString());
  const payload=input.rawPayload&&typeof input.rawPayload==='object'&&!Array.isArray(input.rawPayload)?input.rawPayload as Record<string,unknown>:{};
  const observations=Array.isArray(payload.observations)?payload.observations:[];
  const rawStamp=parseExplicitUtcInstant(payload.ts);
  if(!stamp||!now||!rawStamp||rawStamp.microseconds!==stamp.microseconds||payload.wsi!==input.wsi||payload.nti!==input.nti||stamp.microseconds>now.microseconds||stamp.canonical.slice(0,10)!==now.canonical.slice(0,10)||isRetrospectiveWorldPayload(input.rawPayload)
     ||input.wsi!==null||input.nti!==null||input.fieldStateSignal!==null||input.sourceState!=='degraded'||input.confidence!==0
     ||!Array.isArray(input.sources)||!input.sources.length||observations.length!==input.sources.length
     ||input.sources.some(source=>!source||typeof source!=='object'||Array.isArray(source)||!isRegisteredWorldContext(source.key)||source.value!==null||isRetrospectiveWorldPayload(source.raw))
     ||new Set(input.sources.map(s=>s.key)).size!==input.sources.length
     ||observations.some(obs=>!isAdmittedWorldContext(obs,input.ts)||input.sources.filter(s=>s.key===obs.sourceId&&s.ts===obs.observedAt).length!==1)
     ||new Set(observations.map(obs=>obs.sourceId)).size!==observations.length)
    return {ok:false as const,error:'worldspect_snapshot_admission_withheld',details:'Only present registered native context can be persisted'};
  const service = createServiceSupabaseClient();
  const observedAt = stamp.canonical;
  const row = { observed_at: observedAt, source_state: input.sourceState, evidence_level: input.evidenceLevel, confidence: clamp01(input.confidence), wsi: input.wsi, nti: input.nti, degraded_sources: input.degraded_sources, sources: input.sources, source_health: input.sourceHealth, raw_payload: input.rawPayload, field_state_signal: input.fieldStateSignal, adapter_status: input.adapterStatus, adapter_error: input.adapterError ?? null, ingest_mode: input.ingestMode, snapshot_hash: hashSnapshot(input) };
  const { data, error } = await executeAbortableQuery(service.from('worldspect_snapshots').upsert(row, { onConflict: 'unique_date,ingest_mode' }).select('*').single(), 5000);
  if (error) return { ok: false as const, error: 'worldspect_snapshot_persist_failed', details: error.message };
  latestReadCoalescer.clear();
  recentReadCoalescer.clear();
  publicHistoryReadCoalescer.clear();
  revalidateTag(WORLDSPECT_READ_CACHE_TAG, { expire: 0 });
  return { ok: true as const, data };
}

export function snapshotRowToApiData(row: WorldSpectSnapshotRow) {
  const current=normalizeWorldSpectSnapshotRow(row);
  return { sourceState: current.source_state, evidenceLevel: current.evidence_level, confidence: current.confidence, wsi: current.wsi, nti: current.nti, ts: row.observed_at, sources: current.sources, degraded_sources: row.degraded_sources, sourceHealth: current.source_health, fieldStateSignal: current.field_state_signal, snapshot: { id: row.id, observedAt: row.observed_at, createdAt: row.created_at, ingestMode: row.ingest_mode, adapterStatus: row.adapter_status, adapterError: row.adapter_error, snapshotHash: row.snapshot_hash, persisted: true } } satisfies WorldSpectResponse;
}
