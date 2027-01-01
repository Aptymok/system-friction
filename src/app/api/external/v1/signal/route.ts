import { readGatewayOperation } from '@/integrations/mcp/authenticatedGatewayProjection';
import { NextResponse } from 'next/server';
import { authorizeExternalRequest, externalActor, externalAuthError } from '@/integrations/auth/externalAuth';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { resolveExternalWorkProject, boundWorkProjectMatches } from '@/core/case-platform/caseProjectAssignment';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { evaluateUniversalAnalysisSufficiency } from '@/core/case-platform/epistemicSufficiency';
import { resolveUniversalCaseIntake, resolveMaterialWorkIntent } from '@/core/case-platform/caseIntakeResolver';
import { acquireUniversalWebEvidence, resolveUniversalEvidenceRequirements } from '@/core/case-platform/evidenceRequirementResolver';
import { assessUniversalClosure, declareReturnPolicy, type DeclaredReturnPolicy } from '@/core/cycle/universalClosure';
import { contrastLatestUniversalReturn, readUniversalDispositionEvidence } from '@/core/cycle/universalEmpiricalContinuation';
import { synthesizeUniversalCycleWithAi } from '@/core/cycle/universalAiSynthesis';
import { hydrateUniversalCycleInput } from '@/core/cycle/universalObservationHydrator';
import { resolveUniversalResumeIdentity } from '@/core/cycle/universalResumeIdentity';
import {
  closeUniversalCycle,
  describeUniversalSignalContract,
  matchOpenCycles,
  normalizeUniversalSignal,
  persistUniversalSignal,
  preflightUniversalResumeOwner,
  readUniversalCycleHistory,
  readUniversalOpenCycles,
  recordUniversalReturn,
  runUniversalCognitiveCycle,
  type UniversalCycleInput,
} from '@/core/cycle/universalSignalCycle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

type UniversalCycleHistory = Awaited<ReturnType<typeof readUniversalCycleHistory>>;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value.trim() : null; }
function eventId(value: unknown) {
  const event = record(value);
  if (event.ok === false) return null;
  return text(record(event.data).event_id) ?? text(event.event_id);
}

function compactEventReference(value: unknown) {
  const row = record(value);
  if (!Object.keys(row).length) return null;
  return {
    eventId: typeof row.event_id === 'string' ? row.event_id : null,
    eventName: typeof row.event_name === 'string' ? row.event_name : null,
    epistemicClass: typeof row.epistemic_class === 'string' ? row.epistemic_class : null,
    confidence: typeof row.confidence === 'number' ? row.confidence : null,
    occurredAt: typeof row.occurred_at === 'string' ? row.occurred_at : null,
  };
}

function compactEventReferences(value: unknown) {
  return Array.isArray(value)
    ? value.map(compactEventReference).filter((item): item is NonNullable<ReturnType<typeof compactEventReference>> => Boolean(item))
    : [];
}

function compactCycleHistory(history: UniversalCycleHistory | null) {
  if (!history) return null;
  const events = Array.isArray(history.events) ? history.events : [];
  const policy=record(record(record(history.opened).payload).returnPolicy);
  return {
    ok: history.ok,
    cycleId: history.cycleId,
    state: history.state ?? null,
    returnRequirement:policy.contract==='SFI-RETURN-REQUIREMENT-1.0'?{closureClass:policy.closureClass,required:policy.required}:null,
    error: history.error ?? null,
    eventCount: events.length,
    opened: compactEventReference(history.opened),
    latestEvent: compactEventReference(events.length ? events[events.length - 1] : null),
    resumptions: compactEventReferences(history.resumptions),
    cognitiveRuns: compactEventReferences(history.cognitiveRuns),
    structuredResults: compactEventReferences(history.structuredResults),
    aiSyntheses: compactEventReferences(history.aiSyntheses),
    returns: compactEventReferences(history.returns),
    returnContrasts: compactEventReferences(history.returnContrasts),
    closureEnvelopes: compactEventReferences(history.closureEnvelopes),
    closures: compactEventReferences(history.closures),
    closureDisposition:record(record(history.closures?.at(-1)).payload).disposition??null,
    transportBoundary: 'COMPACT_EXTERNAL_CHECKPOINT_NO_EVENT_PAYLOADS',
  };
}

