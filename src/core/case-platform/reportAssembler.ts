import {
  SFI_REPORT_CONTRACT,
  type SfiReportClaimV1,
  type SfiRenderedReportClaimV1,
  type SfiReportClaimLineageV1,
  type SfiReportDeliveryFormat,
  type SfiReportV1,
  type SfiCaseV1,
} from '../contracts/sfi';
import { createHash } from 'node:crypto';
import type { SfiCanonicalRef, SfiReportReconstructionV1 } from '../contracts/sfi';
import { validateSfiCaseV1 } from './caseEngine';
import type { RemovalProjection } from './evidenceRemoval';
import { normalizeTemporalFact, compareTemporalFact, type projectCaseReconstructionHorizon } from './temporalProvenance';

export type AssembleSfiReportV1Input = {
  id: string;
  version?: string;
  caseRecord: SfiCaseV1;
  generatedAt: string;
  claims?: SfiReportClaimV1[];
  deliveryFormats?: SfiReportDeliveryFormat[];
  limitations?: string[];
  reconstruction?: SfiReportReconstructionV1;
};

function normalizeLineage(claim: SfiReportClaimV1): SfiReportClaimLineageV1 {
  if (claim.lineage) return claim.lineage;
  return {
    executionRef: null,
    outputRelation: 'NOT_EXECUTED',
    support: claim.determinability === 'UNDETERMINED' ? 'INSUFFICIENT' : 'UNSUPPORTED',
    contradictionRefs: [],
    refutationConditions: [],
  };
}

function renderClaim(claim: SfiReportClaimV1): SfiRenderedReportClaimV1 {
  const lineage = normalizeLineage(claim);
  return {
    ...claim,
    lineage: {
      ...lineage,
      evidenceRefs: claim.evidenceRefs,
      confidence: claim.confidence,
    },
  };
}

export function assembleSfiReportV1(input: AssembleSfiReportV1Input): SfiReportV1 {
  const caseViolations = validateSfiCaseV1(input.caseRecord);
  if (caseViolations.length) {
    throw new Error(`SFI_REPORT_INVALID_CASE:${caseViolations.join(',')}`);
  }

  const deliveryFormats = input.deliveryFormats ?? ['JSON'];
  if (deliveryFormats.length === 0) throw new Error('SFI_REPORT_DELIVERY_REQUIRED');

  const sourceClaims = input.claims ?? [];
  const claims = sourceClaims.map(renderClaim);
  const missingExecutionLineage = sourceClaims.some((claim) => !claim.lineage);
  const limitations = [
    ...(input.limitations ?? []),
    ...(missingExecutionLineage
      ? ['Claims without observed execution lineage are rendered UNSUPPORTED or INSUFFICIENT; evidence references alone do not establish execution provenance.']
      : []),
  ];

  return {
    contract: SFI_REPORT_CONTRACT,
    id: input.id,
    version: input.version ?? '1.0',
    caseId: input.caseRecord.id,
    generatedAt: input.generatedAt,
    systemBoundaryRef: input.caseRecord.systemBoundaryRef,
    observationRefs: input.caseRecord.observationRefs,
    systemModelRefs: input.caseRecord.systemModelRefs,
    frictionRefs: input.caseRecord.frictionRefs,
    trajectoryRefs: input.caseRecord.trajectoryRefs,
    hypothesisRefs: input.caseRecord.hypothesisRefs,
    contradictionRefs: input.caseRecord.uncertainty.contradictionRefs,
    recommendationRefs: input.caseRecord.recommendationRefs,
    interventionRefs: input.caseRecord.interventionRefs,
    returnRefs: input.caseRecord.returnRefs,
    claims,
    limitations,
    deliveryFormats,
    ...(input.reconstruction ? { reconstruction: input.reconstruction } : {}),
    executionAuthority: false,
    governanceDecisionRefs: input.caseRecord.governance.governanceDecisionRefs,
  };
}

// A Case-scoped projection of the existing owners. It neither imports the global
// institutional graph into a tenant nor treats declared payload flags as authority.
export type SfiChainObject = {
  id: string; caseId: string; tenantId: string; kind: string; epistemicRole: string;
  canonicalRef: SfiCanonicalRef; sourceRefs: SfiCanonicalRef[]; recordRefs: SfiCanonicalRef[];
  evidenceRefs: SfiCanonicalRef[]; payload: Record<string, unknown>;
  observedAt: string | null; createdAt: string;
};
export type SfiChainAction = {
  id: string; caseId: string; status: string; action: Record<string, unknown>;
  interventionRef: SfiCanonicalRef | null; returnRef: SfiCanonicalRef | null;
  createdAt?: string;
};
export type SfiChainDecision = {
  id: string; caseId: string; proposalId: string; decision: string;
  authorityRole: string; decidedBy: string; createdAt: string; rationale?:string|null; signedReceipt?: {receiptHash:string;requesterId:string;approverId:string;recordedAt:string;contextRefs:unknown[];signedBytes:string;signature:string;publicKey:Record<string,unknown>;keyId:string}|null;
};
export type SfiCaseClosureMode = 'ADMINISTRATIVE' | 'INCONCLUSIVE' | 'CERTIFIED';
export type SfiChainInput = {
  caseRecord: SfiCaseV1; objects: SfiChainObject[]; reports?: SfiReportV1[];
  actions?: SfiChainAction[]; decisions?: SfiChainDecision[];
  t0?: string | null; t1?: string | null; readComplete?: boolean; atomicClosureReady?:boolean;knownReportCount?:number;
  evidenceRemovals?: RemovalProjection[];
  sourceVerifications?: import('./sourceVerification').SourceVerification[];
  receiptAnchors?:import('./receiptAnchor').ReceiptAnchor[];
  removalReceiptIncomplete?: boolean;
  closureRequest?: { mode: SfiCaseClosureMode; reason: string } | null;
};
const chainText = (v: unknown) => typeof v === 'string' ? v.trim() : '';
const chainRow = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const chainDate = normalizeTemporalFact;
const chainBefore=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&compareTemporalFact(a,b)==='BEFORE_OR_ON_CUTOFF';
const chainAfter=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&compareTemporalFact(a,b)==='AFTER_CUTOFF';
const chainSort=(a:string,b:string)=>chainAfter(a,b)?1:chainAfter(b,a)?-1:a.localeCompare(b);

const chainKey = (r: SfiCanonicalRef) => JSON.stringify([r.id, r.version ?? null, r.hash ?? null]);
function chainStable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(chainStable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,chainStable(v)]));
  return value;
}
export function sfiRealityChainHash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(chainStable(value))).digest('hex');
}

