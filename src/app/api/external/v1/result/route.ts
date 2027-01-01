import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { authorizeExternalRequest, externalActor, externalAuthError } from '@/integrations/auth/externalAuth';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { readWritableCycle } from '@/core/cycle/universalSignalCycle';
import { sha256 } from '@/core/operational/common';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { resolveExternalWorkProject, boundWorkProjectMatches } from '@/core/case-platform/caseProjectAssignment';

export const dynamic='force-dynamic';
export const runtime='nodejs';

type Row=Record<string,unknown>;
const BLOCKED_KEYS=new Set(['content','raw','rawobject','raw_object','file','binary','bytes','blob','base64','dataurl','data_url']);
function sanitize(value:unknown,depth=0):unknown{
  if(depth>8)return '[depth-truncated]';
  if(value==null||typeof value==='string'||typeof value==='number'||typeof value==='boolean')return value;
  if(Array.isArray(value))return value.slice(0,500).map(v=>sanitize(v,depth+1));
  if(typeof value==='object'){
    const out:Row={};
    for(const [key,val] of Object.entries(value as Row)){
      if(BLOCKED_KEYS.has(key.toLowerCase()))continue;
      out[key]=sanitize(val,depth+1);
    }
    return out;
  }
  return String(value);
}

function text(value:unknown){return typeof value==='string'&&value.trim()?value.trim():null;}

export async function GET(req:Request){
  const auth=authorizeExternalRequest(req,'observe');
  if(!auth.credential)return NextResponse.json(externalAuthError(auth,'observe'),{status:401});
  const url=new URL(req.url);
  const db=createServiceSupabaseClient();
  const project=await resolveExternalWorkProject(db,auth.credential,url.searchParams.get('projectId'),'read');
  if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
  const limit=Math.max(1,Math.min(50,Math.floor(Number(url.searchParams.get('limit'))||20)));
  const found=await db.from('epistemic_events').select('event_id,sequence,event_name,epistemic_class,payload,occurred_at,hash_self').eq('event_name','SFI_PROJECT_DELIVERABLE_RECORDED').eq('logbook_id',`project-deliverables:${project.projectId}`).eq('payload->>projectTenantId',project.projectTenantId).order('sequence',{ascending:false}).limit(limit);
  if(found.error)return NextResponse.json({ok:false,error:'PROJECT_DELIVERABLE_READ_FAILED'},{status:503});
  return NextResponse.json({ok:true,projectId:project.projectId,deliverables:found.data??[]},{status:200});
}

