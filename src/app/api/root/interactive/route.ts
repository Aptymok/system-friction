import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { executeAbortableQuery } from '@/integrations/supabase/abortableQuery';
import { readHistoricalReconstructionProgress } from '@/memory/events/eventStore';
import { scheduledEgressEnabled } from '@/core/continuity/scheduledEgressGuard';
import { WORLDSPECT_ATTENTION_EVENT } from '@/world/spect/vector-contract';

async function readWorldAttentionNotice() {
  try {
    const result=await executeAbortableQuery(createServiceSupabaseClient().from('epistemic_events')
      .select('event_id,occurred_at,status:payload->>status,saturatedDomains:payload->saturatedDomains,insufficientDomains:payload->insufficientDomains,signals:payload->screen->signals,snapshotId:payload->>snapshotId')
      .eq('event_name',WORLDSPECT_ATTENTION_EVENT).order('sequence',{ascending:false}).limit(1).maybeSingle());
    return result.error?{status:'READ_UNAVAILABLE',notice:null}:{status:result.data?'RECORDED':'NOT_OBSERVED',notice:result.data??null};
  } catch { return {status:'READ_UNAVAILABLE',notice:null}; }
}

import { requireRootViewer } from '@/root/server';
import { readInteractiveOperationalNext } from '@/root/interactiveOperationalNext';
import { projectActionableHumanQueue } from '@/root/actionableHumanQueue';
import {
  readInteractiveCaseIndex,
  readInteractiveEvidenceTargetIndex,
} from '@/root/interactiveReadModel';
import { readInteractiveCaseDossier, readInteractiveCycleDossier } from '@/root/interactiveDossiers';
import { readRootCognitiveSpineStatus } from '@/root/cognitiveSpineStatus';
import { readVisibleLogbookEntries } from '@/memory/logbook/query';
import { readUniversalLearningQuarantine } from '@/memory/amv/universalLearningQuarantine';
import { readObservedSfiCognitiveRuntime } from '@/agents/runtime/observedRuntime';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from '@/agents/runtime/convergedRegistry';
import {
  compactExecutionContract,
  listExecutionContracts,
} from '@/agents/runtime/executionContracts';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SURFACES = new Set(['root', 'cases', 'twin', 'governance']);

function compactAgent(agent: (typeof SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY)[number]) {
  return {
    id: agent.id,
    name: agent.name,
    purpose: agent.purpose,
    domain: agent.domain,
    layer: agent.layer,
    authority: agent.authorityLevel,
    simulationAllowed: agent.simulationAllowed,
    humanApprovalRequired: agent.humanApprovalRequired,
    reads: agent.readsMemory,
    emits: agent.emits,
  };
}

function runtimeProjection() {
  return {
    agents: SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(compactAgent),
    executionContracts: listExecutionContracts().map(compactExecutionContract),
  };
}