export function explainSfiRealityChainGap(gap: string) {
  const key=gap.split(':')[0];
  const meanings: Record<string,string> = {
    ATOMIC_CLOSURE_UNAVAILABLE:'La protección de cierre simultáneo todavía no está instalada en esta base de datos.',
    READ_INCOMPLETE:'La lectura no cubre todo el expediente; no se puede certificar una muestra como si fuera el total.',
    FOREIGN_OBJECT_EXCLUDED:'Se excluyó un objeto ajeno al caso o a su organización.',
    OBJECT_TIME_INVALID:'Un registro carece de una fecha válida de incorporación u observación.',
    OBSERVATION_AFTER_T1:'Una observación está fechada después del corte final seleccionado.',
    UNRESOLVED_REFERENCE:'Un vínculo no encuentra su fuente o registro con la identidad, versión y huella indicadas.',
    PROVENANCE_CYCLE:'La procedencia contiene un círculo: unos registros se justifican entre sí sin resolver el origen.',
    EVIDENCE_SOURCE_MISSING:'Una prueba no puede rastrearse hasta su fuente original.',
    EVIDENCE_REMOVED_FROM_CASE:'Se retiró una copia de evidencia del caso con recibo; se requiere revisar el soporte de las decisiones y la recuperación independiente.',
    EVIDENCE_REMOVAL_RECEIPT_UNVERIFIED:'Existe un registro de disposición que no pudo verificarse; no se certifica el expediente.',
    EVIDENCE_MISSING:'No hay pruebas admitidas registradas para este caso.',
    EVIDENCE_ASSESSMENT_MISSING:'Falta la evaluación vinculada de una o más pruebas.',
    T0_T1_BASELINE_MISSING:'Falta una base inicial fechada que permita comparar T0 con T1.',
    DECISION_SIGNATURE_UNVERIFIED:'La decisión histórica no tiene un recibo firmado verificable con contexto; no puede certificar la ejecución.',
    EXECUTION_AUTHORITY_UNVERIFIED:'Una ejecución no tiene autorización y responsable comprobables en el registro de decisiones.',
    EXECUTION_MISSING:'No se encontró una ejecución vinculada al caso.',
    RETURN_UNVERIFIED:'Un resultado carece de evidencia, fecha o vínculo válido con su ejecución autorizada.',
    SOURCE_BYTES_MISMATCH:'La huella de bytes observada no coincide con la fuente registrada; el expediente no se certifica mientras conste esta discrepancia.',
    RETURN_MINIMUM_NOT_ESTABLISHED:'No se pudo comprobar el criterio mínimo de RETURN firmado mediante una medición y evidencia vinculada.',
    RETURN_MINIMUM_UNMET:'El resultado observado no cumple el criterio mínimo de RETURN firmado.',
    RETURN_CONTRAST_MISSING:'Falta una expectativa medible registrada antes de actuar, o el resultado no puede compararse con ella.',
    ACTION_PENDING:'Una propuesta del expediente sigue pendiente de decisión.',
    ACTION_APPROVED_WITHOUT_EXECUTION:'Una acción aprobada no tiene ejecución observada verificable.',
    ACTION_EXECUTED_WITHOUT_RETURN:'Una acción ejecutada carece de RETURN mínimo y verificable.',
    ACTION_REJECTION_UNVERIFIED:'La propuesta rechazada no tiene decisión firmada y motivada verificable.',
    ACTION_CANCELLATION_UNVERIFIED:'Existe una cancelación sin disposición firmada verificable; no se presupone su resolución.',
    ACTION_RETURN_LINK_UNVERIFIED:'Una acción marcada con RETURN no tiene la cadena completa, vinculada y verificable.',
    RETURN_MISSING:'No se encontró un resultado observado vinculado al caso.',
    UNRESOLVED_QUESTIONS:'Quedan preguntas documentadas sin resolver.',
    UNRESOLVED_CONTRADICTIONS:'Quedan contradicciones documentadas sin resolver.',
    REPORT_MISSING:'No existe un informe guardado y vinculado con su contenido íntegro.',
    REPORT_STALE_OR_UNBOUND:'El informe no corresponde al contenido actual o no conserva una reconstrucción verificable.',
    SUPPORTED_REPORT_CLAIMS_MISSING:'El informe todavía no tiene conclusiones respaldadas por pruebas y ejecución comprobables.',
    REPORT_CLAIMS_NOT_FULLY_SUPPORTED:'Una o más conclusiones del informe carecen del respaldo completo requerido.',
  };
  return meanings[key] ?? 'Hay una comprobación documental pendiente; consultar el detalle de auditoría.';
}

export function isSfiEvidenceAssessmentAccepted(payload:Record<string,unknown>, refs:SfiCanonicalRef[], expected:SfiCanonicalRef[], cutoff:string) {
  return payload.classification==='EVIDENCE' && payload.determinability==='DETERMINED'
    && Boolean(chainText(payload.assessedBy) && chainText(payload.rationale) && chainDate(payload.assessedAt) && chainBefore(payload.assessedAt,cutoff))
    && !['REJECTED','PENDING','INVALIDATED'].includes(chainText(payload.decision))
    && (!Array.isArray(payload.invalidationRefs) || payload.invalidationRefs.length===0)
    && (!Array.isArray(payload.contradictionRefs) || payload.contradictionRefs.length===0)
    && expected.length>0 && expected.every(e=>refs.some(r=>r.id===e.id && (!e.version || r.version===e.version) && (!e.hash || r.hash===e.hash)));
}

