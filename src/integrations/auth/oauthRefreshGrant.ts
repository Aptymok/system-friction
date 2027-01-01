import 'server-only';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { hasVerifiedEmail, isConfiguredFounderIdentity } from '@/root/system/access/founderAuthority';
import { findInstitutionalMember } from '@/root/system/access/institutionalMembers';
import { canSfiOAuthClientAuthorizeSubject, type ResolvedSfiOAuthClient } from './oauthClientRegistry';
import { SFI_PERSONAL_SCOPES, SFI_ROOT_SCOPES } from './oauthConfig';
import { DOT_SCOPES,dotRole,dotScopeRequest,dotClientScopes } from '../mcp/dotChannelPolicy';
import { copilotCodeScopesAllowed } from './copilotCimd';

export function refreshTokenHash(token: string) { return createHash('sha256').update(token).digest('hex'); }
export function newRefreshToken(id: string = randomUUID()) {
  const token = `sfirt.v1.${id}.${randomBytes(32).toString('base64url')}`;
  return { id, token, hash: refreshTokenHash(token) };
}
export function parseRefreshToken(token: string) {
  const parsed = /^sfirt\.v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[A-Za-z0-9_-]{43}$/.exec(token);
  return parsed ? { id: parsed[1], hash: refreshTokenHash(token) } : null;
}
export function parseOAuthClientBasicAuth(value: string | null) {
  if (!value?.startsWith('Basic ')) return null;
  try {
    const decoded = Buffer.from(value.slice(6), 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    return separator < 0 ? null : { clientId: decoded.slice(0, separator), clientSecret: decoded.slice(separator + 1) };
  } catch { return null; }
}
function equalHash(left: string, right: string) {
  const a = Buffer.from(left), b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
export type RefreshGrant = {
 id: string; client_id: string; subject_id: string; actor_id: string; label: string | null;
 role: string; tenant_id: string; scopes: string[]; resource: string; token_hash: string;
 expires_at: string; revoked_at: string | null;
};
export function requestedRefreshScopes(granted: readonly string[], requested: string) {
 const scopes = requested ? [...new Set(requested.split(/\s+/).filter(Boolean))] : [...granted];
 return scopes.length && scopes.every(s => granted.includes(s)) ? scopes : null;
}
export function refreshPrincipalAllowed(grant: RefreshGrant, client: ResolvedSfiOAuthClient,
  user: { id: string; email?: string; banned_until?: string | null; email_confirmed_at?: string; confirmed_at?: string; app_metadata?: Record<string, unknown> }, profileRole: string, scopes: string[]) {
 if (grant.subject_id !== user.id || !hasVerifiedEmail(user) || (user.banned_until && Date.parse(user.banned_until)>Date.now())
   || !canSfiOAuthClientAuthorizeSubject(client,user.id)) return false;
 const dot=dotScopeRequest(scopes,grant.resource,new URL(grant.resource).origin);
 if(dot!=='NOT_DOT'||grant.resource.endsWith('/api/mcp/dot')){
  const ceiling=dotClientScopes(client);
  return dot==='DOT'&&grant.resource===new URL(grant.resource).origin+'/api/mcp/dot'&&Boolean(dotRole(user))&&grant.role==='personal_operator'
    &&grant.tenant_id===`user:${user.id}`&&scopes.every(s=>ceiling.includes(s));
 }
 if(scopes.some(s=>!client.allowedScopes.includes(s)))return false;
 const member=findInstitutionalMember(user.email);
 const dcr=client.source==='dcr_stateless';
 const root=!dcr && !member && ['root','system'].includes(profileRole.toLowerCase());
 const personal=dcr || (!root&&!member);
 const role=client.source==='copilot_cimd'?'agent':dcr?'personal_operator':root?'root_delegate':member?.external.role??'personal_operator';
 const tenant=personal?`user:${user.id}`:'sfi';
 if (grant.role!==role||grant.tenant_id!==tenant) return false;
 if(client.source==='copilot_cimd' && (!root||!isConfiguredFounderIdentity({userId:user.id}) || !copilotCodeScopesAllowed(scopes,new URL(grant.resource).origin,grant.resource))) return false;
 const ceiling=dcr?SFI_PERSONAL_SCOPES:root?SFI_ROOT_SCOPES:member?.external.scopes??SFI_PERSONAL_SCOPES;
 return scopes.every(s=>(ceiling as readonly string[]).includes(s));
}
export async function issueRefreshGrant(codeId: string, clientId: string, resource: string) {
 const created=newRefreshToken();
 const {data,error}=await createServiceSupabaseClient().rpc('sfi_oauth_issue_refresh',{p_code_id:codeId,p_client_id:clientId,p_id:created.id,p_hash:created.hash,p_resource:resource});
 if(error) throw error;
 return data===true?created.token:null;
}
export async function revokeRefreshGrant(token: string, clientId: string) {
 const parsed=parseRefreshToken(token); if(!parsed)return;
 const {error}=await createServiceSupabaseClient().rpc('sfi_oauth_revoke_refresh',{p_id:parsed.id,p_client_id:clientId,p_hash:parsed.hash});
 if(error) throw error;
}
export async function rotateRefreshGrant(input: {token:string; client:ResolvedSfiOAuthClient; scope:string; resource:string; origin:string}) {
 const parsed=parseRefreshToken(input.token); if(!parsed)return {status:'invalid' as const};
 const db=createServiceSupabaseClient();
 const {data,error}=await db.from('sfi_oauth_refresh_grants').select('id,client_id,subject_id,actor_id,label,role,tenant_id,scopes,resource,token_hash,expires_at,revoked_at')
  .eq('id',parsed.id).eq('client_id',input.client.clientId).maybeSingle();
 if(error)throw error;
 if(!data)return {status:'invalid' as const};
 const grant=data as RefreshGrant;
 if(grant.revoked_at||Date.parse(grant.expires_at)<=Date.now())return {status:'invalid' as const};
 const created=newRefreshToken(parsed.id);
 const rotate=async(scopes:string[],resource:string)=>{
   const {data,error}=await db.rpc('sfi_oauth_rotate_refresh',{p_id:parsed.id,p_client_id:input.client.clientId,p_hash:parsed.hash,p_new_hash:created.hash,p_scopes:scopes,p_resource:resource});
   if(error)throw error; return data;
 };
 if(!equalHash(grant.token_hash,parsed.hash)) {
   // Atomic RPC detects only known spent hashes and revokes their family.
   await rotate(grant.scopes,grant.resource);
   return {status:'invalid' as const};
 }
 if(new URL(grant.resource).origin!==input.origin || input.resource&&input.resource!==grant.resource)return {status:'invalid_target' as const};
 const scopes=requestedRefreshScopes(grant.scopes,input.scope); if(!scopes)return {status:'invalid_scope' as const};
 const {data:userData,error:userError}=await db.auth.admin.getUserById(grant.subject_id);
 if(userError){if(userError.status===404)return {status:'invalid' as const};throw userError;}
 if(!userData.user)return {status:'invalid' as const};
 const {data:profile,error:profileError}=await db.from('profiles').select('role').eq('user_id',grant.subject_id).maybeSingle();
 if(profileError)throw profileError;
 if(!profile||!refreshPrincipalAllowed(grant,input.client,userData.user,profile.role,scopes))return {status:'invalid' as const};
 if(await rotate(scopes,grant.resource)!=='rotated')return {status:'invalid' as const};
 return {status:'rotated' as const,grant:{...grant,scopes},token:created.token};
}