export async function POST(req:Request){
  const auth=authorizeExternalRequest(req,'lab:write');
  if(!auth.credential)return NextResponse.json(externalAuthError(auth,'lab:write'),{status:401});
  const body=await req.json().catch(()=>({})) as Row;
  const object=body.object&&typeof body.object==='object'&&!Array.isArray(body.object)?sanitize(body.object) as Row:null;
  const result=body.result&&typeof body.result==='object'&&!Array.isArray(body.result)?sanitize(body.result) as Row:null;
  if(!object||!result)return NextResponse.json({ok:false,error:'object_and_structured_result_required'},{status:400});
  const deliverable=body.intakeMode==='PROJECT_DELIVERABLE';
  if(deliverable){
    // A project deliverable is an operational record, never a synthetic
    // experiment, RETURN or evidence admission. Require the accountable
    // producer's output identity and check reference before accepting it.
    if(body.cycleId!==undefined&&body.cycleId!==null)return NextResponse.json({ok:false,error:'DELIVERABLE_MUST_NOT_DECLARE_RESEARCH_CYCLE'},{status:400});
    const delivery=result.delivery&&typeof result.delivery==='object'&&!Array.isArray(result.delivery)?result.delivery as Row:{};
    const outputRef=text(delivery.outputRef), digest=text(delivery.sha256), verifiedAt=text(delivery.verifiedAt), verificationMethod=text(delivery.verificationMethod), verificationRef=text(delivery.verificationRef);
    if(!text(object.objectKey)||!text(body.objective)||!outputRef||!digest||!/^[0-9a-f]{64}$/i.test(digest)||!verifiedAt||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(verifiedAt)||!Number.isFinite(Date.parse(verifiedAt))||Date.parse(verifiedAt)>Date.now()||!verificationMethod||!verificationRef)
      return NextResponse.json({ok:false,error:'SFI_DELIVERABLE_COMPLETION_CONTRACT_INCOMPLETE'},{status:400});
    if(JSON.stringify(result).length>750_000)return NextResponse.json({ok:false,error:'structured_result_too_large',limitBytes:750000},{status:413});
    const project=await resolveExternalWorkProject(createServiceSupabaseClient(),auth.credential,body.projectId);
    if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
    const {projectId,projectTenantId,attractorRefId}=project;
    const actorId=externalActor(auth.credential), tenantId=auth.credential.tenantId??'sfi';
    const suppliedLineage=Array.isArray(body.lineage)?body.lineage.filter((v):v is string=>typeof v==='string'&&!!v.trim()).slice(0,95):[];
    const event=await appendEpistemicEvent({
      eventName:'SFI_PROJECT_DELIVERABLE_RECORDED',epistemicClass:'declared',confidence:1,
      payload:{contract:'SFI-PROJECT-DELIVERABLE-1.0',admissionMode:'PROJECT_DELIVERABLE',executionState:'COMPLETED',returnRequired:false,returnState:'NOT_OBSERVED',
        verificationBasis:'AUTHENTICATED_OPERATOR_ATTESTATION',confidenceBasis:'AUTHENTICATED_DECLARATION_RECEIVED',actorId,tenantId,projectId,projectTenantId,attractorRefId,cycleId:null,
        objectKey:text(object.objectKey),object,objective:text(body.objective),result,
        outputRef,outputSha256:digest.toLowerCase(),verification:{verifiedAt,method:verificationMethod,ref:verificationRef},rawObjectPersisted:false},
      occurredAt:new Date().toISOString(),source:{sourceId:actorId,sourceType:'external_project_deliverable'},
      logbookId:`project-deliverables:${projectId}`,lineage:[...new Set([projectId,outputRef,digest,verificationRef,...suppliedLineage])],
    });
    if(!event.ok)return NextResponse.json(event,{status:500});
    return NextResponse.json({ok:true,admissionMode:'PROJECT_DELIVERABLE',projectId,projectTenantId,attractorRefId,cycleId:null,executionState:'COMPLETED',returnRequired:false,returnState:'NOT_OBSERVED',
      eventId:event.data.event_id,event:event.data,next:'The project deliverable is recorded as completed by the accountable operator. Optional feedback may be recorded separately; no research cycle or RETURN is required.'},{status:201});
  }
  const isNonemptyRecord=(v:unknown):v is Row=>Boolean(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length);
  const partitionKeys=new Set(['observed','declared','derived','inferred','simulated','missing','unresolved']);
  const validPartition=isNonemptyRecord(result.epistemicPartition)&&
    Object.entries(result.epistemicPartition).every(([key,value])=>partitionKeys.has(key)&&Array.isArray(value)&&value.every(entry=>isNonemptyRecord(entry)&&!!text(entry.statement)))&&
    Object.values(result.epistemicPartition).some(value=>Array.isArray(value)&&value.length>0);
  const missing=[
    ...(!text(object.objectKey)&&!text(object.id)?['object.objectKey']:[]),
    ...(!text(body.question)?['question']:[]),
    ...(!text(body.objective)?['objective']:[]),
    ...(!isNonemptyRecord(result.measurements)?['result.measurements']:[]),
    ...(!validPartition?['result.epistemicPartition']:[]),
  ];
  if(missing.length)return NextResponse.json({ok:false,error:'STRUCTURED_RESULT_CONTRACT_INCOMPLETE',missing},{status:400});
  const cycleId=text(body.cycleId);
  const preCycle=body.intakeMode==='PRE_CYCLE';
  if(body.intakeMode!==undefined&&!preCycle&&body.intakeMode!=='CYCLE_LINKED')return NextResponse.json({ok:false,error:'INVALID_RESULT_ADMISSION_MODE'},{status:400});
  if((preCycle&&body.cycleId!==undefined&&body.cycleId!==null)||(!preCycle&&!cycleId))return NextResponse.json({ok:false,error:'EXPLICIT_PRE_CYCLE_OR_EXISTING_CYCLE_REQUIRED'},{status:400});
  if(cycleId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cycleId))return NextResponse.json({ok:false,error:'INVALID_CYCLE_ID'},{status:400});
  const serialized=JSON.stringify(result);
  if(serialized.length>750_000)return NextResponse.json({ok:false,error:'structured_result_too_large',limitBytes:750000},{status:413});

  const project=await resolveExternalWorkProject(createServiceSupabaseClient(),auth.credential,body.projectId);
  if(!project.ok)return NextResponse.json({ok:false,error:project.error},{status:project.status});
  const {projectId,projectTenantId,attractorRefId}=project;
  const actorId=externalActor(auth.credential);
  const tenantId=auth.credential.tenantId??'sfi';
  const objectKey=text(object.objectKey)??text(object.id)??`object:${sha256(object)}`;
  const suppliedObjectHash=text(object.objectHash)??text(object.contentHash)??text(object.fingerprint);
  const objectHash=suppliedObjectHash??sha256({objectKey,kind:object.kind??null,name:object.name??null,mimeType:object.mimeType??null,sourceUrl:object.sourceUrl??null,assetRef:object.assetRef??null});
  const objectHashBasis=suppliedObjectHash?'CLIENT_CONTENT_FINGERPRINT':'REFERENCE_IDENTITY';
  // A receipt identifier must never be substituted for the lifecycle identity.
  const admissionMode=preCycle?'PRE_CYCLE':'CYCLE_LINKED';
  let openingEventId:string|null=null;
  if(cycleId){
    const admission=await readWritableCycle(cycleId,tenantId,objectKey);
    if(!admission.ok){
      const status=admission.error==='CYCLE_TENANT_NOT_AUTHORIZED'?403:
        ['CYCLE_OPENING_NOT_OBSERVED','CYCLE_OBJECT_IDENTITY_MISMATCH','CYCLE_ALREADY_CLOSED'].includes(admission.error)?409:503;
      return NextResponse.json({ok:false,error:admission.error},{status});
    }
    if(!boundWorkProjectMatches(admission.history.opened?.payload,project))return NextResponse.json({ok:false,error:'SFI_CYCLE_PROJECT_BINDING_MISSING_OR_MISMATCH'},{status:409});
    openingEventId=admission.openingId;
  }
  const intakeReceiptId=preCycle?randomUUID():null;
  const suppliedLineage=Array.isArray(body.lineage)?body.lineage.filter((v):v is string=>typeof v==='string'&&!!v.trim()).slice(0,98):[];
  const lineage=[...new Set([...(openingEventId?[openingEventId]:[]),projectId,objectHash,...suppliedLineage])];
  const suppliedConfidence=typeof body.confidence==='number'&&Number.isFinite(body.confidence)&&body.confidence>=0&&body.confidence<=1?body.confidence:null;
  if(body.confidence!==undefined&&body.confidence!==null&&suppliedConfidence===null)return NextResponse.json({ok:false,error:'INVALID_RESULT_CONFIDENCE'},{status:400});
  const event=await appendEpistemicEvent({
    eventName:'SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED',
    epistemicClass:'derived',
    confidence:suppliedConfidence??0,
    payload:{
      contract:'SFI-STRUCTURED-RESULT-1.2',
      admissionMode,openingEventId,intakeReceiptId,
      confidenceBasis:suppliedConfidence===null?'UNDECLARED_NOT_CALIBRATED':'CLIENT_DECLARED_NOT_CALIBRATED',
      storagePolicy:'REFERENCE_ONLY',
      rawObjectPersisted:false,
      actorId,tenantId,projectId,projectTenantId,attractorRefId,cycleId,objectKey,objectHash,objectHashBasis,
      question:typeof body.question==='string'?body.question:null,
      objective:typeof body.objective==='string'?body.objective:null,
      object,
      result,
      analyzer:body.analyzer&&typeof body.analyzer==='object'?sanitize(body.analyzer):null,
      receivedAt:new Date().toISOString(),
    },
    occurredAt:new Date().toISOString(),
    source:{sourceId:actorId,sourceType:'external_agent_structured_result'},
    logbookId:preCycle?`structured-intake:${intakeReceiptId}`:`structured-result:${cycleId}`,
    lineage,
  });
  if(!event.ok)return NextResponse.json(event,{status:500});
  const eventId=String(event.data.event_id??'');
  return NextResponse.json({
    ok:true,
    cycleId,projectId,projectTenantId,attractorRefId,admissionMode,openingEventId,intakeReceiptId,
    eventId,
    canonicalEventId:eventId,
    objectKey,
    objectHash,
    objectHashBasis,
    event:event.data,
    stored:{rawObject:false,structuredResult:true,storagePolicy:'REFERENCE_ONLY'},
    next:preCycle?'Pre-cycle candidate only. Use the evidence reference when opening a real cycle; this receipt is not a cycleId or RETURN.':'Use this canonical eventId for reread/lineage verification. Close a descriptive cycle on its explicit conclusion and limitations; require observed RETURN and contrast only for empirical/intervention/longitudinal closure.'
  },{status:201});
}
