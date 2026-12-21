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
export const EVIDENCE_RECONSTRUCTION_EVENT = 'SFI_EVIDENCE_RECONSTRUCTED';
export const RECONSTRUCTION_PROGRESS_EVENT = 'SFI_HISTORY_RECONSTRUCTION_PROGRESS';
const RECONSTRUCTION_GENERATED = [HISTORICAL_RECONSTRUCTION_EVENT, EVIDENCE_RECONSTRUCTION_EVENT, RECONSTRUCTION_PROGRESS_EVENT, PASSPORT_ANALYSIS_EVENT];
const reconstructionFilter = '('+RECONSTRUCTION_GENERATED.join(',')+')';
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
export async function reconstructHistoricalEventBatch(input:{actorId:string|null;afterSequence:number;throughSequence?:number;limit:number;persist:boolean}){
  const db=createServiceSupabaseClient();
  const head=await db.from('epistemic_events').select('sequence').not('event_name','in',reconstructionFilter).order('sequence',{ascending:false}).limit(1).maybeSingle();
  if(head.error)return {ok:false,error:'historical_cutoff_unavailable'};
  const throughSequence=input.throughSequence??Number(head.data?.sequence??0);
  const limit=Math.max(1,Math.min(5,input.limit));
  const page=await db.from('epistemic_events').select('event_id,event_name,logbook_id,sequence,epistemic_class,confidence,source,actor_id,payload,lineage,uncertainty,occurred_at,created_at,hash_self').not('event_name','in',reconstructionFilter).gt('sequence',input.afterSequence).lte('sequence',throughSequence).order('sequence',{ascending:true}).limit(limit);
  if(page.error||!page.data)return {ok:false,error:'historical_page_unavailable'};
  const results:unknown[]=[];
  let nextAfterSequence=input.afterSequence;
  for(const raw of page.data){
    const original=historicalRow(raw);
    const id=String(original.event_id);
    const relationIds=Array.isArray(original.lineage)?original.lineage.filter((item):item is string=>typeof item==='string').slice(0,12):[];
    const relatedRead=relationIds.length?await db.from('epistemic_events').select('event_id,logbook_id,payload,lineage').in('event_id',relationIds).eq('logbook_id',String(original.logbook_id)).not('event_name','in',reconstructionFilter).lte('sequence',throughSequence).order('event_id').limit(12):{data:[],error:null};
    const linkedRead=await db.from('epistemic_events').select('event_id,logbook_id,payload,lineage').eq('logbook_id',String(original.logbook_id)).not('event_name','in',reconstructionFilter).contains('lineage',[id]).lte('sequence',throughSequence).order('sequence').limit(12);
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
        if(!appended.ok){const concurrent=await check();if(concurrent.error||!concurrent.data)return {ok:false,error:appended.error,throughSequence,nextAfterSequence,results};}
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

type EvidenceSource = 'root_evidence_entries' | 'sfi_evidence_ledger';
type EvidenceCursor = { at:string; id:string };
type ReconstructionCursor = { eventSequence:number; root:EvidenceCursor|null; ledger:EvidenceCursor|null };
const RECONSTRUCTION_LOGBOOK = 'SFI_HISTORY_RECONSTRUCTION';
const initialCursor:ReconstructionCursor = {eventSequence:0,root:null,ledger:null};
const evidenceColumns = {
  root_evidence_entries:'id,title,evidence_type,evidence_hash,epistemic_event_id,created_at',
  sfi_evidence_ledger:'id,source_name,evidence_kind,evidence_hash,observed_at,created_at,trust_level',
} as const;
function safeCursor(value:unknown):EvidenceCursor|null {
  const r=historicalRow(value);
  return typeof r.at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(r.at)&&Number.isFinite(Date.parse(r.at))&&typeof r.id==='string'&&/^[0-9a-f-]{36}$/i.test(r.id)
    ? {at:r.at,id:r.id}:null;
}
export function isEvidenceAfterCursor(item:EvidenceCursor, cursor:EvidenceCursor|null) {
  const micros=(at:string)=>Date.parse(at)*1000+Number((at.match(/\.(\d+)/)?.[1]??'').padEnd(6,'0').slice(3,6));
  return !cursor||micros(item.at)>micros(cursor.at)||(micros(item.at)===micros(cursor.at)&&item.id>cursor.id);
}
export async function readHistoricalReconstructionProgress() {
  const db=createServiceSupabaseClient();
  const result=await db.from('epistemic_events').select('event_id,occurred_at,payload,hash_self').eq('event_name',RECONSTRUCTION_PROGRESS_EVENT).eq('logbook_id',RECONSTRUCTION_LOGBOOK).order('sequence',{ascending:false}).limit(1).maybeSingle();
  if(result.error)return {ok:false as const,status:'READ_UNAVAILABLE' as const};
  if(!result.data)return {ok:true as const,status:'NOT_STARTED' as const,cursor:initialCursor,checkpointId:null,recordedAt:null,counts:{events:0,root:0,ledger:0}};
  const payload=historicalRow(result.data.payload),raw=historicalRow(payload.cursor),counts=historicalRow(payload.counts);
  if(!result.data.hash_self||!Number.isSafeInteger(raw.eventSequence)||Number(raw.eventSequence)<0||
    (raw.root!=null&&!safeCursor(raw.root))||(raw.ledger!=null&&!safeCursor(raw.ledger)))
    return {ok:false as const,status:'READ_UNAVAILABLE' as const};
  return {ok:true as const,status:'RECORDED' as const,cursor:{eventSequence:Number(raw.eventSequence),root:safeCursor(raw.root),ledger:safeCursor(raw.ledger)},
    checkpointId:String(result.data.event_id),recordedAt:String(result.data.occurred_at),
    counts:{events:Number(counts.events)||0,root:Number(counts.root)||0,ledger:Number(counts.ledger)||0}};
}
async function readEvidencePage(source:EvidenceSource,cursor:EvidenceCursor|null,limit:number) {
  const db=createServiceSupabaseClient();
  let page=db.from(source).select(evidenceColumns[source]).order('created_at',{ascending:true}).order('id',{ascending:true}).limit(limit);
  // Tenant-specific ledger objects are not copied to this institutional reconstruction.
  if(source==='sfi_evidence_ledger')page=page.is('account_id',null);
  if(cursor)page=page.or('created_at.gt.'+cursor.at+',and(created_at.eq.'+cursor.at+',id.gt.'+cursor.id+')');
  return page;
}
/** Read-only wakeup. A failed read never establishes that the archive is clear. */
export async function readHistoricalReconstructionWork() {
  try {
    const progress=await readHistoricalReconstructionProgress();
    if(!progress.ok)return {required:false,state:'READ_UNAVAILABLE' as const};
    const db=createServiceSupabaseClient();
    const [events,root,ledger]=await Promise.all([
      db.from('epistemic_events').select('sequence').not('event_name','in',reconstructionFilter).gt('sequence',progress.cursor.eventSequence).order('sequence').limit(1),
      readEvidencePage('root_evidence_entries',progress.cursor.root,1),
      readEvidencePage('sfi_evidence_ledger',progress.cursor.ledger,1),
    ]);
    const required=Boolean(events.data?.length||root.data?.length||ledger.data?.length);
    return {required,state:events.error||root.error||ledger.error?'PARTIAL_READ' as const:'READ_CONFIRMED' as const};
  } catch { return {required:false,state:'READ_UNAVAILABLE' as const}; }
}
/** A separate assessment, not a replacement evidence object. Match exact
 * institutional hash and recorded source link; never invent the content or
 * assert that matching records independently corroborate a claim. */
export function reconstructEvidenceMetadata(source:EvidenceSource,original:HistoricalRow,matching:HistoricalRow[]) {
  const ref=String(original.id);
  const hash=typeof original.evidence_hash==='string'&&original.evidence_hash?original.evidence_hash:null;
  const exact=hash?matching.filter(row=>row.evidence_hash===hash&&row.id!==ref):[];
  const recordedLink=typeof original.epistemic_event_id==='string'&&original.epistemic_event_id?original.epistemic_event_id:null;
  return {kind:'RECONSTRUCTED',version:RECONSTRUCTION_VERSION,originalSource:source,originalRef:ref,
    originalHash:hash,recordedAt:typeof original.created_at==='string'?original.created_at:null,
    sourceObservedAt:typeof original.observed_at==='string'?original.observed_at:null,
    recordedTrust:typeof original.trust_level==='string'?original.trust_level:null,
    recordedEventRef:recordedLink,relatedRefs:exact.map(row=>String(row.id)).sort(),
    fields:{identity:hash?'RECORDED_ORIGINAL':'UNKNOWN',crossSourceIdentity:exact.length?'EXACT_HASH_MATCH':'UNKNOWN',eventLink:recordedLink?'RECORDED_REFERENCE':'UNKNOWN',
      claimValidity:'UNKNOWN',externalReturn:'UNKNOWN',authority:'UNKNOWN'},
    boundary:'Retrospective metadata reconstruction. Source references and hash matches do not establish the truth of claims, historical occurrence, authorization, evidence admission or RETURN.'};
}
async function reconstructEvidencePage(source:EvidenceSource,cursor:EvidenceCursor|null) {
  const db=createServiceSupabaseClient(),page=await readEvidencePage(source,cursor,1);
  if(page.error)return {ok:false as const,error:'evidence_page_unavailable',cursor,processed:0};
  const item=historicalRow(page.data?.[0]);if(!item.id)return {ok:true as const,cursor,processed:0};
  const next=safeCursor({at:item.created_at,id:item.id});
  if(!next||!isEvidenceAfterCursor(next,cursor))return {ok:false as const,error:'invalid_evidence_cursor',cursor,processed:0};
  const opposite:EvidenceSource=source==='root_evidence_entries'?'sfi_evidence_ledger':'root_evidence_entries';
  let matching:HistoricalRow[]=[];
  if(typeof item.evidence_hash==='string'&&item.evidence_hash){
    let query=db.from(opposite).select('id,evidence_hash').eq('evidence_hash',item.evidence_hash).order('id').limit(8);
    if(opposite==='sfi_evidence_ledger')query=query.is('account_id',null);
    const read=await query;if(read.error)return {ok:false as const,error:'evidence_lineage_unavailable',cursor,processed:0};
    matching=read.data??[];
  }
  const assessment=reconstructEvidenceMetadata(source,item,matching);
  const eventId='evidence-reconstructed:'+sha256(assessment);
  const check=()=>db.from('epistemic_events').select('event_id,event_name,hash_self,payload').eq('event_id',eventId).maybeSingle();
  const before=await check();if(before.error)return {ok:false as const,error:'evidence_reconstruction_read_unavailable',cursor,processed:0};
  if(!before.data)await appendEpistemicEvent({eventId,eventName:EVIDENCE_RECONSTRUCTION_EVENT,logbookId:RECONSTRUCTION_LOGBOOK,epistemicClass:'derived',confidence:null,
    source:{sourceId:source,sourceType:'retrospective_metadata'},lineage:[assessment.originalRef,...assessment.relatedRefs,...(assessment.recordedEventRef?[assessment.recordedEventRef]:[])],payload:assessment,returnMode:'receipt'});
  const after=await check();
  if(after.error||!after.data?.hash_self||after.data.event_name!==EVIDENCE_RECONSTRUCTION_EVENT||sha256(after.data.payload)!==sha256(assessment))
    return {ok:false as const,error:'evidence_reconstruction_readback_unconfirmed',cursor,processed:0};
  return {ok:true as const,cursor:next,processed:1};
}
/** One small, resumable batch. Use the existing primary-write authority and
 * cost guard at callers. One deterministic checkpoint per predecessor; a
 * concurrent invocation cannot overwrite the confirmed cursor. */
export async function advanceHistoricalReconstruction(actorId:string|null=null) {
  const db=createServiceSupabaseClient(),progress=await readHistoricalReconstructionProgress();
  if(!progress.ok)return {ok:false as const,status:progress.status,processed:0};
  const [events,root,ledger]=await Promise.all([
    reconstructHistoricalEventBatch({actorId,afterSequence:progress.cursor.eventSequence,limit:3,persist:true}),
    reconstructEvidencePage('root_evidence_entries',progress.cursor.root),
    reconstructEvidencePage('sfi_evidence_ledger',progress.cursor.ledger),
  ]);
  const errors=[events.ok?null:events.error,root.ok?null:root.error,ledger.ok?null:ledger.error].filter(Boolean);
  const eventCount=events.results?.length??0;
  const processed=eventCount+root.processed+ledger.processed;
  if(!processed)return {ok:errors.length===0,status:errors.length?'BATCH_UNCONFIRMED':'NO_PENDING_RECORDS_OBSERVED',processed:0,progress,errors};
  const cursor={eventSequence:events.nextAfterSequence??progress.cursor.eventSequence,root:root.cursor,ledger:ledger.cursor};
  const counts={events:progress.counts.events+eventCount,root:progress.counts.root+root.processed,ledger:progress.counts.ledger+ledger.processed};
  const checkpointId='reconstruction-progress:'+sha256({previous:progress.checkpointId,version:RECONSTRUCTION_VERSION});
  // A competing call with the same predecessor can only claim this same ID.
  const checkpoint={cursor,counts,errors,previous:progress.checkpointId,boundary:'Counts are traversed records, not independently verified claims. Unknowns remain unknown.'};
  await appendEpistemicEvent({eventId:checkpointId,eventName:RECONSTRUCTION_PROGRESS_EVENT,logbookId:RECONSTRUCTION_LOGBOOK,
    epistemicClass:'derived',confidence:null,source:{sourceId:'historical_reconstruction',sourceType:'bounded_continuation'},payload:checkpoint,
    lineage:progress.checkpointId?[progress.checkpointId]:[],actorId,returnMode:'receipt'});
  const confirmed=await db.from('epistemic_events').select('event_id,event_name,payload,hash_self').eq('event_id',checkpointId).maybeSingle();
  if(confirmed.error||!confirmed.data?.hash_self||confirmed.data.event_name!==RECONSTRUCTION_PROGRESS_EVENT)
    return {ok:false as const,status:'CHECKPOINT_UNCONFIRMED',processed:0};
  if(sha256(confirmed.data.payload)!==sha256(checkpoint))return {ok:true as const,status:'CONCURRENT_CHECKPOINT_RECORDED',processed:0};
  return {ok:errors.length===0,status:errors.length?'PARTIAL_BATCH_RECORDED':'BATCH_RECORDED',processed,cursor,counts,errors,checkpointId};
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
