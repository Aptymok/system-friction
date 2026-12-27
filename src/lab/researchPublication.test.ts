import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '@/core/operational/common';
import { buildMethodLabPublicationPackage, normalizePublicResearchExperiment, projectVerifiedHubDeliveries, type MethodLabResearchObject } from './researchObjects';
import { SFI_RESEARCH_EDITORIAL_CONTRACT } from './researchPassportPreview';
import { inspectPublicationProposal, matchPublicationSnapshot, validateRootPublicationDecision, publicPublicationEnvelope, publicationTarget } from './researchPublication';

const object:MethodLabResearchObject={objectId:'SFI-EXPERIMENT-QA',objectClass:'RESEARCH',title:'PRIVATE-TITLE',publicTitle:'Public experiment',objective:'Bounded comparison',method:'PROTOCOL-001',state:'NEGATIVE_RESULT',epistemicState:'MIXED',returnState:'PENDING',publicationState:'PUBLIC_DERIVATIVE_READY',summary:'PRIVATE-RAW',publicSummary:'Negative result preserved.',confidence:null,evidenceRefs:['PRIVATE-ID'],findings:[],publicFindings:[{id:'F-1',title:'Failed contrast',state:'CONTRADICTED',summary:'No held-out gain.',evidenceRefs:['PRIVATE-ID']}],metrics:{private:1},publicMetrics:{gain:0},limitations:['PRIVATE-LIMIT'],publicLimitations:['No independent confirmation'],lineage:['PRIVATE-LINEAGE'],version:'1.0.0',source:'METHOD_LAB',updatedAt:'2026-12-27T00:00:00.000Z',editorialContract:SFI_RESEARCH_EDITORIAL_CONTRACT};
const pkg=buildMethodLabPublicationPackage(object);
const sel={proposalId:'2c6f56e4-8e9b-4f99-a9a0-0ec9763ce111',expectedVersion:object.version,expectedPackageHash:pkg.packageHash};
const proposal={id:sel.proposalId,proposal_type:'research_hub_promotion',status:'queued',approval_required:true,created_at:'2026-12-27T00:01:00Z',expected_field_delta:{actorId:'PRIVATE-REQUESTER',contentHash:pkg.packageHash,payload:{objectId:object.objectId,objectClass:object.objectClass,version:object.version,publicationState:'PUBLIC_DERIVATIVE_READY',packageHash:pkg.packageHash,target:'SFI-RESEARCH-HUB/05_RESEARCH_OBJECTS/SFI-EXPERIMENT-QA',rawDataIncluded:false,files:pkg.files.map(({path,sha256})=>({path,sha256}))}},outcome:{payloadPatch:{governanceDecision:'accept',decisionAuthority:'root',decisionActorId:'PRIVATE-APPROVER'}}};
const decision={event_id:'private-decision',event_name:'acp.proposal.design_approved',hash_self:'a'.repeat(64),occurred_at:'2026-12-27T00:02:00.000Z',payload:{proposal_id:sel.proposalId,governance_decision:'accept',decision_authority:'root',founder_decision:'accept',decision_actor_id:'PRIVATE-APPROVER',next_status:'design_approved'}};
test('exact pre-promotion package is recovered; changed snapshot and tampered bytes are rejected',()=>{
 const accepted=inspectPublicationProposal(proposal,sel);
 assert.equal(matchPublicationSnapshot(accepted,pkg).packageHash,pkg.packageHash);
 const current=buildMethodLabPublicationPackage({...object,publicationState:'PROMOTION_REQUESTED',updatedAt:'2026-12-27T00:01:00Z'});
 assert.throws(()=>matchPublicationSnapshot(accepted,current));
 const fake={...pkg,files:pkg.files.map((f,i)=>i?f:{...f,content:f.content+' changed'})};
 assert.throws(()=>matchPublicationSnapshot(accepted,fake));
});
test('restricted/private, proposal type, mismatch, traversal and unapproved status fail closed',()=>{
 for(const bad of [
  {...proposal,status:'proposed'},{...proposal,status:'rejected'},{...proposal,status:'frozen'},
  {...proposal,proposal_type:'something_else'},
  {...proposal,expected_field_delta:{...proposal.expected_field_delta,payload:{...proposal.expected_field_delta.payload,objectId:'SFI-AUDIT-0001'}}},
  {...proposal,expected_field_delta:{...proposal.expected_field_delta,payload:{...proposal.expected_field_delta.payload,publicationState:'PRIVATE'}}},
  {...proposal,expected_field_delta:{...proposal.expected_field_delta,payload:{...proposal.expected_field_delta.payload,rawDataIncluded:true}}}
 ])assert.throws(()=>inspectPublicationProposal(bad,sel));
 assert.throws(()=>inspectPublicationProposal(proposal,{...sel,expectedVersion:'2.0'}));
 assert.throws(()=>publicationTarget({objectId:'../parent',objectClass:'RESEARCH',version:'1.0'}));
 assert.throws(()=>publicationTarget({objectId:object.objectId,objectClass:'RESEARCH',version:'../v'}));
});
test('explicit genuine matching root decision required; controller or unlinked decision denied',()=>{
 const p=inspectPublicationProposal(proposal,sel);
 assert.equal(validateRootPublicationDecision(p,decision).hash,decision.hash_self);
 for(const bad of [
  {...decision,event_name:'acp.proposal.queued'},
  {...decision,payload:{...decision.payload,decision_authority:'controller'}},
  {...decision,payload:{...decision.payload,proposal_id:'different'}},
  {...decision,payload:{...decision.payload,decision_actor_id:'different'}}
 ])assert.throws(()=>validateRootPublicationDecision(p,bad));
});
test('public export requires exact immutable explicit authorization; no raw IDs in envelope',()=>{
 const p=inspectPublicationProposal(proposal,sel), d=validateRootPublicationDecision(p,decision);
 const auth={event_id:'PRIVATE-AUTH-EVENT',event_name:'method_lab.research_hub.publication_authorized',hash_self:'b'.repeat(64),occurred_at:'2026-12-27T00:03:00.000Z',payload:{proposalId:p.id,proposalHash:sha256(p.id),objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,target:publicationTarget(p),decisionEventHash:d.hash,authority:'ROOT',explicitPublicationAuthorization:true,rawDataIncluded:false,actorId:'PRIVATE-APPROVER'}};
 const envelope=publicPublicationEnvelope(p,pkg,d,auth);
 assert.equal(envelope.receipt.packageHash,pkg.packageHash);
 assert.equal(envelope.receipt.target,'05_RESEARCH_OBJECTS/SFI-EXPERIMENT-QA/versions/1.0.0');
 assert.equal(envelope.receipt.authorizationEventHash,auth.hash_self);
 const text=JSON.stringify(envelope);
 for(const secret of ['PRIVATE-RAW','PRIVATE-ID','PRIVATE-REQUESTER','PRIVATE-APPROVER','PRIVATE-AUTH-EVENT','private-decision',sel.proposalId])assert.ok(!text.includes(secret),secret);
 assert.ok(text.includes('CONTRADICTED'));
 assert.throws(()=>publicPublicationEnvelope(p,pkg,d,{...auth,payload:{...auth.payload,explicitPublicationAuthorization:false}}));
 assert.throws(()=>publicPublicationEnvelope(p,pkg,d,{...auth,payload:{...auth.payload,packageHash:'0'.repeat(64)}}));
});

