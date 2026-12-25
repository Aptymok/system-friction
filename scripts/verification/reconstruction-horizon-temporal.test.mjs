import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCaseTemporalProvenance} from '../../src/core/case-platform/temporalProvenance.ts';
const cutoff='2026-12-24T17:00:00Z';
const object=(id,createdAt)=>({kind:'RECORD',createdAt,canonicalRef:{id},payload:{}});
const fact=(value,stop=cutoff)=>projectCaseTemporalProvenance([object('r',value)],stop).events[0]?.relationToCutoff;
test('same-day exact instants distinguish before, on and after cutoff',()=>{
 assert.equal(fact('2026-12-24T16:59:00Z'),'BEFORE_OR_ON_CUTOFF');
 assert.equal(fact('2026-12-24T17:00:00Z'),'BEFORE_OR_ON_CUTOFF');
 assert.equal(fact('2026-12-24T17:01:00Z'),'AFTER_CUTOFF');
});
test('offset and sub-millisecond precision never collapse across cutoff',()=>{
 assert.equal(fact('2026-12-24T11:00:00-06:00'),'BEFORE_OR_ON_CUTOFF');
 assert.equal(fact('2026-12-24T11:00:00.000001-06:00'),'AFTER_CUTOFF');
 assert.equal(fact('2026-12-24T11:00:00.000001-06:00','2026-12-24T17:00:00.000002Z'),'BEFORE_OR_ON_CUTOFF');
});
test('imprecise day overlapping an instant is indeterminate',()=>{
 assert.equal(fact('2026-12-24'),'NOT_COMPARABLE');
 assert.equal(fact('2026-12-23'),'BEFORE_OR_ON_CUTOFF');
 assert.equal(fact('2026-12-25'),'AFTER_CUTOFF');
 assert.equal(fact('2026-12-24T17:00:00Z','2026-12-24'),'NOT_COMPARABLE');
});
test('invalid calendar and invalid cutoff remain unknown, no normalized fabrication',()=>{
 const p=projectCaseTemporalProvenance([object('bad','2026-02-30T12:00:00Z')],cutoff);
 assert.equal(p.events.length,0); assert.equal(p.skippedInvalid,1);
 assert.equal(fact('2026-12-24T16:00:00Z','invalid'),'NOT_COMPARABLE');
});
test('document date cannot establish decision availability',()=>{
 const p=projectCaseTemporalProvenance([{kind:'SOURCE',createdAt:'2026-12-24T17:01:00Z',canonicalRef:{id:'late'},payload:{sourceType:'AUTHORED_DOCUMENT',metadata:{fileCreatedAt:'2026-12-23'}}}],cutoff);
 assert.equal(p.events.find(x=>x.clock==='DOCUMENT_CREATED').historicalStatus,'NO_RETROSPECTIVE_VERIFICATION');
 assert.equal(p.events.find(x=>x.clock==='CASE_OBJECT_PERSISTED').relationToCutoff,'AFTER_CUTOFF');
});
