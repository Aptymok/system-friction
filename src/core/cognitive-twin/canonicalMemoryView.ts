import 'server-only';

import { executeAbortableQuery } from '@/integrations/supabase/abortableQuery';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { isSfiContinuityConfigured, readContinuityCanonicalCognitiveTwinMemoryRows } from '@/memory/data-plane/continuityPostgres';

const CANONICAL_MEMORY_MODULE = 'institutionalEventPipeline';
const PAGE_SIZE = 128;
const MAX_SCAN_PAGES = 8;
const CONSUMABLE_MEMORY_STATUSES = new Set(['VERIFIED', 'CANONICAL']);

type Row = Record<string, unknown>;

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
}

function memoryStatus(content: Row) {
  const lifecycle = text(content.lifecycleStatus);
  if (lifecycle === 'REJECTED' || lifecycle === 'OBSOLETE' || lifecycle === 'FOUNDER_RESERVED') return lifecycle;
  if (lifecycle === 'INSTITUTIONALIZED') return 'CANONICAL';
  if (lifecycle === 'REPRODUCIBLE') return 'VERIFIED';
  const declared = text(content.memoryStatus) ?? text(content.status);
  if (declared && ['CANDIDATE', 'VERIFIED', 'CANONICAL', 'REJECTED', 'OBSOLETE', 'FOUNDER_RESERVED'].includes(declared)) return declared;
  return 'CANDIDATE';
}

export type CanonicalCognitiveTwinMemory = {
  id: string;
  memory_key: string;
  memory_type: string;
  status: string;
  content: unknown;
  evidence_refs: string[];
  source_kind: string | null;
  source_ref: string | null;
  version: string;
  created_at: string | null;
  updated_at: string | null;
  canonical_store: 'sfi_amv_memory';
};

function fromAmvRow(value: unknown): CanonicalCognitiveTwinMemory | null {
  const row = record(value);
  const delta = record(row.memory_delta);
  const raw = record(delta.raw);
  const key = text(raw.memoryKey);
  const type = text(raw.memoryType);
  if (!key || !type || !text(row.id) || !text(row.created_at)) return null;
  const content = record(raw.content);
  const createdAt = text(row.created_at);
  return {
    id: text(row.id)!,
    memory_key: key,
    memory_type: type,
    status: memoryStatus(content),
    content: raw.content ?? null,
    evidence_refs: strings(raw.evidenceRefs),
    source_kind: text(raw.sourceKind),
    source_ref: text(raw.sourceRef),
    version: text(content.cognitiveTwinExperienceContract) ?? 'SFI-CT-EXPERIENCE-2.0',
    created_at: createdAt,
    updated_at: createdAt,
    canonical_store: 'sfi_amv_memory',
  };
}

type MemoryReadOptions = {
  cutoff?: string;
  includeCandidates?: boolean;
  excludeRaw?: (raw: Row) => boolean;
};

/** This is the shared per-row admission used by both read planes, including
 * candidate-inclusive views. The current WorldSpect contract has no admitted
 * pressure instrument; a legacy VERIFIED/CANONICAL label cannot change that.
 * A historical row remains intact in the archive and its latest revision
 * still shadows older entries via the caller's seenKeys gate. */
export function projectCanonicalCognitiveTwinMemoryRow(value: unknown, options: MemoryReadOptions = {}) {
  const raw = record(record(record(value).memory_delta).raw);
  const sourceKind = text(raw.sourceKind)?.toLowerCase();
  const memoryKey = text(raw.memoryKey)?.toUpperCase();
  if (sourceKind === 'worldspect_snapshots' || memoryKey?.startsWith('SFI:OBSERVATORY:WORLDSPECT:')) {
    return { memory: null, excluded: true };
  }
  const memory = fromAmvRow(value);
  if (!memory) return { memory: null, excluded: false };
  if (!CONSUMABLE_MEMORY_STATUSES.has(memory.status) && !(options.includeCandidates && memory.status === 'CANDIDATE'))
    return { memory: null, excluded: false };
  if (options.excludeRaw?.(raw)) return { memory: null, excluded: true };
  return { memory, excluded: false };
}

