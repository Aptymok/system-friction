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


const text=(value:unknown,max:number)=>typeof value==='string'?value.trim().slice(0,max):'';
function validEmail(value:string){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value.length<=320}

export async function POST(request:Request){
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  const name=text(body?.name,160),address=text(body?.email,320).toLowerCase(),subject=text(body?.subject,240),message=text(body?.message,6000);
  if(!name||!validEmail(address)||!subject||!message||body?.consent!==true)return NextResponse.json({ok:false,error:'Name, valid email, subject, message and explicit consent are required.'},{status:400});
  const db=createServiceSupabaseClient();
  const ip=clientIp(request);
  if(!ip)return NextResponse.json({ok:false,error:'Public intake rate admission is unavailable.'},{status:503});
  const admission=await db.rpc('sfi_admit_public_intake_request_v1',{
    p_channel:'contact',
    p_ip_hash:sha256(ip),
    p_email_hash:sha256(address),
  });
  if(admission.error)return NextResponse.json({ok:false,error:'Public intake rate admission is unavailable.'},{status:503});
  const decision=admission.data&&typeof admission.data==='object'?admission.data as Record<string,unknown>:null;
  if(!decision||decision.admitted!==true)return NextResponse.json({ok:false,error:'Public intake rate limit reached.'},{status:429});
  const result=await db.from('sfi_public_contact_submissions').insert({
    name,
    email:address,
    organization:text(body?.organization,200)||null,
    subject,
    message,
    consent:true,
    source:text(body?.source,80)||'PUBLIC',
    status:'RECEIVED',
  }).select('id').maybeSingle();
  if(result.error)return NextResponse.json({ok:false,error:'Contact persistence is currently unavailable.'},{status:503});
  return NextResponse.json({ok:true},{status:201});
}
