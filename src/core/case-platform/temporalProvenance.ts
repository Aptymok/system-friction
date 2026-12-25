/**
 * C13-C14: read-only multi-clock projection. Provider-displayed dates,
 * documentary timestamps and case-ingest times are never interchangeable.
 */
export const SFI_CASE_TEMPORAL_PROVENANCE_CONTRACT='SFI-CASE-TEMPORAL-PROVENANCE-1.0' as const;
type Dict=Record<string,unknown>;
export type TemporalCaseObject={
  kind:string; createdAt:string; observedAt?:string|null;
  canonicalRef:{id:string}; payload:Dict;
};
export type TemporalFact={
  objectRef:string;
  objectKind:string;
  clock:'DOCUMENT_CREATED'|'DOCUMENT_MODIFIED'|'PROVIDER_DISPLAYED_RELEASE'|'OBSERVATION_RECORDED'|'CASE_OBJECT_PERSISTED';
  value:string;
  precision:'DAY'|'TIMESTAMP';
  interpretation:'DOCUMENT_METADATA'|'PROVIDER_CLAIM'|'RECORDED_OBSERVATION'|'INSTITUTIONAL_INGEST';
  relationToCutoff:'BEFORE_OR_ON_CUTOFF'|'AFTER_CUTOFF'|'NOT_COMPARABLE';
  historicalStatus:'NO_RETROSPECTIVE_VERIFICATION';
  source:string|null;
};
function dict(x:unknown):Dict{return x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Dict:{};}
function txt(x:unknown):string|null{return typeof x==='string'&&x.trim()?x.trim():null;}
// Date-only values express an interval, not midnight or end-of-day knowledge.
// PostgreSQL can preserve microseconds; retain up to nanoseconds instead of
// letting Date.parse silently truncate fractions across an exact cutoff.
type ValidTime={value:string;precision:'DAY'|'TIMESTAMP'; earliest:bigint; latest:bigint};
function validTime(x:unknown):ValidTime|null{
  const v=txt(x);if(!v)return null;
  const day=v.slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
  const dayMs=Date.parse(day+'T00:00:00Z');
  if(!Number.isFinite(dayMs)||new Date(dayMs).toISOString().slice(0,10)!==day)return null;
  if(v===day){
    const earliest=BigInt(dayMs)*1_000_000n;
    return {value:v,precision:'DAY',earliest,latest:earliest+86_400_000_000_000n-1n};
  }
  const m=/^(\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2}):(\d{2}))(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(v);
  if(!m||Number(m[2])>23||Number(m[3])>59||Number(m[4])>59)return null;
  const base=Date.parse(m[1]+m[6]);
  if(!Number.isFinite(base))return null;
  const fraction=(m[5]??'').padEnd(9,'0');
  const instant=BigInt(base)*1_000_000n+BigInt(fraction);
  const displayedFraction=fraction.replace(/0+$/,'').padEnd(3,'0');
  const utc=new Date(base).toISOString().replace(/\.000Z$/,'.'+displayedFraction+'Z');
  return {value:utc,precision:'TIMESTAMP',earliest:instant,latest:instant};
}
export function normalizeTemporalFact(value:unknown):string|null{return validTime(value)?.value??null;}
export function compareTemporalFact(value:string,cutoff:string):TemporalFact['relationToCutoff']{
  const event=validTime(value), stop=validTime(cutoff);
  if(!event||!stop)return 'NOT_COMPARABLE';
  if(event.latest<=stop.earliest)return 'BEFORE_OR_ON_CUTOFF';
  if(event.earliest>stop.latest)return 'AFTER_CUTOFF';
  return 'NOT_COMPARABLE';
}
/** Only project timestamp metadata; never expose private text, media or URLs. */
export function projectCaseTemporalProvenance(
  objects:readonly TemporalCaseObject[],cutoff:string,maxFacts=300,
){
  const facts:TemporalFact[]=[];let skippedInvalid=0;
  const add=(o:TemporalCaseObject,clock:TemporalFact['clock'],value:unknown,
    interpretation:TemporalFact['interpretation'],source:string|null)=>{
    if(value===null||value===undefined)return;
    const valid=validTime(value);
    if(!valid){skippedInvalid++;return;}
    facts.push({objectRef:o.canonicalRef.id,objectKind:o.kind,clock,
      value:valid.value,precision:valid.precision,interpretation,
      relationToCutoff:compareTemporalFact(valid.value,cutoff),
      historicalStatus:'NO_RETROSPECTIVE_VERIFICATION',source});
  };
  for(const o of objects){
    const p=dict(o.payload),m=dict(p.metadata);
    if(o.kind==='SOURCE'&&p.sourceType==='AUTHORED_DOCUMENT'){
      add(o,'DOCUMENT_CREATED',m.fileCreatedAt,'DOCUMENT_METADATA',txt(p.label));
      add(o,'DOCUMENT_MODIFIED',m.fileModifiedAt,'DOCUMENT_METADATA',txt(p.label));
    }
    if(o.kind==='SOURCE'&&p.sourceType==='PUBLIC_PROVIDER_CATALOG'){
      add(o,'PROVIDER_DISPLAYED_RELEASE',m.providerDisplayedReleaseDate,
        'PROVIDER_CLAIM',txt(m.supplier));
    }
    if(o.kind==='OBSERVATION'){
      add(o,'PROVIDER_DISPLAYED_RELEASE',p.providerDisplayedReleaseDate,
        'PROVIDER_CLAIM',txt(p.provider));
      add(o,'OBSERVATION_RECORDED',o.observedAt,
        'RECORDED_OBSERVATION',txt(p.provider));
    }
    add(o,'CASE_OBJECT_PERSISTED',o.createdAt,'INSTITUTIONAL_INGEST',null);
  }
  facts.sort((a,b)=>{
    const aa=validTime(a.value)!.earliest,bb=validTime(b.value)!.earliest;
    return (aa<bb?-1:aa>bb?1:0)||a.objectRef.localeCompare(b.objectRef)||a.clock.localeCompare(b.clock);
  });
  const cap=Number.isFinite(maxFacts)?Math.max(1,Math.min(1000,Math.trunc(maxFacts))):300;
  return {
    contract:SFI_CASE_TEMPORAL_PROVENANCE_CONTRACT,cutoff,
    snapshotObjectCount:objects.length,
    events:facts.slice(0,cap),totalFacts:facts.length,
    truncated:facts.length>cap,skippedInvalid,
    boundary:'DOCUMENT_DATES_PROVIDER_CLAIMS_AND_INGEST_TIMES_ARE_DISTINCT_NOT_EVIDENCE_ADJUDICATION_OR_RETURN',
    warning:'Provider dates observed after cutoff do not establish historic visibility. This data plane snapshot may be stale.',
  };
}

