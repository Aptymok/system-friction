import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFounderAlertDigest,runFounderAlertLane,projectFounderAlertDelivery} from './founderCaseAlerts';
import type {RootCaseAttentionQueue} from './readRootLandingInstitutionalHealth';

// Isolated test records and transport; never loaded by production.
const caseId='eaa131d7-8383-4d55-80d1-e5aa67fa0200';
const day='2027-01-01T07:15:00Z';
const queue=(type='SIGNED_SOURCE_RECORD')=>({state:'OBSERVED',checkedAt:day,nextCheck:'2027-01-02T07:15:00Z',listedCount:2,failedCount:0,
 items:[{id:caseId,status:'OPEN',subject:'TEST PRIVATE PERSON NAME',humanNeeded:true,tasks:{human:[{responsible:'CASE_OWNER_OR_CUSTODIAN',stage:'CUSTODY',sourceType:type,action:'TEST PRIVATE SOURCE PROSE',windowStart:'2025-01-01T00:00:00Z',windowEnd:'2025-12-31T00:00:00Z'}],sfi:[]}},
 {id:'29aeb023-bfe1-4b24-8e12-b17ab3d9b282',status:'ANALYZING',subject:'TEST INTERNAL',humanNeeded:false,tasks:{human:[],sfi:[{sourceType:'PUBLIC_API'}]}}]} as unknown as RootCaseAttentionQueue);
test('digest distinguishes SFI work and actual custodian input, excludes case prose and is stable across review clocks',()=>{
 const a=buildFounderAlertDigest(queue())!;
 assert.equal(a.requestCount,1);
 assert.match(a.text,/SIGNED_SOURCE_RECORD/);assert.match(a.text,/2025-01-01/);
 assert.match(a.text,new RegExp(caseId));
 assert.doesNotMatch(a.text,/PRIVATE|TEST INTERNAL/);assert.match(a.text,/SFI: PUBLIC_API/);assert.match(a.text,/2 open cases/);
 assert.equal(a.digest,buildFounderAlertDigest({...queue(),checkedAt:'2027-01-02T07:15:00Z',nextCheck:'2027-01-03T07:15:00Z'})?.digest);
 assert.notEqual(a.digest,buildFounderAlertDigest(queue('OTHER_SOURCE'))?.digest);
 assert.equal(buildFounderAlertDigest({...queue(),state:'PARTIAL'}),null);
 assert.equal(buildFounderAlertDigest({...queue(),items:[]}),null);
});
test('one durable claim wins concurrent execution; API acceptance is not delivery; unchanged request never resends',async()=>{
 const records:any[]=[];const claims=new Set<string>();let sends=0,lookups=0;
 const owner={id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email:'jmarin@systemfriction.org',email_confirmed_at:day};
 const config={recipient:owner.email,from:'SFI <notification@example.com>',apiKey:'TEST_KEY'};
 const deps={readUser:async()=>owner,readQueue:async()=>queue(),readHistory:async()=>records.slice(),claim:async(event:any)=>{if(claims.has(event.eventId))return false;claims.add(event.eventId);records.push(event.payload);return true;},record:async(event:any)=>{records.push(event.payload);return true;},send:async()=>{sends++;return {state:'PROVIDER_ACCEPTED' as const,providerId:'84a4f866-1494-4875-807e-0e768e249b61'}},lookup:async()=>{lookups++;return 'delivered' as const}};
 const both=await Promise.all([runFounderAlertLane(config,day,deps),runFounderAlertLane(config,day,deps)]);
 assert.equal(sends,1);assert.ok(both.some(r=>r.state==='PROVIDER_ACCEPTED'));
 assert.equal(projectFounderAlertDelivery(records).state,'PROVIDER_ACCEPTED');
 await runFounderAlertLane(config,'2027-01-02T07:15:00Z',deps);
 assert.equal(sends,1);assert.equal(lookups,1);
 assert.equal(projectFounderAlertDelivery(records).state,'DELIVERED');
});
test('disabled, unverified recipient and incomplete case read never cause external send',async()=>{
 let sends=0,claims=0;const deps={readUser:async()=>({id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email:'different@example.com',email_confirmed_at:day}),readQueue:async()=>queue(),readHistory:async()=>[],claim:async()=>{claims++;return true},record:async()=>true,send:async()=>{sends++;return {state:'PROVIDER_OUTCOME_UNKNOWN' as const,providerId:null}},lookup:async()=>null};
 assert.equal((await runFounderAlertLane({recipient:'',from:'',apiKey:''},day,deps)).state,'NOT_CONFIGURED');
 assert.equal((await runFounderAlertLane({recipient:'jmarin@systemfriction.org',from:'SFI <example@example.com>',apiKey:'TEST_KEY'},day,deps)).state,'RECIPIENT_NOT_VERIFIED');
 assert.equal((await runFounderAlertLane({recipient:'someone@example.com',from:'SFI <example@example.com>',apiKey:'TEST_KEY'},day,deps)).state,'RECIPIENT_NOT_VERIFIED');
 assert.equal(sends,0);assert.equal(claims,0);
});
test('unconfirmed send remains unresolved and is never silently retried; a partial read never sends',async()=>{
 const records:any[]=[];let sends=0;
 const config={recipient:'jmarin@systemfriction.org',from:'SFI <notification@example.com>',apiKey:'TEST_KEY'};
 const user={id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email:config.recipient,email_confirmed_at:day};
 const deps={readUser:async()=>user,readQueue:async()=>queue(),readHistory:async()=>records.slice(),claim:async(e:any)=>{records.push(e.payload);return true},record:async(e:any)=>{records.push(e.payload);return true},send:async()=>{sends++;return {state:'PROVIDER_OUTCOME_UNKNOWN' as const,providerId:null}},lookup:async()=>null};
 assert.equal((await runFounderAlertLane(config,day,{...deps,readQueue:async()=>({...queue(),state:'PARTIAL' as const})})).state,'CASE_QUEUE_UNAVAILABLE');
 assert.equal(sends,0);
 assert.equal((await runFounderAlertLane(config,day,deps)).state,'PROVIDER_OUTCOME_UNKNOWN');
 assert.equal((await runFounderAlertLane(config,'2027-01-02T07:15:00Z',deps)).state,'PREVIOUS_ALERT_OUTCOME_UNRESOLVED');
 assert.equal(projectFounderAlertDelivery(records).state,'PROVIDER_OUTCOME_UNKNOWN');
 assert.equal(sends,1);
});
test('provider readback failure stays visible, and later verified delivery can resolve it without resending',async()=>{
 const records:any[]=[];let sends=0,status:string|null=null;
 const config={recipient:'jmarin@systemfriction.org',from:'SFI <notification@example.com>',apiKey:'TEST_KEY'};
 const user={id:'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',email:config.recipient,email_confirmed_at:day};
 const deps={readUser:async()=>user,readQueue:async()=>queue(),readHistory:async()=>records.slice(),claim:async(e:any)=>{records.push(e.payload);return true},record:async(e:any)=>{records.push(e.payload);return true},send:async()=>{sends++;return {state:'PROVIDER_ACCEPTED' as const,providerId:'84a4f866-1494-4875-807e-0e768e249b61'}},lookup:async()=>status};
 await runFounderAlertLane(config,day,deps);await runFounderAlertLane(config,'2027-01-02T07:15:00Z',deps);
 assert.equal(projectFounderAlertDelivery(records).state,'PROVIDER_READBACK_UNAVAILABLE');
 status='delivered';await runFounderAlertLane(config,'2027-01-03T07:15:00Z',deps);
 assert.equal(sends,1);assert.equal(projectFounderAlertDelivery(records).state,'DELIVERED');
});
test('only the ordinary authorized scheduled primary heartbeat may invoke this lane, never targeted/manual or emergency mode',async()=>{
 const {readFileSync}=await import('node:fs');
 const route=readFileSync('src/app/api/cron/continuity-heartbeat/route.ts','utf8');
 assert.match(route,/const scheduledReview=!requestedCycleId&&scheduledEgressEnabled\(\)&&\(authorization\.trigger==='vercel_cron'\|\|authorization\.trigger==='github_actions_oidc'\)/);
 assert.match(route,/const founderCaseAlerts=scheduledReview&&authorization\.trigger==='vercel_cron'&&primaryReviewMode==='NORMAL'\s*\? await runScheduledFounderCaseAlerts\(\)/);
 assert.ok(route.indexOf('if (!authorization.ok)')<route.indexOf('const founderCaseAlerts='));
 assert.ok(route.indexOf('const egressGuard = scheduledEgressGuardResponse')<route.indexOf('const founderCaseAlerts='));
});

