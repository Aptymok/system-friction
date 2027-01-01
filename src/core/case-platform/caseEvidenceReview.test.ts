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
 const benchmark={...source,payload:{...source.payload,sourceType:'PUBLIC_BENCHMARK_SCHEMA'}};assert.equal(planCaseEvidenceReview({caseRecord,objects:[benchmark],now:'2026-12-26T00:00:00Z'}).targets.length,1);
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
 assert.equal(projectRequirementCoverage(common).coverage,0); // hash alone is not custody
 const retained={sourceRef:s.canonicalRef,retainedSourceRef:{id:'retained-copy',hash:s.canonicalRef.hash},observedHash:s.canonicalRef.hash,verifiedAt:'2026-12-25T00:00:00Z',byteCount:42,state:'PRIVATE_STORAGE_BYTES_MATCHED' as const};
 const proven={...common,verifiedCustody:[retained]};
 const partial=projectRequirementCoverage(proven);
 assert.equal(partial.coverage,.8);assert.equal(partial.mandatorySatisfied,false);assert.equal(partial.readyForReview,false);
 assert.equal(projectRequirementCoverage({...proven,objects:[declaration,s,...evidence,...assessments]}).readyForReview,true);
 assert.equal(projectRequirementCoverage({...proven,assessmentActors:[]}).coverage,0);
 assert.equal(projectRequirementCoverage({...proven,verification:[{...common.verification[0],auditorId:'reviewer'}]}).coverage,0);
 assert.equal(projectRequirementCoverage({...proven,objects:[declaration,s,...evidence,...assessments]}).closureAuthorized,false);
});


async function signedTestCaseReview(v:any,at:string){
 const {hashEpistemicEvent}=await import('@/memory/events/eventStore');
 const {canonicalizeEventPayload}=await import('../../../packages/events/src/schema');
 const {createHash}=await import('node:crypto');
 const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(v.payload))).digest('hex');
 const material={eventId:v.eventId,eventName:v.eventName,logbookId:v.logbookId,epistemicClass:'derived' as const,schemaVersion:'2026-05-27.epistemic-events.v1',source:v.source,confidence:v.confidence,payload:v.payload,checksum,lineage:v.lineage??[],occurredAt:at,hashPrev:null,uncertainty:v.uncertainty??undefined};
 return {event_id:v.eventId,event_name:v.eventName,logbook_id:v.logbookId,epistemic_class:'derived',schema_version:material.schemaVersion,source:v.source,actor_id:null,confidence:v.confidence,payload:v.payload,checksum,lineage:material.lineage,uncertainty:material.uncertainty??null,occurred_at:at,created_at:at,hash_prev:null,hash_self:hashEpistemicEvent(material)};
}

test('TEST worker invocation writes a scoped review receipt, never case status; packet-only makes zero external calls; retry skips',async()=>{
 const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');
 const caseId='test-case',tenantId='test-tenant',ownerId='test-owner';
 const current={id:caseId,tenant_id:tenantId,owner_id:ownerId,status:'OPEN',updated_at:'2026-12-25T00:00:00Z'};
 let written:any=null,fetches=0,discovery=0;
 const db={from(table:string){let idQuery=false;const q:any={select:()=>q,is:()=>q,in:()=>q,order:()=>q,limit:()=>q,eq:(key:string)=>{if(key==='event_id')idQuery=true;return q;},maybeSingle:async()=>({data:table==='sfi_cases'?current:idQuery?written:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:table==='sfi_cases'?[current]:written?[written]:[],error:null}).then(resolve)};return q;}};
 const deps={db:db as never,readCase:async()=>({caseRecord:{...caseRecord,scope:'Strictly from the supplied packet. Do not import external facts.',status:'OPEN'},objects:[source],readiness:{missingSources:['SOURCE_A']}} as never),retrieve:async()=>{fetches++;throw Error('packet must not fetch')},discover:async()=>{discovery++;throw Error('packet must not discover')},append:async(v:any)=>{written=await signedTestCaseReview(v,'2026-12-26T00:00:00Z');return {ok:true,data:{event_id:v.eventId}} as any}};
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
 discover:async()=>{throw Error('No declared public query')},append:async(v:any)=>{written=await signedTestCaseReview(v,'2026-12-26T00:00:00Z');return {ok:true,data:{event_id:v.eventId}} as any}};
 const first=await runCaseEvidenceSeeking({now:'2026-12-26T00:00:00Z'},deps);
 assert.equal(calls,1);assert.equal(first.results[0].state,'SOURCE_BYTES_HASH_OBSERVED_NOT_RETAINED');
 assert.equal(written.payload.retrievals[0].sha256,'e'.repeat(64));assert.equal(written.payload.retrievals[0].comparison,'PREVIOUS_FULL_BYTES_NOT_AVAILABLE');
 assert.equal(written.payload.evidenceAdmitted,false);assert.equal(current.status,'OPEN');
 assert.equal((await runCaseEvidenceSeeking({now:'2026-12-26T01:00:00Z'},deps)).processed,0);assert.equal(calls,1);
});

