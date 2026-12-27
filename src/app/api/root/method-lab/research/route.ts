import { NextResponse } from 'next/server';
import { createActionProposal, requireGovernedActor, sha256 } from '@/core/operational/common';
import {
  buildMethodLabPublicationPackage,
  normalizeMethodLabResearchObject,
  persistMethodLabResearchObject,
  readMethodLabResearchState,
  isResearchDisclosureRestricted,
} from '@/lab/researchObjects';
import { assessMethodLabResearchAssurance } from '@/lab/researchAssurance';
import { authorizeExactHubPublication, freezePublicationPackage, publicationTarget } from '@/lab/researchPublication';
import { SFI_RESEARCH_EDITORIAL_CONTRACT } from '@/lab/researchPassportPreview';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Body = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

async function findObject(objectId: string) {
  const state = await readMethodLabResearchState();
  return { state, object: state.objects.find((item) => item.objectId === objectId) ?? null };
}

export async function GET() {
  const auth = await requireGovernedActor('method_lab_research_read');
  if (!auth.ok) return NextResponse.json(auth.body, { status: auth.status });
  const state = await readMethodLabResearchState();
  return NextResponse.json({ ok: true, research: state });
}

export async function POST(req: Request) {
  const auth = await requireGovernedActor('method_lab_research_write');
  if (!auth.ok) return NextResponse.json(auth.body, { status: auth.status });
  if (!auth.ctx.isRoot) return NextResponse.json({ ok: false, error: 'root_required' }, { status: 403 });

  const body = await req.json().catch(() => ({})) as Body;
  const operation = text(body.operation) || 'report';

  if (operation === 'upsert') {
    const currentId = text((body.object as Body | undefined)?.objectId);
    const current = currentId ? (await findObject(currentId)).object ?? undefined : undefined;
    const raw = body.object && typeof body.object === 'object' && !Array.isArray(body.object) ? body.object as Body : {};
    const writeState = text(raw.publicationState) || current?.publicationState || 'PRIVATE';
    const object = normalizeMethodLabResearchObject({ ...raw, ...(['PRIVATE', 'WORKING', 'PUBLIC_DERIVATIVE_READY'].includes(writeState) ? { editorialContract: SFI_RESEARCH_EDITORIAL_CONTRACT } : {}) }, current);
    if (!object) return NextResponse.json({ ok: false, error: 'valid_research_object_required' }, { status: 400 });
    if (isResearchDisclosureRestricted(object.objectId) && object.publicationState !== 'PRIVATE') {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    const persisted = await persistMethodLabResearchObject({ object, actorId: auth.ctx.user.id, refs: Array.isArray(body.refs) ? body.refs.filter((item): item is string => typeof item === 'string') : [] });
    return NextResponse.json(persisted.ok ? { ok: true, operation, object, event: persisted.data } : persisted, { status: persisted.ok ? 201 : 500 });
  }

  if (operation === 'authorize_hub_publication') {
    if (body.confirm !== true) return NextResponse.json({ok:false,error:'explicit_publication_confirmation_required'},{status:400});
    try {
      const result=await authorizeExactHubPublication({proposalId:text(body.proposalId),expectedVersion:text(body.expectedVersion),expectedPackageHash:text(body.expectedPackageHash)},auth.ctx.user.id);
      return NextResponse.json({...result,operation,next:'Exact public derivative authorized; separately authenticated transport and verified readback still required.'},{status:result.idempotent?200:201});
    } catch(error) {return NextResponse.json({ok:false,error:error instanceof Error?error.message:'publication_authorization_failed'},{status:409});}
  }

  const objectId = text(body.objectId);
  if (!objectId) return NextResponse.json({ ok: false, error: 'objectId_required' }, { status: 400 });
  const { object } = await findObject(objectId);
  if (!object) return NextResponse.json({ ok: false, error: 'research_object_not_found' }, { status: 404 });

  if (operation === 'report') {
    if (isResearchDisclosureRestricted(objectId)) {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    return NextResponse.json({ ok: true, operation, object, publicationPackage: buildMethodLabPublicationPackage(object) });
  }

  if (operation === 'promote') {
    if (isResearchDisclosureRestricted(objectId)) {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    if (object.publicationState !== 'PUBLIC_DERIVATIVE_READY') {
      return NextResponse.json({ ok: false, error: 'public_derivative_not_ready', publicationState: object.publicationState }, { status: 409 });
    }
    const publicationPackage = buildMethodLabPublicationPackage(object);
    if (object.editorialContract !== SFI_RESEARCH_EDITORIAL_CONTRACT) {
      return NextResponse.json({ ok: false, error: 'research_editorial_contract_required', next: 'Register a new explicitly public-safe research version; historical packages are not rewritten.' }, { status: 409 });
    }
    const assurance = assessMethodLabResearchAssurance(object, publicationPackage);
    if (!assurance.eligibleForGovernedReview) {
      return NextResponse.json({ ok: false, error: 'research_editorial_assurance_failed', failed: assurance.failed, packageHash: publicationPackage.packageHash }, { status: 409 });
    }
    const frozen=await freezePublicationPackage(publicationPackage,auth.ctx.user.id).catch(error=>({ok:false as const,error:error instanceof Error?error.message:'publication_freeze_failed'}));
    if (!frozen.ok) return NextResponse.json(frozen,{status:409});
    const proposal = await createActionProposal({
      proposalType: 'research_hub_promotion',
      actorId: auth.ctx.user.id,
      title: `Promote ${object.objectId} to Research Hub`,
      objective: `Publish the governed public derivative for ${object.objectId}; do not export restricted raw evidence.`,
      status: 'proposed',
      contentHash: publicationPackage.packageHash,
      payload: {
        objectId: object.objectId,
        objectClass: object.objectClass,
        version: object.version,
        publicationState: object.publicationState,
        packageHash: publicationPackage.packageHash,
        target: `SFI-RESEARCH-HUB/${publicationTarget(object)}`,
        snapshotEventId: frozen.data.snapshotEventId,
        decision_authority: 'root_only',
        transport: 'EXTERNAL_AGENT_GITHUB_CONNECTOR',
        allowedAgents: ['ChatGPT', 'Gemini', 'Claude'],
        rawDataIncluded: false,
        files: publicationPackage.files.map((file) => ({ path: file.path, sha256: file.sha256 })),
      },
    });
    if (!proposal.ok) return NextResponse.json(proposal, { status: 500 });

    const promoted = { ...object, publicationState: 'PROMOTION_REQUESTED' as const, updatedAt: new Date().toISOString() };
    const persisted = await persistMethodLabResearchObject({ object: promoted, actorId: auth.ctx.user.id, refs: [`proposal:${proposal.data.id}`, `package:${publicationPackage.packageHash}`] });
    return NextResponse.json({
      ok: Boolean(persisted.ok),
      operation,
      proposal: proposal.data,
      researchObject: promoted,
      packageHash: publicationPackage.packageHash,
      packageFingerprint: sha256(publicationPackage.files.map((file) => file.sha256)),
      persisted: persisted.ok ? persisted.data : persisted,
      next: 'ROOT decides the proposal; then explicitly authorizes the exact publication hash in Method Lab before separately authenticated transport and readback.',
    }, { status: persisted.ok ? 201 : 500 });
  }

  return NextResponse.json({ ok: false, error: 'unsupported_research_operation' }, { status: 400 });
}