export async function GET(request: Request) {
  const gate = await requireRootViewer('root.interactive.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const url = new URL(request.url);
  const surface = url.searchParams.get('surface')?.trim().toLowerCase() ?? 'root';
  if (!SURFACES.has(surface)) return NextResponse.json({ ok: false, error: 'unsupported_interactive_surface' }, { status: 400 });

  const caseId = url.searchParams.get('caseId')?.trim() || null;
  const cycleId = url.searchParams.get('cycleId')?.trim() || null;
  if (caseId && cycleId) return NextResponse.json({ ok: false, error: 'one_dossier_target_only' }, { status: 400 });
  if (caseId) {
    try {
      return NextResponse.json({
        ok: true,
        surface: 'cases',
        kind: 'CASE_DOSSIER',
        dossier: await readInteractiveCaseDossier(caseId),
        readPlan: { authGates: 1, duplicateHttpReads: 0, duplicateCaseReads: 0 },
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      return NextResponse.json({ ok: false, error: 'interactive_case_dossier_unavailable', details: error instanceof Error ? error.message : String(error) }, { status: 503 });
    }
  }
  if (cycleId) {
    try {
      return NextResponse.json({
        ok: true,
        surface: 'cases',
        kind: 'CYCLE_DOSSIER',
        dossier: await readInteractiveCycleDossier(cycleId),
        readPlan: { authGates: 1, duplicateHttpReads: 0, fullWorkboardReads: 0 },
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      return NextResponse.json({ ok: false, error: 'interactive_cycle_dossier_unavailable', details: error instanceof Error ? error.message : String(error) }, { status: 503 });
    }
  }

  if (surface === 'governance') {
    const includeTargets = url.searchParams.get('includeTargets') === '1';
    if (!includeTargets) {
      return NextResponse.json({
        ok: true,
        surface,
        runtime: runtimeProjection(),
        evidence: null,
        caseIndex: { projects: [], cases: [] },
        operationalNext: null,
        readPlan: {
          authGates: 1,
          selectiveHydration: true,
          targetHydrationDeferred: true,
          databaseReads: 0,
          agentEventReadDeferredToSelectedDossier: true,
        },
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const [evidence, caseIndex, rawOperationalNext] = await Promise.all([
      readInteractiveEvidenceTargetIndex(),
      readInteractiveCaseIndex(gate.ctx.user.id),
      readInteractiveOperationalNext(),
    ]);
    const operationalNext = projectActionableHumanQueue(rawOperationalNext as Record<string, any>);
    return NextResponse.json({
      ok: true,
      surface,
      runtime: runtimeProjection(),
      evidence: { evidence },
      caseIndex,
      operationalNext,
      readPlan: {
        authGates: 1,
        selectiveHydration: true,
        targetHydrationDeferred: false,
        duplicateBaseHttpReads: 0,
        proposalQueueSource: 'operationalNext.items',
        separateProposalListRead: false,
        fullRootConsoleRead: false,
        liveCognitiveEventRead: false,
        agentEventReadDeferredToSelectedDossier: true,
        operationalNPlusOneReads: 0,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (surface === 'twin') {
    const authority = gate.ctx.isRoot ? 'root' as const : 'observer' as const;
    const [rawOperationalNext, learning, spineStatus, observedRuntime, logbook] = await Promise.all([
      readInteractiveOperationalNext(),
      readUniversalLearningQuarantine(),
      readRootCognitiveSpineStatus(),
      readObservedSfiCognitiveRuntime(),
      gate.ctx.isRoot
        ? readVisibleLogbookEntries({ user_id: gate.ctx.user.id, role: 'root', email: gate.ctx.user.email ?? null }, { scope: 'all' })
        : Promise.resolve([]),
    ]);
    const operationalNext = projectActionableHumanQueue(rawOperationalNext as Record<string, any>);
    return NextResponse.json({
      ok: true,
      surface,
      authority,
      operationalNext,
      learning,
      twinProjection: {
        spine: { ok: true, status: spineStatus },
        runtime: { ok: true, runtime: observedRuntime },
        logbook: { ok: true, entries: logbook },
      },
      readPlan: {
        authGates: 1,
        duplicateBaseHttpReads: 0,
        operationalNPlusOneReads: 0,
        nestedTwinHttpReads: 0,
        nestedTwinPollingLoops: 0,
        spineStatusReads: 1,
        observedRuntimeReads: 1,
        logbookReads: gate.ctx.isRoot ? 1 : 0,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  const [rawOperationalNext, caseIndex, worldAttention, historicalReconstruction] = await Promise.all([
    readInteractiveOperationalNext(),
    readInteractiveCaseIndex(gate.ctx.user.id),
    surface==='root'&&gate.ctx.isRoot?readWorldAttentionNotice():Promise.resolve(null),
    surface==='root'&&gate.ctx.isRoot?readHistoricalReconstructionProgress().catch(()=>({ok:false,status:'READ_UNAVAILABLE'})):Promise.resolve(null),
  ]);
  const operationalNext = projectActionableHumanQueue(rawOperationalNext as Record<string, any>);
  return NextResponse.json({
    ok: true,
    surface,
    operationalNext,
    caseIndex,
    worldAttention,
    historicalReconstruction,
    scheduledReconstructionEnabled:scheduledEgressEnabled(),
    readPlan: {
      authGates: 1,
      duplicateBaseHttpReads: 0,
      operationalNPlusOneReads: 0,
      actionableHumanProjection: true,
      compactCaseIndex: true,
      reportApprovalReads: 0,
      reportApprovalNPlusOneReads: 0,
      sovereignReports: false,
      historicalReconstructionReads:surface==='root'&&gate.ctx.isRoot?1:0,
      worldAttentionReads: surface==='root'&&gate.ctx.isRoot?1:0,
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
