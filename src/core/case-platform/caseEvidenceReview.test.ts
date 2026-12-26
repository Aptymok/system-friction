import test from 'node:test';
import assert from 'node:assert/strict';
import {planCaseEvidenceReview,projectRequirementCoverage} from './caseEvidenceReview';
const window={mode:'RETROLONGITUDINAL',basis:'RECONSTRUCTED_TIME',start:'2025-01-01T00:00:00Z',end:'2025-12-31T23:59:59Z',cutoff:'2026-01-01T00:00:00Z'};
const source={kind:'SOURCE',canonicalRef:{id:'source-a',hash:'a'.repeat(64)},payload:{sourceType:'OFFICIAL_PUBLIC_DOCUMENT',externalRef:'https://www.example.gov/doc',metadata:{sourceStatus:'PUBLIC_URL_VERIFIED__RAW_CONTENT_NOT_PERSISTED'}}};
const caseRecord={id:'test-case',tenantId:'test-tenant',subject:'institution',scope:'Caso documental público y no adversarial',temporalWindow:window};
test('packet-only cannot fetch even a declared official source; public documented direct link may be read without auto admission',()=>{
 const blocked=planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'Reconstruct strictly from the supplied packet. Do not import external facts.'},objects:[source],now:'2026-12-26T00:00:00Z'});
 assert.equal(blocked.targets.length,0);assert.equal(blocked.policy,'PACKET_ONLY');
 const publicPlan=planCaseEvidenceReview({caseRecord,objects:[source],now:'2026-12-26T00:00:00Z'});
 assert.equal(publicPlan.targets.length,1);
 assert.equal(planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'personal case'},objects:[source],now:'2026-12-26T00:00:00Z'}).targets.length,0);
 const rolling={...source,payload:{...source.payload,externalRef:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'}};
 assert.equal(planCaseEvidenceReview({caseRecord,objects:[rolling],now:'2026-12-26T00:00:00Z'}).targets.length,0);
});
test('URL counts are not 79 percent coverage; no declared expected outputs means unknown',()=>{
 const result=projectRequirementCoverage({caseRecord,objects:[source],chain:null,searchReceipts:[],verification:[],asOf:'2026-12-26T00:00:00Z'});
 assert.equal(result.coverage,null);assert.equal(result.readyForReview,false);
});
test('TEST documentary requirement matrix counts actual reviewed criteria, not URLs, and mandatory missing blocks 80%',()=>{
 const ids=Array.from({length:5},(_,i)=>'criterion-'+i);
 const expectedOutputs=ids.map((id,i)=>({id,mandatory:i===4,proposition:'test proposition '+i,expectedOutput:'test output '+i,authorityHost:'www.example.gov',sourceType:'OFFICIAL_PUBLIC_DOCUMENT',uncertaintyPolicy:'test uncertainty',windowStart:'2025-01-01T00:00:00Z',windowEnd:'2025-12-31T23:59:59Z'}));
 const declaration={kind:'RECORD',createdAt:'2026-12-25T00:00:00Z',payload:{contract:'SFI-CASE-EVIDENCE-REQUIREMENTS-1.0',caseId:caseRecord.id,subject:caseRecord.subject,scope:caseRecord.scope,caseCutoff:window.cutoff,expectedOutputs}};
 const s={...source,canonicalRef:{id:'s',hash:'b'.repeat(64),version:'1'},payload:{...source.payload,metadata:{sha256Basis:'EXACT_SOURCE_RESPONSE_BYTES',sourcePublishedAt:'2025-01-02T00:00:00Z',sourceAvailableAt:'2025-01-02T00:00:00Z'}}};
 const evidence=ids.map((id,i)=>({kind:'EVIDENCE',canonicalRef:{id:'e'+i,hash:'c'.repeat(64),version:'1'},payload:{},sourceRefs:[s.canonicalRef],observedAt:'2025-03-01T00:00:00Z'}));
 const assessments=ids.map((id,i)=>({id:'obj'+i,kind:'EPISTEMIC_ASSESSMENT',canonicalRef:{id:'a'+i,hash:'d'.repeat(64),version:'1'},payload:{requirementId:id,assessedBy:'reviewer',assessedAt:'2026-12-25T00:00:00Z',decision:'ACCEPTED',rationale:'test rationale',proposition:expectedOutputs[i].proposition,expectedOutput:expectedOutputs[i].expectedOutput,subjectFit:'VERIFIED',scopeFit:'VERIFIED',authorityFit:'PRIMARY_FOR_PROPOSITION',temporalFit:'VERIFIED',uncertainty:'test uncertainty',negativeEvidenceReviewed:true,negativeEvidenceRefs:[],negativeEvidenceReason:'test bounded search, absence not proven',sourceRef:s.canonicalRef,publicationAt:'2025-01-02T00:00:00Z',availableAt:'2025-01-02T00:00:00Z'},evidenceRefs:[evidence[i].canonicalRef]}));
 const common={caseRecord,objects:[declaration,s,...evidence,...assessments.slice(0,4)],chain:{provenance:{adjudications:evidence.map(e=>({state:'ACCEPTED',evidenceRef:e.canonicalRef}))}},searchReceipts:[{retrievals:[{sourceRef:s.canonicalRef,status:'FETCHED_COMPLETE',sha256:s.canonicalRef.hash,finalUrl:s.payload.externalRef,retrievedAt:'2026-12-25T00:00:00Z'}]}],verification:[{result:'MATCH',auditorId:'different-reviewer',sourceRef:s.canonicalRef,checkedAt:'2026-12-25T00:00:00Z'}],assessmentActors:assessments.map(a=>({objectId:a.id,actorId:'reviewer'})),asOf:'2026-12-26T00:00:00Z'};
 const partial=projectRequirementCoverage(common);
 assert.equal(partial.coverage,.8);assert.equal(partial.mandatorySatisfied,false);assert.equal(partial.readyForReview,false);
 assert.equal(projectRequirementCoverage({...common,objects:[declaration,s,...evidence,...assessments]}).readyForReview,true);
 assert.equal(projectRequirementCoverage({...common,assessmentActors:[]}).coverage,0);
 assert.equal(projectRequirementCoverage({...common,verification:[{...common.verification[0],auditorId:'reviewer'}]}).coverage,0);
 assert.equal(projectRequirementCoverage({...common,objects:[declaration,s,...evidence,...assessments]}).closureAuthorized,false);
});

