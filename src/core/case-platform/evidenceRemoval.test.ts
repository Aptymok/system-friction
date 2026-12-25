import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { approvalMaterial, verifyRemovalApproval, publicKeyFingerprint, projectCommittedRemoval } from './evidenceRemoval';
import { projectCaseReconstructionHorizon } from './temporalProvenance';

const owner=randomUUID(), approver=randomUUID(), outsider=randomUUID(), tenant=randomUUID(), caseId=randomUUID(), objectId=randomUUID();
const key=generateKeyPairSync('ed25519');
const pub=key.publicKey.export({format:'jwk'});
const keyId=publicKeyFingerprint(pub);
const trust={ [approver]:pub };
const migration='supabase/migrations/20261225100900_case_evidence_removal_v1.sql';

test('signed removal decision binds exact request, actor, scope, reason and trusted public key',()=>{
 const request={contract:'SFI-CASE-EVIDENCE-REMOVAL-1.0',requestId:randomUUID(),caseId,tenantId:tenant,objectId,requestedBy:owner,reason:'Withdraw from this case',scope:'CASE_OBJECT_ONLY',requestedAt:'2026-12-25T10:00:00Z',validUntil:'2026-12-26T10:00:00Z',evidenceRef:{id:'evidence',version:'1',hash:'a'.repeat(64)},rowDigest:'b'.repeat(64),evidenceRecordedAt:'2026-12-24T10:00:00Z'};
 const material=approvalMaterial(request,approver,'APPROVE','Reviewed exact record',keyId);
 const signature=sign(null,Buffer.from(material),key.privateKey).toString('base64url');
 assert.equal(verifyRemovalApproval({request,approverId:approver,decision:'APPROVE',justification:'Reviewed exact record',signature,trust}).signedBytes,material);
 assert.throws(()=>verifyRemovalApproval({request,approverId:owner,decision:'APPROVE',justification:'Reviewed exact record',signature,trust:{[owner]:pub}}),/DISTINCT/);
 assert.throws(()=>verifyRemovalApproval({request,approverId:approver,decision:'DENY',justification:'Reviewed exact record',signature,trust}),/SIGNATURE/);
 assert.throws(()=>verifyRemovalApproval({request:{...request,rowDigest:'c'.repeat(64)},approverId:approver,decision:'APPROVE',justification:'Reviewed exact record',signature,trust}),/SIGNATURE/);
 assert.throws(()=>verifyRemovalApproval({request,approverId:approver,decision:'APPROVE',justification:'Reviewed exact record',signature,trust:{}}),/KEY/);
 assert.throws(()=>verifyRemovalApproval({request,approverId:approver,decision:'APPROVE',justification:'Reviewed exact record',signature,trust:{...trust,[owner]:pub}}),/NOT_INDEPENDENT/);
});

