import { readGatewayOperation, gatewaySuboperations } from '@/integrations/mcp/authenticatedGatewayProjection';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { authorizeExternalRequest, externalAuthError } from '@/integrations/auth/externalAuth';
import {
  normalizeCasePlatformActionInput,
  resolveCasePlatformCreationIntake,
  resolveCasePlatformCreationIntakeFromAction,
} from '@/core/case-platform/caseIntakeResolver';
import {
  createOperationalCase,
  generateOperationalReport,
  listOperationalCases,
  listOperationalReports,
  normalizeAndRegisterOperationalCaseSource,
  readOperationalCase,
  readOperationalRealityChain,
  recordOperationalCaseObject,
  transitionOperationalCase,
} from '@/core/case-platform/repository';
import { readCaseAuthorityRole } from '@/core/case-platform/integrity';
import { sfiCaseApiFailure } from '@/core/case-platform/http';
import { projectEpisodeReconstruction } from '@/core/case-platform/episodeReconstruction';
import { depositEpisodeSource, readEpisodeSource } from '@/core/case-platform/episodeSourceDeposit';
import {
  parseDocumentaryClosure,
  parseLegacyCaseTransition,
  SFI_EXTERNAL_CASE_RESERVED_TRANSITIONS,
  SFI_EXTERNAL_CASE_TRANSITION_SET,
  SFI_EXTERNAL_CASE_TRANSITIONS,
} from '@/core/case-platform/externalPolicy';
import type {
  SfiCanonicalRef,
  SfiCaseStatus,
  SfiEpistemicClass,
  SfiServiceProfileId,
  SfiTemporalWindowV1,
} from '@/core/contracts/sfi';
import type { SfiCaseObjectKind } from '@/core/case-platform';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Row = Record<string, unknown>;

type SourceInput = Parameters<typeof normalizeAndRegisterOperationalCaseSource>[0]['source'];

const SAFE_OBJECT_KINDS = new Set<SfiCaseObjectKind>([
  'RECORD',
  'OBSERVATION',
  'SYSTEM_MODEL',
  'HYPOTHESIS',
  'ANALYSIS',
  'RECOMMENDATION',
  'REPORT',
  'UNRESOLVED_QUESTION',
  'CONTRADICTION',
]);

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function nullableText(value: unknown): string | null {
  const valueText = text(value);
  return valueText || null;
}

function canonicalRef(value: unknown): SfiCanonicalRef {
  const ref = row(value);
  const id = text(ref.id);
  if (!id) throw new Error('SFI_CASE_REF_REQUIRED');
  return {
    id,
    version: nullableText(ref.version),
    hash: nullableText(ref.hash),
  };
}

function canonicalRefFromAction(body: Row): SfiCanonicalRef {
  const nested = row(body.canonicalRef);
  const flatId = text(body.canonicalRefId);
  const nestedId = text(nested.id);
  const flatVersion = nullableText(body.canonicalRefVersion);
  const nestedVersion = nullableText(nested.version);
  const flatHash = nullableText(body.canonicalRefHash);
  const nestedHash = nullableText(nested.hash);

  if (flatId && nestedId && flatId !== nestedId) throw new Error('SFI_CASE_REF_CONFLICT');
  if (flatVersion && nestedVersion && flatVersion !== nestedVersion) throw new Error('SFI_CASE_REF_VERSION_CONFLICT');
  if (flatHash && nestedHash && flatHash !== nestedHash) throw new Error('SFI_CASE_REF_HASH_CONFLICT');

  const id = flatId || nestedId;
  if (!id) throw new Error('SFI_CASE_REF_REQUIRED');
  return {
    id,
    version: flatVersion ?? nestedVersion,
    hash: flatHash ?? nestedHash,
  };
}

function canonicalRefs(value: unknown): SfiCanonicalRef[] {
  return Array.isArray(value) ? value.map(canonicalRef) : [];
}

function epistemicRoleFor(kind: SfiCaseObjectKind): SfiEpistemicClass {
  if (kind === 'RECORD' || kind === 'OBSERVATION' || kind === 'REPORT') return 'RECORD';
  if (kind === 'UNRESOLVED_QUESTION' || kind === 'CONTRADICTION') return 'EPISTEMIC_ASSESSMENT';
  return 'INFERENCE';
}


