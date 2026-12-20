import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const runtime='nodejs';
function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function clientIp(request: Request) {
  return request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || '';
}


function email(value:unknown){
  const text=typeof value==='string'?value.trim().toLowerCase():'';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)&&text.length<=320?text:null;
}

export async function POST(request:Request){
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  const address=email(body?.email);
  if(!address||body?.consent!==true)return NextResponse.json({ok:false,error:'A valid email address and explicit consent are required.'},{status:400});
  const db=createServiceSupabaseClient();
  const ip=clientIp(request);
  if(!ip)return NextResponse.json({ok:false,error:'Public intake rate admission is unavailable.'},{status:503});
  const admission=await db.rpc('sfi_admit_public_intake_request_v1',{
    p_channel:'newsletter',
    p_ip_hash:sha256(ip),
    p_email_hash:sha256(address),
  });
  if(admission.error)return NextResponse.json({ok:false,error:'Public intake rate admission is unavailable.'},{status:503});
  const decision=admission.data&&typeof admission.data==='object'?admission.data as Record<string,unknown>:null;
  if(!decision||decision.admitted!==true)return NextResponse.json({ok:false,error:'Public intake rate limit reached.'},{status:429});
  const result=await db.from('sfi_public_newsletter_subscribers').upsert({
    email:address,
    consent:true,
    source:typeof body?.source==='string'?body.source.slice(0,80):'PUBLIC',
    status:'ACTIVE',
    consented_at:new Date().toISOString(),
    updated_at:new Date().toISOString(),
  },{onConflict:'email'}).select('id').maybeSingle();
  if(result.error)return NextResponse.json({ok:false,error:'Subscription persistence is currently unavailable.'},{status:503});
  return NextResponse.json({ok:true},{status:201});
}