test('draft uses actual case question and required source types without freeze or score',()=>{const result=projectRequirementCoverage({caseRecord,objects:[{kind:'UNRESOLVED_QUESTION',payload:{question:'Which physical observation was recorded?'},canonicalRef:{id:'q'}},source],readiness:{requiredSources:['INDEPENDENT_OBSERVATION']},chain:null,searchReceipts:[],verification:[],asOf:'2026-12-26T00:00:00Z'});assert.equal(result.coverage,null);assert.ok('draft' in result);assert.equal(result.draft?.state,'PROPOSED_NOT_FROZEN');assert.ok(result.draft?.requirements.some(r=>r.statement==='Which physical observation was recorded?'));assert.ok(result.draft?.requirements.some(r=>r.statement==='INDEPENDENT_OBSERVATION'));});

test('TEST canonical receipt verifies offset timestamp and rejects changed payload/hash',async()=>{const {verifyCaseSearchEvent}=await import('./caseEvidenceSeeking');const {hashEpistemicEvent}=await import('@/memory/events/eventStore');const {canonicalizeEventPayload}=await import('../../../packages/events/src/schema');const {createHash}=await import('node:crypto');const payload={contract:'SFI-CASE-EVIDENCE-REVIEW-1.0',caseId:'test-case',tenantId:'test-tenant'};const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(payload))).digest('hex');const material={eventId:'test-event',eventName:'SFI_CASE_SOURCE_REVIEW_RECORDED',logbookId:'case-source-review:test-case',epistemicClass:'derived' as const,schemaVersion:'2026-05-27.epistemic-events.v1',source:{sourceId:'sfi_case_evidence_seeking'},confidence:0,payload,checksum,lineage:[],occurredAt:'2026-12-26T22:07:49.752Z',hashPrev:null};const v={event_id:material.eventId,event_name:material.eventName,logbook_id:material.logbookId,epistemic_class:material.epistemicClass,schema_version:material.schemaVersion,source:material.source,actor_id:null,confidence:0,payload,checksum,lineage:[],uncertainty:null,occurred_at:'2026-12-26T22:07:49.752+00:00',hash_prev:null,hash_self:hashEpistemicEvent(material)};assert.equal(verifyCaseSearchEvent(v,'test-case','test-tenant'),true);assert.equal(verifyCaseSearchEvent({...v,payload:{...payload,state:'forged'}},'test-case','test-tenant'),false);assert.equal(verifyCaseSearchEvent({...v,hash_self:'x'},'test-case','test-tenant'),false);});

test('TEST private stored copy must actually hash-match, with exact case and tenant scope',async()=>{const {verifyRetainedCaseSourceBytes}=await import('./caseEvidenceSeeking');const {createHash}=await import('node:crypto');const bytes=Buffer.from('test retained material'),hash=createHash('sha256').update(bytes).digest('hex');const original={...source,canonicalRef:{id:'s',hash}};const path='test-tenant/test-case/source/test/file.pdf';const copy={...source,canonicalRef:{id:'copy',hash},payload:{externalRef:'storage://field-evidence/'+path,metadata:{caseId:'test-case',tenantId:'test-tenant',visibility:'private',size:bytes.length,storagePath:path}}};let calls=0;let data=new Blob([bytes]);const db={storage:{from:()=>({list:async()=>({data:[{name:'file.pdf',metadata:{size:bytes.length}}],error:null}),download:async()=>{calls++;return {data,error:null}}})}} as never;const args={caseId:'test-case',tenantId:'test-tenant',objects:[original,copy] as never,receipts:[{retrievals:[{sha256:hash}]}]};assert.equal((await verifyRetainedCaseSourceBytes(args,db)).length,1);data=new Blob([Buffer.alloc(bytes.length)]);assert.equal((await verifyRetainedCaseSourceBytes(args,db)).length,0);const before=calls;assert.equal((await verifyRetainedCaseSourceBytes({...args,tenantId:'other'},db)).length,0);assert.equal(calls,before);});

