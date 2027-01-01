import assert from 'node:assert/strict';
import test from 'node:test';
import { dotRole,dotScopeRequest,dotDcrCeiling,dotClientScopes,dotRegistrationScopes,dotNativeClient,dotObjectMatches,validateDotObject,DOT_SCOPES } from './dotChannelPolicy';
const issuer='https://www.systemfriction.org';
test('exclusive scopes, exact resource, fail closed',()=>{
 assert.equal(dotScopeRequest(['dot:read','dot:write'],issuer+'/api/mcp/dot',issuer),'DOT');
 assert.equal(dotScopeRequest(['dot:read','execute'],null,issuer),'DENY');
 assert.equal(dotScopeRequest(['dot:read'],issuer+'/api/mcp/authenticated',issuer),'DENY');
 assert.equal(dotScopeRequest(['observe'],null,issuer),'NOT_DOT');
 assert.throws(()=>dotDcrCeiling(['dot:read','lab:write'],['lab:read','lab:write']));
 assert.deepEqual(dotDcrCeiling(['dot:read'],['lab:write']),DOT_SCOPES);
});
test('only verified explicitly admitted identities',()=>{
 assert.equal(dotRole({id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email_confirmed_at:'2026-12-01'}),'founder');
 assert.equal(dotRole({id:'other',email:'edwin.tzolkin@gmail.com',email_confirmed_at:'2026-12-01'}),'studio-collaborator');
 assert.equal(dotRole({id:'other',email:'edwin.tzolkin@gmail.com'}),null);
 assert.equal(dotRole({id:'other',email:'jmarin@systemfriction.org',email_confirmed_at:'2026-12-01'}),null);
 assert.equal(dotRole({id:'other',email:'unrelated@example.org',email_confirmed_at:'2026-12-01'}),null);
});
test('cannot point collaboration write at unrelated object/version',()=>{
 const obj=validateDotObject({id:'SFI-TEST',version:'1.0.0',capsuleSha256:'a'.repeat(64),title:'test',reference:'https://example.com/doc',summary:'test fixture'});
 assert(obj);
 assert(dotObjectMatches({objectId:obj.id,version:obj.version,capsuleHash:obj.capsuleSha256},obj));
 assert(!dotObjectMatches({objectId:'client-private',version:obj.version,capsuleHash:obj.capsuleSha256},obj));
 assert(!dotObjectMatches({objectId:obj.id,version:'2',capsuleHash:obj.capsuleSha256},obj));
 assert(!dotObjectMatches({},null));
});

test('isolated DOT registration and native Claude remain exclusively user-scoped',()=>{
 assert.deepEqual(dotRegistrationScopes(undefined),DOT_SCOPES);
 assert.deepEqual(dotRegistrationScopes('dot:read'),['dot:read']);
 assert.throws(()=>dotRegistrationScopes('dot:read observe'));
 assert.throws(()=>dotRegistrationScopes('offline_access'));
 const claude={source:'claude_cimd',clientId:'https://claude.ai/api/oauth/mcp-oauth-client-metadata',allowedScopes:['root:operate','execute','observe']};
 assert(dotNativeClient(claude.clientId));
 assert.deepEqual(dotClientScopes(claude),DOT_SCOPES);
 assert.deepEqual(dotClientScopes({...claude,clientId:'https://unrelated.invalid/client.json'}),[]);
 assert.deepEqual(dotClientScopes({source:'dcr_stateless',clientId:'probe',allowedScopes:['cases:read']}),[]);
 assert.deepEqual(dotClientScopes({source:'dcr_stateless',clientId:'probe',allowedScopes:['dot:read']}),['dot:read']);
});
test('DOT discovery names a separate issuer that advertises only DOT',async()=>{
 const {GET:resource}=await import('@/app/.well-known/oauth-protected-resource/api/mcp/dot/route');
 const {GET:metadata}=await import('@/app/.well-known/oauth-authorization-server/api/oauth/dot/route');
 const {GET:root}=await import('@/app/.well-known/oauth-authorization-server/route');
 const info=await resource(new Request(issuer+'/.well-known/oauth-protected-resource/api/mcp/dot')).json();
 assert.deepEqual(info.authorization_servers,[issuer+'/api/oauth/dot']);
 const auth=await metadata(new Request(issuer+'/.well-known/oauth-authorization-server/api/oauth/dot')).json();
 assert.equal(auth.issuer,info.authorization_servers[0]);assert.deepEqual(auth.scopes_supported,DOT_SCOPES);
 assert.equal(auth.registration_endpoint,auth.issuer+'/register');
 const roots=await (await root(new Request(issuer+'/.well-known/oauth-authorization-server'))).json();
 assert(!roots.scopes_supported.includes('dot:read'));
});

test('actual dedicated DCR endpoint defaults to DOT without scope and refuses a mixed request',async()=>{
 const {NextRequest}=await import('next/server');
 const {POST}=await import('@/app/api/oauth/dot/register/route');
 const prior=process.env.SFI_EXTERNAL_SESSION_SECRET;
 try{
 process.env.SFI_EXTERNAL_SESSION_SECRET='isolated-dot-dcr-test-only';
 const body={client_name:'scope negotiation test',redirect_uris:['https://claude.ai/api/mcp/auth_callback'],token_endpoint_auth_method:'none'};
 const call=(x:Record<string,unknown>)=>POST(new NextRequest(issuer+'/api/oauth/dot/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)}));
 const accepted=await call(body);
 assert.equal(accepted.status,201);
 const response=await accepted.json();
 assert.equal(response.scope,'dot:read dot:write');
 const {resolveSfiOAuthClient}=await import('@/integrations/auth/oauthClientRegistry');
 const client=await resolveSfiOAuthClient(response.client_id);
 assert(client);assert.deepEqual(client.allowedScopes,DOT_SCOPES);
 assert.equal((await call({...body,scope:'dot:read root:operate'})).status,400);
 assert.equal((await call({...body,scope:'observe'})).status,400);
 }finally{if(prior===undefined)delete process.env.SFI_EXTERNAL_SESSION_SECRET;else process.env.SFI_EXTERNAL_SESSION_SECRET=prior;}
});
