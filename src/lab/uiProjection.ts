import 'server-only';
import { parseExplicitUtcInstant } from '../core/validation/explicitUtcInstant';
import { SFT_CANON_SHA256,SFT_HYPOTHESES,parseSftContrastPlan } from './sftHypothesisContrast';
import { parseHypothesisTestContract } from '@/world/observatory/hypothesisTestContract';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import {
  METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
  METHOD_LAB_EXPERIMENT_TYPES,
  assertMethodLabExperimentPreregistration,
  type MethodLabExperimentPreregistration,
  type MethodLabExperimentType,
  parseRealityGroundingPlan,
  projectMethodLabMethodResult,
  type MethodLabExperimentRun,
} from './experimentContract';
import { previewMethodLabExperimentReconstruction } from './researchPassportPreview';
import { persistMethodLabExperimentPreregistration } from './experimentPersistence';

export const METHOD_LAB_UI_CONTRACT_VERSION = 'SFI-METHOD-LAB-UI-1.0' as const;
export const METHOD_LAB_UI_EXECUTABLE_TYPES = ['SIMULATION'] as const;

export type MethodLabUiPreregistrationInput = {
  experimentId: string;
  experimentType: MethodLabExperimentType;
  hypothesisTestContract?: unknown;
  realityGroundingPlan?:unknown;
  sftContrastPlan?:unknown;
  caseRef: string;
  evidenceRefs: string[];
  twinStateRef: string | null;
  hypothesis: string;
  nullHypothesis: string | null;
  t0Cutoff: string;
  timezone: string | null;
  methodDescription: string;
  controlDescription: string;
  variantDescriptions: string[];
  expectedSignal: string;
  expectedMeasures: string[];
  falsificationCondition: string;
  stoppingCondition: string;
  maxExecutions: number | null;
  returnWindow: { opensAt: string; closesAt: string; required: boolean };
};

type Row = Record<string, unknown>;

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
}

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function iso(value: string, field: string) {
  const stamp=parseExplicitUtcInstant(value);
  // Existing UI persistence/legacy simulation clocks use millisecond ISO.
  // Reject unsupported finer inputs rather than silently truncating a bound.
  if(!stamp||stamp.microseconds%1000n!==0n)throw new Error(`METHOD_LAB_UI_${field.toUpperCase()}_INVALID`);
  return new Date(Number(stamp.microseconds/1000n)).toISOString();
}

/** Portable designs freeze what the owner could access at T0, not a
 * backdated observation time independently asserted by a participant. */
export function assertPortableDomainInputAvailability(input:{
  cutoff:string;asOf:string;caseRef:string;caseCreatedAt:unknown;evidence:Row[];twinState:Row|null;
}){
  const cutoff=parseExplicitUtcInstant(input.cutoff)?.microseconds??null,asOf=parseExplicitUtcInstant(input.asOf)?.microseconds??null;
  const before=(v:unknown)=>{const stamp=parseExplicitUtcInstant(v)?.microseconds??null;return stamp!==null&&cutoff!==null&&stamp<=cutoff;};
  const error='METHOD_LAB_UI_DOMAIN_RESEARCH_FROZEN_INPUT';
  if(cutoff===null||asOf===null||cutoff>asOf||!before(input.caseCreatedAt))throw new Error(error+'_CLOCK_INVALID');
  for(const evidence of input.evidence){
    const observed=evidence.observed_at,created=evidence.created_at;
    if(!before(created)||observed!==null&&observed!==undefined&&
      (!before(observed)||parseExplicitUtcInstant(observed)!.microseconds>parseExplicitUtcInstant(created)!.microseconds))
      throw new Error(error+'_UNAVAILABLE:'+String(evidence.id));
  }
  // Some twin rows are created before their output is finalized; do not
  // equate row creation with completion. The known run interval cannot reverse.
  if(input.twinState&&(input.twinState.case_id!==input.caseRef||
    !before(input.twinState.started_at)||!before(input.twinState.finished_at)||!before(input.twinState.created_at)||
    parseExplicitUtcInstant(input.twinState.started_at)!.microseconds>parseExplicitUtcInstant(input.twinState.finished_at)!.microseconds))
    throw new Error(error+'_TWIN_UNAVAILABLE_OR_CASE_MISMATCH');
}

