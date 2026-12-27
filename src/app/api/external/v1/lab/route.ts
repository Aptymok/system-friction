import { readGatewayOperation, type GatewaySuboperation } from '@/integrations/mcp/authenticatedGatewayProjection';
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { readMethodLabState } from '@/lab/readModel';
import { buildMethodLabPublicationPackage, persistMethodLabResearchObject, readMethodLabResearchState, normalizePublicResearchExperiment, isResearchDisclosureRestricted, externallyDisclosableResearchState, externalResearchReviewObject, METHOD_LAB_RESEARCH_RETURN_STATES } from '@/lab/researchObjects';
import { exportAuthorizedHubPublication, freezePublicationPackage, publicationTarget, listPendingHubPublications, recordVerifiedHubDelivery, hasSovereignPublicationAuthority } from '@/lab/researchPublication';
import { assessMethodLabResearchAssurance } from '@/lab/researchAssurance';
import { buildMethodLabIndependentReviewDossier } from '@/lab/researchReviewDossier';
import { runMethodLabSimulation } from '@/lab/simulationRun';
import { runMihmFoundationDiagnostic } from '@/lab/mihmFoundationDiagnosticRun';
import { previewMethodLabRealityPassport, SFI_RESEARCH_EDITORIAL_CONTRACT } from '@/lab/researchPassportPreview';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { appendOperationalEvent, createActionProposal, recordValue, sha256 } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { authorizeExternalRequest, externalActor } from '@/integrations/auth/externalAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

type LabOperation = GatewaySuboperation<'operateSfiLab'>;
type PersistSemanticInput = {
  title: string;
  content: string;
  source: unknown;
  refs: string[];
  metadata: Record<string, unknown>;
  confidence: number;
};


function normalizedCommandId(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 240) : '';
}

function persistEventId(commandId: string) {
  return `external-method-lab-persist:${createHash('sha256').update(commandId).digest('hex')}`;
}

function persistFingerprint(input: PersistSemanticInput) {
  return sha256(input);
}

function existingPersistFingerprint(row: Record<string, unknown>) {
  const payload = recordValue(row.payload);
  const stored = typeof payload.commandFingerprint === 'string' ? payload.commandFingerprint : '';
  if (stored) return stored;
  return persistFingerprint({
    title: typeof payload.title === 'string' ? payload.title : '',
    content: typeof payload.content === 'string' ? payload.content : '',
    source: payload.source ?? 'github_lab_bridge',
    refs: Array.isArray(payload.refs) ? payload.refs.filter((value): value is string => typeof value === 'string') : [],
    metadata: recordValue(payload.metadata),
    confidence: typeof row.confidence === 'number' ? row.confidence : Number(row.confidence ?? 0),
  });
}

async function readExistingPersist(commandId: string) {
  const db = createServiceSupabaseClient();
  return db.from('epistemic_events')
    // Match appendEpistemicEvent's creation receipt, including uncertainty and
    // all chain-verification fields, for both replay and report(commandId).
    .select('*')
    .eq('event_name', 'external.method_lab.record.persisted')
    .contains('payload', { commandId })
    .order('sequence', { ascending: true })
    .limit(1)
    .maybeSingle();
}

function idempotentPersistResponse(input: {
  operation: LabOperation;
  actorId: string;
  commandId: string;
  incomingFingerprint: string;
  existing: Record<string, unknown>;
}) {
  const existingFingerprint = existingPersistFingerprint(input.existing);
  if (existingFingerprint !== input.incomingFingerprint) {
    return NextResponse.json({
      ok: false,
      error: 'method_lab_persist_command_id_conflict',
      commandId: input.commandId,
      existingEventId: input.existing.event_id ?? null,
    }, { status: 409 });
  }
  return NextResponse.json({ ok: true, operation: input.operation, actor: input.actorId, idempotent: true, event: input.existing }, { status: 200 });
}