test('TEST one ledger claim wins parallel egress; duplicate claim refuses second fetch',async()=>{const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');const current={id:'test-case',tenant_id:'test-tenant',owner_id:'test-owner',status:'OPEN',updated_at:'2026-12-25T00:00:00Z'};const db={from(table:string){const q:any={select:()=>q,is:()=>q,in:()=>q,order:()=>q,limit:()=>q,eq:()=>q,maybeSingle:async()=>({data:table==='sfi_cases'?current:null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:table==='sfi_cases'?[current]:[],error:null}).then(resolve)};return q;}};const unique=new Set<string>();let fetches=0;const deps={db:db as never,readCase:async()=>({caseRecord:{...caseRecord,status:'OPEN'},objects:[source],readiness:{requiredSources:['TEST']}} as never),retrieve:async()=>{fetches++;return {status:'BLOCKED_RETRIEVAL',reason:'TEST_ONLY',sha256:null,requestedUrl:'https://www.example.gov/doc',finalUrl:null,redirects:[],retrievedAt:'2026-12-26T00:00:00Z'} as any},append:async(v:any)=>{if(unique.has(v.eventId))return {ok:false,error:'unique'} as any;unique.add(v.eventId);return {ok:true,data:{event_id:v.eventId}} as any}};const results=await Promise.all([runCaseEvidenceSeeking({now:'2026-12-26T00:00:00Z'},deps),runCaseEvidenceSeeking({now:'2026-12-26T00:00:00Z'},deps)]);assert.equal(fetches,1);assert.ok(results.some(r=>r.results[0].state==='EGRESS_CLAIM_NOT_ACQUIRED_NO_RETRY_TODAY'));});

test('TEST exact scoped public allowlist can seek a missing source without an existing SOURCE object',()=>{
 const protocol={kind:'RECORD',canonicalRef:{id:'authorization',hash:'f'.repeat(64)},payload:{contract:'SFI-CASE-PUBLIC-EVIDENCE-SEARCH-1.0',policy:'PUBLIC_OFFICIAL_KNOWN_LINKS_ONLY',caseId:caseRecord.id,caseCutoff:window.cutoff,allowedUrls:['https://www.example.gov/archive/2025']}};
 const plan=planCaseEvidenceReview({caseRecord,objects:[protocol],now:'2026-12-26T00:00:00Z',readiness:{missingSources:['OFFICIAL_PUBLIC_DOCUMENT']}} as Parameters<typeof planCaseEvidenceReview>[0]);
 assert.equal(plan.targets.length,1);
 assert.equal(plan.targets[0].url,'https://www.example.gov/archive/2025');
 assert.equal(plan.targets[0].sourceRef.id,undefined); // RECORD is not SOURCE
 assert.equal(plan.targets[0].authorizationRef?.id,'authorization');
 const mismatch=planCaseEvidenceReview({caseRecord,objects:[source,{...protocol,payload:{...protocol.payload,caseId:'unrelated'}}],now:'2026-12-26T00:00:00Z'});
 assert.equal(mismatch.targets.length,0); // invalid explicit policy may not silently fall back
 const noReference=planCaseEvidenceReview({caseRecord,objects:[{...protocol,canonicalRef:{id:'authorization'}}],now:'2026-12-26T00:00:00Z'});
 assert.equal(noReference.targets.length,0);
 assert.equal((plan as any).acquisition.tasks[0].stage,'RETRIEVAL');
 assert.equal((plan as any).acquisition.tasks[0].responsibility,'SFI');
 assert.equal((plan as any).acquisition.tasks[0].sourceType,'OFFICIAL_PUBLIC_DOCUMENT');
 assert.equal((plan as any).acquisition.tasks[0].windowEnd,window.end);
 assert.equal((plan as any).acquisition.ownerEvidenceRequired,false);
});

test('TEST missing public protocol is SFI discovery work, private packet gap is custody input, neither sends case prose',()=>{
 const publicPlan=planCaseEvidenceReview({caseRecord,objects:[],readiness:{missingSources:['OFFICIAL_PUBLIC_DATA_API']},now:'2026-12-26T00:00:00Z'} as Parameters<typeof planCaseEvidenceReview>[0]);
 assert.equal(publicPlan.discovery,null);assert.equal(publicPlan.targets.length,0);
 assert.equal((publicPlan as any).acquisition.tasks[0].stage,'DISCOVERY');
 assert.equal((publicPlan as any).acquisition.tasks[0].responsibility,'SFI');
 assert.equal((publicPlan as any).acquisition.ownerEvidenceRequired,false);
 const packet=planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'Strictly from the supplied packet. Do not import external facts.'},objects:[],readiness:{missingSources:['PRIVATE_ORIGINAL_RECORD']},now:'2026-12-26T00:00:00Z'} as Parameters<typeof planCaseEvidenceReview>[0]);
 assert.equal(packet.targets.length,0);assert.equal(packet.discovery,null);
 assert.equal((packet as any).acquisition.tasks[0].responsibility,'SFI');
 assert.equal((packet as any).acquisition.ownerEvidenceRequired,false); // packet may be in existing SFI custody
 const ownerOnly={kind:'RECORD',canonicalRef:{id:'confirmed-custody'},payload:{contract:'SFI-CASE-SOURCE-PROTOCOL-1.0',caseCutoff:window.cutoff,requiredSourceTypes:['PRIVATE_ORIGINAL_RECORD','INDEPENDENT_OBSERVATION'],observationMode:'READ_ONLY',question:'TEST original packet',externalCustodyRequirements:[{sourceType:'PRIVATE_ORIGINAL_RECORD',custody:'EXTERNAL_CUSTODIAN_ONLY',internalRecovery:'EXHAUSTED'}]}};
 const owner=planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'Strictly from the supplied packet. Do not import external facts.'},objects:[ownerOnly],readiness:{missingSources:['PRIVATE_ORIGINAL_RECORD']},sourceProtocolReadiness:{protocolStatus:'DECLARED',sourceProtocolRef:'confirmed-custody'},now:'2026-12-26T00:00:00Z'} as Parameters<typeof planCaseEvidenceReview>[0]);
 assert.equal((owner as any).acquisition.tasks[0].responsibility,'CASE_OWNER_OR_CUSTODIAN');
 assert.equal((owner as any).acquisition.ownerEvidenceRequired,true);
 const undeclared=planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'unclassified scope'},objects:[],readiness:{missingSources:['SOURCE_PROTOCOL_UNAVAILABLE']},now:'2026-12-26T00:00:00Z'} as Parameters<typeof planCaseEvidenceReview>[0]);
 assert.equal((undeclared as any).acquisition.tasks[0].stage,'PROTOCOL');
 assert.equal((undeclared as any).acquisition.ownerEvidenceRequired,false);
});


