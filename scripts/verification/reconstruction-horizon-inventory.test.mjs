import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCaseReconstructionHorizon} from '../../src/core/case-platform/temporalProvenance.ts';
const cutoff='2026-12-24T17:00:00Z';
const ref=(id,version='1')=>({id,version,hash:'hash-'+id});
const row=(id,kind,createdAt,refs={})=>({kind,createdAt,canonicalRef:ref(id),payload:{},sourceRefs:[],recordRefs:[],evidenceRefs:[],...refs});
const source=row('source','SOURCE','2026-12-24T16:00:00Z');
const linked=row('linked','EVIDENCE','2026-12-24T16:59:00Z',{sourceRefs:[source.canonicalRef]});
const late=row('late','EVIDENCE','2026-12-24T17:00:00.000001Z');
const invalidated=row('invalidated','EVIDENCE','2026-12-24T16:01:00Z',{sourceRefs:[source.canonicalRef]});
const unresolved=row('record','RECORD','2026-12-24T16:50:00Z',{evidenceRefs:[linked.canonicalRef,ref('missing'),ref('linked','2')]});
const objects=[source,linked,late,invalidated,unresolved];
const adjudications=[{evidenceRef:linked.canonicalRef,state:'ACCEPTED',assessments:[]},{evidenceRef:invalidated.canonicalRef,state:'REJECTED',assessments:[{decision:'INVALIDATED'}]}];
test('inventory reconciles linked, unlinked, invalidated and missing refs without claiming availability',()=>{
 const p=projectCaseReconstructionHorizon(objects,[{id:'decision',createdAt:cutoff}],adjudications,true,50);
 assert.equal(p.counts.evidence,3); assert.equal(p.counts.missingReferences,2);
 assert.deepEqual(p.inventory.map(x=>[x.ref.id,x.linkage,x.adjudication]).sort(),[['invalidated','LINKED','INVALIDATED'],['late','UNLINKED','UNASSESSED'],['linked','LINKED','ACCEPTED']]);
 assert.equal(p.decisions[0].recordedBeforeOrAt,2);assert.equal(p.decisions[0].recordedAfter,1);
 assert.equal(p.horizonCrossedAt,null);assert.equal(p.availability,'ACTOR_ACCESS_AND_INDEPENDENT_RETRIEVAL_NOT_VERIFIED');
 assert.equal(p.status,'GAPS_PRESENT');
});
test('bounded inventory pages reconcile full counts and incomplete reads never certify',()=>{
 const p=projectCaseReconstructionHorizon(objects,[],adjudications,false,1,1);
 assert.equal(p.inventory.length,1); assert.equal(p.totalInventory,3);assert.equal(p.nextOffset,2);
 assert.equal(p.counts.evidence,3);assert.equal(p.status,'READ_INCOMPLETE');
});
test('no evidence or decision cannot establish that horizon was crossed',()=>{
 const p=projectCaseReconstructionHorizon([],[],[],true);
 assert.equal(p.status,'NOT_ESTABLISHED');assert.equal(p.horizonCrossedAt,null);
});
test('explicit UTC cursor compares retained records to cutoff without pretending historic access',()=>{
 const p=projectCaseReconstructionHorizon(objects,[{id:'d',createdAt:cutoff}],adjudications,true,100,0,[],[],cutoff);
 assert.equal(p.atCursor.currentRecordsKnownByCursor,4);
 assert.equal(p.atCursor.currentRecordsRegisteredLater,1);
 assert.equal(p.atCursor.decisionsRecordedByCursor,1);
 assert.equal(p.horizonCrossedAt,null);
 assert.throws(()=>projectCaseReconstructionHorizon(objects,[],[],true,100,0,[],[],'2026-12-24'),/CURSOR_INVALID/);
});
