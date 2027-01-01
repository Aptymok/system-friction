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
