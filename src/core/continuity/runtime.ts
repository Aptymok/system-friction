import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { readEvidenceReadiness, searchEvidenceCandidates } from '@/memory/evidence/evidenceCandidates';
import { classifyGovernedProposalWork } from '@/core/execution/governedExecutionRouter';
import { appendOperationalEvent, recordValue, stringValue, updateActionProposalRisk, type ProposalRiskLevel } from '@/core/operational/common';
import { createKernelContext } from '@/agents/runtime/createKernelContext';
import { runCognitiveAgent } from '@/agents/runtime/runtimeAgentExecutor';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { isSfiContinuityConfigured } from '@/memory/data-plane/continuityPostgres';
import { scheduledEgressEnabled } from './scheduledEgressGuard';
import { selectContinuityDataPlane } from './continuityDataPlanePolicy';
import { readScheduledInstitutionalHealth, notCheckedInstitutionalHealth, projectCognitiveHealth, institutionalHealthFromChecks } from './institutionalRunHealth';
import {
  createNeonContinuityRun,
  finalizeNeonContinuityRun,
  insertNeonContinuityHealthChecks,
  insertNeonContinuityIncidents,
  readNeonContinuityHeartbeatState,
  readNeonContinuityObservation,
  updateNeonContinuityState,
} from './neonHeartbeatStore';
import {
  CONTINUITY_CAPABILITIES,
  readContinuityTrialSchedule,
  type CapabilityHealth,
  type ContinuityCapability,
  type ContinuityMode,
} from './contracts';

type Row = Record<string, unknown>;
const WATCHDOG_ACTOR = 'sfi_transition_watchdog';

