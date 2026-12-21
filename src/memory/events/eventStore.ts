import { createHash, randomUUID } from 'crypto';
import { appendAtomicEpistemicEvent } from './atomicAppend';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import {
  canonicalizeEventPayload,
  isEpistemicClass,
  validateEpistemicEventShape,
  type EpistemicClass,
  type EpistemicEventRecord,
  type SFIEvent,
} from '../../../packages/events/src/schema';

const schemaVersion = '2026-05-27.epistemic-events.v1';

function sha256(value: unknown) {
  return createHash('sha256')
    .update(JSON.stringify(canonicalizeEventPayload(value)))
    .digest('hex');
}

function normalizeConfidence(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.max(0, Math.min(1, numeric));
}

function normalizeEvent(
  input: Partial<SFIEvent> & { logbookId?: string; schemaVersion?: string }
): Omit<EpistemicEventRecord, 'hashPrev' | 'hashSelf' | 'createdAt'> {
  const occurredAt =
    typeof input.occurredAt === 'string' && input.occurredAt.length > 0
      ? new Date(input.occurredAt).toISOString()
      : new Date().toISOString();

  const epistemicClass: EpistemicClass = isEpistemicClass(input.epistemicClass)
    ? (input.epistemicClass as EpistemicClass)
    : 'missing';

  const payload = input.payload ?? {};

  const checksum = sha256(payload);
  // A caller-supplied checksum must not contradict the canonical payload.
  if (typeof input.checksum === 'string' && input.checksum.length > 0 && input.checksum !== checksum) {
    throw new Error('epistemic_checksum_mismatch');
  }

  return {
    eventId:
      typeof input.eventId === 'string' && input.eventId.length > 0
        ? input.eventId
        : randomUUID(),

    eventName:
      typeof input.eventName === 'string' && input.eventName.length > 0
        ? input.eventName
        : 'epistemic.event',

    epistemicClass,
    confidence: normalizeConfidence(input.confidence),
    payload,
    occurredAt,
    source: input.source ?? {
      sourceId: 'unknown',
      sourceType: 'unknown',
    },

    checksum,

    lineage: Array.isArray(input.lineage)
      ? input.lineage.filter(
          (item): item is string => typeof item === 'string'
        )
      : [],

    uncertainty:
      typeof input.uncertainty === 'string'
        ? input.uncertainty
        : undefined,

    logbookId:
      typeof input.logbookId === 'string' && input.logbookId.length > 0
        ? input.logbookId
        : 'default',

    schemaVersion:
      typeof input.schemaVersion === 'string' &&
      input.schemaVersion.length > 0
        ? input.schemaVersion
        : schemaVersion,
  };
}

function toHashMaterial(
  event: Omit<EpistemicEventRecord, 'hashSelf' | 'createdAt'>
) {
  return {
    eventId: event.eventId,
    eventName: event.eventName,
    logbookId: event.logbookId,
    epistemicClass: event.epistemicClass,
    schemaVersion: event.schemaVersion,
    source: event.source,
    confidence: event.confidence,
    payload: event.payload,
    checksum: event.checksum,
    lineage: event.lineage ?? [],
    uncertainty: event.uncertainty ?? null,
    occurredAt: event.occurredAt,
    hashPrev: event.hashPrev,
  };
}

export function hashEpistemicEvent(
  event: Omit<EpistemicEventRecord, 'hashSelf' | 'createdAt'>
) {
  return sha256(toHashMaterial(event));
}

export async function appendEpistemicEvent(
  input: Partial<SFIEvent> & { logbookId?: string; schemaVersion?: string; returnMode?: 'full'|'receipt'; actorId?: string | null; nodeId?: string | null }
) {
  const service = createServiceSupabaseClient();
  let event: ReturnType<typeof normalizeEvent>;
  try { event = normalizeEvent(input); } catch (error) {
    return { ok: false as const, error: 'invalid_epistemic_event', details: String(error) };
  }

  if (!validateEpistemicEventShape(event)) {
    return {
      ok: false as const,
      error: 'invalid_epistemic_event',
    };
  }

  // The database serializes competing writers under a transaction-scoped lock;
  // the client supplies an expected predecessor, then retries stale attempts.
  const result = await appendAtomicEpistemicEvent(service, {
    ...event,
    actorId: input.actorId ?? null,
    nodeId: input.nodeId ?? null,
    returnMode: input.returnMode ?? 'full',
  });
  if (!result.ok) {
    return { ok: false as const, error: result.error, details: result.details };
  }
  return { ok: true as const, data: result.data };

}