export async function GET(req: Request) {
  const auth = authorizeExternalRequest(req, 'observe');
  if (!auth.credential) return NextResponse.json(externalAuthError(auth, 'observe'), { status: 401 });
  const url = new URL(req.url);
  const cycleId = url.searchParams.get('cycleId')?.trim();
  if (cycleId) {
    const history = await readUniversalCycleHistory(cycleId);
    return NextResponse.json({
      ok: history.ok,
      operation: 'status',
      actor: externalActor(auth.credential),
      cycle: compactCycleHistory(history),
    }, { status: history.ok ? 200 : 500 });
  }
  const openCycles = await readUniversalOpenCycles();
  return NextResponse.json({
    ok: openCycles.warnings.length === 0,
    operation: 'status',
    actor: externalActor(auth.credential),
    openCycles,
    contract: {
      purpose: 'Universal signal gateway + open-cycle gate. Use ?cycleId=<id> to reread a compact canonical checkpoint for one cycle.',
      writeScope: 'lab:write; no external action authority is granted by this route.',
      historyTransport: 'Event payloads remain canonical in SFI but external cycle rereads expose bounded references only.',
    },
  });
}

export async function POST(req: Request) {
  const selected = await readGatewayOperation(req, 'processSfiSignal');
  if (!selected) return NextResponse.json({ ok: false, error: 'unsupported_signal_operation' }, { status: 400 });
  const { body, operation, scope: requiredScope } = selected;
  const auth = authorizeExternalRequest(req, requiredScope);
  const credential = auth.credential;
  if (!credential) return NextResponse.json(externalAuthError(auth, requiredScope), { status: 401 });
  const admittedCredential=credential;
  const actorId = externalActor(credential);
  const tenantId = credential.tenantId ?? 'sfi';
  const continuityOwnerId=credential.authMethod==='oauth'&&credential.subjectId&&credential.tenantId?credential.subjectId:credential.actorId&&credential.tenantId?credential.actorId:null;
  const authenticatedOAuthPrincipal=credential.authMethod==='oauth'&&credential.subjectId&&credential.tenantId?{subjectId:credential.subjectId,actorId,tenantId:credential.tenantId}:undefined;

  if (operation === 'status') {
    const cycleId = typeof body.cycleId === 'string' ? body.cycleId.trim() : '';
    if (cycleId) {
      const history = await readUniversalCycleHistory(cycleId);
      return NextResponse.json({
        ok: history.ok,
        operation,
        actor: actorId,
        cycle: compactCycleHistory(history),
      }, { status: history.ok ? 200 : 500 });
    }
    const openCycles = await readUniversalOpenCycles();
    return NextResponse.json({ ok: openCycles.warnings.length === 0, operation, actor: actorId, openCycles });
  }

  async function resolveExistingCycleProject(cycleId:string) {
    const history=await readUniversalCycleHistory(cycleId);
    if(!history.ok)return {ok:false as const,status:503,error:'CYCLE_HISTORY_UNAVAILABLE'};
    const opening=record(record(history.opened).payload);
    if(!history.opened||text(opening.tenantId)!==tenantId)return {ok:false as const,status:403,error:'CYCLE_OPENING_NOT_AUTHORIZED'};
    if(!text(opening.projectId)||!text(opening.projectTenantId))return {ok:false as const,status:409,error:'SFI_CYCLE_PROJECT_BINDING_MISSING_OR_MISMATCH'};
    const project=await resolveExternalWorkProject(createServiceSupabaseClient(),admittedCredential,opening.projectId);
    if(!project.ok)return project;
    if(!boundWorkProjectMatches(opening,project)||body.projectId!==undefined&&body.projectId!==project.projectId)return {ok:false as const,status:409,error:'SFI_CYCLE_PROJECT_BINDING_MISSING_OR_MISMATCH'};
    return project;
  }

  if (operation === 'return') {
    const cycleId = String(body.cycleId || '').trim();
    if (!cycleId || !('outcome' in body)) {
      return NextResponse.json({ ok: false, error: 'cycleId_and_outcome_required' }, { status: 400 });
    }
    const project=await resolveExistingCycleProject(cycleId);
    if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
    const event = await recordUniversalReturn({
      cycleId,
      objectKey: typeof body.objectKey === 'string' ? body.objectKey : undefined,
      outcome: body.outcome,
      evidenceRefs: Array.isArray(body.evidenceRefs) ? body.evidenceRefs.filter((value): value is string => typeof value === 'string') : [],
      classification: typeof body.classification === 'string' ? body.classification : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    }, actorId, tenantId);
    if (!event.ok) return NextResponse.json(event, { status: 500 });
    const historyAfterReturn = await readUniversalCycleHistory(cycleId);
    const contrast = historyAfterReturn.ok
      ? await contrastLatestUniversalReturn({
          history: historyAfterReturn,
          cycleId,
          actorId,
          tenantId,
        })
      : { ok: false as const, error: 'HISTORY_UNAVAILABLE_FOR_CONTRAST' };
    const history = await readUniversalCycleHistory(cycleId);
    return NextResponse.json({
      ok: true,
      operation,
      actor: actorId,
      eventId: String(event.data.event_id ?? ''),
      event: event.data,
      contrast,
      returnPersisted: true,
      contrastPersisted: contrast.ok && Boolean(eventId(contrast)),
      calibrated: history.ok && history.state === 'CALIBRATED',
      reread: compactCycleHistory(history),
      next: 'Review the contrast. If prediction or calibration is missing, keep the cycle open; otherwise prepare the closure envelope.',
    }, { status: 201 });
  }

  if (operation === 'close') {
    const cycleId = String(body.cycleId || '').trim();
    const reason = String(body.reason || '').trim();
    if (!cycleId || !reason) {
      return NextResponse.json({ ok: false, error: 'cycleId_and_reason_required' }, { status: 400 });
    }
    const historyBefore = await readUniversalCycleHistory(cycleId);
    if (!historyBefore.ok) {
      return NextResponse.json({
        ok: false,
        error: 'cycle_history_unavailable',
        cycleId,
        history: compactCycleHistory(historyBefore),
      }, { status: 503 });
    }
    const opening = record(record(historyBefore.opened).payload);
    if (!historyBefore.opened || text(opening.cycleId) !== cycleId || text(opening.tenantId) !== tenantId) {
      return NextResponse.json({ ok: false, error: 'cycle_opening_not_authorized' }, { status: 403 });
    }
    if (historyBefore.closures?.length) {
      return NextResponse.json({ ok: false, error: 'cycle_already_closed' }, { status: 409 });
    }
    if (typeof body.objectKey === 'string' && text(opening.objectKey) !== body.objectKey) {
      return NextResponse.json({ ok: false, error: 'cycle_object_identity_mismatch' }, { status: 409 });
    }
    const project=await resolveExistingCycleProject(cycleId);
    if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
    const assessedThroughEventId = text(historyBefore.events.at(-1)?.event_id);
    if (!assessedThroughEventId) {
      return NextResponse.json({ ok: false, error: 'cycle_checkpoint_missing' }, { status: 409 });
    }
    const evidenceRefs = Array.isArray(body.evidenceRefs) ? body.evidenceRefs.filter((value): value is string => typeof value === 'string') : [];
    const verifiedEvidenceRecords=await readUniversalDispositionEvidence(historyBefore,body.closure);
    const closureAssessment = assessUniversalClosure({ history: historyBefore, requested: body.closure, evidenceRefs,verifiedEvidenceRecords });
    if (!closureAssessment.ready) {
      return NextResponse.json({
        ok: false,
        error: 'methodological_closure_incomplete',
        cycleId,
        closureAssessment,
        instruction: 'Resolve the missing fields and preserve the opening policy. For an expired unobserved required RETURN, persist an INCONCLUSIVE source-check report; for an optional retrospective contrast, persist a RETROSPECTIVE_REPORTED comparison report with observation lineage. The opening policy selects the applicable disposition; no explicit selector is needed when the matching report is already persisted.',
      }, { status: 409 });
    }

    const dispositionRefs=[closureAssessment.envelope.reportRef,...closureAssessment.envelope.supportingEvidence].filter((ref):ref is string=>typeof ref==='string');
    const envelopeEvent = await appendEpistemicEvent({
      eventName: 'SFI_UNIVERSAL_CLOSURE_ENVELOPE_ACCEPTED',
      epistemicClass: 'derived',
      confidence: 1,
      payload: {
        cycleId,
        actorId,
        tenantId,
        projectId:project.projectId, projectTenantId:project.projectTenantId, attractorRefId:project.attractorRefId,
        reason,
        closure: closureAssessment.envelope,
        assessedThroughEventId,
        epistemicBoundary: 'Acceptance means the closure contract is complete enough to dispose the methodological question. It does not canonize the conclusion as permanent truth.',
      },
      occurredAt: new Date().toISOString(),
      source: { sourceId: actorId, sourceType: 'closure_gate' },
      logbookId: `universal-cycle:${cycleId}`,
      lineage: [...new Set([assessedThroughEventId, ...evidenceRefs,...dispositionRefs])],
    });
    if (!envelopeEvent.ok) return NextResponse.json(envelopeEvent, { status: 500 });

    const event = await closeUniversalCycle({
      cycleId,
      objectKey: typeof body.objectKey === 'string' ? body.objectKey : undefined,
      reason,
      evidenceRefs:[...new Set([...evidenceRefs,...dispositionRefs])],
      closureReceiptId: String(envelopeEvent.data.event_id ?? ''),
    }, actorId, tenantId);
    const history = event.ok ? await readUniversalCycleHistory(cycleId) : null;
    return NextResponse.json(event.ok ? {
      ok: true,
      operation,
      actor: actorId,
      eventId: String(event.data.event_id ?? ''),
      event: event.data,
      closureAssessment,
      closureEnvelopeEventId: String(envelopeEvent.data.event_id ?? ''),
      reread: compactCycleHistory(history),
    } : event, { status: event.ok ? 201 : 500 });
  }

  const rawInput = record(body.input) as unknown as UniversalCycleInput;
  if (!rawInput.signal || typeof rawInput.signal !== 'object' || Array.isArray(rawInput.signal)) {
    return NextResponse.json({ ok: false, error: 'input.signal_required' }, { status: 400 });
  }

  const project=await resolveExternalWorkProject(createServiceSupabaseClient(),credential,body.projectId);
  if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
  const workProject={projectId:project.projectId,projectTenantId:project.projectTenantId,attractorRefId:project.attractorRefId};
  const requestedResumeCycleId = text(body.resumeCycleId);
  let returnPolicy:DeclaredReturnPolicy|undefined;
  if(!requestedResumeCycleId&&(operation==='run'||body.returnPolicy!==undefined)){
    const parsed=declareReturnPolicy(body.returnPolicy);
    if(!parsed.ok)return NextResponse.json({ok:false,error:parsed.error,missing:parsed.missing},{status:400});
    returnPolicy=parsed.policy;
  }
  if(requestedResumeCycleId){
    const prior=await readUniversalCycleHistory(requestedResumeCycleId);
    if(!prior.ok)return NextResponse.json({ok:false,error:'CYCLE_HISTORY_UNAVAILABLE'},{status:503});
    if(!boundWorkProjectMatches(record(prior.opened).payload,workProject))return NextResponse.json({ok:false,error:'SFI_CYCLE_PROJECT_BINDING_MISSING_OR_MISMATCH'},{status:409});
    const opening=record(record(prior.opened).payload);
    const frozen=declareReturnPolicy(opening.returnPolicy);
    if(!frozen.ok)return NextResponse.json({ok:false,error:'SFI_CYCLE_RETURN_POLICY_NOT_OBSERVED'},{status:409});
    if(body.returnPolicy!==undefined){
      const requested=declareReturnPolicy(body.returnPolicy);
      if(!requested.ok||JSON.stringify(requested.policy)!==JSON.stringify(frozen.policy))return NextResponse.json({ok:false,error:'SFI_RETURN_POLICY_IMMUTABLE'},{status:409});
    }
    returnPolicy=frozen.policy;
    try{await preflightUniversalResumeOwner({cycleId:requestedResumeCycleId,actorId,tenantId,options:{continuityOwnerId,authenticatedOAuthPrincipal}});}
    catch(error){const reason=error instanceof Error?error.message:'SFI_RESUME_SCOPE_UNVERIFIED';
      return NextResponse.json({ok:false,error:'resume_cycle_scope_forbidden',reason},{status:403});}
  }
  const hydration = await hydrateUniversalCycleInput(rawInput, tenantId, { resumeCycleId: requestedResumeCycleId, projectId:workProject.projectId });
  const input = hydration.input;

  const workContract=resolveMaterialWorkIntent(input,body.workIntent,{verified:true,id:workProject.projectId});
  const contract = describeUniversalSignalContract(input);
  const openCycles = await readUniversalOpenCycles();
  const normalizedSignal = normalizeUniversalSignal(input.signal);
  const cycleGate = matchOpenCycles(normalizedSignal.objectKey, openCycles);
  const intakePlan = resolveUniversalCaseIntake(input);
  const clarifyingQuestions = intakePlan.questions.map((item) => item.question);
  const sufficiency = evaluateUniversalAnalysisSufficiency(input);
  const evidenceRequirement = resolveUniversalEvidenceRequirements(input);

  let resumeValidation: {
    requested: boolean;
    valid: boolean;
    cycleId: string | null;
    reason: string | null;
    previousEventId: string | null;
    identityMatchBasis: string | null;
    openedObjectKey: string | null;
    currentObjectKey: string | null;
    structuredResultEventId: string | null;
    checkpoint?: ReturnType<typeof compactCycleHistory>;
  } = {
    requested: Boolean(requestedResumeCycleId),
    valid: false,
    cycleId: requestedResumeCycleId,
    reason: null,
    previousEventId: null,
    identityMatchBasis: null,
    openedObjectKey: null,
    currentObjectKey: normalizedSignal.objectKey,
    structuredResultEventId: text(hydration.eventId),
  };

  if (requestedResumeCycleId) {
    const resumeHistory = await readUniversalCycleHistory(requestedResumeCycleId);
    const openedPayload = resumeHistory.ok ? record(record(resumeHistory.opened).payload) : {};
    const identityResolution = resumeHistory.ok
      ? resolveUniversalResumeIdentity({
          openedPayload,
          structuredResults: Array.isArray(resumeHistory.structuredResults) ? resumeHistory.structuredResults : [],
          hydrationEventId: text(hydration.eventId),
          hydrationBasis: text(hydration.basis),
          resumeCycleId: requestedResumeCycleId,
          normalizedSignal,
        })
      : null;
    const closed = resumeHistory.ok && Array.isArray(resumeHistory.closures) && resumeHistory.closures.length > 0;
    const sameObject = identityResolution?.matches === true;
    const previousEvent = resumeHistory.ok && Array.isArray(resumeHistory.events) && resumeHistory.events.length
      ? resumeHistory.events[resumeHistory.events.length - 1]
      : null;
    resumeValidation = {
      requested: true,
      valid: Boolean(resumeHistory.ok && !closed && sameObject),
      cycleId: requestedResumeCycleId,
      reason: !resumeHistory.ok
        ? 'CYCLE_HISTORY_UNAVAILABLE'
        : closed
          ? 'CYCLE_ALREADY_CLOSED'
          : !sameObject
            ? 'OBJECT_IDENTITY_MISMATCH'
            : 'MATCHED_OPEN_CYCLE',
      previousEventId: previousEvent ? String(record(previousEvent).event_id ?? '') || null : null,
      identityMatchBasis: identityResolution?.basis ?? null,
      openedObjectKey: identityResolution?.openedObjectKey ?? text(openedPayload.objectKey),
      currentObjectKey: identityResolution?.currentObjectKey ?? normalizedSignal.objectKey,
      structuredResultEventId: identityResolution?.structuredResultEventId ?? text(hydration.eventId),
      checkpoint: compactCycleHistory(resumeHistory),
    };
  }

  const resumeMatchesBlocking = Boolean(
    resumeValidation.valid && cycleGate.blocking.some((cycle) => cycle.cycleId === requestedResumeCycleId),
  );
  const cycleBlocked = cycleGate.blocking.length > 0 && !resumeMatchesBlocking && body.continueWithOpenCycles !== true;

  if (operation === 'intake') {
    const persisted = await persistUniversalSignal({...input,context:{...record(input.context),workIntent:body.workIntent??null,workContract}}, actorId, tenantId, workProject, returnPolicy);
    const suggestedResumeCycleId = cycleGate.blocking.length === 1 ? String(cycleGate.blocking[0].cycleId ?? '') || null : null;
    return NextResponse.json({
      ok: persisted.event.ok,
      operation,
      actor: actorId,
      tenantId,
      hydration,
      resumeValidation,
      suggestedResumeCycleId,
      signal: persisted.signal,
      eventId: persisted.event.ok ? String(persisted.event.data.event_id ?? '') : null,
      event: persisted.event.ok ? persisted.event.data : persisted.event,
      intakePlan,workContract,
      clarifyingQuestions,
      sufficiency,
      evidenceRequirement,
      readyForRun: intakePlan.blockingQuestions.length === 0
        && sufficiency.status === 'READY'
        && !cycleBlocked
        && (!requestedResumeCycleId || resumeValidation.valid),
      cycleGate,
      methodPlan: contract.methodPlan,
      agentPlan: contract.agentPlan,
      next: intakePlan.blockingQuestions.length
        ? 'Ask only the unresolved blocking questions returned by intakePlan, then re-evaluate readiness.'
        : sufficiency.status === 'BLOCKED'
          ? `Material observation is required before analysis. Satisfy: ${sufficiency.missingObservations.join(', ')} using ${sufficiency.requiredCapabilities.join(', ')}.`
          : requestedResumeCycleId && !resumeValidation.valid
            ? `The requested resume cycle is invalid: ${resumeValidation.reason}.`
            : cycleBlocked && suggestedResumeCycleId
              ? `Resume the existing same-object cycle with resumeCycleId=${suggestedResumeCycleId}, or explicitly choose a parallel cycle.`
              : cycleBlocked
                ? 'Review blocking open cycles before opening a parallel cycle.'
                : evidenceRequirement.webPolicy === 'WEB_REQUIRED'
                  ? 'Call operation=run. Required public evidence will be acquired and checked before the cognitive runtime executes.'
                  : 'Call operation=run to execute the governed cognitive cycle; optional evidence lanes will be resolved automatically.',
    }, { status: persisted.event.ok ? 201 : 500 });
  }

  if (requestedResumeCycleId && !resumeValidation.valid) {
    return NextResponse.json({
      ok: false,
      error: 'resume_cycle_invalid',
      operation,
      hydration,
      resumeValidation,
      signal: normalizedSignal,
      cycleGate,
    }, { status: 409 });
  }

  if (intakePlan.blockingQuestions.length) {
    return NextResponse.json({
      ok: false,
      error: 'clarification_required',
      operation,
      hydration,
      resumeValidation,
      signal: normalizedSignal,
      intakePlan,
      clarifyingQuestions,
      sufficiency,
      evidenceRequirement,
      methodPlan: contract.methodPlan,
      agentPlan: contract.agentPlan,
      cycleGate,
    }, { status: 409 });
  }

  if (sufficiency.status === 'BLOCKED') {
    return NextResponse.json({
      ok: false,
      error: 'insufficient_object_observation',
      operation,
      hydration,
      resumeValidation,
      signal: normalizedSignal,
      intakePlan,
      sufficiency,
      evidenceRequirement,
      methodPlan: contract.methodPlan,
      agentPlan: contract.agentPlan,
      cycleGate,
      instruction: 'Acquire/extract the source object and supply deterministic material observations before executing a substantive cognitive cycle.',
    }, { status: 409 });
  }

  if (cycleBlocked) {
    return NextResponse.json({
      ok: false,
      error: 'open_cycle_review_required',
      operation,
      hydration,
      resumeValidation,
      signal: normalizedSignal,
      sufficiency,
      evidenceRequirement,
      cycleGate,
      instruction: 'Resume the same-object cycle with resumeCycleId when continuing the same methodological question. Use continueWithOpenCycles=true only for an explicitly independent parallel cycle.',
    }, { status: 409 });
  }

  const webEvidence = await acquireUniversalWebEvidence(input, actorId, tenantId, normalizedSignal.objectHash);
  if (evidenceRequirement.blockingIfUnavailable && (!webEvidence.satisfied || !webEvidence.eventId)) {
    const requiredWebEvidenceError = !webEvidence.satisfied
      ? 'required_web_evidence_unavailable'
      : 'required_web_evidence_persistence_failed';
    return NextResponse.json({
      ok: false,
      error: requiredWebEvidenceError,
      operation,
      hydration,
      resumeValidation,
      signal: normalizedSignal,
      intakePlan,
      sufficiency,
      evidenceRequirement,
      webEvidence,
      instruction: !webEvidence.satisfied
        ? 'The case explicitly requires external/public verification. Do not execute substantive inference until the required evidence lane returns enough source candidates or the operator changes the evidence policy.'
        : 'Required external/public evidence was acquired but its canonical evidence event was not persisted. Fail closed and retry only after canonical persistence is available.',
    }, { status: 424 });
  }

  const persisted = await persistUniversalSignal({...input,context:{...record(input.context),workIntent:body.workIntent??null,workContract}}, actorId, tenantId, workProject, returnPolicy);
  if (!persisted.event.ok) return NextResponse.json(persisted.event, { status: 500 });

  const preparedInput: UniversalCycleInput = {
    ...input,
    context: {
      ...record(input.context),
      caseClass: intakePlan.caseClass,
      observationHydration: {
        contract: hydration.contract,
        hydrated: hydration.hydrated,
        basis: hydration.basis,
        eventId: hydration.eventId,
      },
      resume: resumeValidation.valid ? {
        cycleId: resumeValidation.cycleId,
        previousEventId: resumeValidation.previousEventId,
        identityMatchBasis: resumeValidation.identityMatchBasis,
        openedObjectKey: resumeValidation.openedObjectKey,
        currentObjectKey: resumeValidation.currentObjectKey,
        structuredResultEventId: resumeValidation.structuredResultEventId,
        reason: text(body.resumeReason) ?? 'CAPABILITY_REMEDIATION_OR_NEW_OBSERVATION',
      } : null,
      evidenceRequirement,
      acquiredWebEvidence: {
        eventId: webEvidence.eventId,
        policy: webEvidence.policy,
        provider: webEvidence.provider,
        attempted: webEvidence.attempted,
        satisfied: webEvidence.satisfied,
        warnings: webEvidence.warnings,
        sources: webEvidence.sources.map((source) => ({
          id: source.id,
          url: source.url,
          title: source.title,
          publisher: source.publisher,
          snippet: source.snippet,
          publishedAt: source.publishedAt,
          retrievedAt: source.retrievedAt,
          sourceType: source.sourceType,
          reliability: source.reliability,
          authority: source.authority ?? null,
          temporalValidity: source.temporalValidity ?? null,
          verification: source.verification ?? null,
          requiredClaimScope: evidenceRequirement.requiredClaimScope,
          authorityFit: source.authority
            ? evidenceRequirement.requiredClaimScope === 'REGULATORY'
              ? source.authority.sourceClass === 'PRIMARY_AUTHORITY' && source.authority.claimScope === 'REGULATORY' ? 'FIT' : 'NO_FIT'
              : evidenceRequirement.requiredClaimScope === 'SELF_REPORTED'
                ? source.authority.sourceClass === 'PRIMARY_PARTY' ? 'FIT' : 'REVIEW_REQUIRED'
                : evidenceRequirement.requiredClaimScope === 'SOCIAL_SIGNAL'
                  ? source.authority.claimScope === 'SOCIAL_SIGNAL' ? 'FIT' : 'REVIEW_REQUIRED'
                  : 'REVIEW_REQUIRED'
            : 'UNKNOWN',
          epistemicClass: 'SOURCE_CLAIM',
          admissionBoundary: 'SOURCE_CLAIM_NOT_ACCEPTED_EVIDENCE',
        })),
      },
    },
  };

  try {
    const cycle = await runUniversalCognitiveCycle(preparedInput, actorId, tenantId, {
      continuityOwnerId,authenticatedOAuthPrincipal,workProject,returnPolicy,
      ...(resumeValidation.valid ? {
      resumeCycleId: resumeValidation.cycleId ?? undefined,
      resumeReason: text(body.resumeReason) ?? 'CAPABILITY_REMEDIATION_OR_NEW_OBSERVATION',
      resumeLineageEventId: resumeValidation.previousEventId,
    } : {})});

    const resumeEventId = cycle.resumed ? eventId(cycle.lifecycleEvent) : null;
    const cognitiveRunEventId = eventId(cycle.completedEvent);
    const intakeEventId = String(persisted.event.data.event_id ?? '');
    const deterministicOutputs = {
      hypotheses: cycle.result.context.hypotheses,
      contradictions: cycle.result.context.contradictions,
      predictions: cycle.result.context.predictions,
      risks: cycle.result.context.risks,
      opportunities: cycle.result.context.opportunities,
      simulations: cycle.result.context.simulations,
    };

    const shouldSynthesize = body.aiSynthesis !== false && cycle.result.completed;
    const aiSynthesis = shouldSynthesize
      ? await synthesizeUniversalCycleWithAi({
          cycleId: cycle.cycleId,
          actorId,
          tenantId,
          question: input.question ?? null,
          objective: input.objective ?? null,
          caseClass: intakePlan.caseClass,
          signal: cycle.signal,
          deterministicOutputs,
          runtimeMetadata: {
            ...record(cycle.result.context.metadata),
            caseContext: preparedInput.context,
            webEvidenceEventId: webEvidence.eventId,
            observationHydrationEventId: hydration.eventId,
            cognitiveRunEventId,
            resumeEventId,
          },
          lineageRefs: [
            hydration.eventId,
            webEvidence.eventId,
            intakeEventId,
            resumeEventId,
            cognitiveRunEventId,
          ].filter((value): value is string => typeof value === 'string' && value.length > 0),
        })
      : null;

    const history = await readUniversalCycleHistory(cycle.cycleId);
    return NextResponse.json({
      ok: cycle.result.completed,
      operation,
      actor: actorId,
      tenantId,
      hydration,
      resumeValidation,
      signal: cycle.signal,
      intakePlan,
      sufficiency,
      evidenceRequirement,
      webEvidence,
      intakeEventId,
      intakeEvent: persisted.event.data,
      cycle: {
        cycleId: cycle.cycleId,
        taskId: cycle.taskId,
        logbookId: cycle.logbookId,
        resumed: cycle.resumed,
        resumeEventId,
        cognitiveRunEventId,
        completed: cycle.result.completed,
        executedAgents: cycle.result.executedAgents,
        missingAgents: cycle.result.missingAgents,
      },
      methods: cycle.methodPlan,
      agents: cycle.agentPlan,
      worldSnapshot: cycle.worldSnapshot,
      deterministicOutputs,
      aiSynthesis,
      conclusionProtocol: aiSynthesis ? {
        epistemicClass: 'INFERENCE',
        primaryHypothesis: aiSynthesis.primaryHypothesis,
        rivalHypotheses: aiSynthesis.rivalHypotheses,
        discriminatingObservations: aiSynthesis.discriminatingObservations,
        stoppingCondition: aiSynthesis.stoppingCondition,
        predictions: aiSynthesis.predictions,
        missingEvidence: aiSynthesis.missingEvidence,
        sourceClaimBoundary: {
          acquiredSourceClaims: webEvidence.sources.length,
          requiredClaimScope: evidenceRequirement.requiredClaimScope,
          authoritySensitive: evidenceRequirement.authoritySensitive,
          rule: 'Acquired SOURCE_CLAIMS may inform inference and discriminator design, but they do not become accepted EVIDENCE merely by retrieval, relevance, authority fit, or synthesis.',
        },
        next: returnPolicy?.required===false?'Finalize the bounded descriptive conclusion without inventing a RETURN.':aiSynthesis.discriminatingObservations.length
          ? 'Acquire and link one of the bounded discriminating observations before empirical closure; then contrast it against the primary and rival hypotheses.'
          : aiSynthesis.predictions.length
            ? 'Register/observe the discriminating return before empirical closure.'
            : 'Do not fabricate a prediction or discriminator. Resolve the missing evidence or close only as DESCRIPTIVE_DELIMITED if methodologically appropriate.',
      } : null,
      metadata: cycle.result.context.metadata,
      reread: compactCycleHistory(history),
      next: returnPolicy?.required?'Acquire and contrast the declared RETURN within the opening observation plan.':'Complete the methodological disposition. A retrospective empirical result uses a persisted RETROSPECTIVE_REPORTED report and observation lineage; a descriptive result uses conclusion and limitations.',
      epistemicBoundary: 'Resuming reuses the same methodological cycle/logbook; it does not erase prior failed/degraded runs. Deterministic observations, AI inference and source claims remain separate.',
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: 'universal_cognitive_cycle_failed',
      details: error instanceof Error ? error.message : String(error),
    }, { status: 503 });
  }
}