export function buildSfiRealityChain(input: SfiChainInput) {
  const c = input.caseRecord;
  const t0 = chainDate(input.t0 ?? c.temporalWindow.start);
  // Event window and reconstruction time are different clocks. Recovering a
  // historical document today does not mean it was registered at the event cutoff.
  const lastRegistration = input.objects.filter(o=>o.caseId===c.id && o.tenantId===c.tenantId && o.kind!=='REPORT').map(o=>chainDate(o.createdAt)).filter((v):v is string=>Boolean(v)).sort(chainSort).at(-1);
  const lastRemoval = input.evidenceRemovals?.map(x=>chainDate(x.removedAt)).filter((v):v is string=>Boolean(v)).sort(chainSort).at(-1);
  const lastDecision=input.decisions?.map(d=>chainDate(d.createdAt)).filter((v):v is string=>Boolean(v)).sort(chainSort).at(-1);
  const lastVerification=input.sourceVerifications?.map(v=>chainDate(v.checkedAt)).filter((v):v is string=>Boolean(v)).sort(chainSort).at(-1);
  const latest = [lastRegistration,lastRemoval,lastDecision,lastVerification].filter((v):v is string=>Boolean(v)).sort(chainSort).at(-1);
  const t1 = chainDate(input.t1 ?? latest ?? c.createdAt ?? c.temporalWindow.cutoff);
  if ((input.t0 && !t0) || (input.t1 && !t1) || !t1 || (t0 && chainAfter(t0,t1))) throw new Error('SFI_CASE_TEMPORAL_WINDOW_INVALID');
  const gaps = new Set<string>();
  if (input.readComplete !== true) gaps.add('READ_INCOMPLETE');
  const evidenceRemovals = input.evidenceRemovals ?? [];
  if (input.removalReceiptIncomplete) gaps.add('EVIDENCE_REMOVAL_RECEIPT_UNVERIFIED');
  if (evidenceRemovals.length) gaps.add('EVIDENCE_REMOVED_FROM_CASE');
  for (const verification of input.sourceVerifications??[]) if(verification.result==='MISMATCH')gaps.add('SOURCE_BYTES_MISMATCH:'+verification.sourceRef.id);
  if(input.atomicClosureReady===false)gaps.add('ATOMIC_CLOSURE_UNAVAILABLE');
  const owned = input.objects.filter(o=>o.caseId===c.id && o.tenantId===c.tenantId);
  if (owned.length !== input.objects.length) gaps.add('FOREIGN_OBJECT_EXCLUDED');
  const objects = owned.filter(o=>o.kind!=='REPORT' && chainDate(o.createdAt) !== null && chainBefore(o.createdAt,t1))
    .sort((a,b)=>chainKey(a.canonicalRef).localeCompare(chainKey(b.canonicalRef)));
  if (owned.some(o=>!chainDate(o.createdAt) || (o.observedAt!==null && !chainDate(o.observedAt)))) gaps.add('OBJECT_TIME_INVALID');
  const actions = (input.actions ?? []).filter(a=>a.caseId===c.id);
  const decisions = (input.decisions ?? []).filter(d=>d.caseId===c.id && chainDate(d.createdAt)!==null && chainBefore(d.createdAt,t1));
  const inputHash = sfiRealityChainHash({
    caseId:c.id,tenantId:c.tenantId,scope:c.scope,subject:c.subject,systemBoundaryRef:c.systemBoundaryRef,
    serviceProfileId:c.serviceProfileId,temporalWindow:c.temporalWindow,uncertainty:c.uncertainty,
    // REPORT refs and lifecycle updates are deliberately excluded: issuing a report
    // and closing do not change its underlying evidence. New objects do.
    ...(evidenceRemovals.length ? { evidenceRemovals } : {}),
    ...(input.sourceVerifications?.length ? {sourceVerifications:input.sourceVerifications} : {}),
    ...(input.receiptAnchors?.length?{receiptAnchors:input.receiptAnchors}:{}),
    ...(input.removalReceiptIncomplete ? { removalReceiptIncomplete:true } : {}),
    objects,actions:[...actions].sort((a,b)=>a.id.localeCompare(b.id)),decisions:[...decisions].sort((a,b)=>a.id.localeCompare(b.id)),t0,t1,
  });
  const byId = new Map<string,SfiChainObject[]>();
  for (const o of objects) byId.set(o.canonicalRef.id,[...(byId.get(o.canonicalRef.id) ?? []),o]);
  const resolve = (r: SfiCanonicalRef, kind?: string) => {
    const matches=(byId.get(r.id) ?? []).filter(o=>(!r.version || o.canonicalRef.version===r.version) && (!r.hash || o.canonicalRef.hash===r.hash) && (!kind || o.kind===kind));
    return matches.length===1 ? matches[0] : null;
  };
  const edges: { from: SfiCanonicalRef; to: SfiCanonicalRef; relation: string; resolved: boolean; targetRef: SfiCanonicalRef | null }[]=[];
  for (const o of objects) {
    for (const [relation,refs,kind] of [['SOURCE',o.sourceRefs,'SOURCE'],['RECORD',o.recordRefs,null],['EVIDENCE',o.evidenceRefs,'EVIDENCE']] as const) {
      for (const r of refs) {
        const target=resolve(r,kind ?? undefined);
        const valid=Boolean(target && (relation!=='RECORD' || target.epistemicRole==='RECORD') && (relation!=='EVIDENCE' || target.epistemicRole==='EVIDENCE'));
        edges.push({from:o.canonicalRef,to:r,relation,resolved:valid,targetRef:valid && target ? target.canonicalRef : null});
        if (!valid) gaps.add(`UNRESOLVED_REFERENCE:${o.canonicalRef.id}:${r.id}`);
      }
    }
  }
  // Iterative DFS avoids stack exhaustion on long but legitimate provenance chains.
  const adjacency=new Map<string,string[]>();
  for (const edge of edges.filter(e=>e.resolved)) {
    const from=chainKey(edge.from), target=resolve(edge.to);
    if (target) adjacency.set(from,[...(adjacency.get(from) ?? []),chainKey(target.canonicalRef)]);
  }
  const color=new Map<string,number>();
  for (const root of objects) {
    const rootKey=chainKey(root.canonicalRef);if(color.has(rootKey))continue;
    const stack: {key:string;exit:boolean}[]=[{key:rootKey,exit:false}];
    while(stack.length){const frame=stack.pop()!;
      if(frame.exit){color.set(frame.key,2);continue;}
      if(color.get(frame.key)===1){gaps.add('PROVENANCE_CYCLE');continue;}
      if(color.get(frame.key)===2)continue;
      color.set(frame.key,1);stack.push({key:frame.key,exit:true});
      for(const key of adjacency.get(frame.key) ?? [])stack.push({key,exit:false});
    }
  }
  const sourcesFor = (start:SfiChainObject) => {
    const sources=new Set<string>(), seen=new Set<string>(), pending=[start];
    while(pending.length){const o=pending.pop()!, key=chainKey(o.canonicalRef);if(seen.has(key))continue;seen.add(key);
      if(o.kind==='SOURCE')sources.add(key);
      for(const r of [...o.sourceRefs,...o.recordRefs,...o.evidenceRefs]){const target=resolve(r);if(target)pending.push(target);}
    }return [...sources];
  };
  if(objects.some(o=>chainDate(o.observedAt) && !chainBefore(o.observedAt,t1)))gaps.add('OBSERVATION_AFTER_T1');
  const evidence=objects.filter(o=>o.kind==='EVIDENCE' && o.epistemicRole==='EVIDENCE');
  for (const o of evidence) if(!sourcesFor(o).length)gaps.add(`EVIDENCE_SOURCE_MISSING:${o.canonicalRef.id}`);
  if(!evidence.length)gaps.add('EVIDENCE_MISSING');
  const adjudications=evidence.map(e=>{
    const assessments=objects.filter(o=>o.kind==='EPISTEMIC_ASSESSMENT' && o.epistemicRole==='EPISTEMIC_ASSESSMENT' && o.evidenceRefs.some(r=>resolve(r)===e));
    const accepted=assessments.filter(o=>isSfiEvidenceAssessmentAccepted(o.payload,o.evidenceRefs,[e.canonicalRef],t1));
    const rejected=assessments.some(o=>['REJECTED','INVALIDATED'].includes(chainText(o.payload.decision)) || (Array.isArray(o.payload.invalidationRefs)&&o.payload.invalidationRefs.length>0));
    const state=rejected ? 'REJECTED' : accepted.length ? 'ACCEPTED' : 'PENDING';
    if(state!=='ACCEPTED')gaps.add('EVIDENCE_ASSESSMENT_MISSING');
    return {evidenceRef:e.canonicalRef,sourceRoots:sourcesFor(e),assessmentRefs:assessments.map(o=>o.canonicalRef),state,
      assessments:assessments.map(o=>({ref:o.canonicalRef,assessedBy:chainText(o.payload.assessedBy)||null,assessedAt:chainDate(o.payload.assessedAt),rationale:chainText(o.payload.rationale)||null,determinability:chainText(o.payload.determinability)||'UNDETERMINED',decision:chainText(o.payload.decision)||null}))};
  });
  const snapshot=(cutoff:string|null)=>({cutoff,objectRefs:cutoff ? objects.filter(o=>chainBefore(o.createdAt,cutoff) && (!o.observedAt || chainBefore(o.observedAt,cutoff))).map(o=>o.canonicalRef) : []});
  const before=snapshot(t0), after=snapshot(t1);
  const initial=new Set(before.objectRefs.map(chainKey));
  const added=after.objectRefs.filter(r=>!initial.has(chainKey(r))), persisted=after.objectRefs.filter(r=>initial.has(chainKey(r)));
  const comparable=Boolean(t0 && chainAfter(t1,t0) && before.objectRefs.length && after.objectRefs.length);
  if(!comparable)gaps.add('T0_T1_BASELINE_MISSING');
  const timeline=objects.map(o=>({ref:o.canonicalRef,kind:o.kind,epistemicRole:o.epistemicRole,
    eventAt:chainDate(o.payload.eventAt ?? o.payload.occurredAt ?? o.payload.effectiveAt ?? o.payload.committerDate ?? o.payload.authorDate),
    eventTimeBasis:(o.payload.committerDate || o.payload.authorDate) ? 'DECLARED_SOURCE_METADATA' : 'RECORDED_EVENT_TIME',
    observedAt:chainDate(o.observedAt),recordedAt:chainDate(o.createdAt),
    description:chainText(o.payload.statement ?? o.payload.description ?? o.payload.outcome ?? o.payload.subjectLine ?? o.payload.label ?? o.payload.title) || 'Registro sin descripción humana.',
    sourceRefs:o.sourceRefs,recordRefs:o.recordRefs,evidenceRefs:o.evidenceRefs,
  })).sort((a,b)=>chainSort(a.eventAt ?? a.observedAt ?? a.recordedAt ?? '',b.eventAt ?? b.observedAt ?? b.recordedAt ?? '') || chainKey(a.ref).localeCompare(chainKey(b.ref)));
  const executions=objects.filter(o=>o.kind==='INTERVENTION').map(o=>{
    const action=actions.find(a=>a.id===o.payload.proposalId && a.interventionRef && resolve(a.interventionRef,'INTERVENTION')===o);
    const decision=action ? decisions.find(d=>d.proposalId===action.id && d.decision==='APPROVE' && ['OWNER','ADMIN'].includes(d.authorityRole) && d.decidedBy && chainBefore(d.createdAt,o.observedAt)) : null;
    if(decision&&!decision.signedReceipt)gaps.add('DECISION_SIGNATURE_UNVERIFIED:'+decision.id);
    const approvedDetails=chainRow(action?.action.details);
    const valid=Boolean(action && ['EXECUTED','RETURN_RECORDED'].includes(action.status) && decision?.signedReceipt && o.epistemicRole==='RECORD' && chainDate(o.observedAt) && chainBefore(approvedDetails.validFrom,o.observedAt) && chainBefore(o.observedAt,approvedDetails.validUntil));
    if(!valid)gaps.add(`EXECUTION_AUTHORITY_UNVERIFIED:${o.canonicalRef.id}`);
    return {ref:o.canonicalRef,proposalId:action?.id ?? null,decisionId:decision?.id ?? null,decidedBy:decision?.decidedBy ?? null,authorityRole:decision?.authorityRole ?? null,observedAt:o.observedAt,verified:valid};
  });
  if(!executions.length)gaps.add('EXECUTION_MISSING');
  const returns=objects.filter(o=>o.kind==='RETURN').map(o=>{
    const action=actions.find(a=>a.returnRef && resolve(a.returnRef,'RETURN')===o && a.id===o.payload.proposalId);
    const execution=action?.interventionRef ? executions.find(e=>chainKey(e.ref)===chainKey(resolve(action.interventionRef!,'INTERVENTION')?.canonicalRef ?? {id:''})) : null;
    const linked=Boolean(execution?.verified && o.recordRefs.some(r=>resolve(r,'INTERVENTION')?.canonicalRef.id===execution.ref.id));
    const valid=Boolean(linked && o.epistemicRole==='RECORD' && chainDate(o.observedAt) && chainBefore(execution?.observedAt,o.observedAt) && o.evidenceRefs.some(r=>resolve(r,'EVIDENCE')?.epistemicRole==='EVIDENCE') && chainText(o.payload.outcome));
    const expected=chainRow(chainRow(action?.action.details).expectedReturn);
    const metric=chainText(expected.metric), predicted=expected.expected, tolerance=expected.tolerance ?? 0;
    const observed=chainRow(o.payload.measurements)[metric];
    const numeric=typeof predicted==='number' && Number.isFinite(predicted) && typeof tolerance==='number' && Number.isFinite(tolerance) && tolerance>=0;
    // Expectations must have been registered before intervention, not invented
    // after observing the outcome. Legacy actions lacking time remain unverified.
    const preregistered=Boolean(action && chainDate(action.createdAt) && chainBefore(action.createdAt,execution?.observedAt));
    const contrast=!Object.keys(expected).length ? 'PREDICTION_MISSING' : !valid || !numeric || !preregistered || typeof observed!=='number' || !Number.isFinite(observed) ? 'NOT_COMPARABLE' : Math.abs(observed-predicted)<=tolerance ? 'SUPPORTED' : 'CONTRADICTED';
    const min=chainRow(chainRow(action?.action.details).minimumReturn);
    const minObserved=chainRow(o.payload.measurements)[chainText(min.metric)];
    const minimumPrereq=valid&&preregistered&&typeof minObserved==='number'&&Number.isFinite(minObserved)&&Boolean(chainText(min.metric));
    const threshold=typeof min.threshold==='number'&&Number.isFinite(min.threshold)?min.threshold:null;
    const minimumSatisfaction=!minimumPrereq?'NOT_ESTABLISHED':min.operator==='PRESENT'?'MET':threshold===null?'NOT_ESTABLISHED':min.operator==='AT_LEAST'?(minObserved>=threshold?'MET':'UNMET'):min.operator==='AT_MOST'?(minObserved<=threshold?'MET':'UNMET'):'NOT_ESTABLISHED';
    if(minimumSatisfaction!=='MET')gaps.add('RETURN_MINIMUM_'+minimumSatisfaction+':'+o.canonicalRef.id);
    if(!valid)gaps.add(`RETURN_UNVERIFIED:${o.canonicalRef.id}`);
    if(contrast==='PREDICTION_MISSING' || contrast==='NOT_COMPARABLE')gaps.add(`RETURN_CONTRAST_MISSING:${o.canonicalRef.id}`);
    return {ref:o.canonicalRef,executionRef:execution?.ref ?? null,evidenceRefs:o.evidenceRefs,outcome:chainText(o.payload.outcome),expected,observed:observed ?? null,contrast,minimumSatisfaction,minimumReturn:min,verified:valid,causalEffectEstablished:false as const};
  });
  if(!returns.length)gaps.add('RETURN_MISSING');
  // A certified case accounts for every action, not merely one completed path.
  for(const action of actions){
    const execution=executions.find(x=>x.proposalId===action.id&&x.verified);
    const outcome=action.returnRef?returns.find(r=>chainKey(r.ref)===chainKey(action.returnRef!)&&r.verified&&r.minimumSatisfaction==='MET'&&['SUPPORTED','CONTRADICTED'].includes(r.contrast)&&execution&&r.executionRef&&chainKey(r.executionRef)===chainKey(execution.ref)):null;
    switch(action.status){
      case 'PENDING':gaps.add('ACTION_PENDING:'+action.id);break;
      case 'APPROVED':gaps.add('ACTION_APPROVED_WITHOUT_EXECUTION:'+action.id);break;
      case 'EXECUTED':gaps.add('ACTION_EXECUTED_WITHOUT_RETURN:'+action.id);break;
      case 'RETURN_RECORDED':if(!execution||!outcome)gaps.add('ACTION_RETURN_LINK_UNVERIFIED:'+action.id);break;
      case 'REJECTED':if(!decisions.some(d=>d.proposalId===action.id&&d.decision==='REJECT'&&d.signedReceipt&&chainText(d.rationale)))gaps.add('ACTION_REJECTION_UNVERIFIED:'+action.id);break;
      case 'CANCELLED':gaps.add('ACTION_CANCELLATION_UNVERIFIED:'+action.id);break;
      default:gaps.add('ACTION_RETURN_LINK_UNVERIFIED:'+action.id);
    }
  }
  if(objects.some(o=>o.kind==='UNRESOLVED_QUESTION'))gaps.add('UNRESOLVED_QUESTIONS');
  if(objects.some(o=>o.kind==='CONTRADICTION'))gaps.add('UNRESOLVED_CONTRADICTIONS');
  // A REPORT case-object is a pointer, not a report. Only the existing report table
  // plus exact payload hash and current input binding can establish delivery.
  const linkedReports=(input.reports ?? []).filter(r=>r.caseId===c.id && r.contract==='SFI-REPORT-1.0' && chainDate(r.generatedAt) && owned.some(o=>o.kind==='REPORT' && o.canonicalRef.id===r.id && o.canonicalRef.version===r.version && o.canonicalRef.hash===sfiRealityChainHash(r)));
  const currentReport=linkedReports.filter(r=>r.reconstruction?.contract==='SFI-CASE-RECONSTRUCTION-1.0' && r.reconstruction.inputHash===inputHash).sort((a,b)=>chainSort(b.generatedAt,a.generatedAt))[0] ?? null;
  if(!linkedReports.length && !input.knownReportCount)gaps.add('REPORT_MISSING');else if(!currentReport)gaps.add('REPORT_STALE_OR_UNBOUND');
  const claims=currentReport?.claims ?? [];
  const supportedClaims=claims.filter(claim=>claim.lineage?.support==='SUPPORTED' && claim.lineage.executionRef && claim.lineage.outputRelation!=='NOT_EXECUTED' && claim.evidenceRefs.length && claim.sourceRefs.length && resolve(claim.assessmentRef,'EPISTEMIC_ASSESSMENT') && isSfiEvidenceAssessmentAccepted(resolve(claim.assessmentRef,'EPISTEMIC_ASSESSMENT')!.payload,resolve(claim.assessmentRef,'EPISTEMIC_ASSESSMENT')!.evidenceRefs,claim.evidenceRefs,t1) && claim.evidenceRefs.every(r=>{
    const e=resolve(r,'EVIDENCE');return e?.epistemicRole==='EVIDENCE' && claim.sourceRefs.every(s=>{const src=resolve(s,'SOURCE');return src && sourcesFor(e).includes(chainKey(src.canonicalRef));});
  }));
  if(!supportedClaims.length)gaps.add('SUPPORTED_REPORT_CLAIMS_MISSING');
  if(supportedClaims.length!==claims.length)gaps.add('REPORT_CLAIMS_NOT_FULLY_SUPPORTED');
  const certified=gaps.size===0;
  const documented=Boolean(currentReport?.reconstruction?.narrative.length && currentReport.reconstruction.gaps.length && currentReport.reconstruction.nextObservation.trim());
  const disposition:SfiCaseClosureMode|'OPEN'=c.status==='CLOSED' ? input.closureRequest?.mode==='CERTIFIED' && certified ? 'CERTIFIED' : input.closureRequest?.mode==='INCONCLUSIVE' && documented ? 'INCONCLUSIVE' : 'ADMINISTRATIVE' : 'OPEN';
  const narrative=[
    c.status==='CLOSED' && disposition==='ADMINISTRATIVE' ? 'El expediente está cerrado administrativamente. Ese estado no certifica sus conclusiones.' : disposition==='INCONCLUSIVE' ? 'La investigación concluyó de forma inconclusa y dejó documentados sus límites.' : certified ? 'La cadena documental cumple las comprobaciones de integridad para este alcance.' : 'La cadena sigue sin certificación: faltan comprobaciones documentales.',
    `Se reconstruyeron ${objects.length} registros del expediente. T0: ${t0 ?? 'sin fecha inicial'}; T1: ${t1}.`,
    comparable ? `Entre ambos cortes se incorporaron ${added.length} registros y persistieron ${persisted.length}. Esto describe conocimiento registrado, no demuestra por sí solo cambios en el mundo.` : 'No hay una base inicial suficiente para comparar T0 y T1. Los registros tardíos no se atribuyen al conocimiento anterior.',
    returns.length ? `Hay ${returns.length} resultados registrados; ${returns.filter(r=>r.contrast==='CONTRADICTED').length} contradicen la expectativa medible registrada. Una contradicción documentada también es un resultado útil.` : 'No se encontró un resultado observado vinculado. No se inventa un RETURN para completar la cadena.',
    'La explicación es una traducción determinista de los registros. No acredita que Jr haya ejecutado un ciclo ni establece causalidad, reconocimiento externo o verdad institucional.',
  ];
  const nextObservation=!before.objectRefs.length ? 'Recuperar una fuente fechada que permita establecer el estado inicial, conservando su fecha original y la fecha de incorporación.' : !returns.length ? 'Vincular el resultado observado, su evidencia y la expectativa registrada antes de la ejecución.' : !currentReport ? 'Emitir o actualizar el informe del expediente con los registros actuales y sus limitaciones.' : 'Resolver las lagunas señaladas y contrastar nuevamente sin sustituir hechos ausentes por inferencias.';
  const readiness=[true,comparable,timeline.length>0,edges.every(e=>e.resolved)&&!gaps.has('PROVENANCE_CYCLE'),adjudications.length>0&&adjudications.every(a=>a.state==='ACCEPTED'),executions.length>0&&executions.every(e=>e.verified),executions.length>0&&executions.every(e=>e.verified),comparable,returns.length>0&&returns.every(r=>r.minimumSatisfaction==='MET'&&['SUPPORTED','CONTRADICTED'].includes(r.contrast)),true,Boolean(currentReport),certified];
  // Historical decision reconstruction is read-only. Absence of contemporaneous
  // reasons is a gap, never an invitation to infer motives after the event.
  const decisionAudit=decisions.map(d=>{
    const action=actions.find(a=>a.id===d.proposalId);
    const details=chainRow(action?.action.details);
    const rationale=chainText(d.rationale);
    const contemporaneous=Boolean(rationale && chainDate(d.createdAt));
    const alternatives=Array.isArray(details.alternativesConsidered)
      ? details.alternativesConsidered.filter((x):x is string=>typeof x==='string'&&Boolean(x.trim()))
      : [];
    const evidenceAtDecision=objects.filter(o=>o.kind==='EVIDENCE'
      && compareTemporalFact(o.createdAt,d.createdAt)==='BEFORE_OR_ON_CUTOFF'
      && (!o.observedAt || compareTemporalFact(o.observedAt,d.createdAt)==='BEFORE_OR_ON_CUTOFF'))
      .map(o=>o.canonicalRef);
    return {decisionId:d.id,proposalId:d.proposalId,decidedBy:d.decidedBy,
      decidedAt:d.createdAt,disposition:d.decision,authorityRole:d.authorityRole,
      documentedReason:contemporaneous?rationale:null, signedReceipt:d.signedReceipt??null,
      reasonStatus:contemporaneous?'CONTEMPORANEOUS_REASON_RECORDED':'HISTORICAL_MOTIVE_NOT_VERIFIED',
      alternatives,alternativeCoverage:alternatives.length?'DECLARED':'UNKNOWN',
      evidenceAvailableAtDecision:evidenceAtDecision,
      evidenceBoundary:'AVAILABLE_IN_CASE_RECORD_AT_DECISION_NOT_PROOF_OF_ACTOR_KNOWLEDGE',
      noHindsight:true as const};
  });
  const crossCaseReferences=objects.filter(o=>o.payload.contract==='SFI-CROSS-CASE-SOURCE-REFERENCE-1.0')
    .map(o=>({ref:o.canonicalRef,referencedCaseId:chainText(o.payload.referencedCaseId),
      evidenceQualification:'NOT_ESTABLISHED' as const,
      boundary:'CROSS_CASE_REFERENCE_IS_NOT_AUTOMATIC_EVIDENCE_OR_RETURN'}));
  // A document is evidence of its own contents, not automatic evidence that
  // the events asserted in it occurred. Preserve the claim/qualification boundary.
  const documentQualification=objects.filter(o=>o.kind==='SOURCE'||o.kind==='RECORD')
    .map(o=>{
      const alleged=chainText(o.payload.claim || o.payload.statement || o.payload.assertion);
      const material=chainText(o.payload.documentType || o.payload.mimeType || o.payload.format);
      const assessment=objects.filter(a=>a.kind==='EPISTEMIC_ASSESSMENT'
        && (a.sourceRefs.some(r=>r.id===o.canonicalRef.id)
          || a.recordRefs.some(r=>r.id===o.canonicalRef.id)
          || a.evidenceRefs.some(r=>r.id===o.canonicalRef.id)));
      return {ref:o.canonicalRef,documentType:material||'UNKNOWN',
        allegation:alleged||null,admittedEventTruth:false as const,
        linkedAssessmentRefs:assessment.map(a=>a.canonicalRef),
        boundary:'DOCUMENT_EXISTENCE_AND_DECLARATION_DO_NOT_VERIFY_ASSERTED_EVENT'};
    }).filter(o=>o.allegation!==null);
  const publicDiscovery={status:'NOT_VERIFIED' as const,
    publiclySearchable:false as const,
    searchPerformed:false as const,
    boundary:'NO_INTERNET_DISCOVERY_OR_PUBLICATION_PROVEN_BY_THIS_CASE_ASSEMBLY'};
  const historicalDecisionCompleteness=decisionAudit.length>0
    && decisionAudit.every(d=>d.reasonStatus==='CONTEMPORANEOUS_REASON_RECORDED')
    && publicDiscovery.searchPerformed;
  return {
    contract:'SFI-REALITY-CHAIN-CASE-PASSPORT-1.0' as const,inputHash,caseId:c.id,subject:c.subject,scope:c.scope,
    caseStatus:c.status,temporal:{t0:before,t1:after,added,persisted,comparison:comparable ? added.length ? 'CHANGED' : 'UNCHANGED' : 'INSUFFICIENT_TEMPORAL_EVIDENCE',basis:'REGISTERED_KNOWLEDGE_NOT_WORLD_STATE'},
    evidenceRemovals,sourceVerifications:input.sourceVerifications??[],receiptAnchors:input.receiptAnchors??[], timeline,provenance:{edges,adjudications,independence:'UNKNOWN',boundary:'HASH_DIVERSITY_DOES_NOT_PROVE_INDEPENDENCE'},
    authority:decisions,decisionAudit,crossCaseReferences,documentQualification,publicDiscovery,historicalDecisionCompleteness,executions,returns,reportRef:currentReport ? {id:currentReport.id,version:currentReport.version,hash:sfiRealityChainHash(currentReport)} : null,
    gaps:[...gaps].sort(),gapExplanations:[...gaps].sort().map(explainSfiRealityChainGap),nextObservation,narrative,
    interpreter:{mode:'DETERMINISTIC_TRANSLATION',jrExecutionObserved:false},
    components:['Case Intake','T0 Baseline','Temporal Reconstruction','Provenance Graph','Evidence Adjudicator','Authority Ledger','Execution Trace','T1 Comparator','RETURN & Contradiction','Narrative Interpreter','Report Composer','Passport & Closure'].map((name,i)=>({name,state:readiness[i]?'REPRESENTED':'NOT_VERIFIED'})),
    closure:{disposition,certified,documentedInconclusive:documented,requestedMode:input.closureRequest?.mode ?? null,reason:input.closureRequest?.reason ?? null},
    executionAuthority:false as const,canonicalPromotion:false as const,
  };
}
export type SfiRealityChain = ReturnType<typeof buildSfiRealityChain>;