export async function streamEpistemicEvents(logbookId = 'default', limit = 100) {
  const service = createServiceSupabaseClient();
  try {
    const { data, error } = await service.from('epistemic_events').select('*')
      .eq('logbook_id', logbookId).order('sequence', { ascending: true })
      .limit(Math.max(1, Math.min(500, limit)));
    if (error || data === null) {
      return { ok: false as const, data: [], details: error?.message ?? 'epistemic_event_null_stream' };
    }
    return { ok: true as const, data: data ?? [] };
  } catch (error) {
    return { ok: false as const, data: [], details: String(error) };
  }
}

export async function streamRecentEpistemicEvents(limit = 100) {
  const service = createServiceSupabaseClient();
  try {
    const { data, error } = await service.from('epistemic_events').select('*')
      .order('sequence', { ascending: false }).limit(Math.max(1, Math.min(500, limit)));
    if (error || data === null) {
      return { ok: false as const, data: [], details: error?.message ?? 'epistemic_recent_stream_null' };
    }
    return { ok: true as const, data: data ?? [] };
  } catch (error) {
    return { ok: false as const, data: [], details: String(error) };
  }
}

/** Retrospective reconstruction is an additional event, never a rewrite. */
export const HISTORICAL_RECONSTRUCTION_EVENT = 'SFI_EVENT_RECONSTRUCTED';
export const PASSPORT_ANALYSIS_EVENT = 'SFI_REALITY_PASSPORT_ANALYZED';
const RECONSTRUCTION_VERSION = 'SFI-HISTORICAL-EVENT-RECONSTRUCTION-1.0';
type HistoricalRow = Record<string, unknown>;
function historicalRow(value: unknown): HistoricalRow {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as HistoricalRow : {};
}
function known(value: unknown): boolean {
  return value !== null && value !== undefined && value !== '' && (!Array.isArray(value) || value.length > 0)
    && (typeof value !== 'object' || Array.isArray(value) || Object.keys(value as HistoricalRow).length > 0);
}
function compactHistoricalValue(value: unknown): unknown {
  if (typeof value === 'string') return value.slice(0, 1000);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 16).map(item=>typeof item==='string'?item.slice(0,300):historicalRow(item).id??null);
  const entry=historicalRow(value);
  const projection=Object.fromEntries(['id','kind','status','name','sourceId','sourceType','eventId'].filter(key=>known(entry[key])).map(key=>[key,entry[key]]));
  return Object.keys(projection).length?projection:Object.keys(entry).length?{structuredValueAtSource:true,fields:Object.keys(entry).slice(0,24)}:null;
}
function contextPayload(event: HistoricalRow): HistoricalRow {
  const payload=historicalRow(event.payload);
  const metadata=historicalRow(payload.metadata);
  return {...historicalRow(metadata.refs),...metadata,...payload};
}
function pickHistorical(event: HistoricalRow, keys: string[]): unknown {
  const payload=contextPayload(event);
  for (const key of keys) if(known(payload[key])) return payload[key];
  return null;
}

/** Only exact persisted links and matching execution/cycle/proposal identifiers
 * may support contextual inference. Linkage never establishes execution, authority,
 * causation, evidence admission or external RETURN. */