test('TEST actual publisher namespaces accepted only for bounded public resource paths; DOF PDF query narrowly constrained',async()=>{
 const {publicOfficialUrl}=await import('./caseEvidenceReview');
 for(const url of ['https://open.spotify.com/album/7nJxUFeok11OGw5yaqesOW','https://miaa.mx/contabilidad/2026/3erTrimestre/programaticos/Indicadores-de-Resultados-ok.pdf','https://dof.gob.mx/abrirPDF.php?anio=2026&archivo=27022026-MAT.pdf&repo='])assert.ok(publicOfficialUrl(url));
 for(const url of ['https://open.spotify.com/user/private-account','https://miaa.mx/admin/private','https://dof.gob.mx/abrirPDF.php?anio=2026&archivo=27022026-MAT.pdf&repo=private','https://dof.gob.mx/abrirPDF.php?anio=2026&archivo=private.pdf&repo='])assert.equal(publicOfficialUrl(url),null);
});

test('daily single-case continuity heartbeat services all stable inventories of 8, 10 and 12 cases within one round',async()=>{
 const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');
 for(const count of [8,10,12]){
  const cases=Array.from({length:count},(_,i)=>({id:'fair-case-'+String(i).padStart(2,'0'),tenant_id:'test-tenant',owner_id:'test-owner',status:'OPEN',updated_at:'2026-12-25T00:00:00Z'}));
  const events:Record<string,unknown>[]=[];
  const db={from(table:string){let data:Record<string,unknown>[]=table==='sfi_cases'?cases:[...events].reverse();const q:any={select:()=>q,is:()=>q,in:(key:string,v:unknown[])=>{data=data.filter(r=>v.includes(r[key]));return q},order:()=>q,limit:(n:number)=>{data=data.slice(0,n);return q},eq:(key:string,v:unknown)=>{data=data.filter(r=>r[key]===v);return q},maybeSingle:async()=>({data:data[0]??null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data,error:null}).then(resolve)};return q}};
  let tick='';
  const deps={db:db as never,readCase:async(id:string)=>({caseRecord:{...caseRecord,id,scope:'Strictly from the supplied packet. Do not import external facts.',status:'OPEN'},objects:[source],readiness:{missingSources:['SOURCE_A']}} as never),retrieve:async()=>{throw Error('packet must not fetch')},discover:async()=>{throw Error('packet must not discover')},append:async(v:any)=>{
    events.push(await signedTestCaseReview(v,tick));
    return {ok:true,data:{event_id:v.eventId}} as any;
  }};
  for(let round=0;round<2;round++){
   const serviced=new Set<string>();
   for(let i=0;i<count;i++){
    tick=new Date(Date.UTC(2026,11,26+round*count+i,7,15)).toISOString();
    const result=await runCaseEvidenceSeeking({limit:1,now:tick},deps);
    assert.equal(result.ok,true);
    assert.equal(result.processed,1,`day ${i}, inventory ${count}`);
    serviced.add(String(result.results[0].caseId));
   }
   assert.equal(serviced.size,count,`all ${count} cases must be serviced by ${count} daily ticks in round ${round}`);
  }
  // A broken history must not authorize a repeat fetch, nor monopolize the
  // next slot. The receipt remains immutable; this only exercises a bad read.
  const firstId=cases[0].id;
  const firstReceipt=events.find(event=>(event.payload as any)?.caseId===firstId)!;
  firstReceipt.hash_self='unverified';
  tick=new Date(Date.UTC(2026,11,26+2*count,7,15)).toISOString();
  const result=await runCaseEvidenceSeeking({limit:1,now:tick},deps);
  assert.equal(result.ok,false);
  assert.equal(result.processed,1);
  assert.notEqual(result.results[0].caseId,firstId);
  assert.ok('historyWarnings' in result&&result.historyWarnings?.some(w=>w.caseId===firstId&&w.state==='CASE_SOURCE_REVIEW_HASH_VERIFICATION_FAILED'));
 }
});

