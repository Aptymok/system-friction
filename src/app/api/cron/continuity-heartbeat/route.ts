import { NextRequest, NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readC08MissionWorkRequirement, readContinuityActionableWorkGate } from '@/core/continuity/actionableWorkGate';
import { advanceHistoricalReconstruction } from '@/memory/events/eventStore';
import { scheduledEgressEnabled, scheduledEgressGuardResponse } from '@/core/continuity/scheduledEgressGuard';
import { runBoundedContinuityCycleTrial, runContinuityHeartbeat, runOperationalTransitionWatchdog } from '@/core/continuity/runtime';
import { runOperationalAutoAdvance } from '@/core/continuity/operationalAutoAdvance';
import { runStudioAutonomyContinuation } from '@/core/continuity/studioAutonomy';
import { verifyGitHubActionsOidcToken } from '@/core/continuity/githubActionsOidc';
import { runGovernedExecutionRouter } from '@/core/execution/governedExecutionRouter';
import {
  deriveContinuityHeartbeatGateReceipt,
  runUniversalCycleContinuation,
  sanitizeUniversalContinuationError,
} from '@/core/cycle/universalCycleContinuation';
import { runUniversalEmpiricalContinuation } from '@/core/cycle/universalEmpiricalContinuation';
import { runUniversalReturnPlanUpgrade } from '@/core/cycle/universalReturnPlanUpgrade';
import { readUniversalCycleHistory } from '@/core/cycle/universalSignalCycle';
import {runDailyAgentCoverage} from '@/agents/runtime/dailyAgentCoverage';
import {runCaseEvidenceSeeking} from '@/core/case-platform/caseEvidenceSeeking';
import {runScheduledFounderCaseAlerts} from '@/root/founderCaseAlerts';
import { runBoundedC07QueuedMission } from '@/agents/runtime/queuedMissionWorker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type AuthorizedTrigger = 'vercel_cron' | 'github_actions_oidc' | 'development';
type Row = Record<string, unknown>;

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown, max = 1200) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function strings(value: unknown, max = 6) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, 600))
      .slice(0, max)
    : [];
}

function latestNamed(events: unknown[], eventName: string) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = row(events[index]);
    if (text(event.event_name) === eventName) return event;
  }
  return null;
}

function summarizeReturnPlan(event: Row | null) {
  if (!event) return null;
  const payload = row(event.payload);
  const plan = row(payload.plan);
  const capability = row(plan.capabilityResolution);
  return {
    eventId: text(event.event_id),
    occurredAt: text(event.occurred_at),
    contract: text(plan.contract),
    status: text(plan.status),
    acquisitionState: text(plan.acquisitionState),
    responsibility: text(plan.responsibility),
    humanInputRequired: plan.humanInputRequired === true,
    requiredHumanInput: strings(plan.requiredHumanInput),
    expectedSignals: strings(plan.expectedSignals),
    contradictionSignals: strings(plan.contradictionSignals),
    next: text(plan.next),
    capabilityResolution: Object.keys(capability).length ? {
      contract: text(capability.contract),
      decision: text(capability.decision) ?? text(capability.state),
      capabilityId: text(capability.capabilityId),
      sourceClass: text(capability.sourceClass),
      humanInputRequired: capability.humanInputRequired === true,
      requiredHumanInput: strings(capability.requiredHumanInput),
      reason: text(capability.reason),
      provider: text(capability.provider),
      model: text(capability.model),
    } : null,
  };
}