export function reconstructHistoricalEvent(original: HistoricalRow, related: HistoricalRow[]) {
  const eventId=String(original.event_id);
  const sameContext=(other:HistoricalRow)=>['executionId','cycleId','proposalId','operatingCycleId'].some(key=>{
    const value=pickHistorical(original,[key]);
    return typeof value==='string'&&value.length>0&&value===pickHistorical(other,[key]);
  });
  const fields:Record<string,{value:unknown; classification:string; sourceRefs:string[]; rationale:string; candidates?:unknown[]}>= {};
  const assign=(name:string,value:unknown,why:string)=>{
    fields[name]=known(value)?{value:compactHistoricalValue(value),classification:'RECORDED_ORIGINAL',sourceRefs:[eventId],rationale:why}
      :{value:null,classification:'UNKNOWN',sourceRefs:[],rationale:'Not present in the original record; no exact supporting record establishes this field.'};
  };
  assign('eventName',original.event_name,'Event type in the original ledger.');
  assign('originalEpistemicClass',original.epistemic_class,'Preserved without upgrade.');
  assign('eventTime',original.occurred_at,'Recorded event clock; not independent verification of historical occurrence.');
  assign('recordedTime',original.created_at,'Original insertion clock.');
  assign('originalConfidence',original.confidence,'Confidence as recorded, never recalibrated here.');
  assign('lineage',original.lineage,'Original references, not automatic evidence.');
  assign('source',original.source,'Recorded provenance, not proof of the source claims.');
  assign('actor',original.actor_id??pickHistorical(original,['actorId']),'Actor field as recorded; source identity is not treated as actor identity.');
  const defs:Array<{name:string;keys:string[];infer:boolean}>=[
    {name:'project',keys:['projectId','projectRef'],infer:true},
    {name:'case',keys:['caseId','caseRef'],infer:true},
    {name:'object',keys:['objectKey','objectRef','target','targets'],infer:true},
    {name:'purpose',keys:['purpose','objective','question'],infer:true},
    {name:'action',keys:['action','operation','executionId'],infer:false},
    {name:'observationTime',keys:['observedAt','observationTime','capturedAt'],infer:false},
    {name:'knowledgeTime',keys:['knowledgeTime','knownAt'],infer:false},
    {name:'baseline',keys:['t0','T0','baseline'],infer:false},
    {name:'laterState',keys:['t1','T1','laterState'],infer:false},
    {name:'decision',keys:['decision','decisionRef','proposalId'],infer:false},
    {name:'expectedReturn',keys:['expectedReturn','returnExpectation'],infer:false},
    {name:'authority',keys:['authority','authorization','grantId','decisionId'],infer:false},
    {name:'evidence',keys:['evidenceRefs','evidenceIds','sourceRefs'],infer:false},
    {name:'result',keys:['result','outcome','output','status'],infer:false},
    {name:'return',keys:['returnRef','returnObservation','observedReturn'],infer:false},
    {name:'uncertainty',keys:['uncertainty','limitations','unknowns'],infer:false},
  ];
  for(const def of defs){
    const value=pickHistorical(original,def.keys);
    assign(def.name,value,'Value in the original payload or its recorded context.');
    if(known(value))continue;
    const candidates=related.filter(sameContext).map(item=>({ref:String(item.event_id),value:compactHistoricalValue(pickHistorical(item,def.keys))})).filter(item=>known(item.value)&&historicalRow(item.value).structuredValueAtSource!==true);
    const unique=Array.from(new Map(candidates.map(item=>[JSON.stringify(item.value),item])).values());
    if(def.infer&&unique.length===1){
      fields[def.name]={value:unique[0].value,classification:'INFERRED',sourceRefs:candidates.map(item=>item.ref),rationale:'Explicitly linked records share the same operation identity and agree on this contextual value; historical occurrence remains unverified.'};
    }else if(candidates.length){
      fields[def.name]={value:null,classification:unique.length>1?'CONFLICTED':'UNKNOWN',sourceRefs:candidates.map(item=>item.ref),rationale:'Related records contain candidates but cannot establish this event-specific field without further evidence.',candidates};
    }
  }
  if(known(original.uncertainty))assign('uncertainty',original.uncertainty,'Uncertainty retained from original event.');
  const counts=Object.values(fields).reduce<Record<string,number>>((acc,field)=>{acc[field.classification]=(acc[field.classification]??0)+1;return acc;},{});
  return {kind:'RECONSTRUCTED',version:RECONSTRUCTION_VERSION,originalEventId:eventId,originalHash:original.hash_self,originalSequence:original.sequence,originalLogbookId:original.logbook_id,fields,counts,relatedEventRefs:related.map(item=>String(item.event_id)),boundary:'Retrospective field assessment; no historical occurrence, empirical RETURN, authority or truth promotion is inferred from reconstruction alone.'};
}

/** Bounded explicit ROOT operation. Cutoff freezes the eligible historical set.
 * Each successful append is read back; retries reuse the source event identity.
 * Reconstruction events are excluded so the backfill cannot recursively grow. */
