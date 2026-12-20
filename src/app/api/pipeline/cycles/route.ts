import { NextResponse } from 'next/server';
import { requireRootActor, auditRootAction } from '@/root/server';
import { resolveMihmMethod } from '@/methods/mihm/methodSelectionResolver';
import { normalizeMihmSubject, normalizeMihmTemporalScope, normalizeMihmEvidenceModalities } from '@/methods/mihm/methodSelectionContract';
import { getMophSession } from '@/methods/moph/session-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Row = Record<string, unknown>;
const REF_COLUMNS: Record<string,string> = { evidence:'evidence_refs', studio:'studio_object_refs', method_lab:'method_lab_refs', inference:'inference_refs', trajectory:'trajectory_refs', return:'return_refs', twin:'cognitive_twin_refs', governance:'governance_refs', event:'event_refs' };
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value.trim() : ''; }
function list(value: unknown) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : []; }
function cycleCode() { const stamp = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replaceAll('T', '').replaceAll('Z', '').replaceAll('.', '').slice(0,14); return `SFI-CYCLE-${stamp}-${crypto.randomUUID().slice(0,8).toUpperCase()}`; }

async function resolveCycleMethod(body: Row, ownerId: string) {
  const subject = normalizeMihmSubject(body.subject);
  const temporalScope = normalizeMihmTemporalScope(body.temporalScope);
  const evidenceModalities = normalizeMihmEvidenceModalities(body.evidenceModalities);
  const requestedSession = text(body.sessionId);
  const session = requestedSession && requestedSession.length <= 128
    ? await getMophSession(requestedSession, ownerId) : null;
  const sessionId = session?.stored && session.consentState === 'account_persisted' ? session.sessionKey : null;
  const selectionInput = {
    subject, temporalScope, evidenceModalities,
    subjectId: text(body.subjectId) || null,
    sessionId, caseId: text(body.caseId) || null, phenomenonId: text(body.phenomenonId) || null,
    ownerId, worldContextRequested:body.worldContextRequested === true,
    requiresTrajectory:body.requiresTrajectory === true || temporalScope==='LONGITUDINAL',
    requiresRivalHypothesis:body.requiresRivalHypothesis === true,
    requiresInterventionTracking:body.requiresInterventionTracking === true, isSfiInternal:subject==='SFI_SYSTEM',
  };
  const method = resolveMihmMethod(selectionInput);
  return { method, selectionInput, sessionVerification: requestedSession ? sessionId ? 'PERSISTED_OWNED_CONSENTED' : 'NOT_VERIFIED' : 'NOT_REQUESTED' };
}

