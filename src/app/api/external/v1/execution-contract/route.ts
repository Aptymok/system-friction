import { NextResponse } from 'next/server';
import { authorizeExternalRequest, externalActor, externalAuthError } from '@/integrations/auth/externalAuth';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { resolveExternalWorkProject } from '@/core/case-platform/caseProjectAssignment';
import { listOperationalTenants } from '@/core/case-platform/repository';
import { evaluateUniversalAnalysisSufficiency } from '@/core/case-platform/epistemicSufficiency';
import { resolveUniversalEvidenceRequirements } from '@/core/case-platform/evidenceRequirementResolver';
import { resolveUniversalCaseIntake, resolveMaterialWorkIntent } from '@/core/case-platform/caseIntakeResolver';
import { describeUniversalSignalContract, normalizeUniversalSignal, type UniversalCycleInput } from '@/core/cycle/universalSignalCycle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Row=Record<string,unknown>;
const record=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;

function measurements(kind:string, declaredFunction:string){
  const common=['object identity','representation type','acquisition timestamp','provenance','content hash/fingerprint when available','observable structure','missing variables','confidence by measurement'];
  const k=kind.toLowerCase();
  const f=declaredFunction.toLowerCase();
  if(k==='audio'||/song|music|canci|audio|sonor/.test(f))return [...common,'duration','sample rate/codec when available','BPM/tempo','rhythmic/onset structure','section boundaries','dynamic profile/LUFS when available','spectral profile','stereo/spatial profile','voice/instrumental structure','FAD variables'];
  if(k==='video')return [...common,'duration','shot/scene structure','temporal transitions','visual composition','visible text','audio track structure when present','entities/events','cross-media coherence'];
  if(k==='image')return [...common,'dimensions','composition','visible text','entities/objects','spatial relations','visual identity/coherence'];
  if(k==='document'||k==='text'||k==='web_page'||k==='url')return [...common,'author/publisher when available','date/cutoff','claims','entities','relations','citations/links','document structure','contradictions','missing evidence'];
  if(k==='dataset'||k==='csv'||k==='json')return [...common,'schema','row/record count','variables','missingness','distributions','outliers','time coverage','entity keys','measurement limitations'];
  if(k==='conversation'||/conversation|relaci|human/.test(f))return [...common,'participants/roles as declared','temporal sequence','turn structure','observable actions','explicit statements','reciprocity/asymmetry measures','unresolved questions','MOP-H variables'];
  if(k==='organization'||/company|empresa|organization/.test(f))return [...common,'declared objective','time horizon','actors/nodes','resources/capacities','constraints','operational signals','market/field signals','history','cross-risks','decision variables'];
  return common;
}