test('TEST worker invocation writes a scoped review receipt, never case status; packet-only makes zero external calls; retry skips',async()=>{
 const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');
 const caseId='test-case',tenantId='test-tenant',ownerId='test-owner';
 const current={id:caseId,tenant_id:tenantId,owner_id:ownerId,status:'OPEN',updated_at:'2026-12-25T00:00:00Z'};
 let written:any=null,fetches=0,discovery=0;
 const db={from(table:string){let idQuery=false;const q:any={select:()=>q,is:()=>q,in:()=>q,order:()=>q,limit:()=>q,eq:(key:string)=>{if(key==='event_id')idQuery=true;return q;},maybeSingle:async()=>({data:table==='sfi_cases'?current:idQuery?written:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:table==='sfi_cases'?[current]:written?[written]:[],error:null}).then(resolve)};return q;}};
 const deps={db:db as never,readCase:async()=>({caseRecord:{...caseRecord,scope:'Strictly from the supplied packet. Do not import external facts.',status:'OPEN'},objects:[source],readiness:{missingSources:['SOURCE_A']}} as never),retrieve:async()=>{fetches++;throw Error('packet must not fetch')},discover:async()=>{discovery++;throw Error('packet must not discover')},append:async(v:any)=>{written={event_id:v.eventId,payload:v.payload};return {ok:true,data:{event_id:v.eventId}} as any}};
 const first=await runCaseEvidenceSeeking({now:'2026-12-26T00:00:00Z'},deps);
 assert.equal(first.results[0].state,'PACKET_ONLY_NO_EGRESS');assert.equal(fetches,0);assert.equal(discovery,0);assert.equal(written.payload.statusChanged,false);assert.equal(written.payload.closureAuthorized,false);
 assert.equal(written.payload.tenantId,tenantId);assert.equal(current.status,'OPEN');
 assert.equal((await runCaseEvidenceSeeking({now:'2026-12-26T01:00:00Z'},deps)).processed,0);
});

test('TEST public retrieval records bytes as SOURCE capture only and never visits lookalike/credential/private hosts',async()=>{
 const {publicOfficialUrl}=await import('./caseEvidenceReview');
 for(const u of ['http://www.example.gov','https://www.example.gov.evil.test/','https://www.example.gov@evil.test/','https://127.0.0.1/','https://www.example.gov:8443/','https://www.example.gov/?token=private'])
  assert.equal(publicOfficialUrl(u),null);
 const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');
 const current={id:'test-case',tenant_id:'test-tenant',owner_id:'test-owner',status:'OPEN',updated_at:'2026-12-25T00:00:00Z'};
 let written:any=null,calls=0;
 const db={from(table:string){let idQuery=false;const q:any={select:()=>q,is:()=>q,in:()=>q,order:()=>q,limit:()=>q,eq:(key:string)=>{if(key==='event_id')idQuery=true;return q;},maybeSingle:async()=>({data:table==='sfi_cases'?current:idQuery?written:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:table==='sfi_cases'?[current]:written?[written]:[],error:null}).then(resolve)};return q;}};
 const deps={db:db as never,readCase:async()=>({caseRecord:{...caseRecord,status:'OPEN'},objects:[source],readiness:{missingSources:['SOURCE_A']}} as never),
 retrieve:async(url:string,host:string)=>{calls++;assert.equal(url,'https://www.example.gov/doc');assert.equal(host,'www.example.gov');return {status:'FETCHED_COMPLETE',reason:'TEST_ONLY_TRANSPORT',requestedUrl:url,finalUrl:url,sha256:'e'.repeat(64),retrievedAt:'2026-12-26T00:00:00Z',redirects:[]} as any;},
 discover:async()=>{throw Error('No declared public query')},append:async(v:any)=>{written={event_id:v.eventId,payload:v.payload};return {ok:true,data:{event_id:v.eventId}} as any}};
 const first=await runCaseEvidenceSeeking({now:'2026-12-26T00:00:00Z'},deps);
 assert.equal(calls,1);assert.equal(first.results[0].state,'SOURCE_CAPTURE_AVAILABLE_REVIEW_REQUIRED');
 assert.equal(written.payload.retrievals[0].sha256,'e'.repeat(64));assert.equal(written.payload.retrievals[0].comparison,'PREVIOUS_FULL_BYTES_NOT_AVAILABLE');
 assert.equal(written.payload.evidenceAdmitted,false);assert.equal(current.status,'OPEN');
 assert.equal((await runCaseEvidenceSeeking({now:'2026-12-26T01:00:00Z'},deps)).processed,0);assert.equal(calls,1);
});