export async function GET() {
  const gate = await requireRootActor('root.operate.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const result = await gate.ctx.service.from('sfi_operating_cycles').select('*').eq('owner_id', gate.ctx.user.id).order('updated_at',{ascending:false}).limit(50);
  if (result.error) return NextResponse.json({ok:false,error:'operating_cycles_read_failed',details:result.error.message},{status:503});
  return NextResponse.json({ok:true,cycles:result.data??[]},{headers:{'Cache-Control':'no-store'}});
}

export async function POST(request: Request) {
  const gate = await requireRootActor('root.operate.start');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const body = await request.json().catch(()=>({})) as Row;
  const title = text(body.title); const question = text(body.question);
  if (title.length < 3 || question.length < 5) return NextResponse.json({ok:false,error:'title_and_question_required'},{status:400});
  const {method,selectionInput,sessionVerification} = await resolveCycleMethod(body,gate.ctx.user.id);
  const {subject,temporalScope,evidenceModalities} = selectionInput;
  const nextStatus = method.status==='READY' ? 'METHOD_SELECTED' : 'OPEN';
  // A new cycle is a dossier, not a newly observed session, object or PPOI.
  // Persist selection and identity together; no partial create/update response.
  const created = await gate.ctx.service.from('sfi_operating_cycles').insert({
    cycle_code:cycleCode(), owner_id:gate.ctx.user.id, title, question, subject,
    temporal_scope:temporalScope, status:nextStatus, method_resolution:method,
    metadata:{createdFrom:'root_operating_field', evidenceModalities, methodSelectionInput:selectionInput,
      sessionVerification,
      methodSelectionBoundary:'SELECTION_ONLY_NOT_EXECUTION'},
  }).select('*').single();
  if (created.error || !created.data?.id || created.data.method_resolution?.status !== method.status || created.data.status !== nextStatus) {
    return NextResponse.json({ok:false,error:'operating_cycle_persistence_not_confirmed',details:created.error?.message},{status:503});
  }
  const row = created.data;
  const cycleId = String(row.id);
  const audit = await auditRootAction({actorId:gate.ctx.user.id,action:'operating_cycle.start',target:cycleId,payload:{cycleCode:row.cycle_code,subject,temporalScope,methodStatus:method.status,primaryMethod:method.primary?.methodId??null},request});
  if (!audit.ok) return NextResponse.json({ok:false,cyclePersisted:true,cycle:row,method,audit},{status:500});
  return NextResponse.json({ok:true,cycle:row,method,audit},{status:201});
}

export async function PATCH(request: Request) {
  const gate = await requireRootActor('root.operate.update');
  if (!gate.ok) return NextResponse.json(gate.body,{status:gate.status});
  const body = await request.json().catch(()=>({})) as Row; const id = text(body.id);
  if (!id) return NextResponse.json({ok:false,error:'cycle_id_required'},{status:400});
  const current = await gate.ctx.service.from('sfi_operating_cycles').select('*').eq('id',id).eq('owner_id',gate.ctx.user.id).maybeSingle();
  if (current.error || !current.data) return NextResponse.json({ok:false,error:'operating_cycle_not_found',details:current.error?.message},{status:404});
  const patch: Row = {updated_at:new Date().toISOString()};
  let status = text(body.status).toUpperCase();
  let selectedMethod = current.data.method_resolution;
  if (body.resolveMethod === true) {
    if (!['OPEN','EVIDENCE','METHOD_SELECTED','BLOCKED'].includes(String(current.data.status))) {
      return NextResponse.json({ok:false,error:'method_reselection_requires_pre_execution_cycle'},{status:409});
    }
    const metadata = current.data.metadata && typeof current.data.metadata === 'object' ? current.data.metadata as Row : {};
    const previousInput = metadata.methodSelectionInput && typeof metadata.methodSelectionInput === 'object' ? metadata.methodSelectionInput as Row : {};
    const resolved = await resolveCycleMethod({subject:current.data.subject,temporalScope:current.data.temporal_scope,
      evidenceModalities:metadata.evidenceModalities,...previousInput,...body},gate.ctx.user.id);
    selectedMethod = resolved.method;
    patch.subject = resolved.selectionInput.subject;
    patch.temporal_scope = resolved.selectionInput.temporalScope;
    patch.method_resolution = selectedMethod;
    patch.metadata = {...metadata,evidenceModalities:resolved.selectionInput.evidenceModalities,methodSelectionInput:resolved.selectionInput,
      sessionVerification:resolved.sessionVerification,methodSelectionBoundary:'SELECTION_ONLY_NOT_EXECUTION'};
    // Reconcile the existing dossier rather than forcing a second cycle.
    status = selectedMethod.status === 'READY' ? 'METHOD_SELECTED' : list(current.data.evidence_refs).length ? 'EVIDENCE' : 'OPEN';
  }
  if (status==='METHOD_SELECTED' && (selectedMethod?.status !== 'READY' || selectedMethod?.executionBoundary !== 'SELECTION_ONLY_NOT_AUTHORIZATION_OR_RETURN')) {
    return NextResponse.json({ok:false,error:'method_selection_not_verified'},{status:409});
  }
  if (status) patch.status=status;
  const refKind = text(body.refKind).toLowerCase(); const ref = text(body.ref);
  if (refKind && ref && REF_COLUMNS[refKind]) { const column=REF_COLUMNS[refKind]; patch[column]=Array.from(new Set([...list(current.data[column]),ref])); }
  if (text(body.fieldCaseRef)) patch.field_case_ref=text(body.fieldCaseRef); if (status==='CLOSED') patch.closed_at=new Date().toISOString();
  const updated = await gate.ctx.service.from('sfi_operating_cycles').update(patch).eq('id',id).eq('owner_id',gate.ctx.user.id).select('*').single();
  if (updated.error || !updated.data || (patch.method_resolution && updated.data.method_resolution?.status !== selectedMethod?.status) || (status && updated.data.status !== status)) return NextResponse.json({ok:false,error:'operating_cycle_update_not_confirmed',details:updated.error?.message},{status:503});
  const audit=await auditRootAction({actorId:gate.ctx.user.id,action:'operating_cycle.update',target:id,payload:{status:status||null,refKind:refKind||null,ref:ref||null,methodStatus:body.resolveMethod === true ? selectedMethod?.status : null},request});
  return NextResponse.json({ok:audit.ok,cyclePersisted:true,cycle:updated.data,audit},{status:audit.ok?200:500});
}
