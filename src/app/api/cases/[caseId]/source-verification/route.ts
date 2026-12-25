import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { readCaseAuthorityRole } from '@/core/case-platform/integrity';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { sfiCaseApiFailure } from '@/core/case-platform/http';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{caseId:string}>}){
 try{
  const {user}=await requireAuthenticatedUser();
  if(!hasVerifiedEmail(user))throw new Error('SFI_SOURCE_AUDITOR_FORBIDDEN');
  const caseId=z.string().uuid().parse((await context.params).caseId);
  const a=await readCaseAuthorityRole(caseId,user.id);
  if(!['OWNER','ADMIN','AUDITOR'].includes(a.role))throw new Error('SFI_SOURCE_AUDITOR_FORBIDDEN');
  const declared=request.headers.get('content-length');
  if(declared!==null&&(!Number.isSafeInteger(Number(declared))||Number(declared)>2100000))return NextResponse.json({ok:false,error:'SOURCE_VERIFICATION_UPLOAD_LIMIT'},{status:413});
  const reader=request.body?.getReader();
  if(!reader)throw new Error('SFI_SOURCE_BYTES_INVALID');
  let total=0;const chunks:Uint8Array[]=[];
  try{while(true){const next=await reader.read();if(next.done)break;total+=next.value.byteLength;if(total>2100000){await reader.cancel();return NextResponse.json({ok:false,error:'SOURCE_VERIFICATION_UPLOAD_LIMIT'},{status:413});}chunks.push(next.value);}}finally{reader.releaseLock();}
  const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type')??''}}).formData(),objectId=z.string().uuid().parse(form.get('objectId')),file=form.get('file');
  if(!(file instanceof File)||file.size<1||file.size>2000000)return NextResponse.json({ok:false,error:'SOURCE_VERIFICATION_UPLOAD_LIMIT'},{status:413});
  // Compute from bytes actually received; never trust a submitted digest.
  const digest=createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex');
  const result=await createServiceSupabaseClient().rpc('sfi_verify_case_source_bytes_v1',{p_case:caseId,p_actor:user.id,p_object:objectId,p_observed_hash:digest,p_byte_count:file.size});
  if(result.error)throw new Error(result.error.message);
  return NextResponse.json({ok:true,receipt:result.data},{status:201,headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return sfiCaseApiFailure(error);}
}