export function assertSfiCaseClosure(chain:SfiRealityChain, mode:SfiCaseClosureMode='CERTIFIED', reason='') {
  if(!['ADMINISTRATIVE','INCONCLUSIVE','CERTIFIED'].includes(mode))throw new Error('SFI_CASE_CLOSURE_MODE_INVALID');
  if(mode!=='CERTIFIED' && !reason.trim())throw new Error('SFI_CASE_CLOSURE_REASON_REQUIRED');
  if(mode==='CERTIFIED' && !chain.closure.certified)throw new Error(`SFI_CASE_CLOSURE_BLOCKED:${chain.gaps.join(',')}`);
  if(mode==='INCONCLUSIVE' && !chain.closure.documentedInconclusive)throw new Error('SFI_CASE_CLOSURE_REPORT_REQUIRED:Current report with gaps, explanation and next observation required');
  return {mode,reason:reason.trim(),inputHash:chain.inputHash,reportRef:chain.reportRef};
}

function renderSfiPassportGraph(chain:SfiRealityChain, esc:(value:unknown)=>string) {
  const labels:Record<string,string> = {
    CASE:'Caso', SOURCE:'Fuente', RECORD:'Registro', OBSERVATION:'Observación',
    EVIDENCE:'Evidencia', HYPOTHESIS:'Hipótesis', RETURN:'Resultado',
    EPISTEMIC_ASSESSMENT:'Evaluación', INTERVENTION:'Intervención', MISSING:'Vínculo sin resolver',
  };
  const nodes = new Map<string,{label:string; kind:string; ref?:SfiCanonicalRef; index:number}>();
  const add = (key:string,label:string,kind:string,ref?:SfiCanonicalRef) => {
    if (!nodes.has(key)) nodes.set(key,{label,kind,ref,index:nodes.size});
    return nodes.get(key)!.index;
  };
  add('case',chain.scope,'CASE');
  for (const entry of chain.timeline) add(chainKey(entry.ref),entry.description,entry.kind,entry.ref);
  const edges = chain.timeline.map(entry=>({from:0,to:nodes.get(chainKey(entry.ref))!.index,kind:'membership',label:'Objeto del expediente'}));
  for (const edge of chain.provenance.edges) {
    const to = edge.targetRef
      ? nodes.get(chainKey(edge.targetRef))!.index
      : add('missing:'+chainKey(edge.to),edge.to.id,'MISSING',edge.to);
    edges.push({from:nodes.get(chainKey(edge.from))!.index,to,kind:edge.resolved?'resolved':'missing',label:edge.relation});
  }
  for (const ref of chain.crossCaseReferences) {
    const to=add('related:'+ref.referencedCaseId,ref.referencedCaseId,'CASE');
    edges.push({from:nodes.get(chainKey(ref.ref))!.index,to,kind:'related',label:'Referencia documental a otro expediente'});
  }

  const columns=Math.min(4,Math.ceil(Math.sqrt(nodes.size)));
  const width=columns*200, height=Math.ceil(nodes.size/columns)*90;
  const x=(index:number)=>(index%columns)*200+100;
  const y=(index:number)=>Math.floor(index/columns)*90+45;
  const lines=edges.map(edge=>{
    const a=x(edge.from), b=y(edge.from), c=x(edge.to), d=y(edge.to);
    const path=edge.from===edge.to
      ? `M ${a} ${b} c 105 -60 105 60 0 0`
      : `M ${a} ${b} Q ${(a+c)/2+18} ${(b+d)/2-18} ${c} ${d}`;
    return `<path class="${edge.kind}" d="${path}"><title>${esc(edge.label)} · ${edge.from+1} → ${edge.to+1}</title></path>`;
  }).join('');
  const cards=[...nodes.values()].map(node=>{
    const label=node.label.length>26 ? node.label.slice(0,25)+'…' : node.label;
    return `<a href="#passport-node-${node.index}" aria-label="${esc(node.label)}"><title>${esc(node.label)}</title><rect class="${node.kind==='MISSING'?'missing':''}" x="${x(node.index)-86}" y="${y(node.index)-22}" width="172" height="44" rx="5"/><text x="${x(node.index)}" y="${y(node.index)-3}">${node.index+1} · ${esc(labels[node.kind]??node.kind)}</text><text x="${x(node.index)}" y="${y(node.index)+13}">${esc(label)}</text></a>`;
  }).join('');
  const details=[...nodes.values()].map(node=>`<li id="passport-node-${node.index}"><strong>${esc(labels[node.kind]??node.kind)}</strong> · ${esc(node.label)}${node.ref ? `<br><small>Referencia ${esc(node.ref.id)} · Versión ${esc(node.ref.version??'sin registrar')} · Huella del registro ${esc(node.ref.hash??'sin registrar')}</small>` : ''}</li>`).join('');
  return `<section aria-labelledby="RCH_PSPT_GRAPH"><h2 id="RCH_PSPT_GRAPH">Grafo del expediente</h2><p>Las líneas tenues indican pertenencia al expediente. Las líneas sólidas representan referencias resueltas. Las discontinuas muestran referencias documentales a otros casos o vínculos sin resolver. Selecciona un nodo para consultar su ficha.</p><div class="passport-graph" tabindex="0" aria-label="Grafo desplazable"><svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" aria-label="Nodos del Reality Passport">${lines}${cards}</svg></div><ol class="passport-graph-details">${details}</ol></section>`;
}

