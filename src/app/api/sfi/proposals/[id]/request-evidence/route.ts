import { NextResponse } from 'next/server';
import { readEvidenceReadiness, searchEvidenceCandidates } from '@/memory/evidence/evidenceCandidates';
import { decideActionProposal } from '@/root/governance/proposalLifecycle';
import { controllerCanDecideProposal } from '@/root/governance/proposalDecisionAuthority';
import { resolveProposalReviewerAuthority } from '@/root/governance/proposalReviewer';
import { requireGovernedActor } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

type RouteContext = { params: Promise<{ id: string }> | { id: string } };
async function routeId(ctx: RouteContext) { const params = await Promise.resolve(ctx.params); return typeof params.id === 'string' && params.id.trim() ? params.id.trim() : null; }

export async function POST(req: Request, ctx: RouteContext) {
  const gate = await requireGovernedActor('acp.proposals.request_evidence');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const authority = resolveProposalReviewerAuthority(gate.ctx);
  if (!authority) return NextResponse.json({ ok: false, error: 'proposal_reviewer_required' }, { status: 403 });

  const proposalId = await routeId(ctx);
  if (!proposalId) return NextResponse.json({ ok: false, error: 'missing_proposal_id' }, { status: 400 });
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const note = typeof body.evidence_required === 'string' && body.evidence_required.trim() ? body.evidence_required.trim() : 'missing evidence';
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
    decision: 'request_evidence',
    decisionAuthority: authority,
    note,
    currentRow: current.data,
  });
  if (!decision.ok) return NextResponse.json(decision, { status: 409 });

  // request_evidence creates work. Retrieval can fail softly, but the proposal is
  // never mistaken for actively computing when no candidate exists.
  let acquisition: Awaited<ReturnType<typeof searchEvidenceCandidates>>;
  try {
    acquisition = await searchEvidenceCandidates({
      parentProposalId: proposalId,
      actorId: gate.ctx.user.id,
      requestNote: note,
    });
  } catch (error) {
    acquisition = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      candidates: [],
      warnings: ['automatic_evidence_acquisition_failed'],
    };
  }
  const readiness = await readEvidenceReadiness(proposalId).catch(() => ({ ok: false, readiness: null, error: 'evidence_readiness_failed' }));

  return NextResponse.json({
    ok: true,
    data: decision.data,
    governanceDecision: 'request_evidence',
    evidenceJobId: `evidence-acquisition:${proposalId}`,
    evidenceReadiness: readiness.readiness,
    nextExpectedEvent: readiness.readiness?.nextExpectedEvent ?? 'EVIDENCE_CANDIDATE_ACQUIRED',
    owner: readiness.readiness?.owner ?? 'evidence_hunter',
    rootActionRequired: readiness.readiness?.rootActionRequired ?? false,
    acquisition,
  });
}
