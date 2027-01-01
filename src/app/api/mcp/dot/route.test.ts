import assert from 'node:assert/strict';
import test from 'node:test';
import { GET,POST } from './route';
import { createStatelessSfiDcrClient,resolveSfiOAuthClient } from '@/integrations/auth/oauthClientRegistry';
import { refreshPrincipalAllowed } from '@/integrations/auth/oauthRefreshGrant';
test('public discovery exposes only channel tools; all calls need exclusive OAuth',async()=>{
 const url='https://www.systemfriction.org/api/mcp/dot';
 const call=(method:string,params:unknown={})=>POST(new Request(url,{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}));
 const init=await call('initialize',{protocolVersion:'2025-06-18'});assert.equal((await init.json()).result.protocolVersion,'2025-06-18');
 const list=await (await call('tools/list')).json();assert.deepEqual(list.result.tools.map((x:{name:string})=>x.name),['sfi_dot_register_object','sfi_dot_read','sfi_dot_propose']);
 for(const name of ['sfi_dot_read','sfi_dot_propose','sfi_dot_register_object']){
  const r=await call('tools/call',{name});assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate')||'',/\/api\/mcp\/dot/);assert.equal((await r.json()).result.isError,true);
 }
 assert.equal(GET(new Request(url)).status,401);
});
test('DCR scope registry preserves exclusively scoped client and denies mixed registration',async()=>{
 const saved=process.env.SFI_EXTERNAL_SESSION_SECRET;process.env.SFI_EXTERNAL_SESSION_SECRET='test-secret-isolated-no-production';
 try {
  const input={name:'SFI_DOT',redirectUris:['https://chatgpt.com/connector_platform_oauth_redirect'],scopes:['dot:read','dot:write'],tokenMethod:'none' as const,allowRefresh:true};
  const c=createStatelessSfiDcrClient(input);const resolved=await resolveSfiOAuthClient(c.clientId);assert(resolved);assert.deepEqual(resolved.allowedScopes,['dot:read','dot:write']);
  assert.throws(()=>createStatelessSfiDcrClient({...input,scopes:['dot:read','execute']}));
  const grant={id:'test',client_id:c.clientId,subject_id:'test-edwing',actor_id:'test',label:null,role:'personal_operator',tenant_id:'user:test-edwing',scopes:['dot:read','dot:write'],resource:'https://www.systemfriction.org/api/mcp/dot',token_hash:'test',expires_at:'2099-01-01T00:00:00Z',revoked_at:null};
  const user={id:'test-edwing',email:'edwin.tzolkin@gmail.com',email_confirmed_at:'2026-12-01'};
  assert(refreshPrincipalAllowed(grant,resolved,user,'controller',['dot:read']));
  assert(!refreshPrincipalAllowed(grant,resolved,{...user,email:'unrelated@example.org'},'controller',['dot:read']));
  assert(!refreshPrincipalAllowed({...grant,resource:'https://www.systemfriction.org/api/mcp/authenticated'},resolved,user,'controller',['dot:read']));
 }finally{if(saved===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=saved;}
});
