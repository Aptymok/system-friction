import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as deposit from './episodeSourceDeposit';
const raw=Buffer.from('TEST ONLY\nraw episode material','utf8');
const input={filename:'test.txt',contentType:'text/plain',sourceType:'TEST_DOCUMENT',contentBase64:raw.toString('base64'),originRef:'test-origin'};
test('server commits to actual bytes, not caller supplied digest',()=>{
 const result=deposit.prepareEpisodeSource(input);
 assert.equal(result.hash,createHash('sha256').update(raw).digest('hex'));
 assert.equal(result.bytes.compare(raw),0);
 assert.throws(()=>deposit.prepareEpisodeSource({...input,contentHash:'a'.repeat(64)}),/MISMATCH/);
});
test('empty, malformed, oversized or noncanonical base64 does not enter source store',()=>{
 for(const contentBase64 of ['', 'data:text/plain;base64,AA==','A===','AA==\n','AQ','AB==',Buffer.alloc(2000001).toString('base64')]){
   assert.throws(()=>deposit.prepareEpisodeSource({...input,contentBase64}),/INVALID/);
 }
 assert.throws(()=>deposit.prepareEpisodeSource({...input,sourceType:''}),/REQUIRED/);
 assert.throws(()=>deposit.prepareEpisodeSource({...input,originRef:''}),/REQUIRED/);
});
test('stored source is an exact byte commitment and mismatch blocks seal',()=>{
 const prepared=deposit.prepareEpisodeSource(input);
 assert.doesNotThrow(()=>deposit.assertEpisodeStoredBytes(prepared,raw));
 assert.throws(()=>deposit.assertEpisodeStoredBytes(prepared,Buffer.from('wrong')),/MISMATCH/);
 const changed=Buffer.from(raw);changed[0]^=1;
 assert.throws(()=>deposit.assertEpisodeStoredBytes(prepared,changed),/MISMATCH/);
});

test('custody identity distinguishes metadata conflicts and binds exact original and retained refs',()=>{
 const p=deposit.prepareEpisodeSource(input);
 const original={id:'original',canonicalRef:{id:'case-source:local-sha256:'+p.hash,version:'1',hash:p.hash}};
 const copy={id:'copy',canonicalRef:{id:'case-source:episode-copy:'+p.hash,version:'1',hash:p.hash}};
 const seal={receiptId:'receipt',receiptHash:'a'.repeat(64),sourceRef:original.canonicalRef,auditorId:'actor',checkedAt:'2026-12-27T10:00:00Z',observedHash:p.hash,byteCount:p.bytes.length,result:'MATCH' as const};
 const a=deposit.episodeCustodyCommitment('tenant','case',p,original,copy,seal);
 assert.equal(a.hash,deposit.episodeCustodyCommitment('tenant','case',p,original,copy,seal).hash);
 for(const changed of [{...p,originRef:'another-origin'},{...p,filename:'another.txt'},{...p,claimedEventAt:'2026-01-01'}])
 assert.notEqual(a.hash,deposit.episodeCustodyCommitment('tenant','case',changed,original,copy,seal).hash);
 assert.notEqual(a.hash,deposit.episodeCustodyCommitment('tenant','case',p,original,{...copy,id:'another-copy'},seal).hash);
 assert.notEqual(a.hash,deposit.episodeCustodyCommitment('tenant','case',p,original,copy,{...seal,receiptHash:'b'.repeat(64)}).hash);
});