test('public experiment descriptors are explicit, bounded, separate from private data and absent in legacy packages',()=>{
 assert.equal(normalizePublicResearchExperiment({protocol:'Public protocol',datasets:[{title:'Public data',identity:'version 1',scope:'Aggregate only',sourceUrl:'https://example.org/data?token=SECRET'}]}),null);
 const publicExperiment=normalizePublicResearchExperiment({protocol:'Public protocol',hypotheses:[{id:'H1',statement:'Positive effect',falsifier:'No gain',privateRef:'PRIVATE'}],datasets:[{title:'Public data',identity:'version 1',scope:'Aggregate only',sourceUrl:''}],private:'PRIVATE'});
 assert.ok(publicExperiment);
 assert.equal(publicExperiment.datasets[0].sourceUrl,'');
 const approved=buildMethodLabPublicationPackage({...object,publicExperiment});
 assert.ok('experiment' in approved.manifest.object);
 assert.ok(!JSON.stringify(approved).includes('SECRET'));
 assert.ok(!JSON.stringify(approved.manifest).includes('privateRef'));
 assert.ok(!('experiment' in pkg.manifest.object));
});

test('remote delivery verification requires exact main repository bytes and live Hub version index and object page',async()=>{
 const { verifyPublicHubReadback }=await import('./researchPublication');
 const p=inspectPublicationProposal(proposal,sel), d=validateRootPublicationDecision(p,decision);
 const auth={event_name:'method_lab.research_hub.publication_authorized',hash_self:'b'.repeat(64),occurred_at:'2026-12-27T00:03:00.000Z',payload:{proposalId:p.id,proposalHash:sha256(p.id),objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,target:publicationTarget(p),decisionEventHash:d.hash,authority:'ROOT',explicitPublicationAuthorization:true,rawDataIncluded:false}};
 const e=publicPublicationEnvelope(p,pkg,d,auth);
 const commit='c'.repeat(40);
 let corrupt=false,siteReady=false,liveFault:''|'missing'|'tampered'|'receipt'='';
 const fetcher=async (url:string|URL|Request)=>{
   const u=String(url);
   if(u.includes('/git/ref/heads/main'))return Response.json({object:{sha:commit}});
   if(u.endsWith('/data/authorized-publication-index.json'))return Response.json({versions:siteReady?[{objectId:p.objectId,version:p.version,packageHash:p.packageHash,receiptHash:e.receipt.receiptHash,target:e.receipt.target,objectUrl:'https://research.systemfriction.org/objects/'+p.objectId+'/'}]:[]});
   if(u.startsWith('https://research.systemfriction.org/objects/'))return new Response(siteReady?'exact '+p.packageHash:'absent');
   if(u.endsWith('PUBLICATION_RECEIPT.json'))return Response.json(u.startsWith('https://research.systemfriction.org/')&&liveFault==='receipt'?{...e.receipt,receiptHash:'0'.repeat(64)}:e.receipt);
   const f=e.files.find(x=>u.endsWith('/'+x.path));
   if(f&&u.startsWith('https://research.systemfriction.org/documents/')&&f.path==='README.md'){if(liveFault==='missing')return new Response('',{status:404});if(liveFault==='tampered')return new Response(f.content+' stale');}
   return f?new Response(corrupt&&f.path==='README.md'?f.content+' tampered':f.content):new Response('',{status:404});
 };
 assert.equal((await verifyPublicHubReadback(e,fetcher as typeof fetch)).state,'REPOSITORY_VERIFIED_SITE_PENDING');
 siteReady=true;
 assert.equal((await verifyPublicHubReadback(e,fetcher as typeof fetch)).state,'REPOSITORY_AND_SITE_VERIFIED');
 for(const fault of ['missing','tampered','receipt'] as const){liveFault=fault;assert.equal((await verifyPublicHubReadback(e,fetcher as typeof fetch)).state,'REPOSITORY_VERIFIED_SITE_PENDING');}
 liveFault='';
 corrupt=true;
 await assert.rejects(()=>verifyPublicHubReadback(e,fetcher as typeof fetch),/readback/);
});

