import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readExactInstitutionalLatestMemoryAtCutoff} from './institutionalLatestMemoryRead';
const cutoff='2026-12-31T07:35:14.631Z';
const row=(n:number,key='k'+n,time='2026-12-30T00:00:00.000000Z',content:unknown={memoryStatus:'CANDIDATE'},sourceKind='internal')=>({id:'00000000-0000-0000-0000-'+String(n).padStart(12,'0'),module:'institutionalEventPipeline',created_at:time,memory_delta:{raw:{memoryKey:key,memoryType:'fixture',content,sourceKind,evidenceRefs:[]}}});
function response(rows:unknown[],eligible=rows.length,latest=137,excluded=132,limit=48){
 return {contract:'SFI-INSTITUTIONAL-MEMORY-LATEST-1.0',complete:true,latestKeyCount:latest,eligibleKeyCount:eligible,excludedKeyCount:excluded,selectionShortfall:Math.max(0,limit-eligible),moreEligible:eligible>limit,policy:'CANDIDATE_VERIFIED_OR_CANONICAL',rows};
}
test('read exact RPC with microsecond cutoff and honest shortfall',async()=>{
 const rows=[row(5),row(4),row(3),row(2),row(1)];
 const r=await readExactInstitutionalLatestMemoryAtCutoff(cutoff,48,async(name,args)=>{
  assert.equal(name,'sfi_read_institutional_memory_latest_v1');
  assert.deepEqual(args,{p_cutoff:'2026-12-31T07:35:14.631000Z',p_limit:48,p_include_candidates:true});
  return {data:response(rows),error:null};
 });
 assert.equal(r.error,null);assert.equal(r.rows.length,5);assert.equal(r.selection.status,'COMPLETE');assert.equal(r.selection.selectionShortfall,43);assert.equal(r.selection.eligibleKeyCount,5);assert.equal(r.selection.excludedKeyCount,132);
 assert.ok(r.rows.every(x=>x.status==='CANDIDATE'));
});
test('missing RPC or failed read cannot report empty success or use other provider',async()=>{
 for(const call of [async()=>({data:null,error:{code:'PGRST202'}}),async()=>{throw Error('fixture unavailable')} ]){
  const r=await readExactInstitutionalLatestMemoryAtCutoff(cutoff,48,call);
  assert.equal(r.error,'INSTITUTIONAL_MEMORY_RPC_UNAVAILABLE');assert.equal(r.selection.status,'UNAVAILABLE');assert.equal(r.selection.eligibleKeyCount,null);assert.deepEqual(r.rows,[]);
 }
});
test('reject malformed count/contract, incomplete, late row, wrong module, order/tie, duplicate keys, pressure and tombstoned rows',async()=>{
 const bads=[
  {...response([row(1)]),complete:false},
  {...response([row(1)]),contract:'different'},
  {...response([row(1)]),eligibleKeyCount:2},
  response([row(1),row(2)]), // same time, wrong descending UUID tie
  response([row(2,'same'),row(1,' same ')]),
  response([row(1,'later','2026-12-31T07:35:14.631001Z')]),
  response([{...row(1),module:'other'}]),
  response([row(1,'pressure','2026-12-30T00:00:00.000000Z',{memoryStatus:'CANONICAL'},'worldspect_snapshots')]),
  response([row(1,'tombstone','2026-12-30T00:00:00.000000Z',{lifecycleStatus:'REJECTED',memoryStatus:'CANONICAL'})]),
 ];
 for(const data of bads){
  const r=await readExactInstitutionalLatestMemoryAtCutoff(cutoff,48,async()=>({data,error:null}));
  assert.equal(r.error,'INSTITUTIONAL_MEMORY_RPC_RESPONSE_INVALID');assert.equal(r.selection.status,'UNAVAILABLE');assert.deepEqual(r.rows,[]);
 }
});
test('invalid cutoff fails before any call and selected limited output retains total count',async()=>{
 const invalid=await readExactInstitutionalLatestMemoryAtCutoff('not-a-clock',48,async()=>{throw Error('unexpected')});
 assert.equal(invalid.error,'INSTITUTIONAL_MEMORY_CUTOFF_INVALID');assert.equal(invalid.selection.status,'UNAVAILABLE');
 const small=await readExactInstitutionalLatestMemoryAtCutoff(cutoff,2,async()=>({data:response([row(2),row(1)],5,137,132,2),error:null}));
 assert.equal(small.error,null);assert.equal(small.selection.moreEligible,true);assert.equal(small.selection.selectionShortfall,0);assert.equal(small.selection.eligibleKeyCount,5);
});