test('retained source readback verifies actual storage and server-only custody even with plausible client metadata',async()=>{
 const {sourceVerificationHash}=await import('./sourceVerification');
 const p=deposit.prepareEpisodeSource(input), tenantId='tenant',caseId='case';
 const canonical=(id:string,hash:string)=>({id,version:'1.0',hash});
 const object=(id:string,kind:'SOURCE'|'RECORD',canonicalRef:ReturnType<typeof canonical>,payload:Record<string,unknown>,sourceRefs:ReturnType<typeof canonical>[]=[])=>
   ({id,kind,epistemicRole:kind,canonicalRef,payload,sourceRefs,recordRefs:[],evidenceRefs:[],tenantId,caseId,observedAt:null,createdAt:'2026-12-27T10:00:00Z'});
 const original=object('original','SOURCE',canonical('case-source:local-sha256:'+p.hash,p.hash),{rawContentPersisted:false});
 const copy=object('copy','SOURCE',canonical('case-source:episode-copy:'+p.hash,p.hash),deposit.episodeRetainedSourcePayload(p,tenantId,caseId,original));
 const receipt={receiptId:'receipt',sourceRef:original.canonicalRef,auditorId:'actor',checkedAt:'2026-12-27T10:00:00Z',observedHash:p.hash,byteCount:p.bytes.length,result:'MATCH' as const};
 const seal={...receipt,receiptHash:sourceVerificationHash(receipt)};
 const commitment=deposit.episodeCustodyCommitment(tenantId,caseId,p,original,copy,seal);
 const custody=object('custody','RECORD',canonical('episode-custody:'+p.hash,commitment.hash),commitment.payload,[original.canonicalRef,copy.canonicalRef]);
 const objects=[original,copy,custody];
 const audit={id:'audit',actor_id:'actor',case_id:caseId,tenant_id:tenantId,action:'CASE_EPISODE_SOURCE_CUSTODY_RECORDED',context:{contract:'SFI-CASE-EPISODE-SOURCE-CUSTODY-1.0',custodyHash:commitment.hash,atomic:true,writer:'sfi_record_case_object_atomic_v1'},after_state:{objectId:custody.id,kind:'RECORD',epistemicRole:'RECORD',canonicalRef:custody.canonicalRef}};
 const receiptRow={id:receipt.receiptId,actor_id:'actor',case_id:caseId,tenant_id:tenantId,action:'CASE_SOURCE_BYTES_VERIFIED',context:{contract:'SFI-CASE-SOURCE-VERIFICATION-1.0',...seal}};
 let auditRows:Record<string,unknown>[]=[audit,receiptRow],stored=raw,bucketPublic=false;
 const db={from(table:string){
   assert.equal(table,'sfi_case_audit_events');
   let rows=auditRows;
   const query={select(){return query;},eq(key:string,value:unknown){rows=rows.filter(r=>r[key]===value);return query;},contains(key:string,value:Record<string,unknown>){rows=rows.filter(r=>Object.entries(value).every(([k,v])=>(r[key] as Record<string,unknown>)[k]===v));return query;},async maybeSingle(){return {data:rows[0]??null,error:null};}};
   return query;},
   storage:{async getBucket(name:string){assert.equal(name,'field-evidence');return {data:{public:bucketPublic},error:null};},from(name:string){assert.equal(name,'field-evidence');return {async download(path:string){assert.equal(path,tenantId+'/'+caseId+'/source/'+p.hash+'/material.bin');return {data:new Blob([Uint8Array.from(stored)]),error:null};}};}}} as unknown as Parameters<typeof deposit.readEpisodeCustody>[0];
 const read=()=>deposit.readEpisodeCustody(db,tenantId,caseId,objects,p.hash);
 assert.deepEqual((await read()).bytes,raw);
 auditRows=[receiptRow]; // A client RECORD and an ordinary verification receipt cannot prove custody.
 await assert.rejects(read,/CUSTODY_AUDIT_MISSING/);
 auditRows=[audit,receiptRow];
 bucketPublic=true;await assert.rejects(read,/PRIVATE_STORAGE_UNVERIFIED/);bucketPublic=false;
 stored=Buffer.from(raw);stored[0]^=1;await assert.rejects(read,/STORAGE_HASH_MISMATCH/);stored=raw;
 copy.payload={...copy.payload,rawContentPersisted:false};
 await assert.rejects(read,/CUSTODY_CONFLICT/);
});
