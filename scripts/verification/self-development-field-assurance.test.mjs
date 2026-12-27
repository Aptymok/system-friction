import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { observePublicFieldTransport } from '../field-transport-assurance.mjs';

const field = 'https://www.systemfriction.org/field';
const canonical = 'https://www.systemfriction.org/observatory';
const html = '<!DOCTYPE html><html><title>System Friction Institute</title></html>';
const responder = (...responses) => {
  const calls=[];
  const run=async (url,options) => {
    calls.push({url,options});
    const next=responses.shift();
    if(next instanceof Error) throw next;
    if(!next) throw Error('unexpected request');
    return next;
  };
  return {run,calls};
};
const redirect=(location='/observatory')=>new Response(null,{status:307,headers:{location}});
const page=(content=html,status=200,contentType='text/html; charset=utf-8')=>new Response(content,{status,headers:{'content-type':contentType}});

test('observed exact public alias with bounded HTML hash is not full field assurance',async()=>{
  const {run,calls}=responder(redirect(),page());
  const result=await observePublicFieldTransport(run);
  assert.equal(result.transportVerdict,'PASS');
  assert.equal(result.fullFieldAssurance,'NOT_OBSERVED');
  assert.equal(result.authenticatedRendering,'NOT_OBSERVED');
  assert.equal(result.observationScope,'PUBLIC_HTTP_TRANSPORT_ONLY');
  assert.equal(result.canonicalBodySha256,createHash('sha256').update(html).digest('hex'));
  assert.equal(result.canonicalBodyBytes,Buffer.byteLength(html));
  assert.ok(result.observedAt && Number.isFinite(Date.parse(result.observedAt)));
  assert.deepEqual(calls.map(x=>x.url),[field,canonical]);
  for(const call of calls){assert.equal(call.options.redirect,'manual'); assert.equal(call.options.credentials,'omit');}
});

test('unexpected redirect is observed failure and never followed cross-origin',async()=>{
  const {run,calls}=responder(redirect('https://example.org/observatory'));
  const result=await observePublicFieldTransport(run);
  assert.equal(result.transportVerdict,'FAIL');
  assert.equal(result.fullFieldAssurance,'NOT_OBSERVED');
  assert.equal(result.canonicalStatus,null);
  assert.equal(calls.length,1);
});

test('direct field shell is not accepted as canonical alias',async()=>{
  const {run,calls}=responder(page());
  assert.equal((await observePublicFieldTransport(run)).transportVerdict,'FAIL');
  assert.equal(calls.length,1);
});

test('canonical endpoint errors and non-HTML are not a public alias pass',async()=>{
  for(const response of [page('unavailable',503),page('{}',200,'application/json'),page('',200)]){
    const {run}=responder(redirect(),response);
    const result=await observePublicFieldTransport(run);
    assert.equal(result.transportVerdict,'FAIL');
    assert.equal(result.fullFieldAssurance,'NOT_OBSERVED');
  }
});

test('transport exception abstains without inventing HTTP observations',async()=>{
  const {run}=responder(new Error('network unavailable'));
  const r=await observePublicFieldTransport(run);
  assert.equal(r.transportVerdict,'ABSTAIN');
  assert.equal(r.aliasStatus,null);
  assert.equal(r.canonicalStatus,null);
});

test('oversized canonical body is not silently truncated into a valid digest',async()=>{
  const {run}=responder(redirect(),page('x'.repeat(300000)));
  const r=await observePublicFieldTransport(run);
  assert.equal(r.transportVerdict,'ABSTAIN');
  assert.equal(r.canonicalBodySha256,null);
  assert.equal(r.fullFieldAssurance,'NOT_OBSERVED');
});

test('canonical HTML bytes without the institutional identity marker are not accepted',async()=>{
  const {run}=responder(redirect(),page('<html><title>Other</title></html>'));
  const r=await observePublicFieldTransport(run);
  assert.equal(r.transportVerdict,'FAIL');
});
