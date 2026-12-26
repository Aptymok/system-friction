import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { readOperationalCase, readOperationalRealityChain, transitionOperationalCase } from '@/core/case-platform/repository';
import { sfiCaseApiFailure } from '@/core/case-platform/http';
import {readCaseEvidenceSearchReceipts,verifyRetainedCaseSourceBytes} from '@/core/case-platform/caseEvidenceSeeking';
import {projectRequirementCoverage,CASE_EVIDENCE_REQUIREMENTS} from '@/core/case-platform/caseEvidenceReview';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const statusSchema = z.enum(['DRAFT','OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','INTERVENING','AWAITING_RETURN','AWAITING_USER_CLOSE','CLOSED','REJECTED']);
const patchSchema = z.object({
  status: statusSchema,
  note: z.string().trim().max(2000).optional(),
  closureMode:z.enum(['ADMINISTRATIVE','INCONCLUSIVE','CERTIFIED']).optional(),
}).strict();

type RouteContext = { params: Promise<{ caseId: string }> };

type Row = Record<string, unknown>;

async function caseState(caseId: string) {
  const db = createServiceSupabaseClient();
  const result = await db.from('sfi_cases')
    .select('id,tenant_id,project_id,status,closed_at')
    .eq('id', caseId)
    .is('deleted_at', null)
    .maybeSingle();
  if (result.error) throw new Error(`SFI_CASE_READ_FAILED:${result.error.message}`);
  if (!result.data) throw new Error('SFI_CASE_NOT_FOUND');
  return result.data as Row;
}

async function assertUserCanWrite(userId: string, tenantId: string) {
  const db = createServiceSupabaseClient();
  const membership = await db.from('sfi_tenant_members')
    .select('role,status')
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .maybeSingle();
  if (membership.error) throw new Error(`SFI_TENANT_ACCESS_READ_FAILED:${membership.error.message}`);
  if (!membership.data || membership.data.status !== 'ACTIVE' || !['OWNER','ADMIN','OPERATOR'].includes(String(membership.data.role))) {
    throw new Error('SFI_TENANT_WRITE_FORBIDDEN');
  }
}

async function projectFor(projectId: unknown) {
  if (!projectId) return null;
  const db = createServiceSupabaseClient();
  const result = await db.from('sfi_projects')
    .select('id,project_key,name,description,attractor_ref,trajectory_ref,status,updated_at')
    .eq('id', String(projectId))
    .maybeSingle();
  if (result.error) throw new Error(`SFI_PROJECT_READ_FAILED:${result.error.message}`);
  return result.data ?? null;
}

async function envelope(caseId: string, userId: string) {
  const [base, state] = await Promise.all([
    readOperationalCase(caseId, userId),
    caseState(caseId),
  ]);
  const project = await projectFor(state.project_id);
  return {
    ...base,
    caseRecord: { ...base.caseRecord, projectId: state.project_id ? String(state.project_id) : null },
    project,
    closure: {
      status: String(state.status),
      closedAt: state.closed_at ? String(state.closed_at) : null,
      requiresUserDecision: false,
      mode: 'AUTONOMOUS_WHEN_CLOSURE_CONTRACT_IS_SATISFIED',
      legacyAwaitingUserClose: String(state.status) === 'AWAITING_USER_CLOSE',
      boundary: 'Closure records operational completion only; it does not promote learning/canon or expand authority.',
    },
  };
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { user } = await requireAuthenticatedUser();
    const { caseId } = await context.params;
    const base = await envelope(caseId, user.id);
    if (new URL(request.url).searchParams.get('includeRealityChain') !== '1') {
      return NextResponse.json({ ok: true, ...base });
    }
    const horizonOffset = Number(new URL(request.url).searchParams.get('horizonOffset') ?? 0);
    const horizonAt=new URL(request.url).searchParams.get('horizonAt');
    const projection = await readOperationalRealityChain(caseId, user.id, {horizonOffset,horizonAt});
    const sourceReview=await readCaseEvidenceSearchReceipts(caseId,projection.caseRecord.tenantId);
    const verifiedCustody=!sourceReview.warning&&projection.objects.some(o=>o.kind==='RECORD'&&o.payload.contract===CASE_EVIDENCE_REQUIREMENTS)?await verifyRetainedCaseSourceBytes({caseId,tenantId:projection.caseRecord.tenantId,objects:projection.objects,receipts:sourceReview.receipts}):[];
    const requirementCoverage=projectRequirementCoverage({verifiedCustody,readiness:projection.readiness,caseRecord:projection.caseRecord,objects:projection.objects,chain:projection.realityChain,searchReceipts:sourceReview.receipts,assessmentActors:projection.evidenceAssessmentActors,verification:projection.reconstructionHorizon.sources.flatMap(s=>s.checks.map(check=>({...check,sourceRef:s.ref}))),asOf:new Date().toISOString()});
    return NextResponse.json({
      ok: true, ...base,
      sourceReview,requirementCoverage,verifiedCustody,
      caseRecord: { ...projection.caseRecord, projectId: base.caseRecord.projectId },
      objects: projection.objects,
      readiness: projection.readiness,
      realityChain: projection.realityChain,
      inactivity: {...projection.inactivity,sourceReviewReceiptCount:sourceReview.receipts.length},
      temporalProvenance: projection.temporalProvenance,
      reconstructionHorizon: projection.reconstructionHorizon,
      authorityEvidence: projection.authorityEvidence,
      trajectoryContrast: projection.trajectoryContrast,
      returnLearning: projection.returnLearning,
      sourceProtocolReadiness: projection.sourceProtocolReadiness,
      realityChainConsistencyBoundary: projection.consistencyBoundary,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return sfiCaseApiFailure(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { user } = await requireAuthenticatedUser();
    const { caseId } = await context.params;
    const body = patchSchema.parse(await request.json());
    const state = await caseState(caseId);
    const tenantId = String(state.tenant_id);
    await assertUserCanWrite(user.id, tenantId);

    if (body.status === 'AWAITING_USER_CLOSE') {
      return NextResponse.json({
        ok: false,
        error: 'legacy_state_not_enterable',
        message: 'AWAITING_USER_CLOSE remains readable for historical reconstruction but is no longer a routine lifecycle gate.',
      }, { status: 409 });
    }

    const result = await transitionOperationalCase({ caseId, userId: user.id, status: body.status, note: body.note,closureMode:body.closureMode });
    return NextResponse.json({
      ok: true,
      note: body.note ?? null,
      closureWarning: 'closureWarning' in result ? result.closureWarning : null,
      ...(await envelope(caseId, user.id)),
    });
  } catch (error) {
    return sfiCaseApiFailure(error);
  }
}
