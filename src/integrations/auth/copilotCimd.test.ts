import assert from 'node:assert/strict';
import test from 'node:test';
import { COPILOT_CIMD_CLIENT_ID, parseCopilotCimd, isCopilotLoopbackRedirect, copilotResourceScope, copilotCodeScopesAllowed } from './copilotCimd';

const metadata={client_id:'https://github.com/copilot/cli/client-metadata.json',client_name:'GitHub Copilot CLI',redirect_uris:['http://127.0.0.1/','http://127.0.0.1/callback'],application_type:'native',token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token','urn:ietf:params:oauth:grant-type:device_code'],response_types:['code']};
test('official native Copilot client is pinned and has only two read scopes',()=>{
 const result=parseCopilotCimd(metadata);
 assert.equal(result?.clientId,COPILOT_CIMD_CLIENT_ID);
 assert.deepEqual(result?.redirectUris,metadata.redirect_uris);
 assert.deepEqual(result?.allowedScopes,['observe','studio:read']);
 for(const bad of [{...metadata,client_id:'https://github.com.evil.test/copilot/cli/client-metadata.json'},{...metadata,token_endpoint_auth_method:'client_secret_post'},{...metadata,application_type:'web'},{...metadata,redirect_uris:['https://evil.test/callback']},{...metadata,redirect_uris:['http://127.0.0.1/callback','http://127.0.0.1/private']},{...metadata,grant_types:['password']}]) assert.equal(parseCopilotCimd(bad),null);
});
test('observed callback permits ephemeral port only on exact allowed IPv4 loopback path',()=>{
 assert(isCopilotLoopbackRedirect('http://127.0.0.1:52483/callback',metadata.redirect_uris));
 assert(isCopilotLoopbackRedirect('http://127.0.0.1:53211/',metadata.redirect_uris));
 for(const invalid of ['http://localhost:52483/callback','http://127.0.0.2:52483/callback','http://127.0.0.1.evil.test:52483/callback','https://127.0.0.1:52483/callback','http://evil@127.0.0.1:52483/callback','http://127.0.0.1:52483/callback?x=1','http://127.0.0.1:52483/callback#x','http://127.0.0.1:0/callback','http://127.0.0.1:65536/callback','http://127.0.0.1:52483/x/../callback'])assert.equal(isCopilotLoopbackRedirect(invalid,metadata.redirect_uris),false,invalid);
 assert.equal(isCopilotLoopbackRedirect('http://127.0.0.1:52483/callback',['http://127.0.0.1/']),false);
});
test('resource and stored code scope cannot expand to ROOT, execution, or the other MCP',()=>{
 const origin='https://www.systemfriction.org';
 assert.equal(copilotResourceScope(origin,origin+'/api/mcp/authenticated'),'observe');
 assert.equal(copilotResourceScope(origin,origin+'/api/mcp/studio'),'studio:read');
 assert.equal(copilotResourceScope(origin,origin),null);
 assert.equal(copilotCodeScopesAllowed(['observe'],origin,origin+'/api/mcp/authenticated'),true);
 assert.equal(copilotCodeScopesAllowed(['studio:read'],origin,undefined),true);
 assert.equal(copilotCodeScopesAllowed(['observe'],origin,origin+'/api/mcp/studio'),false);
 for(const bad of [[],['observe','studio:read'],['root:operate'],['execute'],['*']])assert.equal(copilotCodeScopesAllowed(bad,origin,undefined),false);
});
