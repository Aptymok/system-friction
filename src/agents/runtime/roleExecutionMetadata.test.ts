import test from 'node:test';
import assert from 'node:assert/strict';
import {readLatestRoleExecutionMetadata,projectLatestRoleExecutionMetadata} from './roleExecutionMetadata';

const cutoff='2026-12-31T01:00:00.000Z';
const record=(role:string,eventId:string,at:string,created=at)=>({event_id:eventId,event_name:'SFI_AGENT_EXECUTED',source:{sourceId:role},occurred_at:at,created_at:created});
test('each canonical role uses its independent latest receipt before an exact observed and persisted cutoff',async()=>{
 const dataset=[
  ...Array.from({length:200},(_,i)=>record('busy','busy-'+i,'2026-12-30T23:10:00.000Z')),
  record('stale','old','2026-12-07T08:23:28.740Z'),
  record('stale','future-occurrence','2027-01-01T00:00:00.000Z'),
  record('stale','future-persistence','2026-12-31T00:59:00.000Z','2026-12-31T01:00:00.000001Z'),
 ];
 const reads:string[][]=[];
 const db={from(table:string){
   assert.equal(table,'epistemic_events');const ops:string[]=[];reads.push(ops);
   let role='',event='',occurred='',created='';
   const q:any={select:(v:string)=>{ops.push('select:'+v);return q},eq:(k:string,v:string)=>{ops.push('eq:'+k+':'+v);if(k==='source->>sourceId')role=v;if(k==='event_name')event=v;return q},
    lte:(k:string,v:string)=>{ops.push('lte:'+k+':'+v);if(k==='occurred_at')occurred=v;if(k==='created_at')created=v;return q},order:(key:string,options:any)=>{ops.push('order:'+key+':'+options.ascending);return q},
    limit:(n:number)=>{assert.equal(n,1);return q},maybeSingle:async()=>({error:null,data:dataset.find(r=>r.source.sourceId===role&&r.event_name===event&&r.occurred_at<=occurred&&r.created_at.replace(/\.000001Z$/,'.001Z')<=created)??null})};return q;
 }};
 const observed=await readLatestRoleExecutionMetadata(db as never,['busy','stale','none'],cutoff);
 assert.equal(observed.busy.status,'OBSERVED');assert.equal(observed.stale.status,'OBSERVED');assert.equal(observed.stale.receipt?.event_id,'old');
 assert.equal(observed.none.status,'NO_RECEIPT_AT_CUTOFF');assert.equal(reads.length,3);
 assert(reads.every(ops=>ops.includes('lte:occurred_at:'+cutoff)&&ops.includes('lte:created_at:'+cutoff)&&ops.includes('order:event_id:true')));
});
test('unavailable/invalid/wrong-role/future or reversed receipts cannot certify latest role activity',()=>{
 const at='2026-12-31T00:50:00.000Z';
 for(const value of [
   record('another','wrong',at),
   record('stale','future',at,'2026-12-31T01:00:00.000001Z'),
   record('stale','reverse',at,'2026-12-31T00:49:00.000Z'),
   {...record('stale','bad',at),event_name:'SFI_AGENT_SKIPPED'},
 ])assert.equal(projectLatestRoleExecutionMetadata('stale',cutoff,value).status,'UNVERIFIED');
 assert.equal(projectLatestRoleExecutionMetadata('stale',cutoff,null,true).status,'READ_UNAVAILABLE');
 assert.equal(projectLatestRoleExecutionMetadata('stale',cutoff,null).status,'NO_RECEIPT_AT_CUTOFF');
});
