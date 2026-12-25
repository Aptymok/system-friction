import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { prepareCaseActionDecision, decideCaseActionProposal } from '@/core/case-platform/actionRepository';
import { sfiCaseApiFailure } from '@/core/case-platform/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const schema = z.object({ decision: z.enum(['APPROVE','REJECT']), rationale: z.string().trim().min(1).max(4000), operation:z.enum(['prepare','decide']),signature:z.string().regex(/^[A-Za-z0-9_-]{86}$/).optional() }).strict();
type RouteContext = { params: Promise<{ caseId: string; proposalId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { user } = await requireAuthenticatedUser();
    if(!hasVerifiedEmail(user))throw new Error('SFI_CASE_ACTION_AUTHORITY_REQUIRED');
    const { caseId, proposalId } = await context.params;
    const body = schema.parse(await request.json());
    const input={caseId,proposalId,userId:user.id,decision:body.decision,rationale:body.rationale};
    if(body.operation==='prepare')return NextResponse.json({ok:true,...await prepareCaseActionDecision(input)},{headers:{'Cache-Control':'private, no-store'}});
    if(!body.signature)throw new Error('SFI_CASE_ACTION_SIGNATURE_REQUIRED');
    const result=await decideCaseActionProposal({...input,signature:body.signature});
    return NextResponse.json({ok:true,...result,humanTenantAuthority:true,rootAddressed:false},{headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    return sfiCaseApiFailure(error);
  }
}