export async function reconstructHistoricalEventBatch(input:{actorId:string;afterSequence:number;throughSequence?:number;limit:number;persist:boolean}){
  const db=createServiceSupabaseClient();
  const head=await db.from('epistemic_events').select('sequence').neq('event_name',HISTORICAL_RECONSTRUCTION_EVENT).order('sequence',{ascending:false}).limit(1).maybeSingle();
  if(head.error)return {ok:false,error:'historical_cutoff_unavailable'};
  const throughSequence=input.throughSequence??Number(head.data?.sequence??0);
  const limit=Math.max(1,Math.min(5,input.limit));
  const page=await db.from('epistemic_events').select('event_id,event_name,logbook_id,sequence,epistemic_class,confidence,source,actor_id,payload,lineage,uncertainty,occurred_at,created_at,hash_self').neq('event_name',HISTORICAL_RECONSTRUCTION_EVENT).gt('sequence',input.afterSequence).lte('sequence',throughSequence).order('sequence',{ascending:true}).limit(limit);
  if(page.error||!page.data)return {ok:false,error:'historical_page_unavailable'};
  const results:unknown[]=[];
  let nextAfterSequence=input.afterSequence;
  for(const raw of page.data){
    const original=historicalRow(raw);
    const id=String(original.event_id);
    const relationIds=Array.isArray(original.lineage)?original.lineage.filter((item):item is string=>typeof item==='string').slice(0,12):[];
    const relatedRead=relationIds.length?await db.from('epistemic_events').select('event_id,logbook_id,payload,lineage').in('event_id',relationIds).eq('logbook_id',String(original.logbook_id)).neq('event_name',HISTORICAL_RECONSTRUCTION_EVENT).lte('sequence',throughSequence).order('event_id').limit(12):{data:[],error:null};
    const linkedRead=await db.from('epistemic_events').select('event_id,logbook_id,payload,lineage').eq('logbook_id',String(original.logbook_id)).neq('event_name',HISTORICAL_RECONSTRUCTION_EVENT).contains('lineage',[id]).lte('sequence',throughSequence).order('sequence').limit(12);
    if(relatedRead.error||linkedRead.error)return {ok:false,error:'historical_lineage_unavailable',throughSequence,nextAfterSequence,results};
    const related=Array.from(new Map([...(relatedRead.data??[]),...(linkedRead.data??[])].map(entry=>[String(entry.event_id),historicalRow(entry)])).values()).filter(entry=>entry.event_id!==id).sort((a,b)=>String(a.event_id).localeCompare(String(b.event_id)));
    const assessment=reconstructHistoricalEvent(original,related);
    // Stable across retries. A subsequent version/cutoff can add new information
    // without deleting the original reconstruction or changing the source event.
    const reconstructionId='reconstructed:'+sha256({id,version:RECONSTRUCTION_VERSION,assessment});
    if(input.persist){
      const check=()=>db.from('epistemic_events').select('event_id,event_name,logbook_id,payload,hash_self').eq('event_id',reconstructionId).maybeSingle();
      const before=await check();
      if(before.error)return {ok:false,error:'reconstruction_read_unavailable',throughSequence,nextAfterSequence,results};
      if(!before.data){
        const appended=await appendEpistemicEvent({eventId:reconstructionId,eventName:HISTORICAL_RECONSTRUCTION_EVENT,logbookId:String(original.logbook_id),epistemicClass:assessment.counts.INFERRED?'inferred':'derived',confidence:null,source:{sourceId:'historical_reconstruction',sourceType:'retrospective_analysis'},lineage:[id,...assessment.relatedEventRefs],payload:{...assessment,sourceCutoffSequence:throughSequence},actorId:input.actorId,returnMode:'receipt'});
        if(!appended.ok)return {ok:false,error:appended.error,throughSequence,nextAfterSequence,results};
      }
      const after=await check();
      const persistedPayload=historicalRow(after.data?.payload);
      const assessedPayload=Object.fromEntries(Object.entries(persistedPayload).filter(([key])=>key!=='sourceCutoffSequence'));
      if(after.error||!after.data||after.data.event_name!==HISTORICAL_RECONSTRUCTION_EVENT||!after.data.hash_self||persistedPayload.originalEventId!==id||sha256(assessedPayload)!==sha256(assessment))return {ok:false,error:'reconstruction_readback_unconfirmed',throughSequence,nextAfterSequence,results};
      results.push({originalEventId:id,reconstructionEventId:reconstructionId,assessment,counts:assessment.counts,status:before.data?'EXISTING_READ_BACK':'PERSISTED_READ_BACK'});
    }else results.push({originalEventId:id,reconstructionEventId:reconstructionId,assessment,status:'PREVIEW_NOT_PERSISTED'});
    nextAfterSequence=Number(original.sequence);
  }
  return {ok:true,throughSequence,nextAfterSequence,complete:page.data.length<limit||nextAfterSequence>=throughSequence,persist:input.persist,results,boundary:'Completion covers only this bounded historical ledger traversal; unknown fields remain explicit.'};
}

