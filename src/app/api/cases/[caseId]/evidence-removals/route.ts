import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { assertTenantAccess } from '@/core/case-platform/repository';
import { approvalMaterial, configuredRemovalTrust, publicKeyFingerprint, verifyRemovalApproval } from '@/core/case-platform/evidenceRemoval';
import { sfiCaseApiFailure } from '@/core/case-platform/http';

export const dynamic='force-dynamic';
export const runtime='nodejs';
type Context={params:Promise<{caseId:string}>};
const headers={'Cache-Control':'private, no-store'};
const schema=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('request'),objectId:z.string().uuid(),reason:z.string().trim().min(1).max(1000)}).strict(),
 z.object({operation:z.literal('prepare'),requestId:z.string().uuid(),decision:z.enum(['APPROVE','DENY']),justification:z.string().trim().min(1).max(1000)}).strict(),
 z.object({operation:z.literal('decide'),requestId:z.string().uuid(),decision:z.enum(['APPROVE','DENY']),justification:z.string().trim().min(1).max(1000),signature:z.string().regex(/^[A-Za-z0-9_-]{86}$/)}).strict(),
]);
async function access(context:Context){
 const {user}=await requireAuthenticatedUser();
 if(!hasVerifiedEmail(user))throw new Error('SFI_REMOVAL_VERIFIED_EMAIL_REQUIRED');
 const caseId=z.string().uuid().parse((await context.params).caseId);
 const db=createServiceSupabaseClient();
 const c=await db.from('sfi_cases').select('tenant_id').eq('id',caseId).is('deleted_at',null).maybeSingle();
 if(c.error||!c.data)throw new Error('SFI_CASE_NOT_FOUND');
 const tenantId=String(c.data.tenant_id),role=await assertTenantAccess(tenantId,user.id,'READ');
 return {db,caseId,tenantId,user,role};
}
async function requestPacket(a:Awaited<ReturnType<typeof access>>,requestId:string){
 const r=await a.db.from('sfi_case_audit_events').select('context').eq('id',requestId).eq('case_id',a.caseId).eq('tenant_id',a.tenantId).eq('action','CASE_EVIDENCE_REMOVAL_REQUESTED').maybeSingle();
 if(r.error||!r.data)throw new Error('SFI_REMOVAL_REQUEST_NOT_FOUND');
 return r.data.context as Record<string,unknown>;
}
export async function POST(request:Request,context:Context){
 try{
  const a=await access(context),body=schema.parse(await request.json());
  if(body.operation==='request'){
   const r=await a.db.rpc('sfi_request_case_evidence_removal_v1',{p_case:a.caseId,p_requester:a.user.id,p_object:body.objectId,p_reason:body.reason});
   if(r.error)throw new Error(r.error.message);
   return NextResponse.json({ok:true,request:r.data,scope:'CASE_OBJECT_ONLY',removed:false},{status:201,headers});
  }
  if(!['OWNER','ADMIN'].includes(a.role))throw new Error('SFI_REMOVAL_APPROVER_FORBIDDEN');
  const packet=await requestPacket(a,body.requestId);
  if(packet.requestedBy===a.user.id)throw new Error('SFI_REMOVAL_DISTINCT_APPROVER_REQUIRED');
  if(body.operation==='prepare'){
   const keyId=publicKeyFingerprint(configuredRemovalTrust()[a.user.id]);
   return NextResponse.json({ok:true,request:packet,keyId,signedBytes:approvalMaterial(packet,a.user.id,body.decision,body.justification,keyId),scope:'CASE_OBJECT_ONLY'},{headers});
  }
  const verified=verifyRemovalApproval({request:packet,approverId:a.user.id,decision:body.decision,justification:body.justification,signature:body.signature,trust:configuredRemovalTrust()});
  const r=await a.db.rpc('sfi_decide_case_evidence_removal_v1',{p_case:a.caseId,p_approver:a.user.id,p_request:body.requestId,p_signed_utf8:verified.signedBytes,p_signature:body.signature,p_public_key:verified.publicKey,p_key_id:verified.keyId});
  if(r.error)throw new Error(r.error.message);
  return NextResponse.json({ok:true,receipt:r.data,scope:'CASE_OBJECT_ONLY',externalAnchor:'NOT_ESTABLISHED',otherCopies:'NOT_VERIFIED'},{headers});
 }catch(e){return sfiCaseApiFailure(e);}
}

export async function GET(request:Request,context:Context){
 try{
  const a=await access(context),id=z.string().uuid().parse(new URL(request.url).searchParams.get('requestId'));
  const packet=await requestPacket(a,id);
  if(packet.requestedBy!==a.user.id&&!['OWNER','ADMIN'].includes(a.role))throw new Error('SFI_REMOVAL_READ_FORBIDDEN');
  const r=await a.db.from('sfi_case_audit_events').select('id,context').eq('case_id',a.caseId).eq('tenant_id',a.tenantId).eq('action','CASE_EVIDENCE_REMOVAL_DECIDED').contains('context',{requestId:id}).maybeSingle();
  if(r.error)throw new Error('SFI_REMOVAL_RECEIPT_READ_FAILED');
  return NextResponse.json({ok:true,request:packet,receipt:r.data?.context??null,scope:'CASE_OBJECT_ONLY'},{headers});
 }catch(e){return sfiCaseApiFailure(e);}
}