test('official PDF review can hash a complete 10 MiB response without collecting document text; other content stays bounded',async()=>{
 const {caseSourceResponseLimit,readIncomingMessageBounded}=await import('./evidenceRequirementResolver');
 const {Readable}=await import('node:stream');
 const {createHash}=await import('node:crypto');
 const chunk=Buffer.alloc(1024*1024,42),bytes=chunk.length*10;
 const fullHash=createHash('sha256');for(let i=0;i<10;i++)fullHash.update(chunk);
 const incoming=()=>{const s=Readable.from(Array.from({length:10},()=>chunk)) as any;s.headers={'content-length':bytes};s.complete=true;return s;};
 const limit=caseSourceResponseLimit('https://www.ags.gob.mx/report.pdf','application/pdf',true);
 assert.equal(limit,16*1024*1024);
 assert.equal(caseSourceResponseLimit('https://www.ags.gob.mx/report.pdf','text/html',true),2_000_000);
 assert.equal(caseSourceResponseLimit('https://www.ags.gob.mx/report.pdf','application/pdf',false),120_000);
 const complete=await readIncomingMessageBounded(incoming(),limit,false);
 assert.deepEqual(complete,{text:'',bytesRead:bytes,truncated:false,sha256:fullHash.digest('hex')});
 const partial=await readIncomingMessageBounded(incoming(),2_000_000,false);
 assert.equal(partial.sha256,null);assert.equal(partial.truncated,true);assert.equal(partial.text,'');
});