/** Shared projection; historical reads stay on the primary plane to preserve experimental cutoffs. */
export async function readCanonicalCognitiveTwinMemory(limit = 64, options: MemoryReadOptions = {}) {
  const db = createServiceSupabaseClient();
  const requested = Number.isFinite(limit) ? Math.max(1, Math.min(Math.floor(limit), 256)) : 64;
  const latestByKey = new Map<string, CanonicalCognitiveTwinMemory>();
  const seenKeys = new Set<string>();
  let offset = 0;
  let rowsError: string | null = null;
  let scannedRows = 0;
  let excluded = 0;
  let exhausted = false;
  let pages = 0;
  let readPlane: 'SUPABASE' | 'NEON' | 'UNAVAILABLE' = 'SUPABASE';
  let primaryDiagnostic: string | null = null;

  while (latestByKey.size < requested && pages < MAX_SCAN_PAGES) {
    pages += 1;
    let rows: unknown[] = [];

    if (readPlane === 'NEON') {
      try {
        rows = await readContinuityCanonicalCognitiveTwinMemoryRows({ offset, limit: PAGE_SIZE });
      } catch (continuityError) {
        rowsError = `${primaryDiagnostic ?? 'supabase_cognitive_memory_read_failed'}; continuity=${continuityError instanceof Error ? continuityError.message : 'continuity_read_failed'}`;
        readPlane = 'UNAVAILABLE';
        break;
      }
    } else {
      let query = db.from('sfi_amv_memory')
        .select('id,module,input_summary,memory_delta,source_trust,requires_human_validation,created_at')
        .eq('module', CANONICAL_MEMORY_MODULE)
        .not('memory_delta->raw->>memoryKey', 'is', null);
      if (options.cutoff) query = query.lte('created_at', options.cutoff);
      const page = await executeAbortableQuery(query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1));

      if (page.error) {
        primaryDiagnostic = page.error.message;
        if (options.cutoff || !isSfiContinuityConfigured()) {
          rowsError = page.error.message;
          readPlane = 'UNAVAILABLE';
          break;
        }
        latestByKey.clear();
        seenKeys.clear();
        scannedRows = 0;
        excluded = 0;
        offset = 0;
        readPlane = 'NEON';
        continue;
      }
      rows = page.data ?? [];
    }

    scannedRows += rows.length;
    for (const item of rows) {
      const raw = record(record(record(item).memory_delta).raw);
      const key = text(raw.memoryKey);
      if (!key || seenKeys.has(key)) continue;
      // Mark the latest key before filtering, so an older revision cannot resurrect it.
      seenKeys.add(key);
      const admission = projectCanonicalCognitiveTwinMemoryRow(item, options);
      if (admission.excluded) excluded += 1;
      const memory = admission.memory;
      if (!memory) continue;
      latestByKey.set(memory.memory_key, memory);
      if (latestByKey.size >= requested) break;
    }
    if (rows.length < PAGE_SIZE) { exhausted = latestByKey.size < requested; break; }
    offset += PAGE_SIZE;
  }

  return {
    rows: [...latestByKey.values()],
    eventCount: seenKeys.size,
    eventCountExact: exhausted && !rowsError,
    excluded,
    scanTruncated: !exhausted && latestByKey.size < requested && !rowsError,
    scannedRows,
    error: rowsError,
    readPlane,
    primaryDiagnostic,
    policy: options.includeCandidates ? 'CANDIDATE_VERIFIED_OR_CANONICAL' as const : 'VERIFIED_OR_CANONICAL_ONLY' as const,
    boundary: 'eventCount is the number of distinct memory keys observed in the bounded scan, not a COUNT(*) of the full table unless eventCountExact=true.',
  };
}