test('ordinary scheduled review and notification run before unrelated queue, archive, idle or core continuations',async()=>{
 const {readFileSync}=await import('node:fs');
 const route=readFileSync('src/app/api/cron/continuity-heartbeat/route.ts','utf8');
 const review=route.indexOf('const caseEvidenceSeeking='),alert=route.indexOf('const founderCaseAlerts=');
 assert.ok(review>route.indexOf('const egressGuard = scheduledEgressGuardResponse'));
 assert.ok(review<alert&&alert<route.indexOf("if (!requestedCycleId && process.env.SFI_C07_MISSION_QUEUE_ENABLED"));
 assert.ok(alert<route.indexOf('if (!actionableGate.shouldRun)'));
 assert.equal((route.match(/await runCaseEvidenceSeeking\(/g)||[]).length,1);
 assert.match(route,/primaryReviewMode==='NORMAL'/);
});

test('documented disposition has a single bounded primary lane before all normal early exits',async()=>{
 const {readFileSync}=await import('node:fs');
 const route=readFileSync('src/app/api/cron/continuity-heartbeat/route.ts','utf8');
 const lane=route.indexOf('const documentedDisposition=');
 assert.ok(lane>route.indexOf('const egressGuard = scheduledEgressGuardResponse'));
 assert.ok(lane<route.indexOf("if (!requestedCycleId && process.env.SFI_C07_MISSION_QUEUE_ENABLED"));
 assert.ok(lane<route.indexOf('if (!actionableGate.shouldRun)'));
 assert.match(route,/documentedDisposition=scheduledReview&&primaryReviewMode==='NORMAL'\s*\? await runUniversalEmpiricalContinuation\(\{limit:1,mode:'DOCUMENTED_ONLY'\}\)/);
});