async function requireOwnedCase(ownerId: string, caseRef: string) {
  const db = createServiceSupabaseClient();
  const result = await db.from('field_cases')
    .select('id,title,domain,status,created_at,updated_at')
    .eq('id', caseRef)
    .eq('owner_id', ownerId)
    .is('deleted_at', null)
    .maybeSingle();
  if (result.error) throw new Error(`METHOD_LAB_UI_CASE_READ_FAILED:${result.error.message}`);
  if (!result.data) throw new Error('METHOD_LAB_UI_CASE_OWNER_SCOPE_REQUIRED');
  return result.data as Row;
}

async function requireOwnedEvidence(ownerId: string, caseRef: string, evidenceRefs: string[]) {
  if (!evidenceRefs.length) return [] as Row[];
  const db = createServiceSupabaseClient();
  const result = await db.from('field_case_evidence')
    .select('id,case_id,evidence_type,label,source,reliability,observed_at,created_at')
    .eq('owner_id', ownerId)
    .eq('case_id', caseRef)
    .in('id', evidenceRefs);
  if (result.error) throw new Error(`METHOD_LAB_UI_EVIDENCE_READ_FAILED:${result.error.message}`);
  const found = rows(result.data);
  const foundIds = new Set(found.map((item) => String(item.id)));
  const missing = evidenceRefs.filter((id) => !foundIds.has(id));
  if (missing.length) throw new Error(`METHOD_LAB_UI_EVIDENCE_OWNER_SCOPE_REQUIRED:${missing.join(',')}`);
  return found;
}

async function requireOwnedTwinState(ownerId: string, twinStateRef: string | null) {
  if (!twinStateRef) return null;
  const db = createServiceSupabaseClient();
  const result = await db.from('sfi_cognitive_twin_runs')
    .select('id,case_id,task_id,status,provider,model,evidence_refs,input_snapshot,output_envelope,started_at,finished_at,created_at')
    .eq('id', twinStateRef)
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (result.error) throw new Error(`METHOD_LAB_UI_TWIN_STATE_READ_FAILED:${result.error.message}`);
  if (!result.data) throw new Error('METHOD_LAB_UI_TWIN_STATE_OWNER_SCOPE_REQUIRED');
  return result.data as Row;
}

/** A UI draft has no historical freeze authority. Server supplies only its
 * actual registration time; client-supplied freeze is rejected, never shifted. */
export function prepareSftUiContrastDraft(value:unknown,registeredAt:string){
 if(value===undefined)return null;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.hasOwn(value,'frozenAt'))throw new Error('METHOD_LAB_UI_SFT_CONTRAST_DRAFT_INVALID');
 const plan=parseSftContrastPlan({...value,frozenAt:registeredAt});
 if(!plan)throw new Error('METHOD_LAB_UI_SFT_CONTRAST_DRAFT_INVALID');
 return plan;
}
function projectExperimentAnalysis(item: Row) {
  const raw = row(item.raw_analysis);
  const preregistration = row(raw.preregistration);
  const run = row(raw.run);
  return {
    id: text(item.id),
    caseId: text(item.case_id) || null,
    mode: text(item.mode),
    dataMode: text(item.data_mode),
    createdAt: text(item.created_at) || null,
    limitations: strings(item.limitations),
    phase: text(raw.phase) || null,
    contractVersion: text(raw.contractVersion) || null,
    definitionHash: text(raw.definitionHash) || text(raw.preregistrationHash) || null,
    preregistrationRef: text(raw.preregistrationRef) || null,
    preregistration: Object.keys(preregistration).length ? preregistration : null,
    run: Object.keys(run).length ? run : null,
    canonicalMutation: raw.canonicalMutation === false ? false : null,
  };
}