export async function POST(req: Request) {
  const selected = await readGatewayOperation(req, 'operateSfiLab');
  if (!selected) return NextResponse.json({ ok: false, error: 'unsupported_lab_operation' }, { status: 400 });
  const { body, operation, scope } = selected;
  const auth = authorizeExternalRequest(req, scope);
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
  const actorId = externalActor(cred);
  const requesterPrincipal=sha256([cred.tenantId??'sfi',cred.subjectId??actorId,cred.authMethod??'registry']);
  const reviewerPreview=body.reviewerPreview===true;
  if(reviewerPreview&&(['state','report'].includes(operation))){
    if(cred.authMethod!=='oauth'||cred.role!=='root_delegate'||cred.tenantId!=='sfi'||!cred.subjectId||
      !authorizeExternalRequest(req,'governance:decide').credential||!await hasSovereignPublicationAuthority(cred.subjectId)){
      return NextResponse.json({ok:false,error:'sovereign_root_reviewer_scope_required'},{status:403,headers:{'Cache-Control':'no-store'}});
    }
  }


  if (operation === 'state') {
    const [state, research] = await Promise.all([readMethodLabState(), readMethodLabResearchState()]);
    return NextResponse.json({ ok: true, operation, actor: actorId, lab: state, research: externallyDisclosableResearchState(research,reviewerPreview) });
  }

  if (operation === 'report') {
    // Fail closed BEFORE searching the event ledger, building an export package,
    // or returning related review material. The data remains on internal ROOT.
    if (typeof body.objectId === 'string' && isResearchDisclosureRestricted(body.objectId.trim())) {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    const commandId = normalizedCommandId(body.commandId);
    if (commandId) {
      const existing = await readExistingPersist(commandId);
      if (existing.error) {
        return NextResponse.json({ ok: false, error: 'method_lab_persist_receipt_lookup_failed', details: existing.error.message }, { status: 500 });
      }
      if (!existing.data) {
        return NextResponse.json({ ok: false, error: 'method_lab_persist_receipt_not_found', commandId }, { status: 404 });
      }
      const payload = recordValue((existing.data as Record<string, unknown>).payload);
      const meta = recordValue(payload.metadata);
      const nested = recordValue(meta.researchObject);
      if (isResearchDisclosureRestricted(String(nested.objectId ?? recordValue(payload.researchObject).objectId ?? ''))) {
        return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
      }
      if(payload.requesterPrincipal!==requesterPrincipal&&!reviewerPreview)return NextResponse.json({ok:false,error:'method_lab_receipt_requester_or_root_reviewer_required'},{status:403});
      return NextResponse.json({ ok: true, operation, actor: actorId, commandId, event: existing.data, receiptBoundary:'Authenticated internal receipt; not an authorized public export.' });
    }
    const objectId=typeof body.objectId==='string'?body.objectId.trim():'';
    // Object-scoped report does not even read unrelated analysis/evaluation rows.
    if(objectId){
      const research=await readMethodLabResearchState();
      const object=research.objects.find(item=>item.objectId===objectId);
      if(!object)return NextResponse.json({ok:false,error:'research_object_not_found',objectId},{status:404});
      const projected=externalResearchReviewObject(object,reviewerPreview);
      const hidden=['PRIVATE','WORKING'].includes(object.publicationState);
      const reviewObject=hidden&&!reviewerPreview?projected:object;
      const reviewPackage=buildMethodLabPublicationPackage(reviewObject);
      const assurance=assessMethodLabResearchAssurance(reviewObject,reviewPackage);
      const dossier=buildMethodLabIndependentReviewDossier(reviewObject,assurance);
      // No external report, including sovereign reviewer mode, returns the actual
      // package content. READY fingerprints enable exact promotion requests only.
      const publicationPackage=object.publicationState==='PUBLIC_DERIVATIVE_READY'?{
        objectId:reviewPackage.objectId,version:reviewPackage.version,packageHash:reviewPackage.packageHash,
        manifest:{schema:reviewPackage.manifest.schema,object:{objectId:object.objectId,version:object.version,confidence:object.confidence}},
        files:reviewPackage.files.map(({path,sha256})=>({path,sha256})),contentOmitted:true,transportAuthorized:false,
      }:null;
      return NextResponse.json({ok:true,operation,actor:actorId,reviewerPreview,
        data:{research:{...externallyDisclosableResearchState(research,reviewerPreview),objects:[projected]}},
        researchObject:projected,publicationPackage,
        researchAssurance:hidden&&!reviewerPreview?{status:'DISCLOSURE_NOT_AUTHORIZED',packageHash:null,p3CertificationStatus:'NOT_CERTIFIED',p5PublicationStatus:'NOT_PUBLISHED_BY_ASSESSMENT',eligibleForGovernedReview:false}:assurance,
        researchReviewDossier:hidden&&!reviewerPreview?{status:'DISCLOSURE_NOT_AUTHORIZED',packageHash:null,certificationStatus:'NOT_CERTIFIED',transportAuthorized:false,independentReviewStatus:'PENDING',p0FreshIntegrityReceipt:'NOT_ATTACHED_MUST_BE_CAPTURED_AT_APPROVAL'}:dossier,
        researchPassportPreview:previewMethodLabRealityPassport(projected),
        transportBoundary:'Review only. No package bytes. Explicit ROOT exact-hash publication authorization and export_hub_package are required for public transport.',
        warnings:research.warnings,
      },{headers:{'Cache-Control':'no-store'}});
    }
    const db=createServiceSupabaseClient();
    const [analyses,evaluations,research]=await Promise.all([
      db.from('sfi_lab_analyses').select(reviewerPreview?'id,mode,source,data_mode,limitations,recommendations,raw_analysis,created_at':'id,mode,data_mode,created_at').order('created_at',{ascending:false}).limit(100),
      db.from('sfi_cognitive_twin_evaluations').select(reviewerPreview?'id,provider,model,test_key,test_version,outcome,evidence_refs,executed_at,executor,observed_result':'id,provider,model,test_key,test_version,outcome,executed_at').order('executed_at',{ascending:false}).limit(100),
      readMethodLabResearchState(),
    ]);
    return NextResponse.json({ok:!analyses.error&&!evaluations.error,operation,actor:actorId,reviewerPreview,
      data:{analyses:analyses.data??[],evaluations:evaluations.data??[],research:externallyDisclosableResearchState(research,reviewerPreview)},
      transportBoundary:'Authenticated internal report; not public export. Publication package bytes require explicit ROOT disclosure authorization.',
      warnings:[analyses.error?.message,evaluations.error?.message,...research.warnings].filter(Boolean),
    },{headers:{'Cache-Control':'no-store'}});

  }


  if (operation === 'export_hub_package' || operation === 'pending_hub_publications' || operation === 'verify_hub_delivery') {
    if (cred.authMethod !== 'oauth' || cred.role !== 'root_delegate' || cred.tenantId !== 'sfi' || !cred.subjectId || !authorizeExternalRequest(req,'lab:read').credential) {
      return NextResponse.json({ok:false,error:'institutional_root_oauth_execute_and_lab_read_required'},{status:403});
    }
    // Explicit ROOT publication authorization is only issued through the existing
    // signed-in ROOT Method Lab route; the executor cannot self-authorize here.
    const read=(value:unknown)=>typeof value==='string'?value.trim():'';
    try {
      if(operation==='pending_hub_publications'){
        const queue=await listPendingHubPublications(cred.subjectId,typeof body.beforeSequence==='number'?body.beforeSequence:undefined);
        return NextResponse.json({ok:true,operation,...queue},{headers:{'Cache-Control':'no-store'}});
      }
      const selector={proposalId:read(body.proposalId),expectedVersion:read(body.expectedVersion),expectedPackageHash:read(body.expectedPackageHash)};
      if(operation==='verify_hub_delivery'){
        const delivery=await recordVerifiedHubDelivery(selector,cred.subjectId);
        return NextResponse.json({ok:true,operation,delivery,transportBoundary:'Actual public readback only; no scientific RETURN or canon promotion.'},{headers:{'Cache-Control':'no-store'}});
      }
      const envelope=await exportAuthorizedHubPublication(selector,cred.subjectId);
      return NextResponse.json({ok:true,operation,envelope,transportBoundary:'Authorized exact public bytes only; no GitHub mutation, deployment, DOI or readback performed.'},{headers:{'Cache-Control':'no-store'}});
    } catch(error) {return NextResponse.json({ok:false,error:error instanceof Error?error.message:'publication_export_failed'},{status:409,headers:{'Cache-Control':'no-store'}});}
  }

  if (operation === 'promote') {
    if (typeof body.objectId === 'string' && isResearchDisclosureRestricted(body.objectId.trim())) {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    // This is only a REQUEST for the canonical research_hub_promotion proposal.
    // It does not approve ROOT, transport files, publish in the Hub or release a DOI.
    // A user-bound institutional ROOT must meet the same sovereign profile check
    // used by /api/external/v1/governance/proposals/[id]/decision.
    const hasProposalScope = Boolean(authorizeExternalRequest(req, 'propose').credential);
    if (!hasProposalScope || cred.authMethod !== 'oauth' || cred.role !== 'root_delegate' ||
        cred.tenantId !== 'sfi' || !cred.subjectId) {
      return NextResponse.json({ ok: false, error: 'institutional_root_oauth_and_propose_scope_required' }, { status: 403 });
    }
    const db = createServiceSupabaseClient();
    const profileResult = await db.from('profiles')
      .select('user_id,role,module_access')
      .eq('user_id', cred.subjectId)
      .maybeSingle();
    if (profileResult.error) return NextResponse.json({
      ok: false, error: 'sovereign_root_profile_read_failed', details: profileResult.error.message,
    }, { status: 503 });
    const profile = recordValue(profileResult.data);
    const access = recordValue(profile.module_access);
    if (!['root', 'system'].includes(String(profile.role ?? '').toLowerCase()) ||
        access.full_access !== true || access.root !== true) {
      return NextResponse.json({ ok: false, error: 'sovereign_root_authority_required' }, { status: 403 });
    }
    const objectId = typeof body.objectId === 'string' ? body.objectId.trim() : '';
    const expectedVersion = typeof body.expectedVersion === 'string' ? body.expectedVersion.trim() : '';
    const expectedPackageHash = typeof body.expectedPackageHash === 'string' ? body.expectedPackageHash.trim() : '';
    if (!objectId || !expectedVersion || !/^[a-f0-9]{64}$/.test(expectedPackageHash)) {
      return NextResponse.json({
        ok: false, error: 'object_id_exact_version_and_package_hash_required',
      }, { status: 400 });
    }
    const research = await readMethodLabResearchState();
    const object = research.objects.find(item => item.objectId === objectId);
    if (!object) return NextResponse.json({ ok: false, error: 'research_object_not_found' }, { status: 404 });
    if (object.publicationState !== 'PUBLIC_DERIVATIVE_READY') {
      return NextResponse.json({ ok: false, error: 'public_derivative_not_ready', publicationState: object.publicationState }, { status: 409 });
    }
    const publicationPackage = buildMethodLabPublicationPackage(object);
    if (object.version !== expectedVersion || publicationPackage.packageHash !== expectedPackageHash) {
      return NextResponse.json({ ok: false, error: 'research_publication_snapshot_mismatch',
        currentVersion: object.version, currentPackageHash: publicationPackage.packageHash }, { status: 409 });
    }
    if (object.editorialContract !== SFI_RESEARCH_EDITORIAL_CONTRACT) {
      return NextResponse.json({ ok: false, error: 'research_editorial_contract_required', next: 'Register a new explicitly public-safe research version; historical packages are not rewritten.' }, { status: 409 });
    }
    const assurance = assessMethodLabResearchAssurance(object, publicationPackage);
    if (!assurance.eligibleForGovernedReview) {
      return NextResponse.json({ ok: false, error: 'research_editorial_assurance_failed', failed: assurance.failed, packageHash: publicationPackage.packageHash }, { status: 409 });
    }
    const frozen=await freezePublicationPackage(publicationPackage,cred.subjectId).catch(error=>({ok:false as const,error:error instanceof Error?error.message:'publication_freeze_failed'}));
    if (!frozen.ok) return NextResponse.json(frozen,{status:409});
    const proposal = await createActionProposal({
      proposalType: 'research_hub_promotion',
      actorId: cred.subjectId,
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
        files: publicationPackage.files.map(file => ({ path: file.path, sha256: file.sha256 })),
      },
    });
    if (!proposal.ok) return NextResponse.json(proposal, { status: 500 });
    const promoted = { ...object, publicationState: 'PROMOTION_REQUESTED' as const, updatedAt: new Date().toISOString() };
    const persisted = await persistMethodLabResearchObject({
      object: promoted,
      actorId: cred.subjectId,
      refs: [`proposal:${proposal.data.id}`, `package:${publicationPackage.packageHash}`],
    });
    return NextResponse.json({
      ok: Boolean(persisted.ok), operation, actor: actorId,
      proposal: proposal.data,
      researchObject: promoted,
      packageHash: publicationPackage.packageHash,
      persisted: persisted.ok ? persisted.data : persisted,
      next: 'Sovereign ROOT decision and explicit exact-hash publication authorization remain required before separately authenticated transport/readback. No publication or DOI by proposal.',
    }, { status: persisted.ok ? 201 : 500 });
  }

  if (operation === 'persist') {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!title || !content) return NextResponse.json({
      ok: false, error: 'title_and_content_required',
      required: ['title', 'content'],
      expected: 'Nonempty top-level strings in the operation body; structured research belongs in metadata.researchObject with metadata.kind=METHOD_LAB_RESEARCH_OBJECT.',
    }, { status: 400 });

    const commandId = normalizedCommandId(body.commandId);
    const requestedConfidence = typeof body.confidence === 'number' ? body.confidence : 1;
    const confidenceIsValid = Number.isFinite(requestedConfidence) && requestedConfidence >= 0 && requestedConfidence <= 1;
    const confidence = confidenceIsValid ? requestedConfidence : 0;
    const refs = Array.isArray(body.refs) ? body.refs.filter((value): value is string => typeof value === 'string') : [];
    // researchMetadata was advertised by the gateway manifest. Normalize that
    // compatibility name before fingerprinting, rather than silently losing it.
    if ('metadata' in body && 'researchMetadata' in body) {
      return NextResponse.json({ ok: false, error: 'method_lab_metadata_ambiguous', expected: 'Use metadata or legacy researchMetadata, not both.' }, { status: 400 });
    }
    const metadataValue = 'metadata' in body ? body.metadata : 'researchMetadata' in body ? body.researchMetadata : {};
    if (!metadataValue || typeof metadataValue !== 'object' || Array.isArray(metadataValue)) {
      return NextResponse.json({ ok: false, error: 'method_lab_metadata_object_required' }, { status: 400 });
    }
    const metadata = metadataValue as Record<string, unknown>;
    const researchMeta = recordValue(metadata.researchObject);
    if(researchMeta.publicExperiment!==undefined&&!normalizePublicResearchExperiment(researchMeta.publicExperiment))return NextResponse.json({ok:false,error:'invalid_explicit_public_experiment_descriptors'},{status:400});
    const directObject = recordValue(body.researchObject);
    // Do not silently reclassify an unsupported RETURN state as NOT_APPLICABLE
    // when the event-ledger research projection normalizes this metadata.
    if (metadata.kind === 'METHOD_LAB_RESEARCH_OBJECT' && Object.prototype.hasOwnProperty.call(researchMeta, 'returnState')) {
      if (!METHOD_LAB_RESEARCH_RETURN_STATES.some((state) => state === researchMeta.returnState)) {
        return NextResponse.json({
          ok: false,
          error: 'method_lab_research_return_state_invalid',
          acceptedReturnStates: METHOD_LAB_RESEARCH_RETURN_STATES,
          detail: 'Research returnState must use an allowed value; declare outcome missingness in state, summary, limitations, and the original event.',
        }, { status: 400 });
      }
    }
    if (isResearchDisclosureRestricted(String(researchMeta.objectId ?? directObject.objectId ?? metadata.objectId ?? ''))) {
      return NextResponse.json({ ok: false, error: 'research_disclosure_restricted' }, { status: 403 });
    }
    const source = body.source ?? 'github_lab_bridge';
    const incomingFingerprint = persistFingerprint({ title, content, source, refs, metadata, confidence });

    if (commandId) {
      const existing = await readExistingPersist(commandId);
      if (existing.error) {
        return NextResponse.json({ ok: false, error: 'method_lab_persist_idempotency_lookup_failed', details: existing.error.message }, { status: 500 });
      }
      if (existing.data) {
        if(recordValue(recordValue(existing.data).payload).requesterPrincipal!==requesterPrincipal)return NextResponse.json({ok:false,error:'method_lab_receipt_requester_required'},{status:403});
        return idempotentPersistResponse({ operation, actorId, commandId, incomingFingerprint, existing: existing.data as Record<string, unknown> });
      }
    }

    // Stamp the new editorial contract on versioned research writes, not on historical reads.
    // Keep the caller fingerprint unchanged for idempotent retries across deployment.
    const editorialEligible = metadata.kind === 'METHOD_LAB_RESEARCH_OBJECT' &&
      typeof researchMeta.objectId === 'string' && researchMeta.objectId.trim() &&
      ['PRIVATE', 'WORKING', 'PUBLIC_DERIVATIVE_READY'].includes(String(researchMeta.publicationState ?? 'PRIVATE'));
    const persistedMetadata = editorialEligible
      ? { ...metadata, researchObject: { ...researchMeta, editorialContract: SFI_RESEARCH_EDITORIAL_CONTRACT } }
      : metadata;
    const payload = {
      title,
      content,
      source,
      commandId: commandId || null,
      commandFingerprint: incomingFingerprint,
      requesterPrincipal,
      refs,
      metadata: persistedMetadata,
      credentialLabel: cred.label ?? null,
      delegatedRole: cred.role ?? 'agent',
      confidenceState: confidenceIsValid ? 'EXPLICIT' : 'UNASSESSED',
    };

    const event = await appendEpistemicEvent({
      eventId: commandId ? persistEventId(commandId) : undefined,
      eventName: 'external.method_lab.record.persisted',
      epistemicClass: 'derived',
      confidence,
      payload,
      occurredAt: new Date().toISOString(),
      source: { sourceId: 'SYSTEM_FRICTION_INSTITUTE', sourceType: 'operational_runtime' },
      logbookId: 'BR',
      lineage: refs,
      uncertainty: confidenceIsValid ? undefined : 'Confidence not assessed; numeric zero is a schema sentinel, not a measurement.',
    });

    if (!event.ok && commandId) {
      const existing = await readExistingPersist(commandId);
      if (!existing.error && existing.data) {
        if(recordValue(recordValue(existing.data).payload).requesterPrincipal!==requesterPrincipal)return NextResponse.json({ok:false,error:'method_lab_receipt_requester_required'},{status:403});
        return idempotentPersistResponse({ operation, actorId, commandId, incomingFingerprint, existing: existing.data as Record<string, unknown> });
      }
    }

    return NextResponse.json(event.ok ? { ok: true, operation, actor: actorId, idempotent: false, event: event.data } : event, { status: event.ok ? 201 : 500 });
  }

  // Reaching this branch already proves the presented credential carries
  // `lab:run`. That scope is the run authorization. Requiring a second boolean
  // would make the human approve routine internal experimentation twice.
  const protocolId = body.protocolId === 'sociotechnical_simulation' || body.protocolId === 'economic_simulation' || body.protocolId === 'mihm_foundation_diagnostic' ? body.protocolId : null;
  const evidenceIds = Array.isArray(body.evidenceIds) && body.evidenceIds.every((value) => typeof value === 'string' && value.trim().length > 0)
    ? [...new Set((body.evidenceIds as string[]).map((value) => value.trim()))] : [];
  if (!protocolId || !evidenceIds.length) return NextResponse.json({
    ok: false, error: 'protocolId_and_persisted_evidenceIds_required',
    required: ['protocolId', 'evidenceIds'],
    acceptedProtocolIds: ['sociotechnical_simulation', 'economic_simulation', 'mihm_foundation_diagnostic'],
    evidenceIds: 'Nonempty array of persisted root_evidence_entries or sfi_evidence_ledger IDs; every entry must be a nonempty string.',
  }, { status: 400 });

  const parameters = body.parameters && typeof body.parameters === 'object' && !Array.isArray(body.parameters) ? body.parameters as Record<string, unknown> : {};
  const cognitiveSpineContextRefs = Array.isArray(body.cognitiveSpineContextRefs) ? body.cognitiveSpineContextRefs.filter((value): value is string => typeof value === 'string' && value.trim().length > 0) : [];

  try {
    const result = protocolId === 'mihm_foundation_diagnostic'
      ? await runMihmFoundationDiagnostic({ actorId, evidenceIds, parameters: { ...parameters, externalLabBridge: true, credentialLabel: cred.label ?? null } })
      : await runMethodLabSimulation({ protocolId, evidenceIds, actorId, parameters: { ...parameters, externalLabBridge: true, credentialLabel: cred.label ?? null }, cognitiveSpineContextRefs });
    const trace = await appendOperationalEvent({ eventName: 'external.method_lab.runtime.executed', actorId, confidence: 1, payload: { labAnalysisId: result.labAnalysisId, labRunId: result.run.labRunId, resultHash: result.run.resultHash, protocolId, evidenceIds, credentialLabel: cred.label ?? null, delegatedRole: cred.role, duplicateHumanConfirmationRequired: false }, lineage: [result.labAnalysisId, ...evidenceIds] })
      .catch(() => ({ ok: false as const, error: 'external_method_lab_trace_unconfirmed' }));
    // The Lab runner already persisted its SIMULATED analysis. A failed
    // bridge receipt is a partial outcome, not permission to repeat the run.
    const projectionOutcome = 'projectionOutcome' in result ? result.projectionOutcome : null;
    return NextResponse.json({
      ok: trace.ok && projectionOutcome !== 'ABSTAIN', operation, actor: actorId, result, trace: trace.ok ? trace.data : trace,
      projectionOutcome,
      analysisPersisted: true, tracePersisted: trace.ok,
      ...(!trace.ok ? { outcome: 'LAB_ANALYSIS_PERSISTED_TRACE_UNCONFIRMED', retryAllowed: false } : projectionOutcome === 'ABSTAIN' ? { outcome: 'INSUFFICIENT_ADMISSIBLE_PROJECTION_INPUT', retryAllowed: false } : {}),
      authorityBoundary: { labRunScopeRequired: true, duplicateHumanConfirmationRequired: false, canonicalPromotionAllowed: false },
    });
  } catch (error) {
    return NextResponse.json({ ok: false, error: 'external_method_lab_runtime_failed', details: error instanceof Error ? error.message : String(error) }, { status: 503 });
  }
}
