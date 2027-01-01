import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { newRefreshToken, parseRefreshToken, requestedRefreshScopes, refreshPrincipalAllowed, type RefreshGrant } from './oauthRefreshGrant';
import { authorizeExternalRequest, externalOAuthChallengeError } from './externalAuth';
import { mintExternalAccessToken } from './externalSessionToken';
import type { ResolvedSfiOAuthClient } from './oauthClientRegistry';

const origin='https://www.systemfriction.org';
const client:ResolvedSfiOAuthClient={clientId:'client-1',name:'test',redirectUris:['https://example.test/callback'],allowedScopes:['observe','execute'],audience:'OWNER_ONLY',ownerId:'u1',source:'registry'};
const grant:RefreshGrant={id:'g1',client_id:client.clientId,subject_id:'u1',actor_id:'actor',label:null,role:'root_delegate',tenant_id:'sfi',scopes:['observe'],resource:origin,token_hash:'',expires_at:'',revoked_at:null};
const user={id:'u1',email:'test@example.test',email_confirmed_at:'2026-01-01T00:00:00Z'};
test('random tokens only persist hashes and rotate without expanding scope or identity',()=>{
 const token=newRefreshToken(); const replacement=newRefreshToken(token.id);
 assert.notEqual(token.token,replacement.token);assert.notEqual(token.hash,replacement.hash);
 assert.deepEqual(parseRefreshToken(token.token),{id:token.id,hash:token.hash});assert.equal(parseRefreshToken('garbage'),null);
 assert.deepEqual(requestedRefreshScopes(['observe','execute'],'observe'),['observe']);assert.equal(requestedRefreshScopes(['observe'],'execute'),null);
 assert.equal(refreshPrincipalAllowed(grant,client,user,'root',['observe']),true);
 assert.equal(refreshPrincipalAllowed(grant,client,user,'operator',['observe']),false);
 assert.equal(refreshPrincipalAllowed(grant,{...client,ownerId:'another'},user,'root',['observe']),false);
 assert.equal(refreshPrincipalAllowed(grant,client,{id:'u1'},'root',['observe']),false);
 assert.equal(refreshPrincipalAllowed(grant,client,{...user,banned_until:'2099-01-01'},'root',['observe']),false);
});
test('bearer challenge distinguishes missing, invalid and insufficient privileged scopes',()=>{
 const prev=process.env.SFI_EXTERNAL_SESSION_SECRET;
 try {process.env.SFI_EXTERNAL_SESSION_SECRET='test-only-signing-secret';
 const route=origin+'/api/mcp/authenticated';
 const request=(token?:string)=>new Request(route,{headers:token?{Authorization:`Bearer ${token}`}:{}});
 assert.equal(externalOAuthChallengeError(authorizeExternalRequest(request(),'observe')),undefined);
 assert.equal(externalOAuthChallengeError(authorizeExternalRequest(request('invalid-token'),'observe')),'invalid_token');
 const token=mintExternalAccessToken({subjectId:'u1',actorId:'a1',clientId:'c',role:'agent',scopes:['observe']});
 assert.equal(externalOAuthChallengeError(authorizeExternalRequest(request(token),'execute')),'insufficient_scope');
 assert.ok(authorizeExternalRequest(request(token),'observe').credential);
 }finally{if(prev===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=prev;}
});
test('local PostgreSQL migration: atomic code consume, client/resource/scope binding, replay, expiry, revocation and RLS',async()=>{
 const db=new PGlite();
 try {
 await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 await db.exec(readFileSync('supabase/migrations/20260822214500_create_sfi_oauth_authorization_codes.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261231145000_oauth_refresh_rotation.sql','utf8'));
 const make=async()=>{
  const code=await db.query<{id:string}>(`insert into sfi_oauth_authorization_codes(code_hash,client_id,redirect_uri,subject_id,actor_id,scopes,expires_at,resource) values(gen_random_uuid()::text,'client-1','https://example.test/callback',gen_random_uuid(),'actor',array['observe','execute'],now()+interval '2 min',$1) returning id`,[origin]);
  return {code:code.rows[0].id, token:newRefreshToken()};
 };
 const issue=async(code:string,token:ReturnType<typeof newRefreshToken>)=>(await db.query<{sfi_oauth_issue_refresh:boolean}>('select sfi_oauth_issue_refresh($1,$2,$3,$4,$5)',[code,'client-1',token.id,token.hash,origin])).rows[0].sfi_oauth_issue_refresh;
 const rotate=async(token:ReturnType<typeof newRefreshToken>,next:ReturnType<typeof newRefreshToken>,scope=['observe'],resource=origin,cid='client-1')=>(await db.query<{sfi_oauth_rotate_refresh:string}>('select sfi_oauth_rotate_refresh($1,$2,$3,$4,$5,$6)',[token.id,cid,token.hash,next.hash,scope,resource])).rows[0].sfi_oauth_rotate_refresh;
 const first=await make(), next=newRefreshToken(first.token.id), final=newRefreshToken(first.token.id);
 assert.equal(await issue(first.code,first.token),true);assert.equal(await issue(first.code,newRefreshToken()),false);
 assert.equal(await rotate(first.token,next,['observe'],origin,'other'),'invalid');
 assert.equal(await rotate(first.token,next,['observe'],origin+'/api/mcp/studio'),'invalid');
 assert.equal(await rotate(first.token,next,['execute','root:operate']),'invalid');
 assert.equal(await rotate(first.token,next),'rotated');
 assert.equal(await rotate(next,final,['observe','execute']),'invalid');
 assert.equal(await rotate(first.token,final),'replay');assert.equal(await rotate(next,final),'invalid');
 const second=await make();assert.equal(await issue(second.code,second.token),true);
 await db.query('select sfi_oauth_revoke_refresh($1,$2,$3)',[second.token.id,'client-1',second.token.hash]);
 assert.equal(await rotate(second.token,newRefreshToken(second.token.id)),'invalid');
 const third=await make();assert.equal(await issue(third.code,third.token),true);
 await db.query("update sfi_oauth_refresh_grants set expires_at=now()-interval '1 sec' where id=$1",[third.token.id]);
 assert.equal(await rotate(third.token,newRefreshToken(third.token.id)),'invalid');
 await db.exec('set role anon');await assert.rejects(db.query('select * from sfi_oauth_refresh_grants'));
 await assert.rejects(db.query('select sfi_oauth_revoke_refresh($1,$2,$3)',[third.token.id,'client-1',third.token.hash]));
 }finally{await db.close();}
});

test('authenticated MCP denies expired token as invalid_token and valid narrow token as insufficient_scope without dispatch', async()=>{
 const {POST}=await import('@/app/api/mcp/authenticated/route');
 const prev=process.env.SFI_EXTERNAL_SESSION_SECRET;
 const actualNow=Date.now;
 try {
  process.env.SFI_EXTERNAL_SESSION_SECRET='test-only-signing-secret';
  const request=(token:string)=>new Request(origin+'/api/mcp/authenticated',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'invoke_cognitive_capability',arguments:{}}})});
  Date.now=()=>actualNow()-3_700_000;
  const expired=mintExternalAccessToken({subjectId:'u1',actorId:'a1',role:'agent',clientId:'c',scopes:['execute']});
  Date.now=actualNow;
  const stale=await POST(request(expired));assert.equal(stale.status,401);assert.match(stale.headers.get('WWW-Authenticate')||'',/error="invalid_token"/);
  const staleBody=await stale.json();assert.match(staleBody.result._meta['mcp/www_authenticate'][0],/error="invalid_token"/);
  const narrow=mintExternalAccessToken({subjectId:'u1',actorId:'a1',role:'agent',clientId:'c',scopes:['observe']});
  const denied=await POST(request(narrow));assert.equal(denied.status,403);assert.match(denied.headers.get('WWW-Authenticate')||'',/error="insufficient_scope"/);
 }finally{Date.now=actualNow;if(prev===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=prev;}
});