export async function POST(req:Request){
  const auth=authorizeExternalRequest(req,'observe');
  if(!auth.credential)return NextResponse.json(externalAuthError(auth,'observe'),{status:401});
  const body=await req.json().catch(()=>({})) as Row;
  const input=record(body.input) as unknown as UniversalCycleInput;
  if(!input.signal||typeof input.signal!=='object'||Array.isArray(input.signal))return NextResponse.json({ok:false,error:'input.signal_required'},{status:400});

  // The execution contract never needs raw content. It plans observation against
  // identity/reference metadata and lets the authorized extractor inspect the object.
  const safeSignal={...input.signal,content:undefined};
  const safeInput={...input,signal:safeSignal};
  const signal=normalizeUniversalSignal(safeSignal);
  const declaredFunction=typeof input.declaredFunction==='string'?input.declaredFunction:'';
  const extracted=record(input.signal.extracted);
  const metadata=record(input.signal.metadata);
  const provenance=record(input.signal.provenance);
  const suppliedContentHash=text((input.signal as unknown as Row).objectHash)??text(extracted.objectHash)??text(extracted.contentHash)??text(metadata.objectHash)??text(provenance.objectHash);
  const projectId=text(body.projectId);
  const credential=auth.credential;
  const db=createServiceSupabaseClient();
  let project={verified:false,id:projectId};
  let projectError:string|null=null;
  let projectChoices:Array<{id:string;name:string}>=[];
  if(projectId){
    const check=await resolveExternalWorkProject(db,credential,projectId);
    if(check.ok)project={verified:true,id:check.projectId};
    else projectError=check.error;
  }else if(credential.authMethod==='oauth'&&credential.subjectId){
    try{
      const tenants=await listOperationalTenants(credential.subjectId);
      const authorized=tenants.filter(t=>t.status==='ACTIVE'&&['OWNER','ADMIN','OPERATOR'].includes(t.role)).map(t=>t.id);
      if(authorized.length){
        const projects=await db.from('sfi_projects').select('id,name,attractor_ref').in('tenant_id',authorized).eq('status','ACTIVE').limit(100);
        if(projects.error)projectError='SFI_PROJECT_LIST_FAILED';
        else projectChoices=(projects.data??[]).filter(p=>Boolean(p.attractor_ref?.id)).map(p=>({id:String(p.id),name:String(p.name)}));
      }
    }catch{projectError='SFI_PROJECT_LIST_FAILED';}
  }
  const workContract=resolveMaterialWorkIntent(safeInput,body.workIntent,project);
  const deliverable=workContract.mode==='DELIVERABLE';
  const contract=deliverable?null:describeUniversalSignalContract(safeInput);
  const intakePlan=deliverable?null:resolveUniversalCaseIntake(safeInput);
  const clarifyingQuestions=intakePlan?.questions.map(item=>item.question)??[];


  return NextResponse.json({
    ok:true,
    actor:externalActor(auth.credential),
    contractVersion:'SFI-EXECUTION-CONTRACT-1.3',
    workContract:{...workContract,projectError,projectChoices,projectSelectionRule:'Choose an existing active authorized project that actually matches the objective; do not invent a project or assign unrelated material to an umbrella.'},
    storagePolicy:{default:'REFERENCE_ONLY',rawObjectAccepted:false,rawObjectPersisted:false,exception:'PRESERVE_EVIDENCE only through a separate governed evidence workflow'},
    object:{
      kind:signal.kind,
      objectKey:signal.objectKey,
      objectHash:suppliedContentHash,
      referenceHash:signal.objectHash,
      hashBasis:suppliedContentHash?'CLIENT_CONTENT_FINGERPRINT':'REFERENCE_ONLY_NO_CONTENT_HASH',
      name:signal.name,
      mimeType:signal.mimeType,
      sourceUrl:signal.sourceUrl,
      assetRef:signal.assetRef,
    },
    identityRule:'objectHash is reserved for a client-computed content fingerprint. referenceHash identifies the metadata/reference envelope and must not be compared as a content hash.',
    intakePlan:deliverable?{contract:'SFI-MATERIAL-WORK-INTENT-1.0',missingContext:workContract.missing,readyForObservation:true}:intakePlan,
    clarifyingQuestions:deliverable?workContract.missing:clarifyingQuestions,
    ready:body.workIntent!==undefined?workContract.readyForExecution:(intakePlan?.blockingQuestions.length??0)===0,
    readyForMaterialWork:workContract.readyForExecution,
    readinessRule:'Readiness to observe is distinct from readiness to execute a project. Use workContract to resolve purpose, project, RETURN proposal and evidence needs before writing; only ask for irreducibly missing data or authority.',
    methodPlan:contract?.methodPlan??null,
    agentPlan:contract?.agentPlan??null,
    evidenceRequirement:deliverable?workContract.requiredEvidence:resolveUniversalEvidenceRequirements(safeInput),
    evidenceSufficiency:deliverable?{missing:workContract.missingEvidence,verification:'REFERENCES_DECLARED_ONLY'}:evaluateUniversalAnalysisSufficiency(safeInput),
    requiredMeasurements:deliverable?['source authorization and identity','output identity and reference','output SHA-256','verification method and receipt','only goal-relevant measurements and declared constraints']:measurements(signal.kind,declaredFunction),
    executionOrder:deliverable?['resolve project and purpose','negotiate declared RETURN or no need','register work intent with PROJECT_WORK_INTENT','acquire only required authorized material','execute within authority','verify output and register PROJECT_DELIVERABLE linked to workIntentEventId','record later feedback only when observed']:['individuate object','materially inspect the supplied object','infer representation/function/boundaries when observable','extract only required measurements','sanitize/minimize retained structured material','separate observed/declared/derived/inferred/simulated/missing','reconstruct relevant history','ask only genuinely unresolved questions','load only relevant SFI world/field context','generate primary and rival hypotheses','cross-impact and risk analysis','identify dynamic attractors/ejectors separately from declared targets/exclusions','preserve invariants and constraints','design minimal perturbation','register expected and contradiction signals','return structured result to SFI'],
    researchClosure:deliverable?null:{
      descriptive:'Close on the persisted conclusion and bounded limitations.',
      retrospective:{condition:'EMPIRICAL_CONTRAST, LONGITUDINAL or INTERVENTION using retained historical evidence and RETURN required:false at opening',result:{intakeMode:'CYCLE_LINKED',field:'result.closureDisposition',kind:'RETROSPECTIVE_REPORTED',required:['method','primaryHypothesis','rivalHypotheses','comparison','conclusion','limitations','evidenceRefs'],lineage:'Link retained same-cycle observation event IDs; LONGITUDINAL adds recurrenceAssessment, INTERVENTION adds interventionRef pointing to linked retained evidence'},close:{operationId:'processSfiSignal',operation:'close',closure:{disposition:'RETROSPECTIVE_REPORTED',reportRef:'persisted structured result event ID'}}},
      expiredUnobserved:{condition:'RETURN required:true, no RETURN recorded, declared window elapsed',result:{intakeMode:'CYCLE_LINKED',field:'result.closureDisposition',kind:'INCONCLUSIVE',required:['checkedAt','checkedSource','method','conclusion','limitations','missingEvidence']},close:{operationId:'processSfiSignal',operation:'close',closure:{disposition:'INCONCLUSIVE',reportRef:'persisted structured result event ID'}}},
      observed:'Use the existing verified RETURN, preregistration and contrast path. No report alone calibrates or creates a learning candidate.'
    },
    resultContract:{endpoint:'/api/external/v1/result',admission:deliverable?'PROJECT_WORK_INTENT before execution; PROJECT_DELIVERABLE linked to intent after verification; PROJECT_DELIVERABLE_RETURN only for later observed feedback. No research cycle.':'Existing open cycle with same project and object; otherwise explicit PRE_CYCLE research candidate. A receipt does not open a cycle.',required:deliverable?['projectId','objective','workIntentEventId','object.objectKey','result.delivery.outputRef','result.delivery.sha256','result.delivery.verifiedAt','result.delivery.verificationMethod','result.delivery.verificationRef']:['object with content fingerprint when available','question/objective','measurements','epistemic partition','hypotheses+rivals','risks','invariants','perturbation/prediction when applicable'],forbidden:['raw binary','base64 object','complete private file unless explicitly required by governed evidence preservation']},
  });
}
