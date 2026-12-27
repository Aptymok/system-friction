import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { GET } from '../../llms-full.txt/route.ts';
import { readSfiPublicMachineContextIdentity } from './publicMachineContext.ts';

test('bootstrap constitution identity matches the exact public response bytes at its captured UTC date', async(t)=>{
  const instant='2026-12-27T10:33:08.123Z';
  t.mock.timers.enable({apis:['Date'],now:new Date(instant)});
  const identity=await readSfiPublicMachineContextIdentity(instant);
  const response=await GET();
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(response.status,200);
  assert.equal(identity.ref,'/llms-full.txt');
  assert.equal(identity.hash,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(identity.bytes,bytes.length);
  assert.equal(response.headers.get('x-sfi-constitution-date'),'2026-12-27');
  assert.equal(identity.renderedUtcDate,'2026-12-27');
  assert.match(bytes.toString('utf8'),/## LAST UPDATE\n2026-12-27$/);
  assert.equal(response.headers.get('cache-control'),'no-store');
});

test('UTC rollover is a distinct rendering, never silently attributed to a prior date',async(t)=>{
  const first='2026-12-27T23:59:59.999Z',second='2026-12-28T00:00:00.000Z';
  t.mock.timers.enable({apis:['Date'],now:new Date(first)});
  const a=await readSfiPublicMachineContextIdentity(first);
  t.mock.timers.setTime(Date.parse(second));
  const b=await readSfiPublicMachineContextIdentity(second);
  const response=await GET();
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.notEqual(a.hash,b.hash);
  assert.equal(a.renderedUtcDate,'2026-12-27');
  assert.equal(b.renderedUtcDate,'2026-12-28');
  assert.equal(b.hash,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(b.bytes,bytes.length);
});

test('invalid captured time fails closed rather than claiming a different constitution',async()=>{
  const identity=await readSfiPublicMachineContextIdentity('not a timestamp');
  assert.equal(identity.hash,null);
  assert.equal(identity.bytes,null);
  assert.equal(identity.renderedUtcDate,null);
  assert.match(identity.warning??'',/constitution_read_failed/);
});