/** Read-only inventory from records already authorized by the case reader.
 * It establishes registration chronology and explicit recorded adjudication,
 * never actor access, source retrievability, or a demonstrated loss instant.
 */
import type { RemovalProjection } from './evidenceRemoval';
type HorizonRef={id:string;version?:string|null;hash?:string|null};
import type { SourceVerification } from './sourceVerification';
type HorizonObject=TemporalCaseObject & {id?:string;canonicalRef:HorizonRef;sourceRefs?:HorizonRef[];recordRefs?:HorizonRef[];evidenceRefs?:HorizonRef[]};
type HorizonDecision={id:string;createdAt:string;decidedBy?:string;signedReceipt?:{receiptHash:string;contextRefs:unknown[]}|null};
type HorizonAdjudication={evidenceRef:HorizonRef;state:string;assessments?:{decision:string|null}[]};
const refKey=(r:HorizonRef)=>JSON.stringify([r.id,r.version??null,r.hash??null]);
export function projectCaseReconstructionHorizon(
  objects:readonly HorizonObject[],decisions:readonly HorizonDecision[],
  adjudications:readonly HorizonAdjudication[],readComplete:boolean,maxRows=100,offset=0,removals:readonly RemovalProjection[]=[],sourceVerifications:readonly SourceVerification[]=[],asOf?:string|null, receiptAnchors:readonly import('./receiptAnchor').ReceiptAnchor[]=[],
){
  const cursor=asOf?validTime(asOf):null;
  if(asOf&&(!cursor||cursor.precision!=='TIMESTAMP'))throw new Error('SFI_HORIZON_CURSOR_INVALID');
  const atCursor=cursor?{
    at:cursor.value,
    currentRecordsKnownByCursor:objects.filter(o=>compareTemporalFact(o.createdAt,cursor.value)==='BEFORE_OR_ON_CUTOFF').length,
    currentRecordsRegisteredLater:objects.filter(o=>compareTemporalFact(o.createdAt,cursor.value)==='AFTER_CUTOFF').length,
    removedByCursor:removals.filter(r=>compareTemporalFact(r.removedAt,cursor.value)==='BEFORE_OR_ON_CUTOFF').length,
    checkedByCursor:sourceVerifications.filter(r=>compareTemporalFact(r.checkedAt,cursor.value)==='BEFORE_OR_ON_CUTOFF').length,
    decisionsRecordedByCursor:decisions.filter(d=>compareTemporalFact(d.createdAt,cursor.value)==='BEFORE_OR_ON_CUTOFF').length,
    boundary:'CURRENT_RECORDS_AND_RETAINED_RECEIPTS_ONLY_NOT_FULL_HISTORICAL_STATE'
  }:null;
  const index=new Map<string,HorizonObject[]>();
  for(const o of objects)index.set(o.canonicalRef.id,[...(index.get(o.canonicalRef.id)??[]),o]);
  const resolve=(r:HorizonRef)=>{
    const candidates=(index.get(r.id)??[]).filter(o=>(!r.version||o.canonicalRef.version===r.version)&&(!r.hash||o.canonicalRef.hash===r.hash));
    return candidates.length===1?candidates[0]:null;
  };
  const linked=new Set<string>(),missing=new Map<string,HorizonRef>();
  for(const o of objects)for(const r of [...(o.sourceRefs??[]),...(o.recordRefs??[]),...(o.evidenceRefs??[])]){
    const target=resolve(r);
    if(target){linked.add(refKey(o.canonicalRef));linked.add(refKey(target.canonicalRef));}
    else missing.set(refKey(r),r);
  }
  const adjudicationByRef=new Map(adjudications.map(a=>[refKey(a.evidenceRef),a]));
  const evidence=objects.filter(o=>o.kind==='EVIDENCE');
  const sourceRows=objects.filter(o=>o.kind==='SOURCE').map(o=>({objectId:o.id??null,ref:o.canonicalRef,eligible:typeof o.canonicalRef.hash==='string'&&/^[a-f0-9]{64}$/.test(o.canonicalRef.hash)&&o.canonicalRef.id==='case-source:local-sha256:'+o.canonicalRef.hash,checks:sourceVerifications.filter(v=>refKey(v.sourceRef)===refKey(o.canonicalRef)).sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt))}));
  const inventory=evidence.map(o=>{
    const a=adjudicationByRef.get(refKey(o.canonicalRef));
    return {ref:o.canonicalRef,recordedAt:validTime(o.createdAt)?.value??null,
      linkage:linked.has(refKey(o.canonicalRef))?'LINKED':'UNLINKED',
      adjudication:a?.assessments?.some(x=>x.decision==='INVALIDATED')?'INVALIDATED':a?.state??'UNASSESSED',
      auditAvailability:'CASE_RECORD_PRESENT_SOURCE_RETRIEVAL_NOT_VERIFIED' as const};
  }).sort((a,b)=>refKey(a.ref).localeCompare(refKey(b.ref)));
  const counts={evidence:evidence.length,removed:removals.length,linked:inventory.filter(e=>e.linkage==='LINKED').length,
    unlinked:inventory.filter(e=>e.linkage==='UNLINKED').length,
    invalidated:inventory.filter(e=>e.adjudication==='INVALIDATED').length,
    missingReferences:missing.size};
  const decisionRows=decisions.map(d=>{
    const relations=evidence.map(e=>compareTemporalFact(e.createdAt,d.createdAt));
    return {decisionId:d.id,decisionAt:validTime(d.createdAt)?.value??null,
      signedContextReceipt:d.signedReceipt?.receiptHash??null,
      signedContextCount:d.signedReceipt?.contextRefs.length??null,
      recordedBeforeOrAt:relations.filter(r=>r==='BEFORE_OR_ON_CUTOFF').length,
      recordedAfter:relations.filter(r=>r==='AFTER_CUTOFF').length,
      indeterminate:relations.filter(r=>r==='NOT_COMPARABLE').length,
      independentDigestMatches:sourceRows.flatMap(s=>s.checks.filter(v=>v.result==='MATCH'&&d.decidedBy&&v.auditorId!==d.decidedBy&&compareTemporalFact(v.checkedAt,d.createdAt)==='AFTER_CUTOFF')).length,
      boundary:'CASE_REGISTRATION_NOT_DECISION_MAKER_ACCESS'};
  });
  const cap=Number.isFinite(maxRows)?Math.max(1,Math.min(300,Math.trunc(maxRows))):100;
  const allMissing=[...missing.values()].sort((a,b)=>refKey(a).localeCompare(refKey(b)));
  const removed=[...removals].sort((a,b)=>a.removedAt.localeCompare(b.removedAt)||a.receiptId.localeCompare(b.receiptId));
  const pageExtent=Math.max(inventory.length,allMissing.length,removed.length,sourceRows.length);
  const start=Number.isFinite(offset)?Math.min(pageExtent,Math.max(0,Math.trunc(offset))):0;
  return {contract:'SFI-CASE-RECONSTRUCTION-HORIZON-READ-1.0' as const,
    status:!readComplete?'READ_INCOMPLETE':removals.length?'GAPS_PRESENT':!evidence.length||!decisions.length?'NOT_ESTABLISHED'
      :counts.unlinked||counts.invalidated||counts.missingReferences||decisionRows.some(d=>d.indeterminate||!d.recordedBeforeOrAt)?'GAPS_PRESENT':'REGISTRATION_RECONSTRUCTED_ONLY',
    horizonCrossedAt:null,availability:sourceVerifications.length?'SOURCE_BYTE_CHECKS_RECORDED_CUSTODY_NOT_VERIFIED': 'ACTOR_ACCESS_AND_INDEPENDENT_RETRIEVAL_NOT_VERIFIED',
    counts,atCursor,receiptAnchors,decisions:decisionRows,sources:sourceRows.slice(start,start+cap),sourceVerificationCount:sourceVerifications.length, removed:removed.slice(start,start+cap),inventory:inventory.slice(start,start+cap),totalInventory:inventory.length,offset:start,
    pageLimit:cap,nextOffset:start+cap<pageExtent?start+cap:null,missingRefs:allMissing.slice(start,start+cap),missingRefsTruncated:missing.size>cap,
    boundary:'Case removal records the loss of the specific case copy, not irretrievability of every copy or an established reconstruction horizon. Invalidated means adjudication, not source disappearance.'};
}
