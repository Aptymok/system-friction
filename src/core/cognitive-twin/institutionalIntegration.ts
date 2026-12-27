import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { syncRecentInstitutionalEvidenceToCognitiveTwin } from './evidenceIngestion';
import { recordCognitiveTwinExperience } from './experience';
import { verifyPrimaryWorldSpectSnapshot } from '@/world/spect/snapshotStore';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';

type Row = Record<string, unknown>;

type SyncResult = {
  source: string;
  ok: boolean;
  observed: number;
  synced: number;
  failed: number;
  warning: string | null;
};

type IntegrationOrgan = { organ:string; table:string; description:string; filter?: (query:any)=>any };

function record(value: unknown): Row { return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}; }
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value.trim() : null; }
function strings(value: unknown) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : []; }
function number(value: unknown) { if (value === null || value === undefined) return null; const parsed = typeof value === 'number' ? value : Number(value); return Number.isFinite(parsed) ? parsed : null; }

const INTEGRATION_ORGANS: IntegrationOrgan[] = [
  { organ:'ROOT_EVIDENCE', table:'root_evidence_entries', description:'Institutional evidence is ingested as candidate Twin experience with preserved provenance.' },
  { organ:'OBSERVATORY', table:'worldspect_snapshots', description:'Longitudinal world state enters candidate Twin experience without promoting derived/simulated state.' },
  { organ:'STUDIO', table:'sfi_cognitive_twin_runs', description:'Studio consumes bounded Twin context and registers cognitive executions.', filter:(query)=>query.ilike('role','studio%') },
  { organ:'METHOD_LAB', table:'sfi_lab_analyses', description:'Experimental runs enter candidate Twin experience retaining their original epistemic boundaries.' },
  { organ:'FIELD', table:'field_outcomes', description:'Observed returns enter candidate institutional experience; return is not general causal proof.' },
  { organ:'GOVERNANCE', table:'sfi_cognitive_twin_decisions', description:'Approved founder/ROOT decisions constrain Twin deliberation and authority.', filter:(query)=>query.eq('status','APPROVED') },
  {
    organ:'COGNITIVE_TWIN', table:'sfi_amv_memory',
    description:'Canonical model-independent institutional memory store. Cognitive Twin consumes only VERIFIED/CANONICAL memory projected from this store.',
    filter:(query)=>query.eq('module','institutionalEventPipeline').not('memory_delta->raw->>memoryKey','is',null),
  },
];

function methodLabEpistemicClass(dataMode: string) {
  switch (dataMode.toLowerCase()) {
    case 'simulated': return 'SIMULATED';
    case 'real_input': return 'DERIVED_FROM_OBSERVED_INPUT';
    case 'provider_enriched': return 'DERIVED_FROM_PROVIDER_ENRICHED_INPUT';
    case 'no_input': return 'MISSING_INPUT';
    default: return 'UNCLASSIFIED_NON_OBSERVED';
  }
}

async function syncFieldReturns(limit = 100): Promise<SyncResult> {
  const db = createServiceSupabaseClient();
  const result = await db.from('field_outcomes').select('*').order('recorded_at', { ascending: false }).limit(limit);
  if (result.error) return { source:'field', ok:false, observed:0, synced:0, failed:0, warning:result.error.message };
  const rows = (result.data ?? []) as Row[];
  let synced = 0; let failed = 0;
  for (const row of rows) {
    const id = text(row.id);
    if (!id) { failed += 1; continue; }
    const persisted = await recordCognitiveTwinExperience({
      memoryKey:`SFI:FIELD:RETURN:${id}`,
      memoryType:'STATE', sourceKind:'field_outcomes', sourceRef:id,
      evidenceRefs:strings(row.evidence_ids),
      content:{
        epistemicClass:'OBSERVED_RETURN', caseId:text(row.case_id), interventionId:text(row.intervention_id), expected:row.expected ?? null,
        actual:row.actual ?? null, delta:number(row.delta), verified:row.verified === true, learned:text(row.learned), recordedAt:text(row.recorded_at),
        rule:'Field return is institutional experience. It enters as CANDIDATE memory and cannot feed canonical Twin context until independently verified or institutionalized.',
      },
    });
    if (persisted.ok) synced += 1; else failed += 1;
  }
  return { source:'field', ok:failed===0, observed:rows.length, synced, failed, warning:failed ? `${failed}_field_returns_failed` : null };
}

