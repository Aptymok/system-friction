import { createHash } from 'node:crypto';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { authorizeExternalRequest } from '@/integrations/auth/externalAuth';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { findForbiddenCognitivePeerKey,projectExternalCognitivePeerResponse,projectExternalCognitivePeerModel } from '@/agents/runtime/externalCognitivePeer';
import { DOT_CONTRACT,DOT_EVENT,DOT_LOGBOOK,DOT_OBJECT_EVENT,DOT_SCOPES,dotClientIdAllowed,dotObjectMatches,dotRole,validateDotObject } from '@/integrations/mcp/dotChannelPolicy';

export const dynamic='force-dynamic'; export const runtime='nodejs'; export const maxDuration=30;
const tools=[
 {name:'sfi_dot_register_object',description:'Founder-only: register an authorized shared research object version as a declared reference. Never admit evidence or publish documents. Append-only.',inputSchema:{type:'object',required:['id','version','capsuleSha256','title','reference','summary'],properties:{id:{type:'string'},version:{type:'string'},capsuleSha256:{type:'string'},title:{type:'string'},reference:{type:'string'},summary:{type:'string'}},additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}},
 {name:'sfi_dot_read',description:'Read bounded SFI_DOT shared object/version, current authenticated participant role and paginated peer proposals. No private memories or ROOT data.',inputSchema:{type:'object',properties:{afterSequence:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:50}},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'sfi_dot_propose',description:'Append one inferred cognitive-peer contribution to the exact current shared object, with independently attributed OAuth identity. Not a governance decision, evidence admission or RETURN.',inputSchema:{type:'object',required:['objectId','version','capsuleHash','task','response'],properties:{objectId:{type:'string'},version:{type:'string'},capsuleHash:{type:'string'},task:{type:'object',properties:{question:{type:'string'},objective:{type:'string'}}},response:{type:'object',required:['summary'],properties:{summary:{type:'string'},claims:{type:'array',items:{type:'object'}},hypotheses:{type:'array',items:{type:'object'}},rivalHypotheses:{type:'array',items:{type:'object'}},proposedActions:{type:'array',items:{type:'object'}},missingEvidence:{type:'array',items:{type:'string'}},limitations:{type:'array',items:{type:'string'}}}},model:{type:'object'},lineage:{type:'array',items:{type:'string'}}},additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}}
];
function row(v:unknown):Record<string,unknown>{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};}
function text(v:unknown,max=2000){return typeof v==='string'?v.trim().slice(0,max):'';}
function reply(id:unknown,result:unknown,status=200,extra:Record<string,string>={}){
 return Response.json({jsonrpc:'2.0',id,result},{status,headers:{'Cache-Control':'no-store',...extra}});
}
function result(id:unknown,body:unknown,isError=false,status=200,extra:Record<string,string>={}){
 return reply(id,{content:[{type:'text',text:JSON.stringify(body)}],isError,...(extra['WWW-Authenticate']?{_meta:{'mcp/www_authenticate':[extra['WWW-Authenticate']]}}:{})},status,extra);
}
function stableObjectEventId(objectId:string,version:string){const d=createHash('sha256').update(DOT_LOGBOOK+':'+objectId+':'+version).digest('hex');return d.slice(0,8)+'-'+d.slice(8,12)+'-5'+d.slice(13,16)+'-8'+d.slice(17,20)+'-'+d.slice(20,32);}
function challenge(req:Request,scope:string){return {'WWW-Authenticate':`Bearer resource_metadata="${new URL(req.url).origin}/.well-known/oauth-protected-resource/api/mcp/dot", scope="${scope}"`};}
export function GET(req:Request){return new Response(null,{status:401,headers:challenge(req,'dot:read')});}
export async function POST(req:Request){
 const msg=row(await req.json().catch(()=>null));const id=msg.id??null;const method=msg.method;
 if(method==='initialize')return reply(id,{protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(String(row(msg.params).protocolVersion))?row(msg.params).protocolVersion:'2025-11-25',serverInfo:{name:'SFI_DOT',version:'1.0.0'},capabilities:{tools:{}}});
 if(method==='notifications/initialized')return new Response(null,{status:202});
 if(method==='tools/list')return reply(id,{tools});
 if(method==='ping')return reply(id,{});
 if(method!=='tools/call')return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}},{status:404});
 const params=row(msg.params);const name=params.name;if(name!=='sfi_dot_read'&& name!=='sfi_dot_propose'&& name!=='sfi_dot_register_object')return result(id,{ok:false,error:'DOT_TOOL_NOT_ALLOWED'},true);
 const scope=name==='sfi_dot_read'?'dot:read':'dot:write';
 const auth=authorizeExternalRequest(req,scope);
 if(!auth.credential)return result(id,{ok:false,error:'AUTH_REQUIRED'},true,401,challenge(req,scope));
 const c=auth.credential;
 // OAuth only; exclusive scopes prevent lateral authority. Verify membership on every call, not only token grant.
 if(c.authMethod!=='oauth'||!c.subjectId||!c.clientId||!dotClientIdAllowed(c.clientId)||c.tenantId!==`user:${c.subjectId}`||!c.scopes?.length||!c.scopes.every(s=>(DOT_SCOPES as readonly string[]).includes(s)))return result(id,{ok:false,error:'DOT_EXCLUSIVE_OAUTH_REQUIRED'},true,403);
 if(!c.scopes.includes('dot:read'))return result(id,{ok:false,error:'DOT_READ_SCOPE_REQUIRED'},true,403,challenge(req,'dot:read dot:write'));
 try {
  const db=createServiceSupabaseClient();
  const u=await db.auth.admin.getUserById(c.subjectId);
  const role=dotRole(u.data.user);
  if(u.error||!role||u.data.user?.id!==c.subjectId)return result(id,{ok:false,error:'DOT_CHANNEL_ACCESS_DENIED'},true,403);
  const participantId=createHash('sha256').update('sfi-dot:'+c.subjectId).digest('hex');
  const args=row(params.arguments);
  const objects=await db.from('epistemic_events').select('event_id,sequence,payload,hash_self').eq('logbook_id',DOT_LOGBOOK).eq('event_name',DOT_OBJECT_EVENT).order('sequence',{ascending:false}).limit(1);
  if(objects.error)return result(id,{ok:false,error:'DOT_OBJECT_READ_FAILED'},true,503);
  const object=validateDotObject(row(objects.data?.[0]?.payload).object);
  if(name==='sfi_dot_register_object'){
   if(role!=='founder')return result(id,{ok:false,error:'FOUNDER_REQUIRED'},true,403);
   const candidate=validateDotObject(args);
   if(!candidate)return result(id,{ok:false,error:'INVALID_SHARED_OBJECT'},true);
   const seen=await db.from('epistemic_events').select('event_id,payload').eq('logbook_id',DOT_LOGBOOK).eq('event_name',DOT_OBJECT_EVENT).contains('payload',{object:{id:candidate.id,version:candidate.version}}).limit(1);
   if(seen.error)return result(id,{ok:false,error:'DOT_OBJECT_LOOKUP_FAILED'},true,503);
   if(seen.data?.length)return result(id,{ok:false,error:'OBJECT_VERSION_EXISTS',eventId:seen.data[0].event_id},true);
   const write=await appendEpistemicEvent({eventId:stableObjectEventId(candidate.id,candidate.version),eventName:DOT_OBJECT_EVENT,epistemicClass:'declared',confidence:null,logbookId:DOT_LOGBOOK,source:{sourceId:participantId,sourceType:'external_cognitive_peer'},lineage:[candidate.capsuleSha256],uncertainty:'Declared shared reference; verify original bytes before making evidence claims.',occurredAt:new Date().toISOString(),returnMode:'receipt',payload:{contract:DOT_CONTRACT,participantId,role,object:candidate}});
   if(!write.ok)return result(id,{ok:false,error:'DOT_OBJECT_APPEND_FAILED'},true,503);
   return result(id,{ok:true,eventId:write.data.event_id,epistemicClass:'DECLARED',object:candidate});
  }

  if(name==='sfi_dot_read'){
   const rawAfter=args.afterSequence??0, rawLimit=args.limit??25;
   if(!Number.isSafeInteger(rawAfter)||Number(rawAfter)<0||!Number.isSafeInteger(rawLimit)||Number(rawLimit)<1||Number(rawLimit)>50)return result(id,{ok:false,error:'INVALID_PAGE'},true);
   const read=await db.from('epistemic_events').select('event_id,sequence,hash_self,epistemic_class,payload,occurred_at').eq('logbook_id',DOT_LOGBOOK).eq('event_name',DOT_EVENT).gt('sequence',Number(rawAfter)).order('sequence',{ascending:true}).limit(Number(rawLimit)+1);
   if(read.error)return result(id,{ok:false,error:'DOT_CHANNEL_READ_FAILED'},true,503);
   const rows=(read.data??[]).slice(0,Number(rawLimit));
   return result(id,{ok:true,contract:DOT_CONTRACT,principal:{role,participantId},object,contributions:rows.map(e=>({eventId:e.event_id,sequence:e.sequence,hash:e.hash_self,epistemicClass:e.epistemic_class,occurredAt:e.occurred_at,contribution:row(e.payload)})),nextAfter:rows.at(-1)?.sequence??rawAfter,hasMore:(read.data??[]).length>rows.length,boundary:'INFERRED contributions only; no ROOT, canon or private memories.'});
  }
  if(!dotObjectMatches(args,object)||findForbiddenCognitivePeerKey(args))return result(id,{ok:false,error:'OBJECT_VERSION_OR_AUTHORITY_MISMATCH',object},true);
  if(!object)return result(id,{ok:false,error:'SHARED_OBJECT_PENDING'},true);
  const task=row(args.task),response=projectExternalCognitivePeerResponse(args.response);
  if(!response.summary||(!text(task.question)&&!text(task.objective)))return result(id,{ok:false,error:'TASK_AND_SUMMARY_REQUIRED'},true);
  const refs=Array.isArray(args.lineage)?args.lineage.filter(x=>typeof x==='string').slice(0,40).map(x=>text(x,256)):[];
  const event=await appendEpistemicEvent({eventName:DOT_EVENT,epistemicClass:'inferred',confidence:null,logbookId:DOT_LOGBOOK,source:{sourceId:participantId,sourceType:'external_cognitive_peer'},lineage:[object.capsuleSha256,...refs],uncertainty:'Peer inference; independent evidence and review required.',occurredAt:new Date().toISOString(),returnMode:'receipt',payload:{contract:DOT_CONTRACT,objectId:object.id,version:object.version,capsuleHash:object.capsuleSha256,participantId,role,task:{question:text(task.question),objective:text(task.objective)},model:projectExternalCognitivePeerModel(args.model),response}});
  if(!event.ok)return result(id,{ok:false,error:'DOT_APPEND_FAILED'},true,503);
  return result(id,{ok:true,eventId:event.data.event_id,epistemicClass:'INFERRED',participantId,object,authorityExpanded:false});
 }catch{return result(id,{ok:false,error:'DOT_CHANNEL_UNAVAILABLE'},true,503);}
}