/**
 * All-record audit. The historic ledger contains multiple writer algorithms and
 * cross-logbook predecessors, so report structural integrity separately from
 * cryptographic proof. Never rewrite historical hashes to manufacture a pass.
 */
export async function verifyEpistemicEventChain(logbookId = 'default', _limit = 100) {
  const service = createServiceSupabaseClient();
  type AuditFailure = { eventId: string; reason: string };
  const failures: AuditFailure[] = [];
  const rows: Record<string, any>[] = [];
  const pageSize = 400;
  try {
    // A bounded total is mandatory. Reading in pages avoids the previous 500 cap.
    const { count, error: countError } = await service.from('epistemic_events')
      .select('event_id', { count: 'exact', head: true }).eq('logbook_id', logbookId);
    if (countError || count === null) return { ok: false as const, error: 'epistemic_event_count_failed', details: countError?.message };
    const total = count;
    for (let offset = 0; offset < total; offset += pageSize) {
      const { data, error } = await service.from('epistemic_events').select('*')
        .eq('logbook_id', logbookId).order('sequence', { ascending: true })
        .range(offset, Math.min(total - 1, offset + pageSize - 1));
      if (error || !data || data.length !== Math.min(pageSize, total - offset)) {
        return { ok: false as const, error: 'epistemic_event_page_failed', details: error?.message ?? 'short_or_null_page', checked: rows.length, total };
      }
      rows.push(...data);
    }
    if (rows.length !== total) return { ok: false as const, error: 'epistemic_event_incomplete', checked: rows.length, total };
    const allHashes = new Set(rows.map(row => String(row.hash_self)));
    const predecessorCounts = new Map<string, number>();
    let canonicalMatch = 0;
    let legacyFormat = 0;
    for (const row of rows) {
      const prior = typeof row.hash_prev === 'string' ? row.hash_prev : null;
      if (prior !== null) {
        predecessorCounts.set(prior, (predecessorCounts.get(prior) ?? 0) + 1);
      }
      const digest = hashEpistemicEvent({
        eventId: String(row.event_id), eventName: String(row.event_name),
        logbookId: String(row.logbook_id), epistemicClass: row.epistemic_class as EpistemicClass,
        schemaVersion: String(row.schema_version), source: row.source,
        confidence: row.confidence === null || row.confidence === undefined ? null : Number(row.confidence), payload: row.payload, checksum: String(row.checksum),
        lineage: Array.isArray(row.lineage) ? row.lineage : [],
        uncertainty: typeof row.uncertainty === 'string' ? row.uncertainty : undefined,
        occurredAt: new Date(String(row.occurred_at)).toISOString(), hashPrev: prior,
      });
      if (digest === row.hash_self) canonicalMatch += 1;
      else legacyFormat += 1;
    }
    const forks = [...predecessorCounts.values()].filter(n => n > 1).length;
    const missingLocalParents = rows.filter(row => row.hash_prev !== null && !allHashes.has(String(row.hash_prev))).length;
    if (forks) failures.push({ eventId: logbookId, reason: 'multiple_successors_for_predecessor' });
    const status = total === 0 ? 'EMPTY_CONFIRMED' : forks > 0 || missingLocalParents > 0 || legacyFormat > 0 ? 'LEGACY_OR_DIVERGENT' : 'STRUCTURALLY_LINEAR';
    // Nothing here certifies a stable external receipt, and historical mixed
    // chains must not become VERIFIED by inference.
    return {
      ok: status === 'STRUCTURALLY_LINEAR' && failures.length === 0,
      data: { logbookId, checked: rows.length, total, complete: true, valid: false,
        status, canonicalMatch, legacyFormat, forks, missingLocalParents, failures },
    } as const;
  } catch (error) {
    return { ok: false as const, error: 'epistemic_event_audit_exception', details: String(error) };
  }
}