function requireCaseId(body: Row) {
  const caseId = text(body.caseId);
  if (!caseId) throw new Error('SFI_CASE_ID_REQUIRED');
  return caseId;
}

export async function POST(request: Request) {
  const selected = await readGatewayOperation(request, 'operateSfiCaseWorkspace');
  if (!selected) return NextResponse.json({ ok: false, error: 'unsupported_case_operation', allowed: gatewaySuboperations('operateSfiCaseWorkspace') }, { status: 400 });
  const { body, operation, scope } = selected;
  const auth = authorizeExternalRequest(request, scope);
  if (!auth.credential) return NextResponse.json(externalAuthError(auth, scope), { status: 401 });

  const credential = auth.credential;
  if (credential.authMethod !== 'oauth' || !credential.subjectId) {
    return NextResponse.json({
      ok: false,
      error: 'user_bound_oauth_required',
      boundary: 'Case Platform operations resolve access from OAuth subject_id. Shared/static credentials cannot impersonate a case owner.',
    }, { status: 403 });
  }

  const userId = credential.subjectId;

  try {
    if (operation === 'list') {
      return NextResponse.json({
        ok: true,
        operation,
        cases: await listOperationalCases(userId),
        boundary: 'Only cases in tenants where the OAuth subject has active membership are returned.',
      });
    }

    if (operation === 'intake_plan') {
      const intakePlan = resolveCasePlatformCreationIntakeFromAction(body);
      return NextResponse.json({
        ok: true,
        operation,
        intakePlan,
        readyForCreate: intakePlan.readyForCreate,
        next: intakePlan.readyForCreate
          ? 'Submit the same resolved fields using operation=create.'
          : 'Ask only intakePlan.questions that remain unresolved, merge the answers into the Action request, then call intake_plan again.',
        epistemicBoundary: 'Pre-case intake resolves missing context only. It creates no case, evidence, memory, proposal, intervention or truth claim.',
      });
    }

    if (operation === 'read') {
      const caseId = requireCaseId(body);
      const result = body.includeRealityChain === true
        ? await readOperationalRealityChain(caseId, userId)
        : await readOperationalCase(caseId, userId);
      return NextResponse.json({ ok: true, operation, ...result }, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    if (operation === 'reconstruct_episode' || operation === 'rebuild_episode') {
      const caseId = requireCaseId(body);
      const prior = operation === 'rebuild_episode' ? text(body.previousInputHash) : undefined;
      if (operation === 'rebuild_episode' && !/^[a-f0-9]{64}$/.test(prior??'')) {
        throw new Error('SFI_EPISODE_PREVIOUS_HASH_REQUIRED_OR_INVALID');
      }
      const horizonAt = nullableText(body.horizonAt);
      const horizonOffset = body.horizonOffset;
      if(horizonOffset!==undefined&&(typeof horizonOffset!=='number'||!Number.isSafeInteger(horizonOffset)||horizonOffset<0))
        throw new Error('SFI_HORIZON_OFFSET_INVALID');
      const envelope = await readOperationalRealityChain(caseId,userId,{horizonAt,horizonOffset:horizonOffset as number|undefined});
      return NextResponse.json({ok:true,operation,...projectEpisodeReconstruction(envelope,prior)},{
        headers:{'Cache-Control':'private, no-store'},
      });
    }

    if (operation === 'read_episode_source') {
      const caseId = requireCaseId(body);
      const source = await readEpisodeSource(caseId,userId,text(body.retainedSourceRefId));
      return NextResponse.json({ok:true,operation,caseId,...source},{headers:{'Cache-Control':'private, no-store'}});
    }

    if (operation === 'deposit_episode_source') {
      const caseId = requireCaseId(body);
      const deposit = await depositEpisodeSource(caseId,userId,body);
      return NextResponse.json({ok:true,operation,caseId,...deposit},{
        status:201,headers:{'Cache-Control':'private, no-store'},
      });
    }

    if (operation === 'reports') {
      const caseId = requireCaseId(body);
      return NextResponse.json({ ok: true, operation, reports: await listOperationalReports(caseId, userId) });
    }

    if (operation === 'generate_report' || operation === 'close_documentary_case') {
      const caseId = requireCaseId(body);
      // The existing institution-bound OAuth and active case owner/admin are
      // both required; this does not grant access to other tenants or cases.
      if (credential.tenantId !== 'sfi') return NextResponse.json({ok:false,error:'documentary_institutional_oauth_required'},{status:403});
      const access=await readCaseAuthorityRole(caseId,userId);
      if (!['OWNER','ADMIN'].includes(access.role)) return NextResponse.json({ok:false,error:'documentary_case_owner_or_admin_required'},{status:403});
      if (operation === 'close_documentary_case') {
        const closure=parseDocumentaryClosure(body);
        if(access.status==='CLOSED'||access.status==='REJECTED')throw new Error('SFI_CASE_DOCUMENTARY_TERMINAL_CONFLICT');
        const result=await transitionOperationalCase({...closure,userId,status:'CLOSED'});
        const readback=await readOperationalRealityChain(caseId,userId);
        const verified=readback.caseRecord.status==='CLOSED'&&readback.realityChain.closure.disposition===closure.closureMode&&readback.realityChain.inputHash===closure.expectedInputHash&&readback.realityChain.reportRef?.id===closure.expectedReportId;
        return NextResponse.json({ok:verified,operation,...result,verifiedDisposition:readback.realityChain.closure.disposition,authorityBoundary:'The existing atomic closure gate decides disposition. No evidence, material RETURN, governance or canon created.'},{status:verified?200:409});
      }
      const expectedInputHash=text(body.expectedInputHash);
      if(!/^[a-f0-9]{64}$/.test(expectedInputHash))throw new Error('SFI_CASE_DOCUMENTARY_INPUT_REQUIRED');
      const limitations=body.limitations===undefined?[]:body.limitations;
      if(!Array.isArray(limitations)||limitations.length>100||limitations.some(v=>typeof v!=='string'||!v.trim()||v.length>2000))throw new Error('SFI_CASE_DOCUMENTARY_LIMITATIONS_INVALID');
      if(body.claims!==undefined)throw new Error('SFI_CASE_DOCUMENTARY_CLAIMS_FORBIDDEN');
      const prior=await readOperationalRealityChain(caseId,userId);
      const chain=prior.realityChain;
      if(chain.inputHash!==expectedInputHash)throw new Error('SFI_CASE_DOCUMENTARY_INPUT_CONFLICT');
      if(chain.reportRef)return NextResponse.json({ok:true,operation,reused:true,reportRef:chain.reportRef,closure:chain.closure,authorityBoundary:'Existing current report; no new claim or promotion.'});
      const report=await generateOperationalReport({caseId,userId,claims:[],limitations,expectedInputHash});
      const readback=await readOperationalRealityChain(caseId,userId);
      const verified=readback.realityChain.inputHash===expectedInputHash&&readback.realityChain.reportRef?.id===report.id;
      return NextResponse.json({ok:verified,operation,reportId:report.id,reportRef:readback.realityChain.reportRef,closure:readback.realityChain.closure,authorityBoundary:'Canonical documentary report and current input readback only. No accepted claims, evidence or RETURN.'},{status:verified?201:409});
    }

    if (operation === 'create') {
      const actionInput = normalizeCasePlatformActionInput(body);
      const intakePlan = resolveCasePlatformCreationIntake(actionInput);
      if (!intakePlan.readyForCreate) {
        return NextResponse.json({
          ok: false,
          error: 'case_intake_incomplete',
          intakePlan,
          instruction: 'Resolve only the missing fields returned by intakePlan before creating the case.',
        }, { status: 409 });
      }
      const serviceProfileId = text(actionInput.serviceProfileId) as SfiServiceProfileId;
      const subject = text(actionInput.subject);
      const scopeText = text(actionInput.scope);
      const temporal = row(actionInput.temporalWindow);
      const cutoff = text(temporal.cutoff);
      const caseRecord = await createOperationalCase({
        userId,
        tenantId: nullableText(actionInput.tenantId),
        clientId: nullableText(actionInput.clientId),
        serviceProfileId,
        subject,
        scope: scopeText,
        systemBoundaryRef: canonicalRef(actionInput.systemBoundaryRef),
        temporalWindow: {
          mode: text(temporal.mode),
          basis: text(temporal.basis),
          start: nullableText(temporal.start),
          end: nullableText(temporal.end),
          cutoff,
          timezone: text(temporal.timezone) || 'UTC',
          reconstructionAsOf: nullableText(temporal.reconstructionAsOf),
          horizon: nullableText(temporal.horizon),
        } as SfiTemporalWindowV1,
      });
      return NextResponse.json({
        ok: true,
        operation,
        case: caseRecord,
        intakePlan,
        epistemicBoundary: 'Case creation does not create evidence, institutional memory, ROOT authority or canonical truth.',
      }, { status: 201 });
    }

    if (operation === 'add_source') {
      const caseId = requireCaseId(body);
      const sourceBody = row(body.source);
      const sourceType = text(sourceBody.sourceType);
      const label = text(sourceBody.label);
      if (!sourceType || !label) throw new Error('SFI_CASE_SOURCE_REQUIRED');
      const source = await normalizeAndRegisterOperationalCaseSource({
        caseId,
        userId,
        source: {
          id: text(sourceBody.sourceId) || randomUUID(),
          sourceType,
          label,
          externalRef: nullableText(sourceBody.externalRef),
          observedAt: nullableText(sourceBody.observedAt),
          contentHash: nullableText(sourceBody.contentHash),
          metadata: row(sourceBody.metadata),
        } as SourceInput,
      });
      return NextResponse.json({
        ok: true,
        operation,
        source,
        epistemicBoundary: 'SOURCE ≠ RECORD ≠ EVIDENCE. Registering a public source does not upgrade its claims to evidence or truth.',
      }, { status: 201 });
    }

    if (operation === 'add_object') {
      const caseId = requireCaseId(body);
      const kind = text(body.kind) as SfiCaseObjectKind;
      if (!SAFE_OBJECT_KINDS.has(kind)) {
        return NextResponse.json({
          ok: false,
          error: 'case_object_kind_not_allowed_for_external_agent',
          allowed: [...SAFE_OBJECT_KINDS],
          forbiddenAuthority: ['EVIDENCE', 'GOVERNANCE_DECISION', 'INTERVENTION', 'RETURN', 'TRUTH_CLAIM'],
        }, { status: 400 });
      }
      const object = await recordOperationalCaseObject({
        caseId,
        userId,
        kind,
        epistemicRole: epistemicRoleFor(kind),
        canonicalRef: canonicalRefFromAction(body),
        sourceRefs: canonicalRefs(body.sourceRefs),
        recordRefs: canonicalRefs(body.recordRefs),
        evidenceRefs: [],
        payload: row(body.payload),
        observedAt: nullableText(body.observedAt),
      });
      return NextResponse.json({
        ok: true,
        operation,
        object,
        transportDiagnostics: {
          canonicalRefTransport: text(body.canonicalRefId) ? 'FLAT' : 'NESTED',
          canonicalRefId: object.canonicalRef.id,
        },
        epistemicBoundary: 'External case objects preserve assigned epistemic role and cannot create accepted evidence, governance authority, intervention authority, observed return or truth claims.',
      }, { status: 201 });
    }

    if (operation === 'transition') {
      const caseId = requireCaseId(body);
      const status = text(body.status) as SfiCaseStatus;
      if (!SFI_EXTERNAL_CASE_TRANSITION_SET.has(status)) {
        return NextResponse.json({
          ok: false,
          error: 'case_transition_not_allowed_for_external_agent',
          allowed: [...SFI_EXTERNAL_CASE_TRANSITIONS],
          excluded: [...SFI_EXTERNAL_CASE_RESERVED_TRANSITIONS],
        }, { status: 400 });
      }
      const envelope = await transitionOperationalCase({ caseId, userId, status, ...parseLegacyCaseTransition({...body,status}) });
      return NextResponse.json({
        ok: true,
        operation,
        ...envelope,
        authorityBoundary: 'This adapter cannot place a case into INTERVENING or AWAITING_RETURN; governed action/return flows remain separate.',
      });
    }

    return NextResponse.json({ ok: false, error: 'unreachable_case_operation' }, { status: 500 });
  } catch (error) {
    return sfiCaseApiFailure(error);
  }
}
