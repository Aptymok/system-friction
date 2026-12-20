import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { isSfiContinuityConfigured, readContinuityCanonicalCognitiveTwinMemoryRows } from '@/memory/data-plane/continuityPostgres';

const CANONICAL_MEMORY_MODULE = 'institutionalEventPipeline';
const PAGE_SIZE = 128;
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
  if (!key || !type) return null;
  const content = record(raw.content);
  const createdAt = text(row.created_at);
  return {
    id: text(row.id) ?? key,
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

export async function readCanonicalCognitiveTwinMemory(limit = 64) {
  const db = createServiceSupabaseClient();
  const requested = Math.max(1, Math.min(limit, 256));
  const latestByKey = new Map<string, CanonicalCognitiveTwinMemory>();
  const seenKeys = new Set<string>();
  let offset = 0;
  let rowsError: string | null = null;
  let scannedRows = 0;
  let readPlane: 'SUPABASE' | 'NEON' | 'UNAVAILABLE' = 'SUPABASE';
  let primaryDiagnostic: string | null = null;

  while (latestByKey.size < requested) {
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
      const page = await db.from('sfi_amv_memory')
        .select('id,module,input_summary,memory_delta,source_trust,requires_human_validation,created_at')
        .eq('module', CANONICAL_MEMORY_MODULE)
        .not('memory_delta->raw->>memoryKey', 'is', null)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (page.error) {
        primaryDiagnostic = page.error.message;
        if (!isSfiContinuityConfigured()) {
          rowsError = page.error.message;
          readPlane = 'UNAVAILABLE';
          break;
        }
        latestByKey.clear();
        seenKeys.clear();
        scannedRows = 0;
        offset = 0;
        readPlane = 'NEON';
        continue;
      }
      rows = page.data ?? [];
    }

    scannedRows += rows.length;
    for (const item of rows) {
      const memory = fromAmvRow(item);
      if (!memory || seenKeys.has(memory.memory_key)) continue;
      seenKeys.add(memory.memory_key);
      if (!CONSUMABLE_MEMORY_STATUSES.has(memory.status)) continue;
      latestByKey.set(memory.memory_key, memory);
      if (latestByKey.size >= requested) break;
    }
    if (rows.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return {
    rows: [...latestByKey.values()],
    eventCount: seenKeys.size,
    eventCountExact: scannedRows < PAGE_SIZE && !rowsError,
    scannedRows,
    error: rowsError,
    readPlane,
    primaryDiagnostic,
    policy: 'VERIFIED_OR_CANONICAL_ONLY' as const,
    boundary: 'eventCount is the number of distinct memory keys observed in the bounded scan, not a COUNT(*) of the full table unless eventCountExact=true.',
  };
}
