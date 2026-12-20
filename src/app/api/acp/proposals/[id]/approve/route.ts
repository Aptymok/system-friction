import { NextResponse } from 'next/server';
import { dispatchQueuedProposal } from '@/core/execution/governedExecutionRouter';
import { decideActionProposal } from '@/root/governance/proposalLifecycle';
import { controllerCanDecideProposal } from '@/root/governance/proposalDecisionAuthority';
import { resolveProposalReviewerAuthority } from '@/root/governance/proposalReviewer';
import { queueApprovedProposal } from '@/root/governance/proposalQueue';
import { requireGovernedActor } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> | { id: string } };
async function routeId(ctx: RouteContext) { const params = await Promise.resolve(ctx.params); return typeof params.id === 'string' && params.id.trim() ? params.id.trim() : null; }

export async function POST(req: Request, ctx: RouteContext) {
  const gate = await requireGovernedActor('acp.proposals.approve');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  // Sovereign ROOT is resolved directly at the write boundary. A secondary
  // reviewer projection must never be able to downgrade an already-verified
  // ROOT session into proposal_reviewer_required.
  const authority = gate.ctx.isRoot ? 'root' as const : resolveProposalReviewerAuthority(gate.ctx);
  if (!authority) return NextResponse.json({ ok: false, error: 'proposal_reviewer_required', authenticated: true, isRoot: gate.ctx.isRoot }, { status: 403 });

  const proposalId = await routeId(ctx);
  if (!proposalId) return NextResponse.json({ ok: false, error: 'missing_proposal_id' }, { status: 400 });
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null;
  const service = createServiceSupabaseClient();
  const current = await service.from('action_proposals').select('*').eq('id', proposalId).single();
  if (current.error || !current.data) return NextResponse.json({ ok: false, error: current.error?.message ?? 'proposal_not_found' }, { status: 404 });

  if (authority === 'controller' && !controllerCanDecideProposal(current.data)) {
    return NextResponse.json({ ok: false, error: 'root_decision_required', decisionClass: 'root_only' }, { status: 403 });
  }

  const decision = await decideActionProposal({
    proposalId,
    actorId: gate.ctx.user.id,
    actorLabel: gate.ctx.user.email ?? null,
    decision: 'accept',
    decisionAuthority: authority,
    note,
    currentRow: current.data,
  });
  if (!decision.ok) return NextResponse.json(decision, { status: 409 });

  // A bounded institutional candidate that already persisted OBSERVED RETURN is
  // now being adopted, not authorized for another development run. The lifecycle
  // writer moves it directly to accepted; do not queue or dispatch it again.
  if (String((decision.data as Record<string, unknown>).status ?? '') === 'accepted') {
    return NextResponse.json({
      ok: true,
      data: decision.data,
      decision: {
        decision: 'accept',
        authority,
        actorId: gate.ctx.user.id,
        actorLabel: gate.ctx.user.email ?? null,
      },
      execution: {
        ok: true,
        state: 'NOT_REDISPATCHED_ADOPTION_COMPLETE',
        proposalId,
        canonicalPromotionAllowed: false,
      },
      next: 'institutional_candidate_adopted_without_redispatch',
    });
  }

  const queued = await queueApprovedProposal({
    proposalId,
    actorId: gate.ctx.user.id,
    actorLabel: gate.ctx.user.email ?? null,
    decisionAuthority: authority,
    currentRow: decision.data as Record<string, unknown>,
    note,
  });
  if (!queued.ok) {
    return NextResponse.json({
      ok: false,
      error: 'proposal_approved_but_queue_transition_failed',
      decisionRecorded: true,
      decision: decision.data,
      queueError: queued,
    }, { status: 409 });
  }

  const execution = await dispatchQueuedProposal(proposalId).catch((error) => ({
    ok: false as const,
    state: 'DISPATCH_FAILED',
    proposalId,
    error: error instanceof Error ? error.message : String(error),
  }));
  const executionState = 'state' in execution && typeof execution.state === 'string'
    ? execution.state
    : 'DISPATCH_FAILED';

  return NextResponse.json({
    ok: true,
    data: queued.data,
    decision: {
      decision: 'accept',
      authority,
      actorId: gate.ctx.user.id,
      actorLabel: gate.ctx.user.email ?? null,
    },
    execution,
    next: executionState === 'RETURN_RECORDED'
      ? 'return_recorded_calibration_or_canon_review_when_appropriate'
      : executionState === 'BLOCKED_EXECUTOR_CAPABILITY'
        ? 'remediation_request_created_or_reused'
        : 'execution_router_recorded_state',
  });
}