async function readTargetCycleProof(cycleId: string | undefined) {
  if (!cycleId) return null;
  const history = await readUniversalCycleHistory(cycleId);
  if (!history.ok) {
    return { ok: false as const, cycleId, state: history.state ?? null, error: history.error ?? 'cycle_history_unavailable' };
  }
  const events = Array.isArray(history.events) ? history.events : [];
  const latestEvent = events.length ? row(events[events.length - 1]) : null;
  const cognitive = latestNamed(events, 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED');
  const synthesis = latestNamed(events, 'SFI_UNIVERSAL_AI_SYNTHESIS_COMPLETED');
  const returnPlan = latestNamed(events, 'SFI_UNIVERSAL_RETURN_PLAN_RECORDED');
  const returnEvent = latestNamed(events, 'SFI_UNIVERSAL_RETURN_RECORDED');
  const contrast = latestNamed(events, 'SFI_UNIVERSAL_RETURN_CONTRASTED');
  const closure = latestNamed(events, 'SFI_UNIVERSAL_CYCLE_CLOSED');
  const cognitivePayload = row(cognitive?.payload);
  const synthesisPayload = row(synthesis?.payload);
  const synthesisBody = row(synthesisPayload.synthesis);

  return {
    ok: true as const,
    cycleId,
    state: history.state ?? null,
    eventCount: events.length,
    latestEvent: latestEvent ? {
      eventId: text(latestEvent.event_id),
      eventName: text(latestEvent.event_name),
      epistemicClass: text(latestEvent.epistemic_class),
      occurredAt: text(latestEvent.occurred_at),
    } : null,
    cognition: {
      completed: cognitivePayload.completed === true,
      eventId: text(cognitive?.event_id),
      occurredAt: text(cognitive?.occurred_at),
      executedAgentCount: Array.isArray(cognitivePayload.executedAgents) ? cognitivePayload.executedAgents.length : 0,
      missingAgentCount: Array.isArray(cognitivePayload.missingAgents) ? cognitivePayload.missingAgents.length : 0,
    },
    synthesis: synthesis ? {
      eventId: text(synthesis.event_id),
      occurredAt: text(synthesis.occurred_at),
      status: text(synthesisBody.status) ?? text(synthesisPayload.status),
      provider: text(synthesisBody.provider) ?? text(synthesisPayload.provider),
      model: text(synthesisBody.model) ?? text(synthesisPayload.model),
    } : null,
    returnPlan: summarizeReturnPlan(returnPlan),
    returnRecorded: Boolean(returnEvent),
    returnEventId: text(returnEvent?.event_id),
    contrastRecorded: Boolean(contrast),
    contrastEventId: text(contrast?.event_id),
    closed: Boolean(closure),
    closureEventId: text(closure?.event_id),
    boundary: 'Read-only bounded proof derived from the existing universal-cycle ledger. It exposes lifecycle state and RETURN requirements only; it does not create evidence, RETURN, CONTRAST, closure, learning, or raw material.',
  };
}

function bearer(request: NextRequest) {
  const match = (request.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

async function authorize(request: NextRequest): Promise<{ ok: true; trigger: AuthorizedTrigger } | { ok: false }> {
  const token = bearer(request);
  const secret = process.env.SFI_CONTINUITY_CRON_SECRET || process.env.CRON_SECRET || '';

  if (!token && !secret && process.env.NODE_ENV !== 'production') {
    return { ok: true, trigger: 'development' };
  }

  if (secret && token === secret) {
    return { ok: true, trigger: 'vercel_cron' };
  }

  if (token) {
    const oidc = await verifyGitHubActionsOidcToken(token);
    if (oidc.ok) return { ok: true, trigger: 'github_actions_oidc' };
  }

  return { ok: false };
}

function deferredEffectfulLane(lane: string, requestedCycleId?: string) {
  return {
    ok: true as const,
    deferred: true as const,
    state: 'DEFERRED_PRIMARY_WRITE_REQUIRED' as const,
    reason: 'DEFERRED_PRIMARY_WRITE_REQUIRED' as const,
    lane,
    dataPlane: 'NEON' as const,
    processed: 0,
    requestedCycleId: requestedCycleId ?? null,
    results: [] as unknown[],
    writesPerformed: false as const,
    pendingWorkPreserved: true as const,
    canonicalPromotionAllowed: false as const,
  };
}

function deferredStudioLane() {
  return {
    status: 'DEFERRED' as const,
    deferred: true as const,
    reason: 'DEFERRED_PRIMARY_WRITE_REQUIRED' as const,
    dataPlane: 'NEON' as const,
    targets: 0,
    outcomes: [] as unknown[],
    writesPerformed: false as const,
    pendingWorkPreserved: true as const,
  };
}

function isDeferred(value: unknown) {
  return row(value).deferred === true;
}

export async function GET(request: NextRequest) {
  const authorization = await authorize(request);
  if (!authorization.ok) return NextResponse.json({ ok: false, error: 'unauthorized_continuity_cron' }, { status: 401 });
  // Separate, server-owned finite grant. An expired/invalid trial never falls
  // through into general automation, and the shared egress guard is unchanged.
  if (process.env.SFI_CONTINUITY_CYCLE_TRIAL?.trim()) {
    const trial = await runBoundedContinuityCycleTrial({
      raw: process.env.SFI_CONTINUITY_CYCLE_TRIAL,
      requestedCycleId: request.nextUrl.searchParams.get('cycleId')?.trim() || undefined,
      trigger: authorization.trigger,
    });
    const targetId = typeof trial.requestedCycleId === 'string' ? trial.requestedCycleId : null;
    const targetCycleState = targetId
      ? await readTargetCycleProof(targetId).catch(() => ({ok:false,cycleId:targetId,error:'TRIAL_TARGET_PROOF_UNAVAILABLE'}))
      : null;
    const proofOk = !targetId || targetCycleState?.ok === true;
    return NextResponse.json({...trial,ok:trial.ok && proofOk,targetCycleState}, { status: trial.ok && proofOk ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' } });
  }
  const egressGuard = scheduledEgressGuardResponse({ allowContinuityFallback: true });
  if (egressGuard) return egressGuard;

  const requestedCycleId = request.nextUrl.searchParams.get('cycleId')?.trim() || undefined;
  const dailyAgentCoverage=requestedCycleId?{ok:true,state:'TARGETED_CYCLE_NO_DAILY_CHECK',recorded:false}:await runDailyAgentCoverage().catch(()=>({ok:false,state:'DAILY_CHECK_RUNTIME_UNAVAILABLE',recorded:false}));

  // The bounded primary review/notification lanes have their own authority
  // check. Neither a queued mission nor a historical/core continuation can
  // prevent them from running. The existing general cost guard still applies.
  const scheduledReview=!requestedCycleId&&scheduledEgressEnabled()&&(authorization.trigger==='vercel_cron'||authorization.trigger==='github_actions_oidc');
  const primaryReviewMode=scheduledReview
    ? await Promise.resolve().then(async()=>{
        const state=await createServiceSupabaseClient().from('sfi_continuity_state').select('mode').eq('id','institution').maybeSingle();
        return state.error?'UNAVAILABLE':state.data?.mode??'UNAVAILABLE';
      }).catch(()=> 'UNAVAILABLE')
    : 'DEFERRED';
  const caseEvidenceSeeking=scheduledReview&&primaryReviewMode==='NORMAL'
    ? await runCaseEvidenceSeeking({limit:1}).catch(()=>({ok:false as const,state:'CASE_EVIDENCE_REVIEW_FAILED',processed:0,results:[]}))
    : {ok:primaryReviewMode!=='UNAVAILABLE',state:primaryReviewMode==='UNAVAILABLE'?'PRIMARY_REVIEW_AUTHORITY_UNAVAILABLE':'CASE_EVIDENCE_REVIEW_DEFERRED',processed:0,results:[]};
  // Alert after case review so its digest sees the current review receipt.
  const founderCaseAlerts=scheduledReview&&authorization.trigger==='vercel_cron'&&primaryReviewMode==='NORMAL'
    ? await runScheduledFounderCaseAlerts().catch(()=>({ok:false,state:'ALERT_LANE_UNAVAILABLE',requestCount:0}))
    : {ok:primaryReviewMode!=='UNAVAILABLE',state:primaryReviewMode==='UNAVAILABLE'?'PRIMARY_REVIEW_AUTHORITY_UNAVAILABLE':'DEFERRED',requestCount:0};
  // Documented closure cannot wait for an unrelated core/queue cycle.
  // This bounded primary lane uses the same normal-mode and egress authority.
  const documentedDisposition=scheduledReview&&primaryReviewMode==='NORMAL'
    ? await runUniversalEmpiricalContinuation({limit:1,mode:'DOCUMENTED_ONLY'}).catch(()=>({ok:false as const,processed:0,results:[]}))
    : {ok:primaryReviewMode!=='UNAVAILABLE',processed:0,results:[]};
  const founderAlertWrites=row(founderCaseAlerts).deliveryRecorded===true||row(founderCaseAlerts).claimRecorded===true||row(founderCaseAlerts).providerReceiptRecorded===true;
  // A claimed retrieval can have persisted even if its final receipt failed.
  const primaryReviewWrites=caseEvidenceSeeking.results.some(v=>!!row(v).receiptId)||founderAlertWrites||documentedDisposition.results.some(v=>!!row(v).closureEventId||!!row(v).envelopeId)?true:caseEvidenceSeeking.processed>0||documentedDisposition.processed>0||!caseEvidenceSeeking.ok||!founderCaseAlerts.ok||!documentedDisposition.ok?null:false;
  const primaryReviewOk=caseEvidenceSeeking.ok&&founderCaseAlerts.ok&&documentedDisposition.ok;

  // C08 direct-Supabase lane, independent of legacy Neon continuity state.
  // This is an existing authenticated heartbeat, not another scheduler. It
  // never executes a queue item unless the persisted canary, lease, tenant,
  // case revision and the cost/egress gate all accept the operation.
  if (!requestedCycleId && process.env.SFI_C07_MISSION_QUEUE_ENABLED === 'true') {
    const missionWork = await readC08MissionWorkRequirement();
    if (missionWork.state === 'READ_UNAVAILABLE') {
      return NextResponse.json({
        ok:false,status:'PRIMARY_C07_QUEUE_READ_UNAVAILABLE',caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,writesPerformed:dailyAgentCoverage.recorded||primaryReviewWrites?true:null,
        executionRule:'Fail closed: a missing primary read is not an empty queue and never authorizes Neon fallback.',
      }, { status:503,headers:{'Cache-Control':'no-store'} });
    }
    if (missionWork.required) {
      const primary = await createServiceSupabaseClient().from('sfi_continuity_state')
        .select('mode').eq('id','institution').maybeSingle();
      if (primary.error || !primary.data) {
        return NextResponse.json({
          ok:false,status:'PRIMARY_CONTINUITY_AUTHORITY_UNAVAILABLE',caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,writesPerformed:dailyAgentCoverage.recorded||primaryReviewWrites?true:null,
          executionRule:'No primary continuity authority state means no agent execution.',
        }, {status:503,headers:{'Cache-Control':'no-store'}});
      }
      if (primary.data.mode === 'EMERGENCY_HALT') {
        return NextResponse.json({
          ok:primaryReviewOk&&dailyAgentCoverage.ok,status:'EMERGENCY_HALT',c07QueuedMission:{state:'HALTED',processed:0},dailyAgentCoverage,caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,
          writesPerformed:dailyAgentCoverage.recorded||primaryReviewWrites,
        }, {headers:{'Cache-Control':'no-store'}});
      }
      const c07QueuedMission=await runBoundedC07QueuedMission(
        'c08-primary-'+Date.now().toString(36)
      ).catch(()=>({ok:false as const,state:'WORKER_RUNTIME_ERROR',processed:0}));
      return NextResponse.json({
        ok:c07QueuedMission.ok&&dailyAgentCoverage.ok&&primaryReviewOk,trigger:authorization.trigger,status:c07QueuedMission.ok?'C07_PRIMARY_STEP_COMPLETE':'C07_PRIMARY_STEP_FAILED',
        continuityScope:'C07_SUPABASE_PRIMARY_ONLY',c07QueuedMission,dailyAgentCoverage,caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,
        laneStatus:{c07QueuedMission:c07QueuedMission.state,dailyAgentCoverage:dailyAgentCoverage.state,caseEvidenceSeeking:caseEvidenceSeeking.state,founderCaseAlerts:founderCaseAlerts.state,documentedDisposition:documentedDisposition.ok?'DOCUMENTED_DISPOSITION_PASS':'DOCUMENTED_DISPOSITION_FAIL'},
        writesPerformed:c07QueuedMission.processed>0||dailyAgentCoverage.recorded||primaryReviewWrites,
        executionRule:'One previously authorized case mission per heartbeat. Queue fencing, actor WRITE, exact canary, SHA receipt and external RETURN boundaries remain mandatory.',
      },{status:c07QueuedMission.ok&&dailyAgentCoverage.ok&&primaryReviewOk?200:503,headers:{'Cache-Control':'no-store'}});
    }
  }

  const actionableGate = await readContinuityActionableWorkGate({ requestedCycleId });

  if (!actionableGate.shouldRun) {
    return NextResponse.json({
      ok: dailyAgentCoverage.ok&&primaryReviewOk,
      trigger: authorization.trigger,
      requestedCycleId: requestedCycleId ?? null,
      mode: actionableGate.state?.continuityMode ?? 'NORMAL',
      status: 'IDLE',
      dailyAgentCoverage,caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,
      reason: actionableGate.reason,
      actionableGate,
      writesPerformed: dailyAgentCoverage.recorded||primaryReviewWrites,
      executionRule: 'Idle heartbeat exits before continuity probes or governed continuation lanes. The daily registry check is assessment only. The separately scoped source review and founder notice can record review and provider receipts; no evidence, RETURN, learning or canon is created.',
    }, { status:dailyAgentCoverage.ok&&primaryReviewOk?200:503,headers: { 'Cache-Control': 'no-store' } });
  }

  const work=actionableGate.state;
  // If archive reconstruction is the only pending work, don't wake the entire
  // cognitive runtime, health probes or model providers just for a small batch.
  if(!requestedCycleId&&scheduledEgressEnabled()&&work?.historyReconstruction?.required&&work.continuityMode==='NORMAL'&&
      !work.activeProposal&&!work.activeCase&&!work.openUniversalCycle&&!work.activeStudioExperiment&&!work.mirrorMaintenanceRequired&&!work.c08MissionWork?.required){
    const historicalReconstruction=await advanceHistoricalReconstruction().catch(()=>({ok:false,status:'RUNTIME_UNAVAILABLE',processed:0}));
    return NextResponse.json({ok:historicalReconstruction.ok&&primaryReviewOk&&dailyAgentCoverage.ok,trigger:authorization.trigger,status:historicalReconstruction.status,
      continuityScope:'HISTORICAL_RECONSTRUCTION_PRIMARY_ONLY',historicalReconstruction,dailyAgentCoverage,caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,
      laneStatus:{historicalReconstruction:historicalReconstruction.status,caseEvidenceSeeking:caseEvidenceSeeking.state,founderCaseAlerts:founderCaseAlerts.state,documentedDisposition:documentedDisposition.ok?'DOCUMENTED_DISPOSITION_PASS':'DOCUMENTED_DISPOSITION_FAIL'},writesPerformed:historicalReconstruction.processed>0||primaryReviewWrites||dailyAgentCoverage.recorded?true:historicalReconstruction.status==='NO_PENDING_RECORDS_OBSERVED'?primaryReviewWrites:null},
      {status:historicalReconstruction.ok&&primaryReviewOk&&dailyAgentCoverage.ok?200:503,headers:{'Cache-Control':'no-store'}});
  }

  try {
    const result = await runContinuityHeartbeat(authorization.trigger);
    const emergencyHalt = result.mode === 'EMERGENCY_HALT';
    const neonCoreOnly = result.dataPlane === 'NEON';

    const returnPlanUpgradeBefore = emergencyHalt
      ? { ok: true as const, halted: true as const, processed: 0, results: [] }
      : neonCoreOnly
        ? deferredEffectfulLane('returnPlanUpgradeBefore', requestedCycleId)
        : await runUniversalReturnPlanUpgrade({ limit: 4, cycleId: requestedCycleId }).catch((error) => ({
            ok: false as const,
            processed: 0,
            requestedCycleId: requestedCycleId ?? null,
            results: [],
            error: error instanceof Error ? error.message : String(error),
          }));

    const [studioAutonomy, transitionWatchdog, governedExecution, universalCycleContinuation] = await Promise.all([
      neonCoreOnly
        ? Promise.resolve(deferredStudioLane())
        : runStudioAutonomyContinuation({
            mode: result.mode,
            continuityRunId: result.runId,
            observations: result.results.map((item) => ({
              capabilityId: item.capability.id,
              status: item.status,
              latencyMs: item.latencyMs,
              errorCode: item.errorCode ?? null,
            })),
          }).catch((error) => ({
            status: 'DEGRADED' as const,
            reason: error instanceof Error ? error.message : String(error),
            targets: 0,
            outcomes: [] as [],
          })),
      emergencyHalt
        ? Promise.resolve({ ok: true as const, halted: true as const, evidenceJobs: [], riskAssessments: [], stale: [] })
        : neonCoreOnly
          ? Promise.resolve({ ...deferredEffectfulLane('transitionWatchdog', requestedCycleId), evidenceJobs: [], riskAssessments: [], stale: [] })
          : runOperationalTransitionWatchdog().catch((error) => ({
              ok: false as const,
              error: error instanceof Error ? error.message : String(error),
              evidenceJobs: [],
              riskAssessments: [],
              stale: [],
            })),
      emergencyHalt
        ? Promise.resolve({ ok: true as const, halted: true as const, processed: 0, results: [] })
        : neonCoreOnly
          ? Promise.resolve(deferredEffectfulLane('governedExecution', requestedCycleId))
          : runGovernedExecutionRouter({ limit: 10 }).catch((error) => ({
              ok: false as const,
              processed: 0,
              results: [],
              error: error instanceof Error ? error.message : String(error),
            })),
      emergencyHalt
        ? Promise.resolve({ ok: true as const, halted: true as const, processed: 0, results: [] })
        : neonCoreOnly
          ? Promise.resolve({
              ...deferredEffectfulLane('universalCycleContinuation', requestedCycleId),
              availability: 'DEFERRED' as const,
              schedulingPolicy: 'PRIMARY_WRITE_REQUIRED' as const,
              readRecovery: null,
            })
          : runUniversalCycleContinuation({ limit: 2, cycleId: requestedCycleId }).catch((error) => ({
              ok: false as const,
              availability: 'UNAVAILABLE' as const,
              processed: 0,
              requestedCycleId: requestedCycleId ?? null,
              results: [],
              schedulingPolicy: null,
              readRecovery: null,
              error: sanitizeUniversalContinuationError(error, 'CONTINUATION_EXECUTION'),
            })),
    ]);

    const operationalAutoAdvance = emergencyHalt
      ? { ok: true as const, halted: true as const, processed: 0, results: [] }
      : neonCoreOnly
        ? deferredEffectfulLane('operationalAutoAdvance', requestedCycleId)
        : await runOperationalAutoAdvance({ limit: 10, persistShadow: true }).catch((error) => ({
            ok: false as const,
            processed: 0,
            results: [],
            error: error instanceof Error ? error.message : String(error),
          }));

    const returnPlanUpgradeAfter = emergencyHalt
      ? { ok: true as const, halted: true as const, processed: 0, results: [] }
      : neonCoreOnly
        ? deferredEffectfulLane('returnPlanUpgradeAfter', requestedCycleId)
        : await runUniversalReturnPlanUpgrade({ limit: 4, cycleId: requestedCycleId }).catch((error) => ({
            ok: false as const,
            processed: 0,
            requestedCycleId: requestedCycleId ?? null,
            results: [],
            error: error instanceof Error ? error.message : String(error),
          }));

    const universalEmpiricalContinuation = emergencyHalt
      ? { ok: true as const, halted: true as const, processed: 0, results: [] }
      : neonCoreOnly
        ? deferredEffectfulLane('universalEmpiricalContinuation', requestedCycleId)
        : await runUniversalEmpiricalContinuation({ limit: 3, cycleId: requestedCycleId, mode: scheduledReview ? 'RETURN_ONLY' : undefined }).catch((error) => ({
            ok: false as const,
            processed: 0,
            requestedCycleId: requestedCycleId ?? null,
            results: [],
            error: error instanceof Error ? error.message : String(error),
          }));

    // Reuse the existing authenticated heartbeat; no second scheduler.
    // Mission claims are feature-disabled unless a separately authorized
    // migration and release have been completed.
    const c07QueuedMission = emergencyHalt
      ? { ok: true as const, state: 'HALTED', processed: 0 }
      : neonCoreOnly
        ? { ok: true as const, state: 'DEFERRED_PRIMARY_WRITE_REQUIRED', processed: 0 }
        : await runBoundedC07QueuedMission('continuity-' + String(result.runId ?? 'heartbeat')
            .replace(/[^-_a-zA-Z0-9]/g, '').slice(0, 55)).catch(() => ({
            ok: false as const, state: 'WORKER_RUNTIME_ERROR', processed: 0,
          }));

    const historicalReconstruction = !requestedCycleId&&!emergencyHalt&&!neonCoreOnly&&scheduledEgressEnabled()&&work?.historyReconstruction?.required
      ? await advanceHistoricalReconstruction().catch(()=>({ok:false,status:'RUNTIME_UNAVAILABLE',processed:0}))
      : {ok:true,status:'DEFERRED_OR_IDLE',processed:0};

    const targetCycleState = requestedCycleId
      ? neonCoreOnly
        ? { ...deferredEffectfulLane('targetCycleState', requestedCycleId), cycleId: requestedCycleId, state: null }
        : await readTargetCycleProof(requestedCycleId).catch((error) => ({
            ok: false as const,
            cycleId: requestedCycleId,
            state: null,
            error: error instanceof Error ? error.message : String(error),
          }))
      : null;

    const laneFailure = dailyAgentCoverage.ok === false || transitionWatchdog.ok === false
      || caseEvidenceSeeking.ok === false || founderCaseAlerts.ok === false || documentedDisposition.ok === false
      || operationalAutoAdvance.ok === false
      || governedExecution.ok === false
      || universalCycleContinuation.ok === false
      || returnPlanUpgradeBefore.ok === false
      || returnPlanUpgradeAfter.ok === false
      || universalEmpiricalContinuation.ok === false
      || historicalReconstruction.ok === false
      || c07QueuedMission.ok === false
      || targetCycleState?.ok === false
      || studioAutonomy.status === 'DEGRADED';
    const gateReceipt = deriveContinuityHeartbeatGateReceipt({
      runtimeStatus: result.status,
      emergencyHalt,
      requiredLaneFailed: laneFailure,
      universalContinuationOk: universalCycleContinuation.ok !== false,
    });

    const coreHeartbeat = {
      ...gateReceipt.coreHeartbeat,
      runtimeStatus: result.status,
      runId: result.runId,
    };
    const laneStatus = {
      returnPlanUpgradeBefore: isDeferred(returnPlanUpgradeBefore) ? 'RETURN_PLAN_UPGRADE_BEFORE_DEFERRED_PRIMARY_WRITE_REQUIRED' : returnPlanUpgradeBefore.ok === false ? 'RETURN_PLAN_UPGRADE_BEFORE_FAIL' : 'RETURN_PLAN_UPGRADE_BEFORE_PASS',
      universalCycleContinuation: isDeferred(universalCycleContinuation) ? 'UNIVERSAL_CONTINUATION_DEFERRED_PRIMARY_WRITE_REQUIRED' : gateReceipt.universalContinuation,
      returnPlanUpgradeAfter: isDeferred(returnPlanUpgradeAfter) ? 'RETURN_PLAN_UPGRADE_AFTER_DEFERRED_PRIMARY_WRITE_REQUIRED' : returnPlanUpgradeAfter.ok === false ? 'RETURN_PLAN_UPGRADE_AFTER_FAIL' : 'RETURN_PLAN_UPGRADE_AFTER_PASS',
      universalEmpiricalContinuation: isDeferred(universalEmpiricalContinuation) ? 'UNIVERSAL_EMPIRICAL_CONTINUATION_DEFERRED_PRIMARY_WRITE_REQUIRED' : universalEmpiricalContinuation.ok === false ? 'UNIVERSAL_EMPIRICAL_CONTINUATION_FAIL' : 'UNIVERSAL_EMPIRICAL_CONTINUATION_PASS',
      transitionWatchdog: isDeferred(transitionWatchdog) ? 'TRANSITION_WATCHDOG_DEFERRED_PRIMARY_WRITE_REQUIRED' : transitionWatchdog.ok === false ? 'TRANSITION_WATCHDOG_FAIL' : 'TRANSITION_WATCHDOG_PASS',
      operationalAutoAdvance: isDeferred(operationalAutoAdvance) ? 'OPERATIONAL_AUTO_ADVANCE_DEFERRED_PRIMARY_WRITE_REQUIRED' : operationalAutoAdvance.ok === false ? 'OPERATIONAL_AUTO_ADVANCE_FAIL' : 'OPERATIONAL_AUTO_ADVANCE_PASS',
      governedExecution: isDeferred(governedExecution) ? 'GOVERNED_EXECUTION_DEFERRED_PRIMARY_WRITE_REQUIRED' : governedExecution.ok === false ? 'GOVERNED_EXECUTION_FAIL' : 'GOVERNED_EXECUTION_PASS',
      studioAutonomy: isDeferred(studioAutonomy) ? 'STUDIO_AUTONOMY_DEFERRED_PRIMARY_WRITE_REQUIRED' : studioAutonomy.status === 'DEGRADED' ? 'STUDIO_AUTONOMY_FAIL' : 'STUDIO_AUTONOMY_PASS',
      c07QueuedMission: c07QueuedMission.state,
      caseEvidenceSeeking:caseEvidenceSeeking.state,dailyAgentCoverage:dailyAgentCoverage.state,founderCaseAlerts:founderCaseAlerts.state,documentedDisposition:documentedDisposition.ok?'DOCUMENTED_DISPOSITION_PASS':'DOCUMENTED_DISPOSITION_FAIL',
      historicalReconstruction: historicalReconstruction.status,
      targetCycleState: isDeferred(targetCycleState) ? 'TARGET_CYCLE_PROOF_DEFERRED_PRIMARY_WRITE_REQUIRED' : targetCycleState?.ok === false ? 'TARGET_CYCLE_PROOF_FAIL' : 'TARGET_CYCLE_PROOF_PASS',
    };

    return NextResponse.json({
      ok: gateReceipt.overallOk,
      trigger: authorization.trigger,
      requestedCycleId: requestedCycleId ?? null,
      actionableGate,
      ...result,
      coreHeartbeat,
      continuityScope: neonCoreOnly ? 'CORE_ONLY_NEON' : 'FULL_PRIMARY',
      pendingWorkPreserved: neonCoreOnly,
      effectfulLanePolicy: neonCoreOnly ? 'DEFERRED_PRIMARY_WRITE_REQUIRED' : 'EXECUTE_WITHIN_EXISTING_AUTHORITY',
      laneStatus,
      studioAutonomy,
      transitionWatchdog,
      operationalAutoAdvance,
      governedExecution,
      returnPlanUpgradeBefore,
      universalCycleContinuation,
      returnPlanUpgradeAfter,
      universalEmpiricalContinuation,
      c07QueuedMission,
      caseEvidenceSeeking,dailyAgentCoverage,founderCaseAlerts,documentedDisposition,
      historicalReconstruction,
      targetCycleState,
      executionRule: emergencyHalt
        ? 'EMERGENCY_HALT suppresses transition writes, operational auto-advance, governed execution dispatch, universal cognitive continuation, empirical continuation and learning writes. Continuity probes may record the halted heartbeat only.'
        : neonCoreOnly
          ? 'Neon continuity keeps the core heartbeat and mirrored read plane observable while the canonical primary write plane is unavailable. Effectful continuation lanes remain explicitly pending and are not executed, promoted, closed or fabricated until Supabase returns or a separately governed contingency writer/reconciliation path is certified.'
          : 'One heartbeat owns the complete governed continuation path only after the read-only actionable-work gate admits real pending work. Routine evidence review, risk assessment, operational authorization, execution, RETURN, calibration and methodological closure proceed without founder approval while remaining inside existing authority. Institutional/canonical change, material capability change, learning promotion and reserved material external/irreversible operations stop at the sovereign boundary. Missing evidence remains missing; no RETURN, canon mutation or external authority is fabricated.',
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: 'continuity_heartbeat_failed',
      details: sanitizeUniversalContinuationError(error, 'CONTINUATION_EXECUTION'),
      caseEvidenceSeeking,founderCaseAlerts,documentedDisposition,dailyAgentCoverage,
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
