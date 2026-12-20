import assert from 'node:assert/strict';
import test from 'node:test';
import { assertMethodLabResearchLane } from './contracts';

const hash='a'.repeat(64);
test('SYNTHETIC_TEST requires a controlled fixture and hash',()=>{
 assert.equal(assertMethodLabResearchLane({lane:'SYNTHETIC_TEST',fixtureContract:'G1',fixtureHash:hash,sourceState:'CONTROLLED_SYNTHETIC'}).lane,'SYNTHETIC_TEST');
 assert.throws(()=>assertMethodLabResearchLane({lane:'SYNTHETIC_TEST',fixtureContract:'G1',fixtureHash:'not-a-hash',sourceState:'CONTROLLED_SYNTHETIC'} as never));
});
test('CALIBRATION_HISTORICAL requires source provenance and non-overlapping train/holdout',()=>{
 const value={lane:'CALIBRATION_HISTORICAL' as const,datasetRef:'archive.json',datasetHash:hash,sourceRefs:['NYC311','FDNY'],sourceQueryHash:hash,windowStart:'2025-10-01T00:00:00Z',windowEnd:'2026-09-30T00:00:00Z',anonymizationRule:'No direct personal identifiers retained; aggregate counts only.',train:{start:'2025-10-01T00:00:00Z',end:'2026-04-30T23:59:59Z'},holdout:{start:'2026-05-01T00:00:00Z',end:'2026-09-30T00:00:00Z'},originalSourceVintage:'NOT_VERIFIED' as const};
 assert.equal(assertMethodLabResearchLane(value).lane,'CALIBRATION_HISTORICAL');
 assert.throws(()=>assertMethodLabResearchLane({...value,holdout:{...value.holdout,start:'2026-04-30T00:00:00Z'}}));
});
test('LIVE_PROSPECTIVE freezes T0 and source snapshots before target',()=>{
 const value={lane:'LIVE_PROSPECTIVE' as const,t0FrozenAt:'2026-11-21T05:20:13Z',registeredAt:'2026-11-21T05:21:19Z',targetAt:'2026-11-25T05:00:00Z',frozenContractHash:hash,sourceSnapshots:[{sourceRef:'archive.json',sha256:hash,observedAt:'2026-11-21T05:20:13Z',availableAt:'2026-11-21T05:20:13Z',capturedAt:'2026-11-21T05:20:13Z'}]};
 assert.equal(assertMethodLabResearchLane(value).lane,'LIVE_PROSPECTIVE');
 assert.throws(()=>assertMethodLabResearchLane({...value,registeredAt:'2026-11-26T00:00:00Z'}));
});
