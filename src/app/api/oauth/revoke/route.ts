import { NextRequest, NextResponse } from 'next/server';
import { isSfiOAuthRefreshEnabled } from '@/integrations/auth/oauthConfig';
import { resolveSfiOAuthClient, validateSfiOAuthClientSecret } from '@/integrations/auth/oauthClientRegistry';
import { parseOAuthClientBasicAuth, revokeRefreshGrant } from '@/integrations/auth/oauthRefreshGrant';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'no-store',Pragma:'no-cache'};
export async function POST(req:NextRequest) {
 if(!isSfiOAuthRefreshEnabled())return NextResponse.json({error:'unsupported_token_type'},{status:400,headers});
 const form=await req.formData().catch(()=>null);
 if(!form)return NextResponse.json({error:'invalid_request'},{status:400,headers});
 const basic=parseOAuthClientBasicAuth(req.headers.get('authorization'));
 const id=String(form.get('client_id')||basic?.clientId||'').trim();
 const secret=String(form.get('client_secret')||basic?.clientSecret||'').trim();
 try {
  const client=await resolveSfiOAuthClient(id);
  if(!client||!validateSfiOAuthClientSecret(client,secret))return NextResponse.json({error:'invalid_client'},{status:401,headers});
  await revokeRefreshGrant(String(form.get('token')||''),id);
  return new NextResponse(null,{status:200,headers});
 }catch{return NextResponse.json({error:'temporarily_unavailable'},{status:503,headers});}
}