test('actual isolated Postgres request/decision removes exactly one case object and atomically retains hash-only tombstone',async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 try {
  await db.exec("create extension pgcrypto; create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select null::uuid $$;");
  await db.exec(readFileSync('supabase/migrations/20260816124000_sfi_case_platform_operational_v1.sql','utf8'));
  await db.exec(readFileSync(migration,'utf8'));
  const acl=await db.query<{allowed:boolean}>("select has_function_privilege('authenticated','sfi_decide_case_evidence_removal_v1(uuid,uuid,uuid,text,text,jsonb,text)','execute') as allowed");
  assert.equal(acl.rows[0].allowed,false);
  await db.query('insert into auth.users values ($1),($2),($3)',[owner,approver,outsider]);
  await db.query("insert into sfi_tenants(id,tenant_key,name,created_by) values($1,'test','Test',$2)",[tenant,owner]);
  await db.query("insert into sfi_tenant_members(tenant_id,user_id,role) values($1,$2,'ADMIN')",[tenant,approver]);
  await db.query("insert into sfi_cases(id,tenant_id,owner_id,service_profile_id,subject,scope,system_boundary_ref,temporal_window) values($1,$2,$3,'CUSTOM_RESEARCH','test','test','{\"id\":\"system\"}','{\"cutoff\":\"2026-12-25\"}')",[caseId,tenant,owner]);
  const ref={id:'evidence',version:'1',hash:'a'.repeat(64)};
  const insert="insert into sfi_case_objects(id,case_id,tenant_id,owner_id,object_kind,epistemic_role,canonical_ref,payload) values($1,$2,$3,$4,'EVIDENCE','EVIDENCE',$5::jsonb,'{\"private\":\"never copy me\"}')";
  await db.query(insert,[objectId,caseId,tenant,owner,JSON.stringify(ref)]);
  await assert.rejects(db.query('delete from sfi_case_objects where id=$1',[objectId]),/GOVERNED_REMOVAL_REQUIRED/);
  await assert.rejects(db.query("update sfi_case_objects set payload='{}' where id=$1",[objectId]),/IMMUTABLE/);
  await assert.rejects(db.query("select sfi_request_case_evidence_removal_v1($1,$2,$3,'remove from case')",[caseId,outsider,objectId]),/FORBIDDEN/);
  const deniedRequest=(await db.query<{receipt:any}>("select sfi_request_case_evidence_removal_v1($1,$2,$3,'remove from case') as receipt",[caseId,owner,objectId])).rows[0].receipt;
  const deniedMaterial=approvalMaterial(deniedRequest,approver,'DENY','retain evidence',keyId);
  const deniedSignature=sign(null,Buffer.from(deniedMaterial),key.privateKey).toString('base64url');
  const denied=verifyRemovalApproval({request:deniedRequest,approverId:approver,decision:'DENY',justification:'retain evidence',signature:deniedSignature,trust});
  const deniedReceipt=(await db.query<{receipt:any}>("select sfi_decide_case_evidence_removal_v1($1,$2,$3,$4,$5,$6::jsonb,$7) as receipt",[caseId,approver,deniedRequest.requestId,denied.signedBytes,deniedSignature,JSON.stringify(pub),keyId])).rows[0].receipt;
  assert.equal(deniedReceipt.disposition,'DENIED');
  assert.equal((await db.query('select id from sfi_case_objects where id=$1',[objectId])).rows.length,1);
  const request=(await db.query<{receipt:any}>("select sfi_request_case_evidence_removal_v1($1,$2,$3,'remove from case') as receipt",[caseId,owner,objectId])).rows[0].receipt;
  const material=approvalMaterial(request,approver,'APPROVE','reviewed',keyId);
  const signature=sign(null,Buffer.from(material),key.privateKey).toString('base64url');
  const verified=verifyRemovalApproval({request,approverId:approver,decision:'APPROVE',justification:'reviewed',signature,trust});
  const call="select sfi_decide_case_evidence_removal_v1($1,$2,$3,$4,$5,$6::jsonb,$7) as receipt";
  await assert.rejects(db.query(call,[caseId,owner,request.requestId,material,signature,JSON.stringify(pub),keyId]),/DISTINCT/);
  const receipt=(await db.query<{receipt:any}>(call,[caseId,approver,request.requestId,verified.signedBytes,signature,JSON.stringify(pub),keyId])).rows[0].receipt;
  assert.equal(receipt.scope,'CASE_OBJECT_ONLY');
  assert.equal(receipt.disposition,'REMOVED_FROM_CASE');
  assert.equal((await db.query('select id from sfi_case_objects where id=$1',[objectId])).rows.length,0);
  assert.equal((await db.query("select id from sfi_case_audit_events where action='CASE_EVIDENCE_REMOVAL_DECIDED'")).rows.length,2);
  assert.doesNotMatch(JSON.stringify(receipt),/never copy me/);
  const decisionRow=(await db.query<any>("select * from sfi_case_audit_events where id=$1",[receipt.receiptId])).rows[0];
  const requestRow=(await db.query<any>("select * from sfi_case_audit_events where id=$1",[request.requestId])).rows[0];
  assert.equal(projectCommittedRemoval(decisionRow,requestRow)?.receiptHash,receipt.receiptHash);
  assert.equal(projectCommittedRemoval({...decisionRow,context:{...decisionRow.context,receiptHash:'f'.repeat(64)}},requestRow),null);
  assert.equal(projectCommittedRemoval(decisionRow,{...requestRow,context:{...requestRow.context,reason:'changed'}}),null);
  await assert.rejects(db.query(call,[caseId,approver,request.requestId,material,signature,JSON.stringify(pub),keyId]),/ALREADY_DECIDED/);
  await assert.rejects(db.query(insert,[randomUUID(),caseId,tenant,owner,JSON.stringify(ref)]),/RETIRED/);
  await assert.rejects(db.query("delete from sfi_case_audit_events where action='CASE_EVIDENCE_REMOVAL_DECIDED'"),/IMMUTABLE/);
  const horizon=projectCaseReconstructionHorizon([],[],[],true,100,0,[{evidenceRef:ref,removedAt:receipt.recordedAt,receiptId:receipt.receiptId,receiptHash:receipt.receiptHash,scope:'CASE_OBJECT_ONLY'}]);
  assert.equal(horizon.counts.removed,1);
  assert.equal(horizon.horizonCrossedAt,null);
  assert.equal(horizon.status,'GAPS_PRESENT');
 } finally {await db.close();}
});
