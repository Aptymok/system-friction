import 'server-only';

import { readEvidenceReadiness } from '@/memory/evidence/evidenceCandidates';
import { dispatchQueuedProposal } from '@/core/execution/governedExecutionRouter';
import { decideActionProposal, isReadyForInstitutionalAdoption } from '@/root/governance/proposalLifecycle';
import { queueApprovedProposal } from '@/root/governance/proposalQueue';
import { classifyProposalDecisionBoundary } from '@/root/governance/rootDecisionBoundary';
import { recordValue, stringValue } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { captureShadowBatch, captureShadowResult, type ShadowObserver } from '@/core/continuity/shadowObserver';
import { appendEpistemicEvent } from '@/memory/events/eventStore';

type Row = Record<string, unknown>;

const AUTO_ACTOR = 'sfi_operational_controller';

function proposalType(row: Row) {
  const expected = recordValue(row.expected_field_delta);
  const payload = recordValue(expected.payload);
  const proportionality = recordValue(row.proportionality_check);
  return stringValue(row.proposal_type)
    ?? stringValue(expected.proposalType)
    ?? stringValue(expected.proposal_type)
    ?? stringValue(payload.proposalType)
    ?? stringValue(payload.proposal_type)
    ?? stringValue(proportionality.proposalType)
    ?? stringValue(proportionality.proposal_type)
    ?? 'unknown';
}

function explicitEvidenceRequired(row: Row) {
  const expected = recordValue(row.expected_field_delta);
  const payload = recordValue(expected.payload);
  const candidates = [
    payload.evidenceSlots,
    payload.evidence_slots,
    payload.requiredEvidence,
    payload.required_evidence,
    expected.evidenceSlots,
    expected.requiredEvidence,
  ];
  return candidates.some((value) => Array.isArray(value) && value.length > 0);
}

function riskState(row: Row) {
  return stringValue(row.risk_level)?.toLowerCase() ?? 'unknown';
}

async function requestOperationalEvidence(row: Row, proposalId: string) {
  return decideActionProposal({
    proposalId,
    actorId: AUTO_ACTOR,
    actorLabel: 'SFI operational controller',
    decision: 'request_evidence',
    decisionAuthority: 'controller',
    currentRow: row,
    note: 'Operational evidence acquisition requested automatically. This is not a ROOT decision and does not authorize canon or an external effect.',
  });
}

async function authorizeAndDispatchOperational(row: Row, proposalId: string) {
  const decision = await decideActionProposal({
    proposalId,
    actorId: AUTO_ACTOR,
    actorLabel: 'SFI operational controller',
    decision: 'accept',
    decisionAuthority: 'controller',
    currentRow: row,
    note: 'Routine operational work advanced automatically inside existing authority. No founder approval was required.',
  });
  if (!decision.ok) return { ok: false as const, stage: 'authorize', proposalId, error: decision.error };

  const queue = await queueApprovedProposal({
    proposalId,
    actorId: AUTO_ACTOR,
    actorLabel: 'SFI operational controller',
    decisionAuthority: 'controller',
    currentRow: decision.data as Row,
    note: 'Automatically queued after non-sovereign operational authorization.',
  });
  if (!queue.ok) return { ok: false as const, stage: 'queue', proposalId, error: queue.error };

  const execution = await dispatchQueuedProposal(proposalId);
  return {
    ok: execution.ok,
    stage: execution.ok ? 'dispatched' : 'dispatch_blocked',
    proposalId,
    decisionClass: 'OPERATIONAL_WORK' as const,
    execution,
    canonicalPromotionAllowed: false,
    founderApprovalRequired: false,
  };
}

