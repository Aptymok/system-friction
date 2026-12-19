import { NextResponse } from 'next/server';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { AccessDeniedError, requireFounder, requireObjectOwner } from '@/lib/system/access/server';
import { createServiceSupabaseClient } from '@/runtime/supabase/server';
import { studioHfVideoConfigured, studioHfVideoModel, submitStudioHfVideo, inspectStudioHfVideo, type HfStudioVideoJob } from '@/lib/sfi/media/providers/huggingfaceVideoProvider';
import { buildStudioUploadDescriptor } from '@/lib/studio/multimodal/detect';
import { completeStudioSignedUpload, prepareStudioSignedUpload, STUDIO_OBJECT_BUCKET } from '@/lib/studio/multimodal/storage';
import { probeMediaBytes } from '@/lib/studio/multimodal/mediaRuntime';
import { observedVideoDuration, durationMatchesTarget } from '@/lib/studio/multimodal/videoDurationGate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
const destination = 'studio:video:hf-queue-v1';
type Context = { params: Promise<{id:string}> };
type Row = Record<string,unknown>;
function record(v:unknown): Row { return v && typeof v==='object' && !Array.isArray(v) ? v as Row : {}; }
function sign(owner:string, source:string, id:string, expected:number, job:HfStudioVideoJob) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('video_receipt_key_missing');
  return createHmac('sha256',key).update(JSON.stringify(['studio-video-v1',owner,source,id,expected,job.model,job.requestId,job.statusPath,job.query])).digest('hex');
}
function verify(signature:unknown, expected:string) {
  return typeof signature==='string' && /^[a-f0-9]{64}$/.test(signature) &&
    timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(expected,'hex'));
}
function publicJob(job:Row) {
  const p=record(job.payload);
  return {id:job.id,state:job.state,stage:p.stage,expectedSeconds:p.expectedSeconds,actualSeconds:p.actualSeconds,
    providerStatus:p.providerStatus,outputObjectId:p.outputObjectId,reason:p.reason,createdAt:job.created_at};
}
async function scope(ctx:Context) {
  // Spending authority remains Founder-only; even the Founder must own the source object.
  await requireFounder();
  const objectId=(await ctx.params).id;
  const {user,object}=await requireObjectOwner(objectId);
  if (object.owner_id!==user.id) throw new AccessDeniedError(403,'OWNER_REQUIRED','Own source object required.');
  return {objectId,ownerId:user.id,db:createServiceSupabaseClient()};
}
function denied(error:unknown) {
  if(error instanceof AccessDeniedError) return NextResponse.json({ok:false,error:error.code},{status:error.status});
  return NextResponse.json({ok:false,error:error instanceof Error?error.message:'VIDEO_PRODUCTION_FAILED'},{status:503});
}
export async function GET(_request:Request,ctx:Context) {
  try {
    const {objectId,ownerId,db}=await scope(ctx);
    const result=await db.from('studio_exports').select('id,state,payload,created_at').eq('object_id',objectId).eq('owner_id',ownerId).eq('destination',destination).order('created_at',{ascending:false}).limit(20);
    if(result.error) throw new Error('video_jobs_unavailable');
    return NextResponse.json({ok:true,configured:studioHfVideoConfigured(),model:studioHfVideoModel(),providerVerified:false,mode:'text-to-video',jobs:(result.data??[]).map(publicJob)});
  } catch(error) {return denied(error);}
}
export async function POST(request:Request,ctx:Context) {
  try {
    const {objectId,ownerId,db}=await scope(ctx);
    const body=record(await request.json().catch(()=>null));
    const id=typeof body.jobId==='string'?body.jobId:'';
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ok:false,error:'JOB_ID_REQUIRED'},{status:400});
    const read=async()=>db.from('studio_exports').select('*').eq('id',id).eq('object_id',objectId).eq('owner_id',ownerId).eq('destination',destination).maybeSingle();
    const existing=await read();
    if(existing.error) throw new Error('video_job_read_failed');
    const update=async(state:string,payload:Row)=>{
      const updated=await db.from('studio_exports').update({state,payload}).eq('id',id).eq('object_id',objectId).eq('owner_id',ownerId).eq('destination',destination).select('*').single();
      if(updated.error || !updated.data) throw new Error('video_job_receipt_write_failed');
      return NextResponse.json({ok:true,job:publicJob(updated.data)});
    };
    if(body.action==='submit') {
      if(existing.data) return NextResponse.json({ok:true,job:publicJob(existing.data)});
      const prompt=typeof body.prompt==='string'?body.prompt.trim():'';
      const expected=Number(body.expectedSeconds);
      if(body.costAuthorized!==true || !prompt || prompt.length>4000 || !Number.isFinite(expected) || expected<2 || expected>12) {
        return NextResponse.json({ok:false,error:'EXPLICIT_GENERATION_AUTHORIZATION_AND_2_TO_12_SECONDS_REQUIRED'},{status:400});
      }
      if(!studioHfVideoConfigured()) return NextResponse.json({ok:false,error:'VIDEO_PROVIDER_NOT_CONFIGURED'},{status:503});
      const base={stage:'SUBMITTING',expectedSeconds:expected,promptSha256:createHash('sha256').update(prompt).digest('hex'),model:studioHfVideoModel(),authorizedAt:new Date().toISOString(),conditioning:'TEXT_ONLY'};
      // Claim the id before making any billable external request. Repeated
      // submissions with this id never trigger another provider call.
      const created=await db.from('studio_exports').insert({id,owner_id:ownerId,object_id:objectId,label:'Studio generated video',state:'queued',destination,payload:base}).select('id').single();
      if(created.error) {
        const current=await read();
        if(current.data) return NextResponse.json({ok:true,job:publicJob(current.data)});
        throw new Error('video_job_claim_failed');
      }
      let job:HfStudioVideoJob;
      try { job=await submitStudioHfVideo(prompt,expected); }
      catch(error) {
        return update('blocked',{...base,stage:'SUBMISSION_UNCONFIRMED',reason:error instanceof Error?error.message:'provider_submit_failed'});
      }
      return update('running',{...base,stage:'WAITING',job,signature:sign(ownerId,objectId,id,expected,job)});
    }
    if(body.action!=='inspect' || !existing.data) return NextResponse.json({ok:false,error:'JOB_NOT_FOUND'},{status:404});
    const previous=existing.data;
    const payload=record(previous.payload);
    if(previous.state!=='running'||payload.stage!=='WAITING') return NextResponse.json({ok:true,job:publicJob(previous)});
    const expected=Number(payload.expectedSeconds);
    const job=payload.job as HfStudioVideoJob;
    if(!job || !verify(payload.signature,sign(ownerId,objectId,id,expected,job))) throw new Error('video_job_lineage_invalid');
    const provider=await inspectStudioHfVideo(job);
    if(provider.state==='WAITING') return NextResponse.json({ok:true,job:publicJob({...previous,payload:{...payload,providerStatus:provider.status}})});
    if(provider.state==='FAILED') return update('failed',{...payload,stage:'PROVIDER_FAILED',providerStatus:provider.status});
    // Claim the materialization step before storing. A repeat inspection cannot
    // publish a second object. An interrupted materialization remains visible.
    const claim=await db.from('studio_exports').update({payload:{...payload,stage:'MATERIALIZING'}}).eq('id',id).eq('owner_id',ownerId).eq('destination',destination).eq('state','running').eq('payload->>stage','WAITING').select('id').maybeSingle();
    if(claim.error) throw new Error('video_materialization_claim_failed');
    if(!claim.data) {const current=await read();return NextResponse.json({ok:true,job:publicJob(current.data??previous)});}
    let outputObjectId:string|null=null;
    try {
      const bytes=provider.bytes;
      if(!bytes) throw new Error('video_bytes_missing');
      const probe=await probeMediaBytes(bytes,'mp4');
      const video=probe.streams?.find(stream=>stream.codec_type==='video');
      const actual=observedVideoDuration(video?.duration,probe.format?.duration);
      if(!video || actual===null) throw new Error('video_duration_not_observed');
      const accepted=durationMatchesTarget(actual,expected);
      const hash=createHash('sha256').update(bytes).digest('hex');
      const source=await db.from('studio_objects').select('session_id').eq('id',objectId).eq('owner_id',ownerId).single();
      if(source.error) throw new Error('video_source_session_unavailable');
      const prepared=await prepareStudioSignedUpload({ownerId,sessionId:source.data.session_id,descriptor:buildStudioUploadDescriptor({
        fileName:'studio-render-'+id+'.mp4',mimeType:'video/mp4',sizeBytes:bytes.length,title:accepted?'Studio rendered video':'Studio partial / duration mismatch',
      }),metadata:{sourceObjectId:objectId,videoJobId:id,provider:'huggingface:fal-ai',model:job.model,checksumSha256:hash,expectedSeconds:expected,observedSeconds:actual,conditioning:'TEXT_ONLY',humanReview:'PENDING',durationAccepted:accepted}});
      outputObjectId=prepared.objectId;
      const stored=await db.storage.from(STUDIO_OBJECT_BUCKET).uploadToSignedUrl(prepared.storagePath,prepared.signedToken,bytes,{contentType:'video/mp4'});
      if(stored.error) throw new Error('video_storage_failed');
      await completeStudioSignedUpload(prepared.objectId,ownerId);
      return update(accepted?'complete':'blocked',{...payload,stage:accepted?'STORED_REVIEW_REQUIRED':'STORED_DURATION_MISMATCH',actualSeconds:actual,outputObjectId,checksumSha256:hash,providerStatus:provider.status});
    } catch(error) {
      return update('blocked',{...payload,stage:'MATERIALIZATION_FAILED',outputObjectId,reason:error instanceof Error?error.message:'video_materialization_failed'});
    }
  } catch(error) {return denied(error);}
}