function siteOrigin() {
  const explicit = process.env.SFI_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

function proposalType(row: Row) {
  const expected = recordValue(row.expected_field_delta);
  const payload = recordValue(expected.payload);
  const proportionality = recordValue(row.proportionality_check);
  return stringValue(row.proposal_type)
    ?? stringValue(expected.proposalType)
    ?? stringValue(expected.proposal_type)
    ?? stringValue(payload.proposalType)
    ?? stringValue(proportionality.proposalType)
    ?? 'unknown';
}

function proposalText(row: Row) {
  const expected = recordValue(row.expected_field_delta);
  const payload = recordValue(expected.payload);
  return [row.title, row.description, expected.objective, JSON.stringify(payload)].filter(Boolean).join(' ').toLowerCase();
}

function hasSubstantiveProposalScope(row: Row) {
  const expected = recordValue(row.expected_field_delta);
  const payload = recordValue(expected.payload);
  const scalarScope = [
    row.description,
    expected.objective,
    payload.objective,
    payload.scope,
    payload.action,
    payload.target,
    payload.description,
  ].some((value) => Boolean(stringValue(value)));
  const payloadScope = Object.entries(payload).some(([key, value]) => {
    if (['actorId', 'proposalType', 'proposal_type'].includes(key)) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0;
    return value !== null && value !== undefined;
  });
  return scalarScope || payloadScope;
}

function hoursSince(value: unknown) {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.max(0, (Date.now() - parsed) / 3_600_000) : null;
}

function riskLevelFromAssessment(row: Row, severities: number[]): { level: ProposalRiskLevel; confidence: number | null; rationale: string } {
  const text = proposalText(row);
  const scope = classifyGovernedProposalWork(row);
  const maxSeverity = severities.length ? Math.max(...severities) : null;
  const hasSubstantiveInput = hasSubstantiveProposalScope(row);
  if (!hasSubstantiveInput) return { level: 'unassessable', confidence: null, rationale: 'MISSING_INPUT_FOR_RISK: proposal has no substantive objective/scope to assess.' };
  if (/(credential|oauth|authentication|security|billing|payment|owner transfer|canonical promotion|canon)/i.test(text)) {
    return { level: 'high', confidence: 0.82, rationale: 'Sensitive authority/security/financial/canonical scope detected; ROOT-only risk boundary applied.' };
  }
  if (scope.executionClass === 'EXTERNAL_ACTION') {
    return { level: maxSeverity !== null && maxSeverity >= 0.75 ? 'high' : 'medium', confidence: 0.76, rationale: 'Material external side effect detected by governed execution classification.' };
  }
  if (maxSeverity !== null && maxSeverity >= 0.75) return { level: 'high', confidence: 0.78, rationale: `RiskAgent detected severity ${maxSeverity.toFixed(2)}.` };
  if (maxSeverity !== null && maxSeverity >= 0.35) return { level: 'medium', confidence: 0.7, rationale: `RiskAgent detected severity ${maxSeverity.toFixed(2)}.` };
  return { level: 'low', confidence: 0.62, rationale: 'Bounded internal scope with no material risk markers detected by RiskAgent. Reassess if scope/evidence changes.' };
}

async function assessUnknownProposalRisk(row: Row) {
  const proposalId = stringValue(row.id);
  if (!proposalId) return { ok: false as const, error: 'proposal_id_missing' };
  if (proposalType(row) === 'evidence_candidate') return { ok: true as const, skipped: 'nested_evidence_candidate' };

  const context = createKernelContext(proposalId, `proposal-risk:${proposalId}`, 'SFI_PROPOSAL_RISK_ASSESSMENT_REQUESTED');
  context.taskId = `proposal-risk:${proposalId}`;
  context.evidence.push({
    id: proposalId,
    source: 'action_proposals',
    confidence: 1,
    payload: {
      title: row.title ?? null,
      description: row.description ?? null,
      expectedFieldDelta: row.expected_field_delta ?? null,
      proportionalityCheck: row.proportionality_check ?? null,
      observedObject: 'proposal_declaration_and_scope',
    },
  });
  context.metadata = {
    proposalId,
    objective: stringValue(row.description) ?? stringValue(recordValue(row.expected_field_delta).objective),
    question: stringValue(row.title) ?? 'Assess proposal risk before governance action',
    llmAugmentation: false,
    canonicalPromotionAllowed: false,
    executionAllowed: false,
  };
  const executed = await runCognitiveAgent('risk_agent', context);
  const assessment = riskLevelFromAssessment(row, executed.context.risks.map((risk) => Number(risk.severity)).filter(Number.isFinite));
  const event = await appendOperationalEvent({
    eventName: 'sfi.proposal.risk_assessed',
    actorId: WATCHDOG_ACTOR,
    confidence: assessment.confidence ?? undefined,
    payload: {
      proposalId,
      riskLevel: assessment.level,
      rationale: assessment.rationale,
      riskAgentExecuted: executed.executed,
      riskCount: executed.context.risks.length,
      executionAllowed: false,
      canonicalPromotionAllowed: false,
      nextExpectedEvent: 'OPERATIONAL_CONTINUATION_OR_SOVEREIGN_DECISION',
    },
    lineage: [proposalId],
  });
  if (!event.ok) return { ok: false as const, error: 'risk_assessment_event_failed' };
  const updated = await updateActionProposalRisk({
    proposalId,
    riskLevel: assessment.level,
    actorId: WATCHDOG_ACTOR,
    confidence: assessment.confidence,
    rationale: assessment.rationale,
    sourceEventId: String(event.data.event_id ?? event.data.id ?? ''),
  });
  return { ...updated, proposalId, assessment };
}

/**
 * Reuses the existing continuity heartbeat to close the operational "last mile".
 * It may create missing evidence acquisition work and advisory risk state. It may
 * not approve a proposal, perform an unknown external action, or promote canon.
 */
export async function runOperationalTransitionWatchdog(input: { evidenceLimit?: number; riskLimit?: number; staleHours?: number } = {}) {
  const db = createServiceSupabaseClient();
  const evidenceLimit = Math.max(1, Math.min(6, input.evidenceLimit ?? 3));
  const riskLimit = Math.max(1, Math.min(20, input.riskLimit ?? 10));
  const staleHours = Math.max(1, input.staleHours ?? 24);
  const read = await db.from('action_proposals').select('*').in('status', ['proposed', 'waiting_evidence', 'design_approved', 'queued', 'accepted']).order('created_at', { ascending: true }).limit(220);
  if (read.error) return { ok: false as const, error: read.error.message, evidenceJobs: [], riskAssessments: [], stale: [] };
  const rows = (read.data ?? []) as Row[];
  const parents = rows.filter((row) => proposalType(row) !== 'evidence_candidate');

  const evidenceJobs: unknown[] = [];
  let evidenceRuns = 0;
  for (const row of parents.filter((item) => String(item.status ?? '').toLowerCase() === 'waiting_evidence')) {
    const proposalId = stringValue(row.id);
    if (!proposalId) continue;
    const before = await readEvidenceReadiness(proposalId);
    if (before.readiness?.state !== 'MISSING') {
      evidenceJobs.push({ proposalId, action: 'observe', readiness: before.readiness });
      continue;
    }
    if (evidenceRuns >= evidenceLimit) {
      evidenceJobs.push({ proposalId, action: 'deferred_to_next_heartbeat', readiness: before.readiness });
      continue;
    }
    evidenceRuns += 1;
    const acquisition = await searchEvidenceCandidates({
      parentProposalId: proposalId,
      actorId: WATCHDOG_ACTOR,
      requestNote: 'Continuity watchdog: acquire missing traceable working sources. SFI may classify and use them for ordinary case analysis without ROOT source approval; canonical admission remains separate.',
    }).catch((error) => ({ ok: false as const, candidates: [], warnings: [error instanceof Error ? error.message : String(error)] }));
    const after = await readEvidenceReadiness(proposalId);
    evidenceJobs.push({ proposalId, action: 'acquire', acquisition, readiness: after.readiness });
  }

  const riskAssessments: unknown[] = [];
  for (const row of parents.filter((item) => String(item.risk_level ?? '').toLowerCase() === 'unknown').slice(0, riskLimit)) {
    riskAssessments.push(await assessUnknownProposalRisk(row).catch((error) => ({
      ok: false as const,
      proposalId: row.id ?? null,
      error: error instanceof Error ? error.message : String(error),
    })));
  }

  const stale = parents.flatMap((row) => {
    const status = String(row.status ?? '').toLowerCase();
    const ageHours = hoursSince(row.updated_at ?? row.approved_at ?? row.created_at);
    if (ageHours === null || ageHours < staleHours) return [];
    const outcome = recordValue(row.outcome);
    const patch = recordValue(outcome.payloadPatch);
    if (status === 'waiting_evidence') return [{ proposalId: row.id, status, ageHours, blocker: 'WAITING_EVIDENCE_STALE', owner: 'evidence_hunter', nextExpectedEvent: 'EVIDENCE_CANDIDATE_ACQUIRED' }];
    if (status === 'design_approved') return [{ proposalId: row.id, status, ageHours, blocker: 'LEGACY_APPROVED_NOT_QUEUED', owner: 'project_execution_manager', nextExpectedEvent: 'QUEUED' }];
    if (status === 'queued') return [{ proposalId: row.id, status, ageHours, blocker: 'QUEUED_WITHOUT_RETURN', owner: 'project_execution_manager', nextExpectedEvent: 'SFI_PROPOSAL_RETURN_RECORDED' }];
    if (status === 'accepted' && patch.outcomeRecorded !== true && outcome.outcomeRecorded !== true) {
      return [{ proposalId: row.id, status, ageHours, blocker: 'LEGACY_ACCEPTED_WITHOUT_OBSERVED_RETURN', owner: 'transition_watchdog', nextExpectedEvent: 'RETURN_RECONCILIATION' }];
    }
    return [];
  });

  return {
    ok: true as const,
    generatedAt: new Date().toISOString(),
    evidenceJobs,
    riskAssessments,
    stale,
    policy: {
      automatic: ['evidence_candidate_acquisition', 'evidence_classification_for_working_use', 'risk_assessment', 'operational_authorization_and_queue', 'queued_execution_retry_elsewhere_in_same_heartbeat'],
      humanGate: ['institutional_change', 'material_capability_change', 'learning_promotion', 'reserved_external_operation'],
      nextStateRule: 'Every non-terminal object should expose nextExpectedEvent, owner, blocker and rootActionRequired.',
    },
  };
}

async function probeCapability(capability: ContinuityCapability, mode: ContinuityMode) {
  if (mode === 'EMERGENCY_HALT') {
    return { capability, status: 'BLOCKED' as CapabilityHealth, latencyMs: 0, errorCode: 'continuity_emergency_halt' };
  }
  if (mode === 'FOUNDER_ABSENT_ACTIVE' && !capability.allowedInFounderAbsence) {
    return { capability, status: 'BLOCKED' as CapabilityHealth, latencyMs: 0, errorCode: 'founder_authority_required' };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), capability.timeoutMs);
  try {
    const response = await fetch(`${siteOrigin()}${capability.probePath}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: { 'x-sfi-continuity-probe': '1' },
    });
    const latencyMs = Date.now() - started;
    if (response.ok) {
      const payload = await response.clone().json().catch(() => null) as { status?: unknown } | null;
      if (payload?.status === 'EGRESS_RESTRICTED') {
        return {
          capability,
          status: 'DEGRADED' as CapabilityHealth,
          latencyMs,
          errorCode: 'scheduled_egress_restricted',
        };
      }
      return { capability, status: 'OPERATIONAL' as CapabilityHealth, latencyMs };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        capability,
        status: capability.allowedInFounderAbsence ? 'DEGRADED' as CapabilityHealth : 'BLOCKED' as CapabilityHealth,
        latencyMs,
        errorCode: `http_${response.status}_gated`,
      };
    }
    return { capability, status: 'FAILED' as CapabilityHealth, latencyMs, errorCode: `http_${response.status}` };
  } catch (error) {
    return {
      capability,
      status: 'FAILED' as CapabilityHealth,
      latencyMs: Date.now() - started,
      errorCode: error instanceof Error && error.name === 'AbortError' ? 'probe_timeout' : 'probe_transport_error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runContinuityHeartbeat(trigger = 'scheduled') {
  const { probePrimaryDataPlane, probeNeonDataPlane, probePrimaryStoragePlane } = await import('@/memory/data-plane/dataPlaneRpc');
  const [primaryPhysicalProbe, continuityRestProbe, primaryStorageProbe] = await Promise.all([
    probePrimaryDataPlane().catch((error) => ({
      ok: false as const,
      status: 0,
      error: error instanceof Error ? error.message : String(error),
    })),
    isSfiContinuityConfigured()
      ? probeNeonDataPlane().catch((error) => ({
          ok: false as const,
          status: 0,
          error: error instanceof Error ? error.message : String(error),
          errorCode: 'SFI_NEON_DATA_API_PROBE_FAILED',
        }))
      : Promise.resolve({ ok: false as const, status: 0, error: 'continuity_not_configured', errorCode: 'CONTINUITY_NOT_CONFIGURED' }),
    probePrimaryStoragePlane().catch((error) => ({
      ok: false as const,
      status: 0,
      error: error instanceof Error ? error.message : String(error),
      errorCode: 'SUPABASE_STORAGE_PROBE_FAILED',
    })),
  ]);

  let systemicDataPlaneState: Awaited<ReturnType<typeof import('@/memory/data-plane/dataPlaneContinuityStore')['readDataPlaneState']>> | null = null;
  if (isSfiContinuityConfigured()) {
    const { readDataPlaneState } = await import('@/memory/data-plane/dataPlaneContinuityStore');
    systemicDataPlaneState = await readDataPlaneState().catch(() => null);
  }

  const primaryDb = createServiceSupabaseClient();
  const primaryState = await primaryDb
    .from('sfi_continuity_state')
    .select('*')
    .eq('id', 'institution')
    .single();

  // Neon continuity's pre-retirement RECOVERY bit is not proof of a failed
  // canonical primary. Retain the cost guard: restricted egress can only run the
  // existing Neon continuity/health lane, never unlock primary effectful writes.
  // If autonomous primary egress is explicitly enabled, prefer Supabase ONLY
  // after both physical health and the canonical continuity-state read succeed.
  let dataPlane: 'SUPABASE' | 'NEON' = selectContinuityDataPlane({
    scheduledEgressEnabled: scheduledEgressEnabled(),
    continuityConfigured: isSfiContinuityConfigured(),
    primaryPhysicalOk: primaryPhysicalProbe.ok,
    primaryContinuityStateReadable: !primaryState.error && Boolean(primaryState.data),
    legacyNeonMode: systemicDataPlaneState?.mode ?? null,
  });
  let stateRow: Row;
  let primaryDiagnostic: string | null = null;

  if (dataPlane === 'NEON') {
    primaryDiagnostic = primaryPhysicalProbe.ok
      ? 'physical_primary_healthy_recovery_pending'
      : `physical_primary_unavailable:status=${primaryPhysicalProbe.status}:error=${primaryPhysicalProbe.error || 'unknown'}`;
    const continuityState = !primaryState.error && primaryState.data
      ? primaryState.data as Row
      : await readNeonContinuityHeartbeatState();
    if (!continuityState) {
      throw new Error('continuity_state_unavailable:neon=missing');
    }
    stateRow = continuityState;
  } else if (primaryPhysicalProbe.ok && !primaryState.error && primaryState.data) {
    stateRow = primaryState.data as Row;
  } else {
    primaryDiagnostic = primaryPhysicalProbe.ok
      ? (primaryState.error?.message ?? 'primary_continuity_state_missing')
      : `physical_primary_unavailable:status=${primaryPhysicalProbe.status}:error=${primaryPhysicalProbe.error || 'unknown'}`;
    if (!isSfiContinuityConfigured()) {
      throw new Error('continuity_state_unavailable:' + primaryDiagnostic);
    }
    const fallbackState = !primaryState.error && primaryState.data
      ? primaryState.data as Row
      : await readNeonContinuityHeartbeatState();
    if (!fallbackState) {
      throw new Error('continuity_state_unavailable:primary=' + primaryDiagnostic + ';neon=missing');
    }
    dataPlane = 'NEON';
    stateRow = fallbackState;
  }

  const mode = stateRow.mode as ContinuityMode;
  let primaryMirror: { ok: boolean; skipped?: boolean; reason?: string; [key: string]: unknown } = {
    ok: true,
    skipped: true,
    reason: dataPlane === 'NEON' ? 'PRIMARY_UNAVAILABLE' : 'CONTINUITY_NOT_CONFIGURED',
  };

  // Two providers are independent. Replication is not a health requirement.
  primaryMirror = { ok: true, skipped: true, reason: 'SFI_REPLICATION_RETIRED_BY_FOUNDER',
    certified: false, replicationEnabled: false };
  const primaryMirrorFailed = false;

  let runId: string;

  if (dataPlane === 'SUPABASE') {
    const { data: run, error: runError } = await primaryDb
      .from('sfi_continuity_runs')
      .insert({ trigger, mode, status: 'RUNNING' })
      .select('id')
      .single();
    if (runError || !run) throw new Error('continuity_run_create_failed:' + (runError?.message ?? 'unknown'));
    runId = String(run.id);
  } else {
    const run = await createNeonContinuityRun({ trigger, mode });
    if (!run?.id) throw new Error('continuity_run_create_failed:neon_no_run_id');
    runId = String(run.id);
  }

  const cutoff = new Date().toISOString();
  const [probes, institutionalCycleOutcome] = await Promise.all([
    Promise.all(CONTINUITY_CAPABILITIES.map((capability) => probeCapability(capability, mode))),
    dataPlane === 'SUPABASE' && mode !== 'EMERGENCY_HALT'
      ? readScheduledInstitutionalHealth(primaryDb, cutoff)
      : Promise.resolve(notCheckedInstitutionalHealth(cutoff)),
  ]);
  const results = probes.map(result => {
    if (result.capability.id !== 'cognitive_runtime') return {...result, transportStatus:result.status};
    const projection = projectCognitiveHealth(result.status, institutionalCycleOutcome);
    return {...result, ...projection,
      errorCode: result.errorCode ?? (projection.outcomeEscalation ? 'institutional_cycle_'+institutionalCycleOutcome.condition.toLowerCase() : undefined)};
  });
  const outcomeDegraded = projectCognitiveHealth('OPERATIONAL', institutionalCycleOutcome).outcomeEscalation;
  const checks = results.map((result) => ({
    run_id: runId,
    capability_id: result.capability.id,
    autonomy_level: result.capability.autonomyLevel,
    status: result.status,
    latency_ms: result.latencyMs,
    error_code: result.errorCode ?? null,
    details: {
      name: result.capability.name,
      probePath: result.capability.probePath,
      critical: result.capability.critical,
      allowedInFounderAbsence: result.capability.allowedInFounderAbsence,
      dataPlane,
      transportStatus: result.transportStatus,
      ...(result.capability.id === 'cognitive_runtime' ? { institutionalCycleOutcome } : {}),
    },
  }));

  if (dataPlane === 'SUPABASE') {
    const { error: checksError } = await primaryDb.from('sfi_capability_health_checks').insert(checks);
    if (checksError) throw new Error('continuity_checks_persist_failed:' + checksError.message);
  } else {
    await insertNeonContinuityHealthChecks(checks);
  }

  const healthy = results.filter((item) => item.status === 'OPERATIONAL').length;
  const degraded = results.filter((item) => item.status === 'DEGRADED' || item.status === 'BLOCKED').length;
  const failed = results.filter((item) => item.status === 'FAILED').length;
  const criticalFailures = results.filter((item) => item.status === 'FAILED' && item.capability.critical);
  const finalStatus = mode === 'EMERGENCY_HALT' ? 'HALTED' : primaryMirrorFailed || criticalFailures.length || outcomeDegraded ? 'DEGRADED' : failed ? 'DEGRADED' : 'COMPLETED';

  const incidents: Array<{ severity: string; capability_id: string | null; title: string; error_code: string; evidence: unknown[]; requires_founder: boolean }> = criticalFailures.map((item) => ({
    severity: 'P1',
    capability_id: item.capability.id,
    title: item.capability.name + ' failed its continuity probe',
    error_code: item.errorCode ?? 'continuity_probe_failed',
    evidence: [{ runId, latencyMs: item.latencyMs, probePath: item.capability.probePath, dataPlane }],
    requires_founder: false,
  }));
  if (primaryMirrorFailed) {
    incidents.push({
      severity: 'P1',
      capability_id: null,
      title: 'Systemic data-plane primary mirror is not certified',
      error_code: typeof primaryMirror.error === 'string' ? primaryMirror.error : 'primary_mirror_not_certified',
      evidence: [{ runId, dataPlane, primaryMirror }],
      requires_founder: false,
    });
  }

  if (incidents.length) {
    if (dataPlane === 'SUPABASE') {
      await primaryDb.from('sfi_institutional_incidents').insert(incidents);
    } else {
      await insertNeonContinuityIncidents(incidents);
    }
  }

  const evidence = [
    ...results.map((item) => ({
      capabilityId: item.capability.id,
      status: item.status,
      transportStatus: item.transportStatus,
      ...(item.capability.id === 'cognitive_runtime' ? { institutionalCycleOutcome } : {}),
      latencyMs: item.latencyMs,
      dataPlane,
    })),
    { capabilityId: 'systemic_data_plane_primary_mirror', status: 'SKIPPED', dataPlane, primaryMirror },
  ];
  const errors = [
    ...results
      .filter((item) => item.errorCode)
      .map((item) => ({ capabilityId: item.capability.id, code: item.errorCode, dataPlane })),
    ...(primaryMirrorFailed ? [{ capabilityId: 'systemic_data_plane_primary_mirror', code: typeof primaryMirror.error === 'string' ? primaryMirror.error : 'primary_mirror_not_certified', dataPlane }] : []),
  ];

  if (dataPlane === 'SUPABASE') {
    await primaryDb.from('sfi_continuity_runs').update({
      status: finalStatus,
      completed_at: new Date().toISOString(),
      capability_count: results.length,
      healthy_count: healthy,
      degraded_count: degraded,
      failed_count: failed,
      evidence,
      errors,
    }).eq('id', runId);

    await primaryDb.from('sfi_continuity_state').update({
      last_heartbeat_at: new Date().toISOString(),
      last_successful_run_at: criticalFailures.length || primaryMirrorFailed || outcomeDegraded ? stateRow.last_successful_run_at : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', 'institution');
  } else {
    await finalizeNeonContinuityRun({
      runId,
      status: finalStatus,
      capabilityCount: results.length,
      healthyCount: healthy,
      degradedCount: degraded,
      failedCount: failed,
      evidence,
      errors,
    });
    await updateNeonContinuityState({
      heartbeatSucceeded: criticalFailures.length === 0,
      lastSuccessfulRunAt: stringValue(stateRow.last_successful_run_at),
    });
  }

  let recoveryAttempt: Record<string, unknown> = {
    attempted: false,
    reason: dataPlane !== 'NEON'
      ? 'PRIMARY_PLANE_ACTIVE'
      : !primaryPhysicalProbe.ok
        ? 'PRIMARY_STILL_UNAVAILABLE'
        : mode === 'EMERGENCY_HALT'
          ? 'EMERGENCY_HALT'
          : 'NOT_REQUIRED',
  };

  // No automated Neon -> PRIMARY journal replay.
  if (dataPlane === 'NEON') {
    recoveryAttempt = { attempted: false, reason: 'SFI_REPLICATION_RETIRED_BY_FOUNDER' };
  }

  return {
    runId,
    mode,
    status: finalStatus,
    healthy,
    degraded,
    failed,
    results,
    institutionalCycleOutcome,
    dataPlane,
    primaryDiagnostic,
    primaryPhysicalProbe,
    continuityRestProbe,
    primaryStorageProbe,
    primaryMirror,
    recoveryAttempt,
  };
}

export async function readContinuityDashboard() {
  const db = createServiceSupabaseClient();
  const primaryPromise = Promise.all([
    db.from('sfi_continuity_state').select('*').eq('id', 'institution').single(),
    db.from('sfi_continuity_runs').select('*').order('started_at', { ascending: false }).limit(20),
    db.from('sfi_capability_health_checks').select('*').order('checked_at', { ascending: false }).limit(80),
    db.from('sfi_institutional_incidents').select('*').neq('status', 'RESOLVED').order('opened_at', { ascending: false }).limit(50),
    db.from('sfi_founder_decision_queue').select('*').in('status', ['PENDING', 'DEFERRED']).order('created_at', { ascending: false }).limit(50),
    db.from('sfi_continuity_reports').select('*').order('created_at', { ascending: false }).limit(7),
  ]);
  const continuityPromise = isSfiContinuityConfigured()
    ? readNeonContinuityObservation().then((value) => ({ ok: true as const, value })).catch((error) => ({ ok: false as const, error: error instanceof Error ? error.message : String(error) }))
    : Promise.resolve({ ok: false as const, error: 'continuity_not_configured' });

  const [[state, runs, checks, incidents, decisions, reports], continuity] = await Promise.all([primaryPromise, continuityPromise]);
  const primaryErrors = [state.error, runs.error, checks.error, incidents.error, decisions.error, reports.error]
    .filter(Boolean)
    .map((error) => error?.message ?? 'unknown_primary_read_error');
  const primaryState = (state.data ?? null) as Row | null;
  const continuityState = continuity.ok ? continuity.value.state as Row | null : null;
  const timestamp = (value: unknown) => {
    const raw = stringValue(value);
    const parsed = raw ? Date.parse(raw) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : null;
  };
  const primaryHeartbeat = timestamp(primaryState?.last_heartbeat_at ?? primaryState?.updated_at);
  const continuityHeartbeat = timestamp(continuityState?.last_heartbeat_at ?? continuityState?.updated_at);
  const useContinuity = Boolean(
    continuity.ok
    && continuityState
    && (
      !primaryState
      || primaryErrors.length > 0
      || (continuityHeartbeat !== null && (primaryHeartbeat === null || continuityHeartbeat > primaryHeartbeat))
    )
  );
  const selectedPlane = useContinuity ? 'NEON' : primaryState ? 'SUPABASE' : continuity.ok && continuityState ? 'NEON' : 'UNAVAILABLE';
  const selected = useContinuity && continuity.ok ? continuity.value : null;

  return {
    state: selected?.state ?? primaryState,
    runs: selected?.runs ?? runs.data ?? [],
    checks: selected?.checks ?? checks.data ?? [],
    institutionalCycleOutcome: institutionalHealthFromChecks(selected?.checks ?? checks.data ?? [],selectedPlane),
    incidents: selected?.incidents ?? incidents.data ?? [],
    decisions: selected?.decisions ?? decisions.data ?? [],
    reports: selected?.reports ?? reports.data ?? [],
    readPlane: selectedPlane,
    planeComparison: {
      primary: {
        plane: 'SUPABASE',
        available: Boolean(primaryState) && primaryErrors.length === 0,
        heartbeatAt: stringValue(primaryState?.last_heartbeat_at),
        updatedAt: stringValue(primaryState?.updated_at),
        errors: primaryErrors,
      },
      continuity: {
        plane: 'NEON',
        configured: isSfiContinuityConfigured(),
        available: Boolean(continuityState) && continuity.ok,
        heartbeatAt: stringValue(continuityState?.last_heartbeat_at),
        updatedAt: stringValue(continuityState?.updated_at),
        error: continuity.ok ? null : continuity.error,
      },
      resolved: {
        plane: selectedPlane,
        rule: useContinuity
          ? 'AUTHORIZED_CONTINUITY_PLANE_SELECTED_BECAUSE_PRIMARY_IS_UNAVAILABLE_DEGRADED_OR_OLDER'
          : selectedPlane === 'SUPABASE'
            ? 'PRIMARY_CANONICAL_CONTINUITY_STATE_SELECTED'
            : 'NO_CONTINUITY_STATE_AVAILABLE',
        divergenceObserved: Boolean(primaryState && continuityState && primaryHeartbeat !== continuityHeartbeat),
      },
    },
    errors: [
      ...primaryErrors,
      ...(continuity.ok || continuity.error === 'continuity_not_configured' ? [] : [`neon_continuity_read_failed:${continuity.error}`]),
    ],
  };
}

export async function createDailyContinuityReport() {
  const db = createServiceSupabaseClient();
  const dashboard = await readContinuityDashboard();
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000);
  const recentRuns = dashboard.runs.filter((run: any) => new Date(run.started_at) >= periodStart);
  const summary = {
    mode: dashboard.state?.mode ?? 'UNKNOWN',
    runs: recentRuns.length,
    successfulRuns: recentRuns.filter((run: any) => run.status === 'COMPLETED').length,
    degradedRuns: recentRuns.filter((run: any) => run.status === 'DEGRADED').length,
    openIncidents: dashboard.incidents.length,
    pendingFounderDecisions: dashboard.decisions.length,
    institutionalCycleOutcome: dashboard.institutionalCycleOutcome,
  };
  const content = [
    `SFI CONTINUITY DAILY REPORT`,
    `Period: ${periodStart.toISOString()} — ${periodEnd.toISOString()}`,
    `Mode: ${summary.mode}`,
    `Runs: ${summary.runs}; completed: ${summary.successfulRuns}; degraded: ${summary.degradedRuns}`,
    `Open incidents: ${summary.openIncidents}`,
    `Founder decisions pending: ${summary.pendingFounderDecisions}`,
    `Scheduled institutional outcome: ${summary.institutionalCycleOutcome?.condition ?? 'NOT_OBSERVED_IN_HEARTBEAT'}; as of ${summary.institutionalCycleOutcome?.checkedAt ?? 'unknown'}`,
    ...(summary.institutionalCycleOutcome ? [summary.institutionalCycleOutcome.nextAction] : []),
  ].join('\n');
  const { data, error } = await db.from('sfi_continuity_reports').insert({
    period_start: periodStart.toISOString(),
    period_end: periodEnd.toISOString(),
    mode: summary.mode,
    summary,
    content,
  }).select('*').single();
  if (error) throw new Error(`continuity_report_failed:${error.message}`);
  await db.from('sfi_continuity_state').update({ last_report_at: periodEnd.toISOString(), updated_at: periodEnd.toISOString() }).eq('id', 'institution');
  return data;
}

type ContinuityTrialInput = { raw: string | undefined; requestedCycleId?: string; trigger: string };
type ContinuityTrialPorts = {
  now: () => number;
  inspect: (cycleId: string) => Promise<{ ok: boolean; mode: string; closed: boolean }>;
  reserve: (id: string, scope: { cycleId: string; startsAt: string; slot: number }, mode: string, trigger: string) => Promise<'CLAIMED' | 'DUPLICATE' | 'UNAVAILABLE'>;
  step: (name: string, cycleId: string) => Promise<{ ok: boolean; processed: number; [key: string]: unknown }>;
  finalize: (id: string, status: 'COMPLETED' | 'FAILED', evidence: Row) => Promise<boolean>;
};

export function continuityTrialPorts(db = createServiceSupabaseClient()): ContinuityTrialPorts {
  return {
    now: Date.now,
    inspect: async (cycleId) => {
      const state = await db.from('sfi_continuity_state').select('mode').eq('id','institution').maybeSingle();
      const lifecycle = await db.from('epistemic_events').select('event_name')
        .eq('logbook_id','universal-cycle:'+cycleId)
        .in('event_name',['SFI_UNIVERSAL_CYCLE_OPENED','SFI_UNIVERSAL_CYCLE_RESUMED','SFI_UNIVERSAL_CYCLE_CLOSED'])
        .order('sequence',{ascending:false}).limit(1).maybeSingle();
      return { ok: !state.error && Boolean(state.data) && !lifecycle.error && Boolean(lifecycle.data),
        mode: typeof state.data?.mode === 'string' ? state.data.mode : 'UNKNOWN',
        closed: lifecycle.data?.event_name === 'SFI_UNIVERSAL_CYCLE_CLOSED' };
    },
    reserve: async (id, scope, mode, trigger) => {
      const receipt = await db.from('sfi_continuity_runs').insert({
        id, trigger: 'bounded_cycle_trial:' + trigger, mode, status: 'RUNNING',
        evidence: [{ contract: 'SFI-CONTINUITY-CYCLE-TRIAL-1.0', ...scope }],
      }).select('id').single();
      if (receipt.error?.code === '23505') return 'DUPLICATE';
      return !receipt.error && receipt.data?.id === id ? 'CLAIMED' : 'UNAVAILABLE';
    },
    step: async (name, cycleId) => {
      let value: { ok: boolean; processed: number };
      if (name === 'returnPlanUpgradeBefore' || name === 'returnPlanUpgradeAfter') {
        const { runUniversalReturnPlanUpgrade } = await import('@/core/cycle/universalReturnPlanUpgrade');
        value = await runUniversalReturnPlanUpgrade({limit:1,cycleId});
      } else if (name === 'universalCycleContinuation') {
        const { runUniversalCycleContinuation } = await import('@/core/cycle/universalCycleContinuation');
        value = await runUniversalCycleContinuation({limit:1,cycleId});
      } else if (name === 'universalEmpiricalContinuation') {
        const { runUniversalEmpiricalContinuation } = await import('@/core/cycle/universalEmpiricalContinuation');
        value = await runUniversalEmpiricalContinuation({limit:1,cycleId});
      } else return {ok:false,processed:0};
      // The called owners preserve their detailed events. Do not duplicate raw
      // prompts, provider errors or private source content in the cron response.
      return {ok:value.ok,processed:value.processed};
    },
    finalize: async (id, status, evidence) => {
      const write = await db.from('sfi_continuity_runs').update({
        status,completed_at:new Date().toISOString(),evidence:[evidence],
      }).eq('id',id);
      if (write.error) return false;
      const reread = await db.from('sfi_continuity_runs').select('id,status,evidence').eq('id',id).maybeSingle();
      const stored = Array.isArray(reread.data?.evidence) ? reread.data.evidence[0] : null;
      return !reread.error && reread.data?.id === id && reread.data?.status === status
        && isDeepStrictEqual(stored,evidence);
    },
  };
}

/** A finite permission on the existing heartbeat, not a second scheduler or
 * general egress grant. The existing primary run PK fences concurrent/replayed
 * requests. A failed/crashed attempt consumes its slot; it is never retried.
 */
export async function runBoundedContinuityCycleTrial(
  input: ContinuityTrialInput,
  dependencies?: ContinuityTrialPorts,
): Promise<{ok:boolean;status:string;processed:number;[key:string]:unknown}> {
  const now = dependencies?.now ?? Date.now;
  const schedule = readContinuityTrialSchedule(input.raw,now());
  const response = (status:string,ok:boolean,extra:Row={}) => ({
    ok,status,processed:0,writesPerformed:false,
    continuityScope:'TARGETED_CYCLE_TRIAL',
    requestedCycleId:'cycleId' in schedule?schedule.cycleId:null,
    universalCycleContinuation:{ok:true,processed:0,requestedCycleId:'cycleId' in schedule?schedule.cycleId:null,availability:'NOT_EXECUTED'},
    coreHeartbeat:{ok,receipt:status,runtimeStatus:status},
    scientificValidationClaimed:false,canonicalPromotionAllowed:false,...extra,
  });
  if(schedule.state!=='READY') return response('CONTINUITY_TRIAL_'+schedule.state,schedule.state!=='INVALID');
  if(!['github_actions_oidc','vercel_cron','development'].includes(input.trigger))
    return response('CONTINUITY_TRIAL_UNAUTHORIZED_TRIGGER',false);
  if(input.requestedCycleId && input.requestedCycleId.toLowerCase()!==schedule.cycleId)
    return response('CONTINUITY_TRIAL_TARGET_MISMATCH',false);
  const sameSlot = () => {
    const current = readContinuityTrialSchedule(input.raw,now());
    return current.state==='READY' && current.startsAt===schedule.startsAt && current.slot===schedule.slot;
  };
  const ports = dependencies ?? continuityTrialPorts();
  let authority;
  try { authority = await ports.inspect(schedule.cycleId); }
  catch { return response('CONTINUITY_TRIAL_AUTHORITY_UNAVAILABLE',false); }
  if(!authority.ok) return response('CONTINUITY_TRIAL_AUTHORITY_UNAVAILABLE',false);
  if(!['NORMAL','FOUNDER_ABSENT_PREP','FOUNDER_ABSENT_ACTIVE'].includes(authority.mode))
    return response('CONTINUITY_TRIAL_AUTHORITY_HALTED',false);
  if(authority.closed) return response('CONTINUITY_TRIAL_ALREADY_CLOSED',true);
  if(!sameSlot()) return response('CONTINUITY_TRIAL_SLOT_ENDED',false);
  // Canonical timestamps prevent alternate spelling from resetting a slot.
  const digest = createHash('sha256').update(
    'sfi-continuity-cycle-trial-v1|'+schedule.cycleId+'|'+schedule.startsAt+'|'+schedule.slot
  ).digest('hex');
  const id = digest.slice(0,8)+'-'+digest.slice(8,12)+'-4'+digest.slice(13,16)+'-8'+digest.slice(17,20)+'-'+digest.slice(20,32);
  let reservation: 'CLAIMED'|'DUPLICATE'|'UNAVAILABLE';
  try { reservation = await ports.reserve(id,schedule,authority.mode,input.trigger); }
  catch { reservation = 'UNAVAILABLE'; }
  if(reservation==='DUPLICATE') return response('CONTINUITY_TRIAL_SLOT_ALREADY_RESERVED',true,{priorAttemptMayHaveEffects:true});
  if(reservation!=='CLAIMED') return response('CONTINUITY_TRIAL_RESERVATION_UNAVAILABLE',false,{writesPerformed:null,primaryReservationUncertain:true});
  const lanes: Row = {};
  let failure: string|null = null;
  for(const name of ['returnPlanUpgradeBefore','universalCycleContinuation','returnPlanUpgradeAfter','universalEmpiricalContinuation']) {
    const current = readContinuityTrialSchedule(input.raw,now());
    if(current.state!=='READY' || current.slot!==schedule.slot) {failure='TRIAL_SLOT_ENDED';break;}
    try {
      const check = await ports.inspect(schedule.cycleId);
      if(!check.ok || !['NORMAL','FOUNDER_ABSENT_PREP','FOUNDER_ABSENT_ACTIVE'].includes(check.mode)){
        failure='TRIAL_AUTHORITY_CHANGED';break;
      }
      if(check.closed) break;
      if(!sameSlot()){failure='TRIAL_SLOT_ENDED';break;}
      const result = await ports.step(name,schedule.cycleId);
      lanes[name] = {ok:result.ok,processed:result.processed};
      if(result.ok!==true){failure='TRIAL_STAGE_FAILED';break;}
    } catch {failure='TRIAL_STAGE_UNAVAILABLE';break;}
  }
  const evidence = {contract:'SFI-CONTINUITY-CYCLE-TRIAL-1.0',trialRunId:id,
    cycleId:schedule.cycleId,startsAt:schedule.startsAt,expiresAt:schedule.expiresAt,
    slot:schedule.slot,lanes,failure,
    budget:'ONE_RESERVED_ATTEMPT_PER_HOURLY_SLOT_MAX_THREE;STAGE_LIMIT_ONE;NO_EFFECT_RETRY',
    providerCostUsd:null,providerCostStatus:'NOT_VERIFIED_NOT_ZERO',
    scope:'EXISTING_SINGLE_CYCLE_INTERNAL_CONTINUATION_ONLY;NO_GENERAL_EGRESS_OR_OTHER_WORKFLOWS',
    observedReturnClaimed:false};
  let confirmed=false;
  try {confirmed=await ports.finalize(id,failure?'FAILED':'COMPLETED',evidence);} catch {confirmed=false;}
  if(!confirmed) return response('CONTINUITY_TRIAL_RECEIPT_NOT_CONFIRMED',false,{
    runId:id,processed:1,writesPerformed:true,slot:schedule.slot,lanes});
  return response(failure?'CONTINUITY_TRIAL_STAGE_FAILED':'CONTINUITY_TRIAL_ATTEMPT_RECORDED',!failure,{
    runId:id,processed:1,writesPerformed:true,slot:schedule.slot,lanes,
    requestedCycleId:schedule.cycleId,receiptReadBackConfirmed:true,
    ...lanes,
    universalCycleContinuation:lanes.universalCycleContinuation
      ? {...lanes.universalCycleContinuation as Row,requestedCycleId:schedule.cycleId}
      : {ok:true,processed:0,requestedCycleId:schedule.cycleId,availability:'NOT_EXECUTED'},
  });
}