test('refresh discovery is off by default, opt-in only after migration',async()=>{
 const {GET}=await import('@/app/.well-known/oauth-authorization-server/route');
 const previous=process.env.SFI_OAUTH_REFRESH_ENABLED;
 try {
  delete process.env.SFI_OAUTH_REFRESH_ENABLED;
  const before=await (await GET(new Request(origin+'/.well-known/oauth-authorization-server'))).json();
  assert.deepEqual(before.grant_types_supported,['authorization_code']);assert.equal(before.revocation_endpoint,undefined);
  process.env.SFI_OAUTH_REFRESH_ENABLED='true';
  const enabled=await (await GET(new Request(origin+'/.well-known/oauth-authorization-server'))).json();
  assert.deepEqual(enabled.grant_types_supported,['authorization_code','refresh_token']);assert.equal(enabled.revocation_endpoint,origin+'/api/oauth/revoke');
 }finally{if(previous===undefined)delete process.env.SFI_OAUTH_REFRESH_ENABLED;else process.env.SFI_OAUTH_REFRESH_ENABLED=previous;}
});

test('refresh token endpoint rejects disabled or malformed grants without invoking any provider, and revocation is non-disclosing',async()=>{
 const {NextRequest}=await import('next/server');
 const {POST:token}=await import('@/app/api/oauth/token/route');
 const {POST:revoke}=await import('@/app/api/oauth/revoke/route');
 const oldFlag=process.env.SFI_OAUTH_REFRESH_ENABLED,oldSecret=process.env.SFI_EXTERNAL_SESSION_SECRET;
 const request=(path:string,form:Record<string,string>)=>new NextRequest(origin+path,{method:'POST',body:new URLSearchParams({client_id:'https://chatgpt.com/oauth/client.json',...form})});
 try {
  process.env.SFI_EXTERNAL_SESSION_SECRET='fixture-signing-key';delete process.env.SFI_OAUTH_REFRESH_ENABLED;
  const before=await token(request('/api/oauth/token',{grant_type:'refresh_token',refresh_token:'malformed'}));assert.equal(before.status,400);assert.equal((await before.json()).error,'unsupported_grant_type');
  process.env.SFI_OAUTH_REFRESH_ENABLED='true';
  const after=await token(request('/api/oauth/token',{grant_type:'refresh_token',refresh_token:'malformed'}));assert.equal(after.status,400);assert.equal((await after.json()).error,'invalid_grant');
  const revoked=await revoke(request('/api/oauth/revoke',{token:'malformed'}));assert.equal(revoked.status,200);
 }finally{if(oldFlag===undefined)delete process.env.SFI_OAUTH_REFRESH_ENABLED;else process.env.SFI_OAUTH_REFRESH_ENABLED=oldFlag;if(oldSecret===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=oldSecret;}
});

test('scheduler authority is independent of MCP user OAuth; dedicated cron still respects the egress gate',async()=>{
 const {GET}=await import('@/app/api/cron/continuity-heartbeat/route');
 const {NextRequest}=await import('next/server');
 const keys=['SFI_CONTINUITY_CRON_SECRET','SFI_SCHEDULED_EGRESS_MODE','SFI_ENABLE_LEGACY_NEON_ADAPTER','SFI_CONTINUITY_CYCLE_TRIAL','SFI_EXTERNAL_SESSION_SECRET'] as const;
 const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try {
  process.env.SFI_CONTINUITY_CRON_SECRET='fixture-cron-secret';process.env.SFI_SCHEDULED_EGRESS_MODE='restricted';process.env.SFI_ENABLE_LEGACY_NEON_ADAPTER='false';delete process.env.SFI_CONTINUITY_CYCLE_TRIAL;process.env.SFI_EXTERNAL_SESSION_SECRET='fixture-signing-key';
  const req=(token:string)=>new NextRequest(origin+'/api/cron/continuity-heartbeat',{headers:{Authorization:`Bearer ${token}`}});
  const oauth=mintExternalAccessToken({subjectId:'u1',actorId:'a1',role:'root_delegate',clientId:'c',scopes:['observe','execute']});
  const denied=await GET(req(oauth));assert.equal(denied.status,401);assert.equal((await denied.json()).error,'unauthorized_continuity_cron');
  const scheduled=await GET(req('fixture-cron-secret'));assert.equal(scheduled.status,200);const result=await scheduled.json();assert.equal(result.status,'EGRESS_RESTRICTED');assert.equal(result.writesPerformed,false);
 }finally{for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}}
});

