import { NextResponse } from 'next/server';
import { AccessDeniedError, requireUserProfile } from '@/root/system/access/server';
import {
  persistMethodLabUiPreregistration,
  readMethodLabUiProjection,
  type MethodLabUiPreregistrationInput,
} from '@/lab/uiProjection';
import { executeMethodLabUiSimulation, type MethodLabUiSimulationProtocol } from '@/lab/uiExecution';
import { METHOD_LAB_EXPERIMENT_TYPES, type MethodLabExperimentType } from '@/lab/experimentContract';
import { readOwnedMethodLabExperimentPreregistration } from '@/lab/experimentPersistence';
import { buildMethodLabPreregistrationExport } from '@/lab/preregistrationExport';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

type Row = Record<string, unknown>;

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}

function optionalText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requiredText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function experimentType(value: unknown): MethodLabExperimentType | null {
  return typeof value === 'string' && METHOD_LAB_EXPERIMENT_TYPES.includes(value as MethodLabExperimentType)
    ? value as MethodLabExperimentType
    : null;
}

function simulationProtocol(value: unknown): MethodLabUiSimulationProtocol | null {
  return value === 'sociotechnical_simulation' || value === 'economic_simulation' ? value : null;
}

function statusForError(error: unknown) {
  if (error instanceof AccessDeniedError) return error.status;
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('OWNER_SCOPE') || message.includes('NOT_FOUND')) return 404;
  if (message.includes('STOPPING_RULE_REACHED')) return 409;
  if (message.includes('REQUIRED') || message.includes('INVALID') || message.includes('FORBIDDEN') || message.includes('MISMATCH') || message.includes('NOT_ALLOWED')) return 400;
  if (message.includes('PERSIST_FAILED') || message.includes('READ_FAILED')) return 503;
  return 500;
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ ok: false, error: message }, { status: statusForError(error) });
}

export async function GET(request:Request) {
  try {
    const context = await requireUserProfile();
    const caseId=new URL(request.url).searchParams.get('caseId');
    if(caseId!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(caseId))return NextResponse.json({ok:false,error:'INVALID_CASE_ID'},{status:400});
    const projection = await readMethodLabUiProjection(context.user.id,caseId??undefined);
    return NextResponse.json({
      ok: projection.warnings.length === 0,
      principal: {
        subjectId: context.user.id,
        ownerScoped: true,
      },
      projection,
    }, { status: projection.warnings.length === 0 ? 200 : 207, headers:{'Cache-Control':'private, no-store'} });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await requireUserProfile();
    const body = await request.json().catch(() => ({})) as Row;
    const operation = requiredText(body.operation);

    if (operation === 'export_preregistration') {
      const persisted = await readOwnedMethodLabExperimentPreregistration({
        ownerId: context.user.id,
        experimentId: requiredText(body.experimentId),
      });
      const exportArtifact = buildMethodLabPreregistrationExport({
        preregistration: persisted.preregistration,
        definitionHash: persisted.definitionHash,
      });
      return NextResponse.json({
        ok: true,
        operation,
        preregistrationRef: persisted.preregistrationRef,
        export: exportArtifact,
        boundaries: {
          ownerScoped: true,
          externalRegistrationClaim: false,
          externalExecution: false,
          canonicalPromotion: false,
          privateTwinPayloadIncluded: false,
          observationInheritance: false,
        },
      }, { status: 200 });
    }

    if (operation === 'execute_simulation') {
      const protocolId = simulationProtocol(body.protocolId);
      if (!protocolId) return NextResponse.json({ ok: false, error: 'METHOD_LAB_UI_SIMULATION_PROTOCOL_INVALID' }, { status: 400 });
      const result = await executeMethodLabUiSimulation({
        ownerId: context.user.id,
        experimentId: requiredText(body.experimentId),
        protocolId,
      });
      return NextResponse.json({
        ...result,
        operation,
        boundaries: {
          ownerScoped: true,
          externalExecution: false,
          canonicalPromotion: false,
          observationInheritance: false,
        },
      }, { status: result.ok ? 201 : 207 });
    }

    if (operation !== 'preregister') {
      return NextResponse.json({
        ok: false,
        error: 'METHOD_LAB_UI_OPERATION_NOT_ALLOWED',
        allowed: ['preregister', 'export_preregistration', 'execute_simulation'],
        boundary: 'Execution remains owned by existing simulation runtime owners; export is a representation of persisted preregistration and is not external registration.',
      }, { status: 400 });
    }

    const type = experimentType(body.experimentType);
    if (!type) return NextResponse.json({ ok: false, error: 'METHOD_LAB_UI_EXPERIMENT_TYPE_INVALID' }, { status: 400 });
    const returnWindow = record(body.returnWindow);
    const maxExecutions = body.maxExecutions === null || body.maxExecutions === undefined || body.maxExecutions === ''
      ? null
      : Number(body.maxExecutions);
    const definition: MethodLabUiPreregistrationInput = {
      experimentId: requiredText(body.experimentId),
      experimentType: type,
      ...(body.realityGroundingPlan!==undefined?{realityGroundingPlan:body.realityGroundingPlan}:{}),
      ...(body.sftContrastPlan!==undefined?{sftContrastPlan:body.sftContrastPlan}:{}),
      caseRef: requiredText(body.caseRef),
      evidenceRefs: strings(body.evidenceRefs),
      twinStateRef: optionalText(body.twinStateRef),
      hypothesis: requiredText(body.hypothesis),
      nullHypothesis: optionalText(body.nullHypothesis),
      t0Cutoff: requiredText(body.t0Cutoff),
      timezone: optionalText(body.timezone),
      methodDescription: requiredText(body.methodDescription),
      controlDescription: requiredText(body.controlDescription),
      variantDescriptions: strings(body.variantDescriptions),
      expectedSignal: requiredText(body.expectedSignal),
      expectedMeasures: strings(body.expectedMeasures),
      falsificationCondition: requiredText(body.falsificationCondition),
      stoppingCondition: requiredText(body.stoppingCondition),
      maxExecutions: maxExecutions === null || (Number.isInteger(maxExecutions) && maxExecutions > 0) ? maxExecutions : Number.NaN,
      returnWindow: {
        opensAt: requiredText(returnWindow.opensAt),
        closesAt: requiredText(returnWindow.closesAt),
        required: returnWindow.required === true,
      },
    };

    if (!Number.isFinite(definition.maxExecutions ?? 1)) {
      return NextResponse.json({ ok: false, error: 'METHOD_LAB_UI_MAX_EXECUTIONS_INVALID' }, { status: 400 });
    }

    const persisted = await persistMethodLabUiPreregistration({
      ownerId: context.user.id,
      definition,
    });
    return NextResponse.json({
      ok: true,
      operation,
      persisted,
      boundaries: {
        frozenT0: true,
        ownerScoped: true,
        externalRegistrationClaim: false,
        canonicalPromotion: false,
        observationInheritance: false,
      },
    }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