export async function readMethodLabUiProjection(ownerId: string, caseId?:string) {
  const db = createServiceSupabaseClient();
  const caseQuery=db.from('field_cases').select('id,title,domain,status,created_at,updated_at').eq('owner_id',ownerId).is('deleted_at',null);
  const evidenceQuery=db.from('field_case_evidence').select('id,case_id,evidence_type,label,source,reliability,observed_at,created_at').eq('owner_id',ownerId);
  const twinQuery=db.from('sfi_cognitive_twin_runs').select('id,case_id,task_id,status,objective,provider,model,evidence_refs,started_at,finished_at,created_at').eq('owner_id',ownerId);
  const analysesQuery=db.from('sfi_lab_analyses').select('id,case_id,mode,data_mode,limitations,raw_analysis,created_at').eq('owner_id',ownerId).or('mode.eq.experiment_preregistration,mode.like.experiment_run:%,mode.eq.experiment_return_contrast');
  const [cases,evidence,twinStates,analyses]=await Promise.all([
    (caseId?caseQuery.eq('id',caseId):caseQuery).order('updated_at',{ascending:false}).limit(60),
    (caseId?evidenceQuery.eq('case_id',caseId):evidenceQuery).order('created_at',{ascending:false}).limit(120),
    (caseId?twinQuery.eq('case_id',caseId):twinQuery).order('created_at',{ascending:false}).limit(60),
    (caseId?analysesQuery.eq('case_id',caseId):analysesQuery).order('created_at',{ascending:false}).limit(100),
  ]);

  const warnings = [
    cases.error ? `field_cases:${cases.error.message}` : null,
    evidence.error ? `field_case_evidence:${evidence.error.message}` : null,
    twinStates.error ? `sfi_cognitive_twin_runs:${twinStates.error.message}` : null,
    analyses.error ? `sfi_lab_analyses:${analyses.error.message}` : null,
  ].filter((item): item is string => Boolean(item));

  const projected = rows(analyses.data).map(projectExperimentAnalysis);
  const plans=new Map(projected.filter(x=>x.phase==='PREREGISTERED'&&x.preregistration).map(x=>[x.id,x]));
  const runs=projected.filter(x=>x.phase==='EXECUTED'||x.phase==='CONTRAST_AVAILABLE').map(x=>{
    const plan=x.preregistrationRef?plans.get(x.preregistrationRef):null;
    if(!plan?.preregistration||!x.run)return {...x,realityGrounding:null,reconstruction:null,reconstructionStatus:'PREREGISTRATION_OR_RUN_NOT_IN_BOUNDED_READ'};
    try{
      const definition=plan.preregistration as MethodLabExperimentPreregistration,run=x.run as MethodLabExperimentRun;
      const methodResult=projectMethodLabMethodResult(definition,run),realityGrounding=methodResult.realityGrounding;
      if(!plan.createdAt||!x.createdAt||!x.caseId||x.caseId!==plan.caseId)return {...x,realityGrounding,reconstruction:null,reconstructionStatus:'CASE_OR_RECORD_CLOCK_UNRESOLVED'};
      const reconstruction=previewMethodLabExperimentReconstruction({plan:definition,run,planRecordId:plan.id,planRecordedAt:plan.createdAt,
        runRecordId:x.id,runRecordedAt:x.createdAt,caseId:x.caseId,ownedEvidence:rows(evidence.data).map(e=>({id:text(e.id),caseId:text(e.case_id),createdAt:text(e.created_at),observedAt:text(e.observed_at)||null}))});
      return {...x,realityGrounding,sftContrast:methodResult.sftContrast??null,reconstruction,reconstructionStatus:'BOUNDED_READ_ONLY_PROJECTION'};
    }catch{return {...x,realityGrounding:null,reconstruction:null,reconstructionStatus:'INVALID_OR_UNRECONSTRUCTABLE_RUN'};}
  });
  return {
    contractVersion: METHOD_LAB_UI_CONTRACT_VERSION,
    experimentContractVersion: METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
    experimentTypes: METHOD_LAB_EXPERIMENT_TYPES,
    executableTypes: METHOD_LAB_UI_EXECUTABLE_TYPES,
    generatedAt: new Date().toISOString(),
    ownerScope: ownerId,
    privacyBoundary: 'PRIVATE_TWIN_CASE_STATE_REQUIRES_OWNER_ID_MATCH',
    authorityBoundary: 'UI_ACTION_NEVER_PROMOTES_CANON',
    observationBoundary: 'SIMULATION_AND_REENTRY_NEVER_INHERIT_OBSERVED',
    sftCatalog:{sourceHash:SFT_CANON_SHA256,hypotheses:SFT_HYPOTHESES,epistemicStatus:'PROPOSED_NOT_FROZEN',empiricalValidation:false},
    cases: cases.data ?? [],
    evidence: evidence.data ?? [],
    twinStates: twinStates.data ?? [],
    preregistrations: projected.filter((item) => item.phase === 'PREREGISTERED'),
    runs,
    warnings,
  };
}

