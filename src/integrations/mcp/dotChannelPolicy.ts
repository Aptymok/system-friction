import { projectExternalCognitivePeerResponse } from '../../agents/runtime/externalCognitivePeer';
import { canonicalFounderUserId, hasVerifiedEmail } from '../../root/system/access/founderAuthority';
import { findInstitutionalMember } from '../../root/system/access/institutionalMembers';

export const DOT_SCOPES = ['dot:read','dot:write'] as const;
export const DOT_RESOURCE_PATH = '/api/mcp/dot';
export const DOT_ISSUER_PATH = '/api/oauth/dot';
export const DOT_CLAUDE_CLIENT_IDS = ['https://claude.ai/oauth/mcp-oauth-client-metadata','https://claude.ai/api/oauth/mcp-oauth-client-metadata'] as const;
export function dotNativeClient(clientId:string) { return (DOT_CLAUDE_CLIENT_IDS as readonly string[]).includes(clientId); }
export function dotClientIdAllowed(clientId:string) { return clientId.startsWith('sfi_dcr_')||dotNativeClient(clientId); }
export function dotClientScopes(client:{source:string;clientId:string;allowedScopes:readonly string[]}) {
  if(client.source==='claude_cimd'&&dotNativeClient(client.clientId))return DOT_SCOPES;
  if(client.source==='dcr_stateless'&&client.allowedScopes.length&&client.allowedScopes.every(s=>(DOT_SCOPES as readonly string[]).includes(s)))return client.allowedScopes;
  return [];
}
export function dotRegistrationScopes(scope:unknown) {
  if(scope===undefined||scope===null||scope==='')return [...DOT_SCOPES];
  if(typeof scope!=='string')throw new Error('SFI_DOT_SCOPES_MUST_BE_EXCLUSIVE');
  const requested=[...new Set(scope.split(/\s+/).filter(Boolean))];
  if(!requested.length||!requested.every(s=>(DOT_SCOPES as readonly string[]).includes(s)))throw new Error('SFI_DOT_SCOPES_MUST_BE_EXCLUSIVE');
  return requested;
}
export const DOT_LOGBOOK = 'external-cognitive-peer:sfi-dot';
export const DOT_EVENT = 'SFI_EXTERNAL_COGNITIVE_PEER_RESPONSE_RECEIVED';
export const DOT_CONTRACT = 'SFI-DOT-COLLABORATION-1.0';
export const DOT_OBJECT_EVENT='SFI_DOT_SHARED_OBJECT_VERSION';
export type DotObject={id:string;version:string;capsuleSha256:string;title:string;reference:string;summary:string};
export function validateDotObject(value:unknown):DotObject|null{
 const x=value as Record<string,unknown>|null;
 if(!x||typeof x.id!=='string'||!/^SFI-[A-Z0-9-]{2,90}$/.test(x.id)||typeof x.version!=='string'||!/^\d+\.\d+\.\d+$/.test(x.version)||typeof x.capsuleSha256!=='string'||! /^[a-f0-9]{64}$/.test(x.capsuleSha256)||typeof x.title!=='string'||!x.title.trim()||x.title.length>250||typeof x.summary!=='string'||!x.summary.trim()||x.summary.length>12000||typeof x.reference!=='string'||x.reference.length>500)return null;
 try {const u=new URL(x.reference);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return null;}catch{return null;}
 return {id:x.id,version:x.version,capsuleSha256:x.capsuleSha256,title:x.title,reference:x.reference,summary:x.summary};
}
export function dotRole(user: {id?:string; email?:string|null; email_confirmed_at?:string|null; banned_until?:string|null; app_metadata?:Record<string,unknown>}|null|undefined) {
  if (!user?.id || !hasVerifiedEmail(user) || (user.banned_until && Date.parse(user.banned_until)>Date.now())) return null;
  if (canonicalFounderUserId({userId:user.id})===user.id) return 'founder' as const;
  const member=findInstitutionalMember(user.email);
  // Explicit admission to this collaboration channel, not every institutional operator.
  if (member?.email==='edwin.tzolkin@gmail.com') return 'studio-collaborator' as const;
  return null;
}
export function dotScopeRequest(scopes:readonly string[], resource:string|null, issuer:string) {
  if (!scopes.some(s=>s.startsWith('dot:'))) return 'NOT_DOT';
  if (!scopes.length || !scopes.every(s=>(DOT_SCOPES as readonly string[]).includes(s))) return 'DENY';
  if (resource && resource!==issuer+DOT_RESOURCE_PATH) return 'DENY';
  return 'DOT';
}
export function dotDcrCeiling(scopes:unknown, personal:readonly string[]) {
  if (!Array.isArray(scopes)||!scopes.some(s=>typeof s==='string'&&s.startsWith('dot:'))) return personal;
  if (!scopes.every(s=>typeof s==='string'&&(DOT_SCOPES as readonly string[]).includes(s))) throw new Error('SFI_DOT_SCOPES_MUST_BE_EXCLUSIVE');
  return DOT_SCOPES;
}
export function dotObjectMatches(x:unknown,object:DotObject|null) {
  const o=x as Record<string,unknown>|null;
  return !!object && !!o && o.objectId===object.id && o.version===object.version && o.capsuleHash===object.capsuleSha256;
}


