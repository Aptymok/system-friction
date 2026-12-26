import {NextRequest,NextResponse} from 'next/server';
import {requireRootActor} from '@/root/server';
import {appendInstitutionalQuestionAnswer,verifyInstitutionalQuestionWithClaim,readVerifiedFounderAnswers} from '@/agents/runtime/agentQuestionResponse';
import {createServiceSupabaseClient} from '@/integrations/supabase/server';
export const dynamic='force-dynamic';
export async function GET(request:NextRequest){
 const gate=await requireRootActor('root.cognitive-runtime.questions.read');if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status});
 const db=createServiceSupabaseClient(),id=request.nextUrl.searchParams.get('questionEventId');
 if(!id)return NextResponse.json({ok:false,error:'QUESTION_EVENT_ID_REQUIRED'},{status:400});
 const r=await db.from('epistemic_events').select('*').eq('event_id',id).maybeSingle();
 if(r.error)return NextResponse.json({ok:false,error:'QUESTION_READ_FAILED'},{status:503});
 const question=await verifyInstitutionalQuestionWithClaim(r.data,async claimId=>{const claim=await db.from('epistemic_events').select('*').eq('event_id',claimId).maybeSingle();if(claim.error)return null;return claim.data;});
 if(!question)return NextResponse.json({ok:false,error:'QUESTION_NOT_VERIFIED_IN_SCOPE'},{status:404});
 try{const answers=await readVerifiedFounderAnswers({identity:question.identity,questionEventId:question.eventId,cutoff:new Date().toISOString(),limit:20});return NextResponse.json({ok:true,question,answers},{headers:{'Cache-Control':'private, no-store'}});}catch{return NextResponse.json({ok:false,error:'QUESTION_ANSWER_HISTORY_UNAVAILABLE'},{status:503});}
}
export async function POST(request:NextRequest){
 const gate=await requireRootActor('root.cognitive-runtime.questions.answer');if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status});
 const value=await request.json().catch(()=>null);
 if(!value||typeof value!=='object'||typeof value.questionEventId!=='string'||typeof value.answer!=='string'||value.language!=='en')return NextResponse.json({ok:false,error:'QUESTION_RESPONSE_INPUT_INVALID'},{status:400});
 try{const receipt=await appendInstitutionalQuestionAnswer({questionEventId:value.questionEventId,answer:value.answer,language:'en',actorId:gate.ctx.user.id});return NextResponse.json({ok:true,receipt});}
 catch(e){const error=e instanceof Error?e.message:'QUESTION_RESPONSE_FAILED';return NextResponse.json({ok:false,error},{status:error==='QUESTION_NOT_VERIFIED_IN_SCOPE'?404:error==='QUESTION_RESPONSE_INPUT_INVALID'?400:error==='QUESTION_ANSWER_ACTOR_NOT_DISTINCT'?403:409});}
}
