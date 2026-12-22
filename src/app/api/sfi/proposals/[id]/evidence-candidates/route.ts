import { NextResponse } from 'next/server';

import {
  inspectUrlCandidate,
  listEvidenceCandidates,
  readEvidenceReadiness,
  searchEvidenceCandidates,
} from '@/memory/evidence/evidenceCandidates';
import { resolveProposalReviewerAuthority } from '@/root/governance/proposalReviewer';
import { requireGovernedActor } from '@/core/operational/common';
import { getServerUserContext } from '@/integrations/server/productionBackend';
import { readGovernanceRuntime } from '@/root/governance/governanceRuntime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

type RouteContext = { params: Promise<{ id: string }> | { id: string } };

async function routeId(ctx: RouteContext) {
  const params = await Promise.resolve(ctx.params);
  return typeof params.id === 'string' && params.id.trim() ? params.id.trim() : null;
}

export async function GET(_request: Request, ctx: RouteContext) {
  // Reviewing existing sources must not create a policy-block event or require an execution grant.
  const viewer = await getServerUserContext();
  if (viewer.authState === 'unavailable') return NextResponse.json({ok:false,error:'auth_service_unavailable'},{status:503});
  if (!viewer.user) return NextResponse.json({ok:false,error:'authentication_required'},{status:401});
  const authority = resolveProposalReviewerAuthority(viewer);
  if (!authority) return NextResponse.json({ ok: false, error: 'proposal_reviewer_required' }, { status: 403 });
  const proposalId = await routeId(ctx);
  if (!proposalId) return NextResponse.json({ ok: false, error: 'missing_proposal_id' }, { status: 400 });
  const [result, readiness, governance] = await Promise.all([
    listEvidenceCandidates(proposalId, 150),
    readEvidenceReadiness(proposalId),
    readGovernanceRuntime(),
  ]);
  if (!result.ok) return NextResponse.json(result, { status: 500 });
  return NextResponse.json({
    ...result,
    evidenceReadiness: readiness.readiness,
    readinessWarning: readiness.ok ? null : readiness.error ?? null,
    acquisitionAllowed: !governance.blindMode,
    acquisitionBlock: governance.blindMode ? 'Source acquisition paused: governance connection has not been confirmed. Existing sources remain readable.' : null,
  });
}

export async function POST(request: Request, ctx: RouteContext) {
  const gate = await requireGovernedActor('sfi.evidence_candidates.acquire');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const authority = resolveProposalReviewerAuthority(gate.ctx);
  if (!authority) return NextResponse.json({ ok: false, error: 'proposal_reviewer_required' }, { status: 403 });
  const proposalId = await routeId(ctx);
  if (!proposalId) return NextResponse.json({ ok: false, error: 'missing_proposal_id' }, { status: 400 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'search';
  const requestNote = typeof body.request_note === 'string' && body.request_note.trim()
    ? body.request_note.trim()
    : 'Se requiere evidencia suficiente antes de decidir.';

  if (action === 'search') {
    const result = await searchEvidenceCandidates({
      parentProposalId: proposalId,
      actorId: gate.ctx.user.id,
      requestNote,
    });
    const readiness = await readEvidenceReadiness(proposalId);
    return NextResponse.json({ ...result, evidenceReadiness: readiness.readiness }, { status: result.ok ? 200 : 207 });
  }

  if (action === 'add_url') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!url) return NextResponse.json({ ok: false, error: 'source_url_required' }, { status: 400 });
    const result = await inspectUrlCandidate({
      parentProposalId: proposalId,
      actorId: gate.ctx.user.id,
      url,
      title: typeof body.title === 'string' ? body.title : null,
      requestNote,
      acquisitionOrigin: 'manual_url',
      acquisitionProvider: 'root_manual_url',
    });
    const readiness = result.ok ? await readEvidenceReadiness(proposalId) : null;
    return NextResponse.json({ ...result, evidenceReadiness: readiness?.readiness ?? null }, { status: result.ok ? 201 : 400 });
  }

  return NextResponse.json({ ok: false, error: 'unsupported_evidence_candidate_action', supported: ['search', 'add_url'] }, { status: 400 });
}