// Keep discovery and admission in sync; cached/hand-built calls are validated here too.
// Only DOT uses this strict boundary; the shared ROOT projection retains its contract.
const nonblank = (maxLength:number) => ({type:'string',pattern:'\\S',maxLength});
const optionalText = (maxLength:number) => ({type:['string','null'],pattern:'\\S',maxLength});
const stringList = (maxItems:number) => ({type:'array',maxItems,items:nonblank(2000)});
const claimProperties = {
 statement:nonblank(6000),confidence:{type:['number','null'],minimum:0,maximum:1},
 evidenceRefs:stringList(100),uncertainty:optionalText(2000),
};
const hypothesisProperties = {...claimProperties,falsification:optionalText(4000),expectedSignals:stringList(40),contradictionSignals:stringList(40)};
const actionProperties = {action:nonblank(6000),rationale:optionalText(6000),authorityRequired:{type:'boolean'},reversible:{type:['boolean','null']},evidenceRefs:stringList(100)};
const structuredRows = (required:string, properties:Record<string,unknown>) => ({
 type:'array',maxItems:100,items:{type:'object',required:[required],properties,additionalProperties:false},
});
export const DOT_PEER_RESPONSE_SCHEMA = {
 type:'object',required:['summary'],additionalProperties:false,
 properties:{summary:nonblank(20000),claims:structuredRows('statement',claimProperties),
 hypotheses:structuredRows('statement',hypothesisProperties),rivalHypotheses:structuredRows('statement',hypothesisProperties),
 proposedActions:structuredRows('action',actionProperties),missingEvidence:stringList(100),limitations:stringList(100)},
};
type Schema = {type:string|string[];required?:string[];properties?:Record<string,unknown>;additionalProperties?:boolean;items?:unknown;maxItems?:number;maxLength?:number;pattern?:string;minimum?:number;maximum?:number};
function validateDotResponse(value:unknown,schema:Schema,path:string):{path:string;message:string}|null {
 const types=Array.isArray(schema.type)?schema.type:[schema.type];
 const kind=value===null?'null':Array.isArray(value)?'array':typeof value;
 if(!types.includes(kind))return {path,message:'Expected '+types.join(' or ')};
 if(kind==='string'){
  const v=value as string;
  if(schema.pattern&&!new RegExp(schema.pattern).test(v))return {path,message:'Expected nonblank text'};
  if(schema.maxLength!==undefined&&v.trim().length>schema.maxLength)return {path,message:'Text exceeds maximum length '+schema.maxLength};
 }else if(kind==='number'){
  const v=value as number;
  if(!Number.isFinite(v)||(schema.minimum!==undefined&&v<schema.minimum)||(schema.maximum!==undefined&&v>schema.maximum))return {path,message:'Number outside allowed range'};
 }else if(kind==='array'){
  const v=value as unknown[];
  if(schema.maxItems!==undefined&&v.length>schema.maxItems)return {path,message:'Array exceeds maximum '+schema.maxItems};
  for(let i=0;i<v.length;i++){const issue=validateDotResponse(v[i],schema.items as Schema,path+'['+i+']');if(issue)return issue;}
 }else if(kind==='object'){
  const v=value as Record<string,unknown>;
  for(const key of schema.required??[])if(!Object.hasOwn(v,key))return {path:path+'.'+key,message:'Required field; use '+key};
  for(const [key,item] of Object.entries(v)){
   if(!schema.properties||!Object.hasOwn(schema.properties,key)){if(schema.additionalProperties===false)return {path:path+'.'+key,message:'Unrecognized field'};continue;}
   const issue=validateDotResponse(item,schema.properties[key] as Schema,path+'.'+key);if(issue)return issue;
  }
 }
 return null;
}
export function admitDotPeerResponse(value:unknown){
 const issue=validateDotResponse(value,DOT_PEER_RESPONSE_SCHEMA,'response');
 if(issue)return {ok:false as const,...issue};
 const response=projectExternalCognitivePeerResponse(value);
 // Explicit null is unknown, not zero confidence. Correct only this channel.
 const input=value as Record<string,unknown>;
 for(const key of ['claims','hypotheses','rivalHypotheses'] as const){
  const original=input[key] as Array<Record<string,unknown>>|undefined;
  response[key].forEach((entry,index)=>{if(original?.[index]?.confidence===null)entry.confidence=null;});
 }
 return {ok:true as const,response};
}