async function syncMethodLabRuns(limit = 100): Promise<SyncResult> {
  const db = createServiceSupabaseClient();
  const result = await db.from('sfi_lab_analyses').select('*').order('created_at', { ascending: false }).limit(limit);
  if (result.error) return { source:'method_lab', ok:false, observed:0, synced:0, failed:0, warning:result.error.message };
  const rows = (result.data ?? []) as Row[];
  let synced = 0; let failed = 0;
  for (const row of rows) {
    const id = text(row.id);
    if (!id) { failed += 1; continue; }
    const raw = record(row.raw_analysis);
    const dataMode = text(row.data_mode) ?? 'UNKNOWN';
    const persisted = await recordCognitiveTwinExperience({
      memoryKey:`SFI:METHOD_LAB:RUN:${id}`,
      memoryType:'METHOD', sourceKind:'sfi_lab_analyses', sourceRef:id,
      evidenceRefs:strings(raw.evidenceRefs ?? raw.evidence_refs),
      content:{
        epistemicClass:methodLabEpistemicClass(dataMode), mode:text(row.mode), source:text(row.source), dataMode,
        systems:row.systems ?? [], variables:row.variables ?? [], limitations:row.limitations ?? [], recommendations:row.recommendations ?? [], resultHash:text(raw.resultHash),
        rule:'Method Lab runs enter candidate Twin memory with their original epistemic boundary. They are not consumable as canonical memory until verification/promotion.',
      },
    });
    if (persisted.ok) synced += 1; else failed += 1;
  }
  return { source:'method_lab', ok:failed===0, observed:rows.length, synced, failed, warning:failed ? `${failed}_method_lab_runs_failed` : null };
}

async function latestWorldSpectTwinExperienceRef() {
  const db = createServiceSupabaseClient();
  const existing = await db.from('epistemic_events')
    .select('source')
    .eq('event_name', 'cognitive_twin.experience.recorded')
    .eq('source->>sourceType', 'worldspect_snapshots')
    .order('sequence', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing.error) return { ok:false as const, sourceRef:null, observedAt:null, error:existing.error.message };
  if (!existing.data) return { ok:true as const, sourceRef:null, observedAt:null, error:null };

  const sourceRef = text(record(existing.data.source).sourceId);
  if (!sourceRef) return { ok:false as const, sourceRef:null, observedAt:null, error:'worldspect_experience_source_ref_missing' };

  const marker = await db.from('worldspect_snapshots')
    .select('id,observed_at')
    .eq('id', sourceRef)
    .maybeSingle();
  if (marker.error) return { ok:false as const, sourceRef, observedAt:null, error:marker.error.message };
  const observedAt = text(marker.data?.observed_at);
  if (!marker.data || !observedAt) return { ok:false as const, sourceRef, observedAt:null, error:'worldspect_experience_watermark_snapshot_missing' };

  return { ok:true as const, sourceRef, observedAt, error:null };
}

/** Ledger-only synchronization: preserve snapshot identity and watermark
 * without treating archive pressure/quality as a qualified measurement. */
export function projectObservatorySnapshotExperience(row: Row, cutoff: string) {
  const primary = verifyPrimaryWorldSpectSnapshot(row, cutoff);
  const sources = Array.isArray(row.sources) ? row.sources.map(record) : [];
  const withheld = isWorldPressureWithheld(sources, row.raw_payload) || primary.pressure === null;
  return {
    epistemicClass: 'MISSING_PRESSURE_ADMISSION',
    observedAt: text(row.observed_at), createdAt: text(row.created_at), sourceState: text(row.source_state), ingestMode: text(row.ingest_mode),
    sourceCount: sources.length, simulatedSourceCount: sources.filter(source => source.simulated === true).length,
    snapshotId: text(row.id), snapshotHash: primary.snapshotHash, contextStatus: primary.status,
    nativeContext: primary.status === 'RECORDED_NATIVE_CONTEXT_ONLY' ? primary.sources : [],
    versionAvailabilityIndependentlyVerified: primary.versionAvailabilityIndependentlyVerified,
    pressureAdmission: 'WITHHELD_PENDING_VALIDATION',
    pressureReason: withheld ? 'WORLD_PRESSURE_NOT_ADMITTED' : 'TWIN_PRESSURE_INSTRUMENT_NOT_AUTHORIZED',
    confidence: null, wsi: null, nti: null,
    rule: 'Watermark-bound ledger reference to recorded WorldSpect identity. Native source context is not pressure; no operative memory promotion or historical version availability is implied.',
  };
}