export async function persistMethodLabUiPreregistration(input: {
  ownerId: string;
  definition: MethodLabUiPreregistrationInput;
}) {
  const definition = input.definition;
  if (!METHOD_LAB_EXPERIMENT_TYPES.includes(definition.experimentType)) throw new Error('METHOD_LAB_UI_EXPERIMENT_TYPE_INVALID');
  const experimentId = definition.experimentId.trim();
  const caseRef = definition.caseRef.trim();
  const hypothesis = definition.hypothesis.trim();
  if (!experimentId || !caseRef || !hypothesis) throw new Error('METHOD_LAB_UI_EXPERIMENT_CASE_HYPOTHESIS_REQUIRED');

  const t0Cutoff = iso(definition.t0Cutoff, 't0');
  const opensAt = iso(definition.returnWindow.opensAt, 'return_opens_at');
  const closesAt = iso(definition.returnWindow.closesAt, 'return_closes_at');
  if (Date.parse(closesAt) < Date.parse(opensAt)) throw new Error('METHOD_LAB_UI_RETURN_WINDOW_INVALID');
  const evidenceRefs = unique(definition.evidenceRefs);
  const groundingPlan=definition.realityGroundingPlan===undefined?null:parseRealityGroundingPlan(definition.realityGroundingPlan);
  if(definition.realityGroundingPlan!==undefined&&!groundingPlan)throw new Error('METHOD_LAB_UI_REALITY_GROUNDING_PLAN_INVALID');
  const hasGeneratedContract = definition.hypothesisTestContract !== undefined;
  const generatedContract = hasGeneratedContract
    ? parseHypothesisTestContract(definition.hypothesisTestContract) : null;
  if (hasGeneratedContract && !generatedContract) throw new Error('METHOD_LAB_UI_HYPOTHESIS_TEST_CONTRACT_INVALID');
  const variants = unique(definition.variantDescriptions);
  const expectedMeasures = unique(definition.expectedMeasures);
  if (!variants.length) throw new Error('METHOD_LAB_UI_VARIANT_REQUIRED');
  if (!expectedMeasures.length) throw new Error('METHOD_LAB_UI_EXPECTED_MEASURE_REQUIRED');

  const [ownedCaseRow, ownedEvidenceRows, twinState] = await Promise.all([
    requireOwnedCase(input.ownerId, caseRef),
    requireOwnedEvidence(input.ownerId, caseRef, evidenceRefs),
    requireOwnedTwinState(input.ownerId, definition.twinStateRef?.trim() || null),
  ]);

  if(groundingPlan?.domainResearch)assertPortableDomainInputAvailability({cutoff:t0Cutoff,asOf:new Date().toISOString(),caseRef,
    caseCreatedAt:ownedCaseRow.created_at,evidence:ownedEvidenceRows,twinState});
  for (const evidence of ownedEvidenceRows) {
    const observedAt = text(evidence.observed_at) || text(evidence.created_at);
    if (observedAt && Date.parse(observedAt) > Date.parse(t0Cutoff)) {
      throw new Error(`METHOD_LAB_UI_T0_FUTURE_EVIDENCE_FORBIDDEN:${String(evidence.id)}`);
    }
  }
  if (twinState) {
    const twinCreatedAt = text(twinState.started_at) || text(twinState.created_at);
    if (twinCreatedAt && Date.parse(twinCreatedAt) > Date.parse(t0Cutoff)) {
      throw new Error('METHOD_LAB_UI_T0_FUTURE_TWIN_STATE_FORBIDDEN');
    }
  }

  const twinStateRef = definition.twinStateRef?.trim() || null;
  const frozenInputRefs = unique([caseRef, ...evidenceRefs, ...(twinStateRef ? [twinStateRef] : [])]);
  const preregisteredAt=new Date().toISOString();
  const sftPlan=prepareSftUiContrastDraft(definition.sftContrastPlan,preregisteredAt);
  const preregistration: MethodLabExperimentPreregistration = {
    contractVersion: METHOD_LAB_EXPERIMENT_CONTRACT_VERSION,
    experimentId,
    experimentType: definition.experimentType,
    METHOD: {
      methodId: `method-lab-ui:${definition.experimentType.toLowerCase()}`,
      version: METHOD_LAB_UI_CONTRACT_VERSION,
      description: definition.methodDescription.trim() || `Method Lab UI configuration for ${definition.experimentType}.`,
    },
    HYPOTHESIS: {
      statement: hypothesis,
      nullStatement: definition.nullHypothesis?.trim() || null,
    },
    T0: {
      cutoff: t0Cutoff,
      timezone: definition.timezone?.trim() || null,
      frozenInputRefs,
    },
    POPULATION_SYSTEM: {
      kind: 'SYSTEM',
      ref: caseRef,
      description: `Owner-scoped case: ${text(ownedCaseRow.title) || caseRef}`,
    },
    INPUTS: [
      { ref: caseRef, role: 'CONTEXT', epistemicClass: 'DECLARED' },
      // Owner-submitted material may be a note, artifact or declaration, not an
      // independently measured observation. Portable designs do not inherit OBSERVED.
      ...ownedEvidenceRows.map((evidence) => ({ ref: String(evidence.id), role: 'EVIDENCE' as const, epistemicClass: groundingPlan?.domainResearch?'DECLARED' as const:'OBSERVED' as const })),
      ...(twinStateRef ? [{ ref: twinStateRef, role: 'TWIN_STATE' as const, epistemicClass: 'DERIVED' as const }] : []),
    ],
    CONTROL: {
      kind: 'CONTROL',
      description: definition.controlDescription.trim() || 'Owner-scoped frozen T0 control.',
      inputRefs: frozenInputRefs,
    },
    VARIANTS: variants.map((description, index) => ({
      variantId: `variant-${index + 1}`,
      description,
      changes: { declaredByUi: true, ...(generatedContract?{hypothesisTestContract:generatedContract, epistemicState:'PREREGISTERED_NOT_OBSERVED'}:{}) },
    })),
    EXPECTED_SIGNAL: {
      description: definition.expectedSignal.trim() || 'Declared experimental signal.',
      measures: expectedMeasures,
    },
    FALSIFICATION: {
      condition: definition.falsificationCondition.trim() || 'The declared expected signal is not observed under the preregistered comparison.',
      requiredEvidence: evidenceRefs,
    },
    STOPPING_RULE: {
      condition: definition.stoppingCondition.trim(),
      maxExecutions: definition.maxExecutions,
    },
    RETURN_WINDOW: {
      opensAt,
      closesAt,
      required: definition.returnWindow.required,
    },
    ...(groundingPlan?{REALITY_GROUNDING:groundingPlan}:{}),
    ...(sftPlan?{SFT_CONTRAST:sftPlan}:{}),
    preregisteredAt,
    preregisteredBy: input.ownerId,
    canonicalMutation: false,
  };

  assertMethodLabExperimentPreregistration(preregistration);
  const persisted = await persistMethodLabExperimentPreregistration({
    preregistration,
    ownerId: input.ownerId,
  });
  return {
    ...persisted,
    preregistration,
    externalRegistrationClaim: false as const,
    canonicalMutation: false as const,
  };
}