test('large retained PDF custody requires a complete authorized matching retrieval receipt and streams the exact private copy',async()=>{
 const {verifyRetainedCaseSourceBytes}=await import('./caseEvidenceSeeking');
 const {createHash}=await import('node:crypto');
 const bytes=Buffer.alloc(10*1024*1024,7),hash=createHash('sha256').update(bytes).digest('hex');
 const url='https://www.ags.gob.mx/report.pdf';
 const original={...source,canonicalRef:{id:'s',hash},payload:{...source.payload,externalRef:url}};
 const path='test-tenant/test-case/source/test/file.pdf';
 const copy={...source,canonicalRef:{id:'copy',hash},payload:{externalRef:'storage://field-evidence/'+path,metadata:{caseId:'test-case',tenantId:'test-tenant',visibility:'private',size:bytes.length,storagePath:path}}};
 let calls=0;
 const db={storage:{from:()=>({list:async()=>({data:[{name:'file.pdf',metadata:{size:bytes.length}}],error:null}),download:async()=>{calls++;return {data:new Blob([bytes]),error:null}}})}} as never;
 const common={caseId:'test-case',tenantId:'test-tenant',objects:[original,copy] as never};
 assert.equal((await verifyRetainedCaseSourceBytes({...common,receipts:[{retrievals:[{sha256:hash}]}]},db)).length,0);assert.equal(calls,0);
 const receipt={sha256:hash,finalUrl:url,status:'FETCHED_COMPLETE',contentType:'application/pdf',byteCount:bytes.length};
 assert.equal((await verifyRetainedCaseSourceBytes({...common,receipts:[{retrievals:[receipt]}]},db)).length,1);assert.equal(calls,1);
});

test('public documentary study can recover its recorded SEC filing and exact issuer disclosures only; no evidence admission or historical claim',()=>{
 const currentCase={...caseRecord,scope:'Estudio documental público de Anthropic PBC: reconstruir afirmaciones versionadas; sin certificación.',temporalWindow:{...window,cutoff:'2026-10-28T12:00:00-06:00'}};
 const records=[
  ['OFFICIAL_SEC_FILING_INDEX','https://www.sec.gov/Archives/edgar/data/2130357/000162828026067168/0001628280-26-067168-index.htm'],
  ['OFFICIAL_SEC_SUBMITTED_DOCUMENT','https://www.sec.gov/Archives/edgar/data/2130357/000162828026067168/anthropicpbc-sx1.htm'],
  ['ISSUER_TECHNICAL_DISCLOSURE','https://www.anthropic.com/system-cards'],
  ['ISSUER_TECHNICAL_DISCLOSURE','https://www.anthropic.com/transparency'],
  ['ISSUER_PUBLIC_STATEMENT','https://www.anthropic.com/news/an-update-on-independent-evaluators'],
  ['ISSUER_VERSIONED_POLICY','https://www.anthropic.com/responsible-scaling-policy/updates'],
 ].map(([sourceType,externalRef],i)=>({...source,canonicalRef:{id:'TEST-RECORDED-PUBLIC-SOURCE-'+i,hash:'a'.repeat(64)},payload:{...source.payload,sourceType,externalRef}}));
 const denied=[
  {...records[0],payload:{...records[0].payload,externalRef:'https://www.sec.gov/account'}},
  {...records[2],payload:{...records[2].payload,externalRef:'https://www.anthropic.com/private'}},
  {...records[2],payload:{...records[2].payload,externalRef:'https://www.anthropic.com/system-cards?token=private'}},
  {...records[2],payload:{...records[2].payload,externalRef:'https://www.anthropic.com.evil.test/system-cards'}},
  {...records[2],payload:{...records[2].payload,externalRef:'https://www.example.gov/doc'}},
  {...records[2],payload:{...records[2].payload,metadata:{sourceStatus:'UNVERIFIED'}}},
 ];
 const plan=planCaseEvidenceReview({caseRecord:currentCase,objects:[...records,...denied],readiness:{missingSources:['SOURCE_PROTOCOL_UNAVAILABLE']},now:'2027-01-01T18:00:00Z'});
 assert.deepEqual(plan.targets.map(t=>t.url),records.map(r=>r.payload.externalRef));
 assert.equal(plan.closureAuthorized,false);
 assert.equal(plan.discovery,null);
 assert.equal(plan.acquisition.tasks.some(t=>t.stage==='PROTOCOL'),true);
 assert.equal(plan.acquisition.tasks.some(t=>t.stage==='RETRIEVAL'),true);
 assert.equal(plan.acquisition.tasks.some(t=>t.stage==='ADMISSION_REVIEW'),true);
 assert.equal(plan.acquisition.externalQueryDerivedFromCaseProse,false);
 assert.ok(plan.targets.every(t=>t.priorByteHash===null));
 const blocked=planCaseEvidenceReview({caseRecord:{...currentCase,scope:'Estudio documental público; solo el paquete, sin internet.'},objects:records,now:'2027-01-01T18:00:00Z'});
 assert.equal(blocked.policy,'PACKET_ONLY');
 assert.equal(blocked.targets.length,0);
});