async function advanceOne(row: Row) {
  const proposalId = stringValue(row.id);
  if (!proposalId) return { ok: false as const, stage: 'invalid', error: 'proposal_id_missing' };
  if (proposalType(row) === 'evidence_candidate') return { ok: true as const, stage: 'skipped_evidence_candidate', proposalId };

  if (isReadyForInstitutionalAdoption(row)) {
    return { ok: true as const, stage: 'institutional_adoption_pending', proposalId, founderApprovalRequired: true };
  }

  const decisionClass = classifyProposalDecisionBoundary(row);
  if (decisionClass !== 'OPERATIONAL_WORK') {
    return {
      ok: true as const,
      stage: 'sovereign_boundary',
      proposalId,
      decisionClass,
      founderApprovalRequired: true,
    };
  }

  const risk = riskState(row);
  if (risk === 'unknown') return { ok: true as const, stage: 'risk_pending', proposalId, founderApprovalRequired: false };
  if (risk === 'unassessable' || risk === 'missing_input_for_risk') {
    return { ok: true as const, stage: 'missing_risk_input', proposalId, founderApprovalRequired: false };
  }

  const status = stringValue(row.status)?.toLowerCase();
  if (status === 'proposed' && explicitEvidenceRequired(row)) {
    const request = await requestOperationalEvidence(row, proposalId);
    return {
      ok: request.ok,
      stage: request.ok ? 'evidence_requested' : 'evidence_request_failed',
      proposalId,
      founderApprovalRequired: false,
      result: request,
    };
  }

  if (status === 'waiting_evidence') {
    const readiness = await readEvidenceReadiness(proposalId);
    if (!readiness.ok || !readiness.readiness) {
      return { ok: false as const, stage: 'evidence_read_failed', proposalId, error: readiness.error ?? 'evidence_readiness_unavailable' };
    }
    if (readiness.readiness.state !== 'SATISFIED') {
      return {
        ok: true as const,
        stage: 'evidence_pending',
        proposalId,
        readiness: readiness.readiness,
        founderApprovalRequired: false,
      };
    }
  }

  if (status !== 'proposed' && status !== 'waiting_evidence') {
    return { ok: true as const, stage: 'not_eligible_state', proposalId, status, founderApprovalRequired: false };
  }

  return authorizeAndDispatchOperational(row, proposalId);
}