export function renderSfiRealityPassportHtml(chain:SfiRealityChain, readConsistency?:{humanWarning:string;warning:string;crossProviderParity:string}, horizon?:ReturnType<typeof projectCaseReconstructionHorizon>) {
  const esc=(v:unknown)=>String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
  // Human-readable HTML must disclose provider freshness even when the
  // documentary closure in the case's own snapshot appears certified.
  const consistencyMessage=readConsistency?.humanWarning
    || 'Estado de las bases no verificado. Este expediente no prueba integridad entre proveedores.';
  const consistencyCode=readConsistency?.warning || 'DATA_PLANE_STATE_UNAVAILABLE';
  const paragraphs=chain.narrative.map(p=>`<p>${esc(p)}</p>`).join('');
  const horizonSection=horizon?`<section class="state"><h2>Reconstruction Horizon</h2><p>${esc(horizon.status)} · ${horizon.counts.evidence} evidencias registradas; ${horizon.counts.linked} vinculadas; ${horizon.counts.unlinked} sin vínculo; ${horizon.counts.invalidated} invalidadas; ${horizon.counts.removed} retiradas del caso; ${horizon.counts.missingReferences} referencias sin resolver.</p><p>${esc(horizon.availability)}. Instante de pérdida: ${esc(horizon.horizonCrossedAt ?? 'NO ESTABLECIDO')}.</p><p>${esc(horizon.boundary)}</p><p>Verificaciones de bytes: ${horizon.sourceVerificationCount}. La coincidencia no prueba custodia independiente.</p>${chain.sourceVerifications.map(v=>`<p>${esc(v.sourceRef.id)} · ${esc(v.result)} · ${esc(v.checkedAt)} · ${esc(v.auditorId)} · ${esc(v.receiptHash)}</p>`).join('')}${horizon.removed.map(x=>`<p>Retiro de copia del caso: ${esc(x.evidenceRef.id)} · ${esc(x.removedAt)} · recibo ${esc(x.receiptId)} · hash ${esc(x.receiptHash)}</p>`).join('')}<p><a href="/reality-chain?case=${encodeURIComponent(chain.caseId)}">Consultar inventario y decisiones en Reality Chain ↗</a></p></section>`:'';
  const rows=chain.timeline.map(e=>`<tr><td>${esc(e.eventAt ?? 'Desconocida')}</td><td>${esc(e.observedAt ?? 'Sin observación fechada')}</td><td>${esc(e.recordedAt)}</td><td>${esc(e.kind)}<br>${esc(e.description)}</td><td>${esc(e.ref.id)}<br>${esc([...e.sourceRefs,...e.recordRefs,...e.evidenceRefs].map(r=>r.id).join(', ') || 'Sin vínculos')}</td></tr>`).join('');
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Reality Chain · Expediente</title><style>@page{size:A4;margin:18mm}body{font:15px/1.6 Georgia,serif;color:#292720;background:#f7f4ea;max-width:1000px;margin:auto;padding:30px}h1,h2{font-weight:400}header{border-bottom:2px solid #aa8c43}table{border-collapse:collapse;width:100%;table-layout:fixed;overflow-wrap:anywhere}th,td{font:10px/1.5 sans-serif;text-align:left;vertical-align:top;padding:7px;border-bottom:1px solid #bbb}thead{display:table-header-group}tr{break-inside:avoid}li,code{overflow-wrap:anywhere}.state{border-left:3px solid #aa8c43;padding:12px}.passport-graph{overflow:auto;max-height:65vh;border:1px solid #aa8c43}.passport-graph path{stroke:#806538;fill:none;stroke-width:2}.passport-graph path.membership{stroke:#b4ac9e;stroke-width:1}.passport-graph path.missing,.passport-graph path.related{stroke-dasharray:5 4}.passport-graph path.missing{stroke:#993f31}.passport-graph rect{fill:#f7f4ea;stroke:#806538}.passport-graph rect.missing{stroke:#993f31;stroke-dasharray:4 3}.passport-graph a:hover rect,.passport-graph a:focus rect{fill:#eadbb8;stroke-width:2}.passport-graph text{fill:#292720;font:11px sans-serif;text-anchor:middle}.passport-graph-details li:target{background:#eadbb8;outline:2px solid #806538}@media print{body{padding:0;background:white}}</style><header><small>SYSTEM FRICTION INSTITUTE · EXPEDIENTE PRIVADO</small><h1>Reality Chain · Passport</h1><h2>${esc(chain.subject)}</h2><p>${esc(chain.scope)}</p></header><section class="state" data-c19-read-consistency="UNVERIFIED_CROSS_PROVIDER_PARITY"><strong>ESTADO DE FUENTE Y CONSISTENCIA</strong><p>${esc(consistencyMessage)}</p><small>${esc(consistencyCode)} · CROSS_PROVIDER_PARITY_NOT_VERIFIED</small></section><p class="state">${chain.closure.certified?'Integridad documental comprobada para este alcance':'Sin certificación'} · ${esc(chain.closure.disposition)}</p>${paragraphs}<h2>Comparación T0–T1</h2><p>T0: ${esc(chain.temporal.t0.cutoff ?? 'No establecido')} · T1: ${esc(chain.temporal.t1.cutoff)}</p><p>${chain.temporal.added.length} registros incorporados; ${chain.temporal.persisted.length} registros persistentes. Es una comparación documental del conocimiento registrado.</p>${horizonSection}<h2>Recibos externos observados</h2>${chain.receiptAnchors.map(a=>`<p>${esc(a.receiptId)} · <a href="https://doi.org/${esc(a.doi)}">${esc(a.doi)}</a> · SHA-256 ${esc(a.receiptHash)} · verificado ${esc(a.verifiedAt)}</p>`).join('')||'<p>Sin anclajes externos verificados.</p>'}<h2>Qué falta y qué sigue</h2><ul>${chain.gapExplanations.map(g=>`<li>${esc(g)}</li>`).join('') || '<li>No se detectaron lagunas en las comprobaciones implementadas.</li>'}</ul><p>${esc(chain.nextObservation)}</p>${renderSfiPassportGraph(chain,esc)}<h2>Reconstrucción temporal y procedencia</h2><table><thead><tr><th>Fecha del hecho</th><th>Fecha de observación</th><th>Incorporación</th><th>Registro</th><th>Referencia y vínculos</th></tr></thead><tbody>${rows}</tbody></table><h2>Reconstrucción de decisiones históricas</h2><p>${chain.historicalDecisionCompleteness?'Cobertura de decisiones representada':'NO VERIFICADA: la secuencia cronológica no demuestra los motivos históricos ni una investigación pública completa.'}</p>${chain.decisionAudit.map(d=>`<p>Decisión ${esc(d.decisionId)} · ${esc(d.disposition)} · Responsable: ${esc(d.decidedBy)} · Motivo contemporáneo: ${esc(d.documentedReason ?? 'No verificado')} · Alternativas: ${esc(d.alternatives.join('; ') || 'No documentadas')}. La evidencia registrada antes de decidir no prueba que el decisor la conociera.</p>${d.signedReceipt?`<details><summary>Recibo firmado · ${esc(d.signedReceipt.receiptHash)}</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify(d.signedReceipt,null,2))}</pre></details>`:'<p>Sin recibo firmado verificable.</p>'}`).join('')}<h2>Declaraciones documentales y alcance probatorio</h2><p>Un documento aportado no prueba automáticamente sus afirmaciones.</p>${chain.documentQualification.map(d=>`<p>Registro ${esc(d.ref.id)} · Declaración: ${esc(d.allegation)} · Evaluaciones vinculadas: ${d.linkedAssessmentRefs.length}. La verdad del suceso alegado no se presume.</p>`).join('')}<h2>Búsqueda pública y vínculos entre casos</h2><p>Investigación pública: ${esc(chain.publicDiscovery.status)}. No se declara realizada una búsqueda en internet.</p>${chain.crossCaseReferences.map(x=>`<p>Referencia al caso ${esc(x.referencedCaseId)}: vínculo documental, NO evidencia automáticamente admitida.</p>`).join('')}<h2>Autoridad, ejecución y resultado</h2>${chain.executions.map(e=>`<p>${esc(e.ref.id)}: ${e.verified?'Autorización vinculada':'Autorización no comprobada'}; responsable: ${esc(e.decidedBy ?? 'Desconocido')}.</p>`).join('')}${chain.returns.map(r=>`<p>${esc(r.outcome)} · Contraste: ${esc(r.contrast)} · RETURN mínimo: ${esc(r.minimumSatisfaction)} (${esc(JSON.stringify(r.minimumReturn))}). No establece causalidad.</p>`).join('')}<footer><p>La explicación no concede permisos, no publica el caso y no promueve evidencia o aprendizaje a verdad institucional. La ausencia documental no demuestra ausencia en el mundo.</p><small>Expediente: ${esc(chain.caseId)} · Contenido: ${esc(chain.inputHash)}</small></footer></html>`;
}
