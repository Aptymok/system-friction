import { NextResponse } from 'next/server'

import { requireRootActor } from '@/root/server';
import { createEvidenceEnvelope } from '@/memory/evidence/evidence'
import { createServiceSupabaseClient } from '@/integrations/supabase/server'
import { randomUUID } from 'crypto';
import { writeInstitutionalMemory } from '@/memory/InstitutionalMemoryWriter';

export const dynamic = 'force-dynamic'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function str(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

export async function POST(request: Request) {
  const gate = await requireRootActor('scorefriction.evidence.ingest.write');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const body = record(await request.json().catch(() => ({})))
  const caseId = str(body.caseId, `SF-${Date.now().toString(36)}`)
  const raw = str(body.raw, JSON.stringify(body.payload ?? {}))
  const envelope = createEvidenceEnvelope({
    sourceName: str(body.sourceName ?? body.label, 'scorefriction-evidence'),
    sourceUrl: str(body.sourceUrl) || null,
    raw,
    anonymized: true,
    payloadSummary: { caseId, module: 'scorefriction', length: raw.length },
  })

  try {
    const service = createServiceSupabaseClient()

    // 1. Insertar en el ledger de evidencia
    const { data, error } = await service.from('sfi_evidence_ledger').insert({
      case_id: caseId,
      module: 'scorefriction',
      evidence_kind: envelope.kind,
      source_name: envelope.sourceName,
      source_url: envelope.sourceUrl,
      private_ref: envelope.privateRef,
      public_summary: envelope.payloadSummary,
      evidence_hash: envelope.hash,
      anonymized: envelope.anonymized,
      trust_level: envelope.trustLevel,
      trust_score: envelope.trustScore,
      ldi: envelope.ldi,
      public_weight: envelope.publicWeight,
      observed_at: envelope.observedAt,
    }).select('id').single()

    if (error) throw new Error(error.message)

    const evidenceId = data?.id
    if (!evidenceId) throw new Error('ledger_insert_missing_receipt')

    // 2. Registrar admisión en memoria institucional (ADR-017).
    // The existing evidence scorer supplies the assessment; no default trust.
    const memory = await writeInstitutionalMemory({
      entityType: 'EVIDENCE',
      entityId: evidenceId,
      confidence: envelope.trustScore,
      source: {
        component: 'EvidenceService',
      },
      provenance: {
        originTable: 'sfi_evidence_ledger',
        originId: evidenceId,
        confidenceBasis: 'calculateEvidenceTrust',
        trustLevel: envelope.trustLevel,
      },
      authorization: {
        rule: 'EVIDENCE_ADMISSION',
      },
      payload: { caseId, originId: evidenceId, originTable: 'sfi_evidence_ledger', storagePolicy: 'REFERENCE_ONLY' },
    })

    return NextResponse.json({
      ok: true,
      status: memory.ok ? 'ACTIVE' : 'DEGRADED_BLOCKING',
      evidence_persisted: true,
      memory_persisted: memory.ok,
      memory_error: memory.ok ? null : memory.error ?? 'memory_admission_failed',
      evidence: { ...envelope, id: evidenceId, caseId }
    })

  } catch (error) {
    return NextResponse.json({
      ok: false,
      status: 'DEGRADED_BLOCKING',
      error: error instanceof Error ? error.message : 'ledger_write_failed',
      evidence: { ...envelope, caseId },
    }, { status: 500 })
  }
}