export async function runOperationalAutoAdvance(input: { limit?: number; observer?: ShadowObserver; persistShadow?: boolean } = {}) {
  const db = createServiceSupabaseClient();
  const limit = Math.max(1, Math.min(25, input.limit ?? 10));
  const read = await db.from('action_proposals')
    .select('*')
    .in('status', ['proposed', 'waiting_evidence'])
    .order('created_at', { ascending: true })
    .limit(120);
  if (read.error) return { ok: false as const, error: read.error.message, processed: 0, results: [] };

  const rows = (read.data ?? []) as Row[];
  const eligible = rows.filter((row) => proposalType(row) !== 'evidence_candidate').slice(0, limit);
  const results = [] as Awaited<ReturnType<typeof advanceOne>>[];
  // Real, nonblocking-in-memory capture. Persistent event is written only after
  // operational dispatch finishes, preserving existing gate and dispatch order.
  // This is a post-hoc persistence receipt, NOT a pre-decision committed forecast.
  const captured: { batch: unknown | null; results: unknown[] } = { batch: null, results: [] };
  const observer: ShadowObserver | undefined = input.persistShadow
    ? {
        onBatch: (capture) => { captured.batch = capture; },
        onResult: (capture) => { captured.results.push(capture); },
      }
    : input.observer;
  captureShadowBatch(observer, rows, eligible);
  for (const row of eligible) {
    const outcome = await advanceOne(row).catch((error) => ({
      ok: false as const,
      stage: 'exception',
      proposalId: stringValue(row.id) ?? 'unknown',
      error: error instanceof Error ? error.message : String(error),
    }));
    results.push(outcome);
    captureShadowResult(observer, row, results.length - 1, outcome);
  }

  let shadowReceipt: { persisted: boolean; eventId: string | null; reason: string | null } | null = null;
  if (input.persistShadow && eligible.length > 0) {
    // Do not turn an audit-write failure into a repeated or altered execution.
    try {
      const event = await appendEpistemicEvent({
        returnMode: 'receipt',
        eventName: 'SFI_MIHM_OPERATIONAL_SHADOW_BATCH_OBSERVED',
        epistemicClass: 'observed',
        confidence: 1,
        source: { sourceId: AUTO_ACTOR, sourceType: 'operational_auto_advance' },
        logbookId: 'MIHM:OPERATIONAL_SHADOW',
        occurredAt: new Date().toISOString(),
        lineage: [],
        payload: {
          contract: 'SFI-MIHM-OPERATIONAL-SHADOW-0.1',
          batch: captured.batch,
          results: captured.results,
          operationalSuccess: results.every((item) => item.ok !== false),
          recordedBeforeDecision: false,
          inputStateHash: null,
          actionCost: null,
          independentOutcome: null,
          actualAdmissibilityCertified: false,
          policyComparisonPerformed: false,
          epistemicBoundary: 'Observed candidate window and process stages only; no counterfactual, calibrated policy or independent utility conclusion.',
        },
      });
      if (!event.ok) {
        shadowReceipt = { persisted: false, eventId: null, reason: String(event.error ?? 'EVENT_WRITE_FAILED') };
      } else {
        // A successful append RPC alone does not certify that its record is
        // recoverable. Read the exact receipt back from the canonical ledger.
        const eventId = typeof event.data?.event_id === 'string' ? event.data.event_id : null;
        if (!eventId) {
          shadowReceipt = { persisted: false, eventId: null, reason: 'EVENT_RECEIPT_ID_MISSING' };
        } else {
          const { data: readback, error: readbackError } = await db.from('epistemic_events')
            .select('event_id,event_name,logbook_id,payload')
            .eq('event_id', eventId)
            .eq('event_name', 'SFI_MIHM_OPERATIONAL_SHADOW_BATCH_OBSERVED')
            .eq('logbook_id', 'MIHM:OPERATIONAL_SHADOW')
            .maybeSingle();
          // Confirm the recovered record describes THIS actual processing window,
          // not just an event with a matching identifier.
          const payload = recordValue(readback?.payload);
          const batch = recordValue(payload.batch);
          const observed = Array.isArray(payload.results) ? payload.results : [];
          const observedIds = observed.map((value) => stringValue(recordValue(value).proposalId));
          const expectedIds = eligible.map((value) => stringValue(value.id));
          const candidateIds = Array.isArray(batch.candidateIds) ? batch.candidateIds : [];
          const matchingWindow =
            payload.contract === 'SFI-MIHM-OPERATIONAL-SHADOW-0.1'
            && batch.contract === 'SFI-MIHM-SHADOW-A-0.2'
            && batch.eligibilityKnown === false
            && Array.isArray(batch.processingWindowIds)
            && expectedIds.length > 0
            && candidateIds.every((id) => typeof id === 'string')
            && expectedIds.every((id) => typeof id === 'string' && candidateIds.includes(id))
            && new Set(expectedIds).size === expectedIds.length
            && observed.length === expectedIds.length
            && observed.every((value, index) => {
              const result = recordValue(value);
              return result.contract === 'SFI-MIHM-SHADOW-B-0.2'
                && result.admitted === 'NOT_CERTIFIED'
                && result.position === index
                && typeof result.ok === 'boolean';
            })
            && JSON.stringify(batch.processingWindowIds) === JSON.stringify(expectedIds)
            && JSON.stringify(observedIds) === JSON.stringify(expectedIds)
            && payload.operationalSuccess === results.every((item) => item.ok !== false)
            && payload.recordedBeforeDecision === false
            && payload.actualAdmissibilityCertified === false
            && payload.policyComparisonPerformed === false;
          const verified = !readbackError && readback?.event_id === eventId && matchingWindow;
          shadowReceipt = {
            persisted: verified,
            eventId,
            reason: verified ? null : (
              readbackError ? 'EVENT_READBACK_FAILED' :
              !readback ? 'EVENT_READBACK_NOT_FOUND' : 'EVENT_READBACK_PAYLOAD_MISMATCH'
            ),
          };
        }
      }
    } catch {
      shadowReceipt = { persisted: false, eventId: null, reason: 'EVENT_WRITE_EXCEPTION' };
    }
  } else if (input.persistShadow) {
    // This is a truthful zero-work receipt, not a persisted observation.
    shadowReceipt = { persisted: false, eventId: null, reason: 'NO_PROCESSING_WINDOW' };
  }

  return {
    shadowReceipt,
    ok: results.every((item) => item.ok !== false),
    processed: results.length,
    results,
    policy: {
      default: 'AUTONOMOUS_UNTIL_SOVEREIGN_BOUNDARY',
      founderApprovalForOperationalWork: false,
      evidenceSourceApprovalRequired: false,
      sovereignClassesRemainBlocked: true,
      canonicalPromotionAllowed: false,
    },
  };
}