test('SEC EDGAR filing HTML receives the same bounded hash-only 16 MiB public case review as official PDFs',async()=>{
 const {caseSourceResponseLimit,readIncomingMessageBounded}=await import('./evidenceRequirementResolver');
 const {Readable}=await import('node:stream');const {createHash}=await import('node:crypto');
 const filing='https://www.sec.gov/Archives/edgar/data/2130357/000162828026067168/anthropicpbc-sx1.htm';
 const limit=caseSourceResponseLimit(filing,'text/html; charset=UTF-8',true);
 assert.equal(limit,16*1024*1024);
 assert.equal(caseSourceResponseLimit(filing,'text/html',false),120_000);
 assert.equal(caseSourceResponseLimit('https://www.sec.gov/about','text/html',true),2_000_000);
 assert.equal(caseSourceResponseLimit(filing,'application/json',true),2_000_000);
 // TEST stream matches SEC's published nominal document size, not its real byte hash.
 const size=14_169_143, bytes=Buffer.alloc(size,13);
 const incoming=()=>{const s=Readable.from([bytes]) as any;s.headers={'content-length':size};s.complete=true;return s;};
 const receipt=await readIncomingMessageBounded(incoming(),limit,false);
 assert.deepEqual(receipt,{text:'',bytesRead:size,truncated:false,sha256:createHash('sha256').update(bytes).digest('hex')});
 assert.equal((await readIncomingMessageBounded(incoming(),2_000_000,false)).sha256,null);
});

