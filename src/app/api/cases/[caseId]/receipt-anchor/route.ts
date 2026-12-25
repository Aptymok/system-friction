import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { readCaseAuthorityRole } from '@/core/case-platform/integrity';
import { observeZenodoCommitment } from '@/core/case-platform/receiptAnchor';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { sfiCaseApiFailure } from '@/core/case-platform/http';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{caseId:string}>}){
 try{
  const {user}=await requireAuthenticatedUser();
  if(!hasVerifiedEmail(user))throw new Error('SFI_ANCHOR_FORBIDDEN');
  const caseId=z.string().uuid().parse((await context.params).caseId);
  const a=await readCaseAuthorityRole(caseId,user.id);
  if(!['OWNER','ADMIN','AUDITOR'].includes(a.role))throw new Error('SFI_ANCHOR_FORBIDDEN');
  const body=z.object({receiptId:z.string().uuid(),recordId:z.string().regex(/^\d{1,18}$/)}).strict().parse(await request.json());
  const db=createServiceSupabaseClient();
  const r=await db.from('sfi_case_audit_events').select('context').eq('id',body.receiptId).eq('case_id',caseId).eq('tenant_id',a.tenantId).in('action',['CASE_ACTION_DECISION_SIGNED','CASE_EVIDENCE_REMOVAL_DECIDED','CASE_SOURCE_BYTES_VERIFIED']).maybeSingle();
  if(r.error||!r.data)throw new Error('SFI_ANCHOR_RECEIPT_NOT_FOUND');
  const hash=z.string().regex(/^[a-f0-9]{64}$/).parse(r.data.context?.receiptHash);
  const observed=await observeZenodoCommitment(body.recordId,hash);
  const result=await db.rpc('sfi_record_case_receipt_anchor_v1',{p_case:caseId,p_actor:user.id,p_receipt:body.receiptId,p_hash:hash,p_record:observed.recordId,p_doi:observed.doi,p_record_created_at:observed.recordCreatedAt,p_file_sha256:observed.fileSha256});
  if(result.error)throw new Error(result.error.message);
  return NextResponse.json({ok:true,anchor:result.data},{status:201,headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return sfiCaseApiFailure(e);}
}
