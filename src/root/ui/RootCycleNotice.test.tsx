import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { RootCycleNotice } from './RootCycleNotice';
import { readInstitutionalRunHealth } from '@/core/continuity/institutionalRunHealth';
const cutoff='2026-12-31T07:55:00.000Z';
const row=(slot:string,status='EVIDENCE_PENDING')=>({id:slot,role:'institutional_cycle',trigger:'scheduled',status,started_at:slot,finished_at:new Date(Date.parse(slot)+1000).toISOString(),created_at:new Date(Date.parse(slot)+2000).toISOString(),limitations:[...Array(7).fill('fixed limitation'),'cognitive_spine_memory_scan_truncated','adaptive_learning:ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED','secret arbitrary private warning']});
const markup=async(read:(slot:string)=>Promise<{data:Record<string,unknown>[]|null;error:unknown}>)=>renderToStaticMarkup(<RootCycleNotice health={await readInstitutionalRunHealth(cutoff,read)}/>);
test('real scheduled evidence pending streak renders human-readable warning categories, times and links, never raw limitations', async()=>{
 const html=await markup(async slot=>({data:[row(slot)],error:null}));
 for(const part of ['data-severity="critical"','PERSISTENT_EVIDENCE_PENDING','Memory scan truncation reported','Adaptive-learning scope warning reported','2026-12-31 07:35:00 UTC','Previous scheduled receipt','Next recommended action','no owner assigned','/twin/learning','/root?view=activity'])assert.ok(html.includes(part),part);
 assert.ok(!html.includes('secret arbitrary private warning'));
});
test('missing due receipt preserves prior receipt without fake closure or green status', async()=>{
 const html=await markup(async slot=>({data:slot.includes('12-30')?[row(slot,'CLOSED')]:[],error:null}));
 assert.match(html,/data-condition="NOT_OBSERVED"/);assert.match(html,/data-severity="warning"/);assert.match(html,/Previous scheduled receipt: CLOSED/);
});
test('read failure differs from no receipt and a valid CLOSED receipt stays scoped', async()=>{
 const failed=await markup(async()=>({data:null,error:'secret primary error'}));
 assert.match(failed,/Previous scheduled receipt: READ UNAVAILABLE/);assert.match(failed,/data-condition="READ_UNAVAILABLE"/);assert.match(failed,/data-severity="critical"/);assert.doesNotMatch(failed,/secret primary error/);
 const closed=await markup(async slot=>({data:[row(slot,'CLOSED')],error:null}));
 assert.match(closed,/data-condition="CLOSED"/);assert.match(closed,/closure does not establish external RETURN/);assert.doesNotMatch(closed,/no owner assigned/);
});
test('notice is mounted in founder-gated /root landing before controls, outside modal/decision surfaces',()=>{
 const page=fs.readFileSync('src/app/[scene]/page.tsx','utf8');
 const graph=fs.readFileSync('src/root/ui/RootNeuralGraphView.tsx','utf8');
 assert.ok(page.indexOf("await requireFounderPage('/root')")<page.indexOf('readRootLandingInstitutionalHealth(),'));
 assert.match(page,/institutionalHealth=\{institutionalHealth\}/);
 assert.ok(graph.indexOf('<RootCycleNotice health={institutionalHealth} caseAttention={caseAttention}/>')<graph.indexOf('<div className="rootFieldViewControls">'));
 const reader=fs.readFileSync('src/root/readRootLandingInstitutionalHealth.ts','utf8');
 assert.match(reader,/readScheduledInstitutionalHealth\(createServiceSupabaseClient\(\), cutoff\)/);
 assert.doesNotMatch(reader,/insert\(|update\(|runInstitutionalCycle\(/);
});

// Isolated TEST fixtures exercise the production projection/renderer. They
// contain no production case records and issue no database or network calls.
const fixtureCase=(id='fixture',tenantId='fixture-tenant',status='OPEN')=>({
  id,tenantId,status,subject:'TEST public research case',scope:'TEST scope not externally authorized',
  temporalWindow:{mode:'RETROLONGITUDINAL',basis:'RECONSTRUCTED_TIME',start:'2025-01-01T00:00:00Z',end:'2025-12-31T00:00:00Z',cutoff:'2026-01-01T00:00:00Z'},
  updatedAt:'2026-12-30T00:00:00Z',sourceRefs:[],evidenceRefs:[],returnRefs:[],
});
const fixtureEnvelope=(record=fixtureCase())=>({
  caseRecord:record,objects:[],readiness:{requiredSources:['OFFICIAL_PUBLIC_DATA_API'],missingSources:['OFFICIAL_PUBLIC_DATA_API'],readyForAnalysis:false},sourceProtocolReadiness:{protocolStatus:'DECLARED'},
}) as never;
test('TEST case notice displays exact missing source type, no inferred owner obligation, historical window, receipt and delivery distinctions',async()=>{
 const {projectRootCaseAttention}=await import('../readRootLandingInstitutionalHealth');
 const base=fixtureEnvelope();
 const projected=projectRootCaseAttention(base,{warning:null,pendingClaims:[],receipts:[{reviewEventId:'TEST-receipt',caseUpdatedAt:fixtureCase().updatedAt,recordedAt:'2026-12-30T07:15:00Z',attemptedTargetCount:0,discoveryPlan:null,discovery:null,state:'BLOCKED_NO_AUTHORIZED_SOURCE_OR_QUERY'}]},cutoff);
 assert.equal(projected.reviewState,'VERIFIED_CURRENT_REVISION_RECEIPT');
 assert.equal(projected.publicIndexQueryStatus,'NO_QUERY_DECLARED_IN_RECEIPT');
 assert.equal(projected.sourceRetrievalAttempts,0);
 assert.equal(projected.publicIndexQueryAttempts,0);
 assert.equal(projected.humanNeeded,false);
 assert.equal(projected.workDeadline,null);
 assert.equal(projected.nextCheck,'2027-01-01T07:15:00.000Z');
 assert.equal(projected.acknowledgement,'NOT_OBSERVED');
 const health=await readInstitutionalRunHealth(cutoff,async slot=>({data:[row(slot,'CLOSED')],error:null}));
 const html=renderToStaticMarkup(<RootCycleNotice health={health} caseAttention={{checkedAt:cutoff,state:'OBSERVED',listedCount:1,failedCount:0,items:[projected],nextCheck:projected.nextCheck}}/>);
 for(const part of ['OFFICIAL_PUBLIC_DATA_API','Console only','No external delivery receipt or founder acknowledgement observed','Work deadline: not assigned','TEST-receipt','Attempted retrievals: 0','NO QUERY DECLARED IN RECEIPT','2027-01-01 07:15:00 UTC','/reality-chain?case=fixture','No specific human evidence request established','measurable expected outcome and explicit observation window'])assert.ok(html.includes(part),part);
});
test('TEST stale or unverifiable review receipts and unavailable inventory cannot be displayed as current success',async()=>{
 const {projectRootCaseAttention,readRootCaseAttention}=await import('../readRootLandingInstitutionalHealth');
 const base=fixtureEnvelope();
 const stale=projectRootCaseAttention(base,{warning:null,pendingClaims:[],receipts:[{caseUpdatedAt:'2026-12-29T00:00:00Z',reviewEventId:'STALE',attemptedTargetCount:5}]},cutoff);
 assert.equal(stale.reviewState,'PREVIOUS_REVISION_ONLY');
 assert.equal(stale.sourceRetrievalAttempts,null);
 assert.equal(stale.reviewReceiptId,null);
 assert.equal(stale.priorReviewReceiptId,'STALE');
 const unavailable=projectRootCaseAttention(base,{warning:'TEST_FAILED',pendingClaims:[],receipts:[]},cutoff);
 assert.equal(unavailable.reviewState,'READ_UNAVAILABLE_OR_UNVERIFIED');
 const queue=await readRootCaseAttention('fixture-founder',cutoff,{list:async()=>{throw Error('TEST');},read:async()=>{throw Error('not called')},receipts:async()=>{throw Error('not called')}});
 assert.equal(queue.state,'READ_UNAVAILABLE');
 assert.equal(queue.listedCount,null);
});
test('TEST queue skips closed cases and rejects a tenant mismatch rather than exposing an unauthorized case',async()=>{
 const {readRootCaseAttention}=await import('../readRootLandingInstitutionalHealth');
 const list=[fixtureCase('active'),fixtureCase('closed','fixture-tenant','CLOSED'),fixtureCase('foreign')];
 const queue=await readRootCaseAttention('fixture-founder',cutoff,{
   list:async()=>list as never,
   read:async(id,user)=>{assert.equal(user,'fixture-founder');return fixtureEnvelope(fixtureCase(id,id==='foreign'?'different-tenant':'fixture-tenant'));},
   receipts:async(id,tenant)=>{assert.equal(id,'active');assert.equal(tenant,'fixture-tenant');return {warning:null,receipts:[],pendingClaims:[]};},
 });
 assert.equal(queue.state,'PARTIAL');assert.equal(queue.listedCount,2);assert.equal(queue.items.length,1);assert.equal(queue.failedCount,1);
});

test('native alert receipts distinguish provider acceptance, readback failure and actual recipient-server delivery',async()=>{
 const health=await readInstitutionalRunHealth(cutoff,async()=>({data:[],error:null}));
 const base={checkedAt:cutoff,state:'OBSERVED' as const,listedCount:0,failedCount:0,items:[],nextCheck:cutoff};
 const accepted=renderToStaticMarkup(<RootCycleNotice health={health} caseAttention={{...base,notification:{state:'PROVIDER_ACCEPTED',at:cutoff,providerId:'TEST',requestCount:1,caseCount:2}}}/>);
 assert.match(accepted,/PROVIDER ACCEPTED/);assert.doesNotMatch(accepted,/Recipient mail server delivery observed/);
 const delivered=renderToStaticMarkup(<RootCycleNotice health={health} caseAttention={{...base,notification:{state:'DELIVERED',at:cutoff,providerId:'TEST',requestCount:1,caseCount:2}}}/>);
 assert.match(delivered,/Recipient mail server delivery observed/);assert.match(delivered,/Founder acknowledgement: awaiting observation/);
});