test('METR external-review retrieval requires the exact registered independent SOURCE and verified link, not broad host trust or bare authorization',async()=>{
 const {publicOfficialUrl}=await import('./caseEvidenceReview');
 const exactReview='https://metr.org/blog/2026-10-20-misalignment-risk-report-august-2026-review/';
 const registered={...source,canonicalRef:{id:'TEST-METR-REGISTERED',hash:'f'.repeat(64)},payload:{sourceType:'INDEPENDENT_PUBLIC_EVALUATION',externalRef:exactReview,metadata:{sourceStatus:'PUBLIC_URL_VERIFIED__RAW_CONTENT_NOT_PERSISTED'}}};
 assert.ok(publicOfficialUrl(exactReview));
 for(const url of ['https://metr.org/', 'https://metr.org/risk-assessment/', 'https://metr.org/blog/other-review/',exactReview+'?token=private', 'https://metr.org.example.test/blog/2026-10-20-misalignment-risk-report-august-2026-review/'])assert.equal(publicOfficialUrl(url),null);
 const plan=(objects:Parameters<typeof planCaseEvidenceReview>[0]['objects'])=>planCaseEvidenceReview({caseRecord:{...caseRecord,scope:'Estudio documental público'},objects,now:'2027-01-01T18:04:10Z'});
 assert.equal(plan([registered]).targets.length,1);
 assert.equal(plan([registered]).targets[0].sourceType,'INDEPENDENT_PUBLIC_EVALUATION');
 assert.equal(plan([{...registered,payload:{...registered.payload,sourceType:'OFFICIAL_PUBLIC_DOCUMENT'}}]).targets.length,0);
 assert.equal(plan([{...registered,payload:{...registered.payload,metadata:{sourceStatus:'UNVERIFIED'}}}]).targets.length,0);
 assert.equal(plan([{...registered,canonicalRef:{id:'TEST-MISSING-HASH'}}]).targets.length,0);
 const bareAuthorization={kind:'RECORD',canonicalRef:{id:'TEST-EXACT-ALLOWLIST',hash:'a'.repeat(64)},payload:{contract:'SFI-CASE-PUBLIC-EVIDENCE-SEARCH-1.0',policy:'PUBLIC_OFFICIAL_KNOWN_LINKS_ONLY',caseId:caseRecord.id,caseCutoff:window.cutoff,allowedUrls:[exactReview]}};
 assert.equal(plan([bareAuthorization]).targets.length,0);
 assert.equal(plan([bareAuthorization,registered]).targets.length,1);
 assert.equal(plan([bareAuthorization,{...registered,payload:{...registered.payload,metadata:{sourceStatus:'UNVERIFIED'}}}]).targets.length,0);
 assert.equal(plan([registered]).closureAuthorized,false);
});

test('exact on-demand review can recover a previously blocked no-egress case without repeating actual egress',async()=>{
 const {runCaseEvidenceSeeking}=await import('./caseEvidenceSeeking');
 const cases=['unrelated','target-review'].map(id=>({id,tenant_id:'test-tenant',owner_id:'test-owner',status:'OPEN',updated_at:'2026-12-25T00:00:00Z'}));
 const events:Record<string,unknown>[]=[];
 const db={from(table:string){let data:Record<string,unknown>[]=table==='sfi_cases'?cases:[...events].reverse();const q:any={select:()=>q,is:()=>q,in:(k:string,v:unknown[])=>{data=data.filter(r=>v.includes(r[k]));return q;},order:()=>q,limit:(n:number)=>{data=data.slice(0,n);return q;},eq:(k:string,v:unknown)=>{data=data.filter(r=>r[k]===v);return q;},maybeSingle:async()=>({data:data[0]??null,error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data,error:null}).then(resolve)};return q;}};
 let available=false,fetches=0;const ids:string[]=[];
 const tick='2026-12-26T07:15:00.000Z';
 const deps={db:db as never,readCase:async(id:string)=>{ids.push(id);return {caseRecord:{...caseRecord,id,status:'OPEN',scope:available?'Caso documental público':'Documentary scope not yet declared'},objects:[source],readiness:{missingSources:['TEST']}} as never;},
 retrieve:async()=>{fetches++;return {status:'BLOCKED_RETRIEVAL',reason:'ISOLATED_TRANSPORT_TEST',sha256:null,requestedUrl:'https://www.example.gov/doc',finalUrl:null,redirects:[],retrievedAt:tick} as any;},
 append:async(v:any)=>{events.push(await signedTestCaseReview(v,tick));return {ok:true,data:{event_id:v.eventId}} as any;}};
 const first=await runCaseEvidenceSeeking({caseId:'target-review',now:tick},deps);
 assert.equal(first.processed,1);assert.equal(first.results[0].state,'BLOCKED_NO_AUTHORIZED_SOURCE_OR_QUERY');assert.equal(fetches,0);
 available=true;
 const second=await runCaseEvidenceSeeking({caseId:'target-review',now:tick},deps);
 assert.equal(second.processed,1,JSON.stringify({second,first,prior:events[0]?.payload,ids}));assert.equal(fetches,1);assert.equal(second.results[0].caseId,'target-review');
 const third=await runCaseEvidenceSeeking({caseId:'target-review',now:tick},deps);
 assert.equal(third.processed,0);assert.equal(fetches,1);assert.ok(ids.every(id=>id==='target-review'));
});
