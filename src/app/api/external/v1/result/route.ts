import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { authorizeExternalRequest, externalActor, externalAuthError } from '@/integrations/auth/externalAuth';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { readWritableCycle } from '@/core/cycle/universalSignalCycle';
import { sha256 } from '@/core/operational/common';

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

export async function POST(req:Request){
  const auth=authorizeExternalRequest(req,'lab:write');
  if(!auth.credential)return NextResponse.json(externalAuthError(auth,'lab:write'),{status:401});
  const body=await req.json().catch(()=>({})) as Row;
  const object=body.object&&typeof body.object==='object'&&!Array.isArray(body.object)?sanitize(body.object) as Row:null;
  const result=body.result&&typeof body.result==='object'&&!Array.isArray(body.result)?sanitize(body.result) as Row:null;
  if(!object||!result)return NextResponse.json({ok:false,error:'object_and_structured_result_required'},{status:400});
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
    openingEventId=admission.openingId;
  }
  const intakeReceiptId=preCycle?randomUUID():null;
  const suppliedLineage=Array.isArray(body.lineage)?body.lineage.filter((v):v is string=>typeof v==='string'&&!!v.trim()).slice(0,98):[];
  const lineage=[...new Set([...(openingEventId?[openingEventId]:[]),objectHash,...suppliedLineage])];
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
      actorId,tenantId,cycleId,objectKey,objectHash,objectHashBasis,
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
    cycleId,admissionMode,openingEventId,intakeReceiptId,
    eventId,
    canonicalEventId:eventId,
    objectKey,
    objectHash,
    objectHashBasis,
    event:event.data,
    stored:{rawObject:false,structuredResult:true,storagePolicy:'REFERENCE_ONLY'},
    next:preCycle?'Pre-cycle candidate only. Use the evidence reference when opening a real cycle; this receipt is not a cycleId or RETURN.':'Use this canonical eventId for reread/lineage verification. Keep the cycle open until an observed return is contrasted and closure conditions are satisfied.'
  },{status:201});
}
