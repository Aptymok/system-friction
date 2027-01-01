import assert from 'node:assert/strict';
import test from 'node:test';
import { dotRole,dotScopeRequest,dotDcrCeiling,dotObjectMatches,validateDotObject,DOT_SCOPES } from './dotChannelPolicy';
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
