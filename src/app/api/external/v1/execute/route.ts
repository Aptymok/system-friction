import { NextResponse } from 'next/server';
import { dispatchQueuedProposal } from '@/core/execution/governedExecutionRouter';
import { authorizeExternalRequest, externalActor } from '@/integrations/auth/externalAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = authorizeExternalRequest(req, 'execute');
  const cred = auth.credential;
  if (!cred) {
    return NextResponse.json({
      ok: false,
      error: 'unauthorized',
      auth: {
        tokenPresent: auth.tokenPresent,
        registryConfigured: auth.registryConfigured,
        scopeAllowed: auth.scopeAllowed,
        acceptedHeaders: ['Authorization: Bearer <token>', 'X-SFI-Token: <token>'],
      },
    }, { status: 401 });
  }

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const proposalId = String(body.proposal_id || '').trim();
  if (!proposalId) return NextResponse.json({ ok: false, error: 'proposal_id_required' }, { status: 400 });

  // The execute scope proves this client may invoke the execution plane, while
  // dispatchQueuedProposal independently requires the proposal to have already
  // crossed its applicable authority gate. A second boolean confirmation here
  // would only make the human re-authorize work that is already authorized.
  const actor = externalActor(cred);
  const execution = await dispatchQueuedProposal(proposalId);

  if (!execution.ok) {
    const state = String((execution as { state?: unknown }).state ?? 'EXECUTION_BLOCKED');
    const status = state === 'NOT_FOUND' ? 404 : 409;
    return NextResponse.json({
      ok: false,
      error: state.toLowerCase(),
      proposalId,
      actor,
      execution,
      authorityBoundary: {
        proposalMustAlreadyBeQueued: true,
        executeScopeRequired: true,
        duplicateHumanConfirmationRequired: false,
        scopeExpansionAllowed: false,
        canonicalPromotionAllowed: false,
      },
    }, { status });
  }

  return NextResponse.json({
    ok: true,
    proposalId,
    actor,
    execution,
    authorityBoundary: {
      proposalWasAlreadyQueued: true,
      executeScopeRequired: true,
      duplicateHumanConfirmationRequired: false,
      scopeExpansionAllowed: false,
      canonicalPromotionAllowed: false,
    },
  });
}