test('cross-repository interoperability fixture preserves exact TypeScript package strings',async()=>{
 const x=process.env.SFI_HUB_QA_ENVELOPE_PATH;
 if(!x)return;
 const current={...object,publicExperiment:{protocol:'Public protocol — provenance & scope',hypotheses:[{id:'H-1',statement:'An improvement is possible.',falsifier:'No held-out gain.'}],datasets:[{title:'Public dataset',identity:'version 1',sourceUrl:'https://example.org/dataset',scope:'Aggregate only'}]}};
 const package1=buildMethodLabPublicationPackage(current);
 const selector={...sel,expectedPackageHash:package1.packageHash};
 const row={...proposal,expected_field_delta:{...proposal.expected_field_delta,contentHash:package1.packageHash,payload:{...proposal.expected_field_delta.payload,packageHash:package1.packageHash,files:package1.files.map(({path,sha256})=>({path,sha256}))}}};
 const p=inspectPublicationProposal(row,selector),d=validateRootPublicationDecision(p,decision);
 const auth={event_name:'method_lab.research_hub.publication_authorized',hash_self:'b'.repeat(64),occurred_at:'2026-12-27T00:03:00.000Z',payload:{proposalId:p.id,proposalHash:sha256(p.id),objectId:p.objectId,objectClass:p.objectClass,version:p.version,packageHash:p.packageHash,target:publicationTarget(p),decisionEventHash:d.hash,authority:'ROOT',explicitPublicationAuthorization:true,rawDataIncluded:false}};
 const envelope=publicPublicationEnvelope(p,package1,d,auth);
 const {writeFileSync}=await import('node:fs');
 writeFileSync(x,JSON.stringify(envelope));
});

test('Method Lab projects only hash-verified dual readback separately from the research object',()=>{
 const payload={objectId:object.objectId,version:'1.0.0',packageHash:pkg.packageHash,receiptHash:'d'.repeat(64),commit:'c'.repeat(40),objectUrl:'https://research.systemfriction.org/objects/'+object.objectId+'/',checkedAt:'2026-12-27T00:04:00.000Z',state:'REPOSITORY_AND_SITE_VERIFIED',proposalId:'PRIVATE'};
 const event={event_id:'PRIVATE-EVENT',event_name:'SFI_RESEARCH_HUB_TRANSPORT_RETURN_RECORDED',logbook_id:'BR',epistemic_class:'observed',schema_version:'2026-05-27.epistemic-events.v1',source:{sourceId:'SYSTEM_FRICTION_INSTITUTE',sourceType:'operational_runtime'},confidence:1,payload,checksum:sha256(payload),lineage:['PRIVATE'],uncertainty:null,occurred_at:'2026-12-27T00:04:00.000Z',hash_prev:null};
 const hash_self=sha256({eventId:event.event_id,eventName:event.event_name,logbookId:event.logbook_id,epistemicClass:event.epistemic_class,schemaVersion:event.schema_version,source:event.source,confidence:event.confidence,payload:event.payload,checksum:event.checksum,lineage:event.lineage,uncertainty:event.uncertainty,occurredAt:event.occurred_at,hashPrev:event.hash_prev});
 const projection=projectVerifiedHubDeliveries([{...event,hash_self},{...event,hash_self}]);
 assert.equal(projection.length,1);assert.equal(projection[0].version,'1.0.0');assert.ok(!JSON.stringify(projection).includes('PRIVATE'));
 assert.equal(projectVerifiedHubDeliveries([{...event,hash_self:'0'.repeat(64)}]).length,0);
 assert.equal(projectVerifiedHubDeliveries([{...event,hash_self,payload:{...payload,state:'REPOSITORY_VERIFIED_SITE_PENDING'}}]).length,0);
 assert.equal(object.publicationState,'PUBLIC_DERIVATIVE_READY');
});
