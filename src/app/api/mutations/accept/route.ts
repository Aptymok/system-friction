import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '@/runtime/supabase/server';
import { appendOperationalEvent, buildMutationLogbookRow, requireGovernedActor, stringValue, updateActionProposalStatus } from '@/lib/operational/common';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const gate = await requireGovernedActor('mutations.accept');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const body = await req.json().catch(() => ({}));
  const proposalId = stringValue(body.proposalId);
  if (!proposalId) return NextResponse.json({ ok: false, error: 'missing_proposal_id' }, { status: 400 });

  const service = createServiceSupabaseClient();
  const { data: existing, error: lookupError } = await service
    .from('action_proposals')
    .select('id,expected_field_delta')
    .eq('id', proposalId)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ ok: false, error: 'proposal_lookup_failed' }, { status: 503 });
  if (!existing) return NextResponse.json({ ok: false, error: 'action_proposal_not_found_or_forbidden' }, { status: 404 });

  if (!gate.ctx.isRoot) {
    const expected = existing.expected_field_delta && typeof existing.expected_field_delta === 'object' && !Array.isArray(existing.expected_field_delta)
      ? existing.expected_field_delta as Record<string, unknown>
      : {};
    const proposerId = typeof expected.actorId === 'string' && expected.actorId.trim() ? expected.actorId.trim() : null;
    if (!proposerId || proposerId === gate.ctx.user.id) {
      return NextResponse.json({ ok: false, error: 'independent_reviewer_required' }, { status: 403 });
    }
  }

  const event = await appendOperationalEvent({
    eventName: 'mutation.acceptance_reviewed',
    actorId: gate.ctx.user.id,
    payload: { proposal_id: proposalId, status: 'design_approved', applies_graph_mutation: false },
    lineage: [proposalId],
  });
  if (!event.ok) return NextResponse.json(event, { status: 400 });

  const proposal = await updateActionProposalStatus({
    proposalId,
    status: 'design_approved',
    actorId: gate.ctx.user.id,
    isRoot: gate.ctx.isRoot,
    proposalType: 'mutation',
    expectedStatuses: ['proposed', 'queued'],
    eventId: event.data.id,
  });
  if (!proposal.ok) return NextResponse.json(proposal, { status: 400 });

  await service.from('logbook_mutations').insert(buildMutationLogbookRow({
    proposalId,
    eventId: event.data.id,
    actorId: gate.ctx.user.id,
    mutationType: 'design_review',
    status: 'design_approved',
    currentState: { proposal_id: proposalId, status: 'proposed' },
    proposedState: { proposal_id: proposalId, status: 'design_approved', applies_graph_mutation: false },
    payload: { proposal_id: proposalId, applies_graph_mutation: false },
  }));

  return NextResponse.json({ ok: true, data: proposal.data });
}