test('DCR refresh permission is cryptographically bound to the declared client grant types',async()=>{
 const {createStatelessSfiDcrClient,resolveSfiOAuthClient}=await import('./oauthClientRegistry');
 const prev=process.env.SFI_EXTERNAL_SESSION_SECRET;
 try{
  process.env.SFI_EXTERNAL_SESSION_SECRET='fixture-signing-key';
  const options={name:'test',redirectUris:['https://example.test/callback'],tokenMethod:'none' as const};
  const past=createStatelessSfiDcrClient(options),enabled=createStatelessSfiDcrClient({...options,allowRefresh:true});
  assert.equal((await resolveSfiOAuthClient(past.clientId))?.refreshAllowed,false);
  assert.equal((await resolveSfiOAuthClient(enabled.clientId))?.refreshAllowed,true);
  assert.equal((await resolveSfiOAuthClient(enabled.clientId))?.allowedScopes.includes('root:operate'),false);
 }finally{if(prev===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=prev;}
});

test('Claude DOT grants can refresh without inheriting root scopes',()=>{
 const claude:ResolvedSfiOAuthClient={...client,clientId:'https://claude.ai/api/oauth/mcp-oauth-client-metadata',source:'claude_cimd',ownerId:null,audience:'TRUSTED_MULTI_USER'};
 const founder={id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email_confirmed_at:'2026-12-01'};
 const dotGrant={...grant,client_id:claude.clientId,subject_id:founder.id,role:'personal_operator',tenant_id:'user:'+founder.id,scopes:['dot:read','dot:write'],resource:origin+'/api/mcp/dot'};
 assert(refreshPrincipalAllowed(dotGrant,claude,founder,'root',['dot:read']));
 assert(!refreshPrincipalAllowed({...dotGrant,role:'root_delegate'},claude,founder,'root',['dot:read']));
 assert(!refreshPrincipalAllowed(dotGrant,claude,founder,'root',['dot:read','observe']));
 assert(!refreshPrincipalAllowed({...dotGrant,resource:origin+'/api/mcp/authenticated'},claude,founder,'root',['dot:read']));
 assert(!refreshPrincipalAllowed({...dotGrant,subject_id:'other',tenant_id:'user:other'},claude,{id:'other',email_confirmed_at:'2026-12-01'},'operator',['dot:read']));
});
