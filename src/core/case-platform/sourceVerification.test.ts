import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {parsePublicCommitment,projectReceiptAnchor,ANCHOR_FILE} from './receiptAnchor';
import {projectSourceVerification} from './sourceVerification';
import {approvalMaterial,publicKeyFingerprint,verifyCaseActionApproval,projectCaseActionReceipt} from './evidenceRemoval';
import {projectCaseReconstructionHorizon} from './temporalProvenance';
test('real PostgreSQL: source digest observation, distinct signed decision, stale context and denial boundaries',async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 const owner=randomUUID(),auditor=randomUUID(),outsider=randomUUID(),tenant=randomUUID(),caseId=randomUUID(),objectId=randomUUID(),proposal=randomUUID();
 const hash=createHash('sha256').update('local verification fixture').digest('hex');
 const ref={id:'case-source:local-sha256:'+hash,version:'1.0',hash};
 try{
  await db.exec("create extension pgcrypto; create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select null::uuid $$;");
  for(const file of ['20260816124000_sfi_case_platform_operational_v1.sql','20260816132000_sfi_enterprise_assurance_graph_v1.sql','20260816140000_sfi_case_governed_action_v1.sql','20261225100900_case_evidence_removal_v1.sql','20261225115300_case_source_verification_v1.sql','20261225115600_case_action_decision_receipt_v1.sql','20261225120300_case_receipt_anchor_v1.sql','20261225120800_case_atomic_transition_v1.sql'])await db.exec(readFileSync('supabase/migrations/'+file,'utf8'));
  await db.query('insert into auth.users values($1),($2),($3)',[owner,auditor,outsider]);
  await db.query("insert into sfi_tenants(id,tenant_key,name,created_by) values($1,'test','Test',$2)",[tenant,owner]);
  await db.query("insert into sfi_tenant_members(tenant_id,user_id,role) values($1,$2,'ADMIN')",[tenant,auditor]);
  await db.query("insert into sfi_cases(id,tenant_id,owner_id,service_profile_id,subject,scope,system_boundary_ref,temporal_window) values($1,$2,$3,'CUSTOM_RESEARCH','test','test','{\"id\":\"system\"}','{\"cutoff\":\"2026-12-25\"}')",[caseId,tenant,owner]);
  await db.query("insert into sfi_case_objects(id,case_id,tenant_id,owner_id,object_kind,epistemic_role,canonical_ref,payload) values($1,$2,$3,$4,'SOURCE','SOURCE',$5::jsonb,'{\"private\":\"not copied\"}')",[objectId,caseId,tenant,owner,JSON.stringify(ref)]);
  const verify="select sfi_verify_case_source_bytes_v1($1,$2,$3,$4,$5) as receipt";
  await assert.rejects(db.query(verify,[caseId,outsider,objectId,hash,26]),/FORBIDDEN/);
  const matched=(await db.query<any>(verify,[caseId,auditor,objectId,hash,26])).rows[0].receipt;
  assert.equal(matched.result,'MATCH');
  const mismatch=(await db.query<any>(verify,[caseId,auditor,objectId,'a'.repeat(64),26])).rows[0].receipt;
  assert.equal(mismatch.result,'MISMATCH');
  const audit=(await db.query<any>("select * from sfi_case_audit_events where id=$1",[matched.receiptId])).rows[0];
  const projected=projectSourceVerification(audit)!;
  assert.equal(projected.receiptHash,matched.receiptHash);assert.doesNotMatch(JSON.stringify(matched),/not copied/);
  assert.equal(projectSourceVerification({...audit,context:{...audit.context,observedHash:'b'.repeat(64)}}),null);
  await assert.rejects(db.query("delete from sfi_case_audit_events where id=$1",[matched.receiptId]),/IMMUTABLE/);
  const h=projectCaseReconstructionHorizon([{id:objectId,kind:'SOURCE',canonicalRef:ref,createdAt:'2026-12-25T00:00:00Z',payload:{}}],[{id:'d',createdAt:'2026-12-24T00:00:00Z',decidedBy:owner}],[],true,100,0,[],[projected]);
  assert.equal(h.sources[0].checks[0].result,'MATCH');assert.equal(h.horizonCrossedAt,null);
  await db.query("insert into sfi_case_action_proposals(id,case_id,tenant_id,owner_id,proposed_by,recommendation_ref,action_payload) values($1,$2,$3,$4,$4,'{\"id\":\"rec\"}','{\"action\":\"local test\"}')",[proposal,caseId,tenant,owner]);
  const get="select sfi_case_action_decision_context_v1($1,$2,$3) as receipt";
  await assert.rejects(db.query(get,[caseId,proposal,owner]),/DISTINCT/);
  const packet=(await db.query<any>(get,[caseId,proposal,auditor])).rows[0].receipt;
  assert.equal(packet.contextRefs.length,1);assert.doesNotMatch(JSON.stringify(packet),/not copied/);
  const key=generateKeyPairSync('ed25519'),pub=key.publicKey.export({format:'jwk'}),id=publicKeyFingerprint(pub);
  const material=approvalMaterial(packet,auditor,'REJECT','Missing required contract',id),sig=sign(null,Buffer.from(material),key.privateKey).toString('base64url');
  const verified=verifyCaseActionApproval({request:packet,approverId:auditor,decision:'REJECT',justification:'Missing required contract',signature:sig,trust:{[auditor]:pub}});
  const decide="select sfi_decide_case_action_v1($1,$2,$3,$4,$5,$6::jsonb,$7) as receipt";
  const result=(await db.query<any>(decide,[caseId,proposal,auditor,verified.signedBytes,sig,JSON.stringify(pub),id])).rows[0].receipt;
  assert.equal(result.proposal.status,'REJECTED');
  const decision=(await db.query<any>('select * from sfi_case_action_decisions where proposal_id=$1',[proposal])).rows[0];
  const decisionAudit=(await db.query<any>('select * from sfi_case_audit_events where id=$1',[decision.id])).rows[0];
  assert.equal(projectCaseActionReceipt(decisionAudit,decision)?.receiptHash,result.receipt.receiptHash);
  await assert.rejects(db.query(decide,[caseId,proposal,auditor,verified.signedBytes,sig,JSON.stringify(pub),id]),/CONFLICT/);

  const p2=randomUUID(),evidenceId=randomUUID();
  const complete={action:'local test',details:{purpose:'compare readings',hypothesis:'reading changes',contrast:'same instrument before and after',minimumReturn:{metric:'reading',operator:'PRESENT'},expectedReturn:{metric:'reading',expected:3},validFrom:new Date(Date.now()-3600000).toISOString(),validUntil:new Date(Date.now()+3600000).toISOString()}};
  await db.query("insert into sfi_case_action_proposals(id,case_id,tenant_id,owner_id,proposed_by,recommendation_ref,action_payload) values($1,$2,$3,$4,$4,'{\"id\":\"rec\"}',$5::jsonb)",[p2,caseId,tenant,owner,JSON.stringify(complete)]);
  const prepare=(await db.query<any>(get,[caseId,p2,auditor])).rows[0].receipt;
  const approval=approvalMaterial(prepare,auditor,'APPROVE','reviewed',id),approvalSig=sign(null,Buffer.from(approval),key.privateKey).toString('base64url');
  await assert.rejects(db.query(decide,[caseId,p2,auditor,approval,approvalSig,JSON.stringify(pub),id]),/ACCEPTANCE_CONTRACT_INCOMPLETE/);
  await db.query("insert into sfi_case_objects(id,case_id,tenant_id,owner_id,object_kind,epistemic_role,canonical_ref) values($1,$2,$3,$4,'EVIDENCE','EVIDENCE',$5::jsonb)",[evidenceId,caseId,tenant,owner,JSON.stringify({id:'evidence',version:'1',hash:'e'.repeat(64)})]);
  await assert.rejects(db.query(decide,[caseId,p2,auditor,approval,approvalSig,JSON.stringify(pub),id]),/SIGNED_CONTEXT_MISMATCH/);
  const fresh=(await db.query<any>(get,[caseId,p2,auditor])).rows[0].receipt;
  const freshApproval=approvalMaterial(fresh,auditor,'APPROVE','reviewed',id),freshSig=sign(null,Buffer.from(freshApproval),key.privateKey).toString('base64url');
  const check=verifyCaseActionApproval({request:fresh,approverId:auditor,decision:'APPROVE',justification:'reviewed',signature:freshSig,trust:{[auditor]:pub}});
  const approved=(await db.query<any>(decide,[caseId,p2,auditor,check.signedBytes,freshSig,JSON.stringify(pub),id])).rows[0].receipt;
  assert.equal(approved.proposal.status,'APPROVED');

  const anchorFile=Buffer.from(approved.receipt.receiptHash+'\n');
  const recordCreated=new Date(Date.now()+1000).toISOString();
  const sampleRecord={id:42,status:'published',metadata:{access_right:'open'},doi:'10.5281/zenodo.42',created:recordCreated,files:[{key:ANCHOR_FILE,size:anchorFile.length,checksum:'md5:'+createHash('md5').update(anchorFile).digest('hex')}]};
  const observed=parsePublicCommitment(sampleRecord,'42',anchorFile,approved.receipt.receiptHash);
  assert.throws(()=>parsePublicCommitment({...sampleRecord,status:'draft'},'42',anchorFile,approved.receipt.receiptHash),/INVALID/);
  assert.throws(()=>parsePublicCommitment(sampleRecord,'42',Buffer.from('tampered'),approved.receipt.receiptHash),/MISMATCH/);
  const anchorCall="select sfi_record_case_receipt_anchor_v1($1,$2,$3,$4,$5,$6,$7,$8) as receipt";
  await assert.rejects(db.query(anchorCall,[caseId,outsider,approved.receipt.decisionId,approved.receipt.receiptHash,observed.recordId,observed.doi,observed.recordCreatedAt,observed.fileSha256]),/FORBIDDEN/);
  await assert.rejects(db.query(anchorCall,[caseId,auditor,approved.receipt.decisionId,'b'.repeat(64),observed.recordId,observed.doi,observed.recordCreatedAt,observed.fileSha256]),/MISMATCH/);
  const anchor=(await db.query<any>(anchorCall,[caseId,auditor,approved.receipt.decisionId,approved.receipt.receiptHash,observed.recordId,observed.doi,observed.recordCreatedAt,observed.fileSha256])).rows[0].receipt;
  const anchorAudit=(await db.query<any>('select * from sfi_case_audit_events where id=$1',[anchor.anchorId])).rows[0];
  assert.equal(projectReceiptAnchor(anchorAudit)?.anchorHash,anchor.anchorHash);
  await assert.rejects(db.query('delete from sfi_case_audit_events where id=$1',[anchor.anchorId]),/IMMUTABLE/);

  const recordEvent="select sfi_record_case_action_event_v1($1,$2,$3,$4,clock_timestamp(),$5::jsonb,$6::jsonb) as result";
  await assert.rejects(db.query(recordEvent,[caseId,p2,outsider,'INTERVENTION','{}','[]']),/FORBIDDEN/);
  const event=(await db.query<any>(recordEvent,[caseId,p2,auditor,'INTERVENTION','{}','[]'])).rows[0].result;
  assert.equal(event.proposal.status,'EXECUTED');assert.equal(event.event.object_kind,'INTERVENTION');
  await assert.rejects(db.query(recordEvent,[caseId,p2,auditor,'INTERVENTION','{}','[]']),/CONFLICT/);
  const resultDetails=JSON.stringify({outcome:'Observed',measurements:{reading:3}}), evidenceRefs=JSON.stringify([{id:'evidence',version:'1',hash:'e'.repeat(64)}]);
  await assert.rejects(db.query(recordEvent,[caseId,p2,auditor,'RETURN',resultDetails,'[]']),/EVIDENCE_REQUIRED/);
  await db.exec("create function reject_return_fixture() returns trigger language plpgsql as $$ begin if new.status='RETURN_RECORDED' then raise exception 'fixture_transaction_failure'; end if; return new; end $$; create trigger zz_reject_return_fixture before update on sfi_case_action_proposals for each row execute function reject_return_fixture();");
  await assert.rejects(db.query(recordEvent,[caseId,p2,auditor,'RETURN',resultDetails,evidenceRefs]),/fixture_transaction_failure/);
  assert.equal(Number((await db.query<any>("select count(*) n from sfi_case_objects where case_id=$1 and object_kind='RETURN'",[caseId])).rows[0].n),0);
  assert.equal((await db.query<any>("select status from sfi_case_action_proposals where id=$1",[p2])).rows[0].status,'EXECUTED');
  await db.exec("drop trigger zz_reject_return_fixture on sfi_case_action_proposals;");
  const returned=(await db.query<any>(recordEvent,[caseId,p2,auditor,'RETURN',resultDetails,evidenceRefs])).rows[0].result;
  assert.equal(returned.proposal.status,'RETURN_RECORDED');assert.equal(returned.event.evidence_refs[0].id,'evidence');

  const revision=(await db.query<any>('select closure_revision,status from sfi_cases where id=$1',[caseId])).rows[0];
  const transition="select sfi_transition_case_atomic_v1($1,$2,$3,$4,$5,$6::jsonb) as result";
  // Default initial case is DRAFT, so establish OPEN through the actual lifecycle.
  if(revision.status==='DRAFT')await db.query(transition,[caseId,auditor,revision.closure_revision,'DRAFT','OPEN',null]);
  const open=(await db.query<any>('select closure_revision,status from sfi_cases where id=$1',[caseId])).rows[0];
  await db.query("update sfi_cases set scope='updated scope' where id=$1",[caseId]);
  const revised=(await db.query<any>('select closure_revision from sfi_cases where id=$1',[caseId])).rows[0].closure_revision;
  assert(Number(revised)>Number(open.closure_revision));
  const administrative={mode:'ADMINISTRATIVE',reason:'test withdrawal',gaps:['NO_RETURN'],inputHash:null,reportRef:null};
  await assert.rejects(db.query(transition,[caseId,outsider,open.closure_revision,'OPEN','CLOSED',JSON.stringify(administrative)]),/FORBIDDEN/);
  await assert.rejects(db.query(transition,[caseId,auditor,Number(revised)-1,'OPEN','CLOSED',JSON.stringify(administrative)]),/CONFLICT/);
  await assert.rejects(db.query(transition,[caseId,auditor,revised,'OPEN','CLOSED',JSON.stringify({...administrative,mode:'CERTIFIED'})]),/REPORT_REQUIRED/);
  const closed=(await db.query<any>(transition,[caseId,auditor,revised,'OPEN','CLOSED',JSON.stringify(administrative)])).rows[0].result;
  assert.equal(closed.status,'CLOSED');

  const reportId=randomUUID(),report={id:reportId,caseId,contract:'SFI-REPORT-1.0',version:'1.0',executionAuthority:false,generatedAt:new Date().toISOString(),deliveryFormats:['JSON']};
  const reportRevision=(await db.query<any>("select closure_revision from sfi_cases where id=$1",[caseId])).rows[0].closure_revision;
  const reportCall="select sfi_record_case_report_v1($1,$2,$3,$4::jsonb,$5) as receipt";
  await assert.rejects(db.query(reportCall,[caseId,outsider,reportRevision,JSON.stringify(report),'a'.repeat(64)]),/FORBIDDEN/);
  await db.exec("create function reject_report_fixture() returns trigger language plpgsql as $$ begin if new.object_kind='REPORT' then raise exception 'fixture_report_failure'; end if; return new; end $$; create trigger zz_reject_report_fixture before insert on sfi_case_objects for each row execute function reject_report_fixture();");
  await assert.rejects(db.query(reportCall,[caseId,auditor,reportRevision,JSON.stringify(report),'a'.repeat(64)]),/fixture_report_failure/);
  assert.equal(Number((await db.query<any>("select count(*) n from sfi_case_reports where id=$1",[reportId])).rows[0].n),0);
  await db.exec("drop trigger zz_reject_report_fixture on sfi_case_objects;");
  const reportReceipt=(await db.query<any>(reportCall,[caseId,auditor,reportRevision,JSON.stringify(report),'a'.repeat(64)])).rows[0].receipt;
  assert.equal(reportReceipt.reportId,reportId);
  assert.equal(Number((await db.query<any>("select count(*) n from sfi_case_objects where case_id=$1 and object_kind='REPORT' and canonical_ref->>'id'=$2",[caseId,reportId])).rows[0].n),1);
  const closureAudit=(await db.query<any>("select after_state from sfi_case_audit_events where case_id=$1 and action='CASE_STATUS_CHANGED' order by created_at desc limit 1",[caseId])).rows[0];
  assert.equal(closureAudit.after_state.closure.mode,'ADMINISTRATIVE');
  // Deterministic stale admission ordering against actual PostgreSQL:
  // the earlier read observed OPEN; closure commits; late writer must
  // lock the same parent BEFORE its terminal-state check and reject.
  assert.equal(open.status,'OPEN');
  const guard=(await db.query<any>("select pg_get_functiondef('public.sfi_case_child_admission_v1()'::regprocedure) def")).rows[0].def;
  assert(guard.indexOf('for update')>0);
  assert(guard.indexOf('for update')<guard.indexOf("c.status in ('CLOSED','REJECTED')"));
  const trigger=(await db.query<any>("select pg_get_triggerdef(oid) def from pg_trigger where tgname='sfi_case_child_admission_objects'")).rows[0].def;
  assert.match(trigger,/BEFORE INSERT OR DELETE OR UPDATE|BEFORE INSERT OR UPDATE OR DELETE/i);
  await assert.rejects(db.query("insert into sfi_case_objects(id,case_id,tenant_id,owner_id,object_kind,epistemic_role,canonical_ref) values($1,$2,$3,$4,'RECORD','RECORD','{\"id\":\"late\",\"hash\":\"h\"}')",[randomUUID(),caseId,tenant,owner]),/TERMINAL_FORBIDDEN/);
  await assert.rejects(db.query("insert into sfi_case_action_proposals(id,case_id,tenant_id,owner_id,proposed_by,recommendation_ref,action_payload) values($1,$2,$3,$4,$4,'{\"id\":\"rec\"}','{\"action\":\"late\"}')",[randomUUID(),caseId,tenant,owner]),/TERMINAL_FORBIDDEN/);
  assert.equal(Number((await db.query<any>("select count(*) n from sfi_case_objects where case_id=$1 and canonical_ref->>'id'='late'",[caseId])).rows[0].n),0);

 }finally{await db.close();}
});