async function syncObservatoryState(limit = 60): Promise<SyncResult> {
  const db = createServiceSupabaseClient();
  const marker = await latestWorldSpectTwinExperienceRef();
  if (!marker.ok) return { source:'observatory', ok:false, observed:0, synced:0, failed:0, warning:`observatory_sync_identity_read_failed:${marker.error}` };

  let query = db.from('worldspect_snapshots')
    .select('id,observed_at,created_at,source_state,evidence_level,confidence,wsi,nti,ingest_mode,sources,degraded_sources,source_health,raw_payload,adapter_status,adapter_error,snapshot_hash');
  query = marker.observedAt
    ? query.gt('observed_at', marker.observedAt).order('observed_at', { ascending: true }).limit(limit)
    : query.order('observed_at', { ascending: false }).limit(1);

  const result = await query;
  if (result.error) return { source:'observatory', ok:false, observed:0, synced:0, failed:0, warning:result.error.message };

  const rows = (result.data ?? []) as Row[];
  const cutoff = new Date().toISOString();
  let synced = 0; let failed = 0;
  for (const row of rows) {
    const id = text(row.id);
    if (!id) { failed += 1; continue; }
    const persisted = await recordCognitiveTwinExperience({
      memoryKey:`SFI:OBSERVATORY:WORLDSPECT:${id}`,
      memoryType:'STATE', sourceKind:'worldspect_snapshots', sourceRef:id,
      content:projectObservatorySnapshotExperience(row, cutoff),
    });
    if (persisted.ok) synced += 1; else failed += 1;
  }

  return {
    source:'observatory',
    ok:failed===0,
    observed:rows.length,
    synced,
    failed,
    warning:failed ? `${failed}_observatory_snapshots_failed` : !marker.sourceRef && rows.length ? 'observatory_clean_baseline_bootstrap_latest_only' : null,
  };
}

async function probe(input: IntegrationOrgan) {
  const db = createServiceSupabaseClient();
  let query: any = db.from(input.table).select('id').limit(1);
  if (input.filter) query = input.filter(query);
  const result = await query;
  return {
    organ:input.organ, table:input.table, connected:!result.error,
    observedRecords:result.error ? null : (result.data?.length ?? 0),
    observationMode:'BOUNDED_EXISTENCE_SAMPLE', description:input.description,
    error:result.error?.message ?? null,
  };
}

export async function readCognitiveTwinSfiIntegration(options: { liveProbe?: boolean } = {}) {
  if (!options.liveProbe) {
    const organs = INTEGRATION_ORGANS.map((item) => ({
      organ:item.organ, table:item.table, connected:true, observedRecords:null,
      observationMode:'DECLARED_CONTRACT_NO_INTERACTIVE_PROBE', description:item.description, error:null,
    }));
    return {
      contractVersion:'SFI-CT-INSTITUTIONAL-INTEGRATION-2.1', generatedAt:new Date().toISOString(), organs,
      summary:{ total:organs.length, connected:organs.length, exercised:0, fullyConnected:true, fullyExercised:false },
      truthBoundary:'CONNECTED in interactive mode means the integration is declared by the versioned SFI contract, not that a fresh database probe ran. EXERCISED is intentionally not asserted without an explicit diagnostic/sync operation. This avoids turning health observation into production load.',
    };
  }

  const organs = [] as Awaited<ReturnType<typeof probe>>[];
  for (const item of INTEGRATION_ORGANS) organs.push(await probe(item));
  const connected = organs.filter((item)=>item.connected).length;
  const exercised = organs.filter((item)=>item.connected && (item.observedRecords ?? 0) > 0).length;
  return {
    contractVersion:'SFI-CT-INSTITUTIONAL-INTEGRATION-2.1', generatedAt:new Date().toISOString(), organs,
    summary:{ total:organs.length, connected, exercised, fullyConnected:connected===organs.length, fullyExercised:exercised===organs.length },
    truthBoundary:'Explicit live diagnostics use one bounded existence sample per organ, sequentially. They do not COUNT(*) entire tables. CONNECTED/EXERCISED remain operational observations, not scientific validation, causal proof, canonical promotion, or autonomous authority.',
  };
}

export async function syncSfiInstitutionalStateToCognitiveTwin() {
  const root = await syncRecentInstitutionalEvidenceToCognitiveTwin(250);
  const [field, methodLab, observatory] = await Promise.all([syncFieldReturns(), syncMethodLabRuns(), syncObservatoryState()]);
  const rootWarning = !root.ok && 'error' in root && typeof root.error === 'string' ? root.error : !root.ok ? 'root_evidence_sync_degraded' : null;
  const rootResult: SyncResult = {
    source:'root_evidence', ok:root.ok, observed:'synced' in root ? root.synced + root.failed : 0,
    synced:'synced' in root ? root.synced : 0, failed:'failed' in root ? root.failed : 0, warning:rootWarning,
  };
  const integration = await readCognitiveTwinSfiIntegration({ liveProbe:true });
  const sources = [rootResult, observatory, methodLab, field];
  return { ok:sources.every((item)=>item.ok), sources, integration, synced:sources.reduce((sum,item)=>sum+item.synced,0), failed:sources.reduce((sum,item)=>sum+item.failed,0) };
}
