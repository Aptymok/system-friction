/**
 * Presentation-only institutional evidence inventory.
 * An operational trace is not promoted to institutional evidence by being listed.
 * Projections intentionally drop arbitrary JSON payload, actor identifiers and raw case content.
 */
export type InventorySource = 'root_evidence_entries' | 'sfi_evidence_ledger' | 'epistemic_events';
export type InventoryAdmission = 'ROOT_CAPTURED_UNVERIFIED_CLAIMS' | 'LEDGER_RECORDED_CHECK_STATUS' | 'EVENT_NOT_ADMITTED';
export type InstitutionalInventoryItem = {
  ref: string;
  title: string;
  source: InventorySource;
  kind: string;
  epistemicClass: string;
  admission: InventoryAdmission;
  recordedAt: string | null;
  contentHash: string | null;
  reconstruction?: {status:'RECONSTRUCTED'; ref:string; recordedAt:string|null; known:number; inferred:number; unknown:number; conflicted:number; related:number; summary:string};
};
export type InstitutionalEvidenceInventory = {
  generatedAt: string;
  totals: { rootEvidence: number | null; ledgerEvidence: number | null; operationalEvents: number | null };
  items: InstitutionalInventoryItem[];
  sampleLimitPerSource: number;
  exhaustive: false;
  warnings: string[];
  boundary: string;
};
type Row = Record<string, unknown>;
const string = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const at = (value: unknown) => string(value) || null;

export function projectRootEvidence(item: Row): InstitutionalInventoryItem {
  return {
    ref: string(item.id), title: string(item.title) || 'Untitled ROOT evidence record',
    source: 'root_evidence_entries', kind: string(item.evidence_type) || 'root_evidence',
    epistemicClass: 'CAPTURED', admission: 'ROOT_CAPTURED_UNVERIFIED_CLAIMS',
    recordedAt: at(item.created_at), contentHash: at(item.evidence_hash),
  };
}
export function projectLedgerEvidence(item: Row): InstitutionalInventoryItem {
  return {
    ref: string(item.id), title: string(item.source_name) || 'Institutional ledger item',
    source: 'sfi_evidence_ledger', kind: string(item.evidence_kind) || 'evidence',
    epistemicClass: string(item.trust_level)||'RECORDED', admission: 'LEDGER_RECORDED_CHECK_STATUS',
    recordedAt: at(item.observed_at) ?? at(item.created_at), contentHash: at(item.evidence_hash),
  };
}
export function projectOperationalEvent(item: Row): InstitutionalInventoryItem {
  return {
    ref: string(item.event_id), title: string(item.event_name) || 'Unnamed operational event',
    source: 'epistemic_events', kind: 'EVENT_TRACE',
    epistemicClass: string(item.epistemic_class) || 'UNKNOWN',
    admission: 'EVENT_NOT_ADMITTED', recordedAt: at(item.occurred_at),
    contentHash: null,
  };
}

const record=(value:unknown):Row=>value&&typeof value==='object'&&!Array.isArray(value)?value as Row:{};
/** No original payload text or arbitrary inferred values leave this metadata
 * projection. The assessment is separate from source epistemic class. */
export function projectReconstruction(row:Row):InstitutionalInventoryItem['reconstruction']|undefined {
  const payload=record(row.payload);
  if(payload.kind!=='RECONSTRUCTED'||!string(row.event_id)||!string(row.hash_self))return undefined;
  const counts=record(payload.counts),fields=record(payload.fields);
  const numeric=(key:string)=>Number.isSafeInteger(counts[key])&&Number(counts[key])>=0?Number(counts[key]):0;
  const metadata=typeof payload.originalSource==='string';
  const values=Object.values(fields);
  const related=Array.isArray(payload.relatedEventRefs)?payload.relatedEventRefs.length:Array.isArray(payload.relatedRefs)?payload.relatedRefs.length:0;
  const known=metadata?values.filter(v=>['RECORDED_ORIGINAL','RECORDED_REFERENCE','EXACT_HASH_MATCH'].includes(String(v))).length:numeric('RECORDED_ORIGINAL');
  const unknown=metadata?values.filter(v=>v==='UNKNOWN').length:numeric('UNKNOWN');
  const inferred=numeric('INFERRED'),conflicted=numeric('CONFLICTED');
  return {status:'RECONSTRUCTED',ref:string(row.event_id),recordedAt:at(row.occurred_at),known,inferred,unknown,conflicted,related,
    summary:metadata?(related?'Exact matching evidence references recovered.':'Original metadata assessed; no matching cross-source identity confirmed.'):'Original event fields and explicit historical links assessed. Conflicting and absent values remain unresolved.'};
}
