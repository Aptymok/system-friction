import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonicalizeEventPayload} from '../../../packages/events/src/schema';
import {hashEpistemicEvent} from '@/memory/events/eventStore';
import {stableAgentIdentity,CONTINUITY_CONTRACT} from './agentContinuity';
import {projectInstitutionalAgentReceipt} from './agentDossierRead';

const instant='2026-12-26T12:00:00.000Z';
const cutoff='2026-12-26T12:01:00.000Z';
const role='field_observer';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(v))).digest('hex');
const scope={kind:'INSTITUTIONAL_SYSTEM',namespace:'SFI_INSTITUTIONAL_RUNTIME',ownerId:'sfi_institutional_cycle'} as const;
function row(identity=stableAgentIdentity(scope,role),scopeKind='INSTITUTIONAL_SYSTEM'){
 const payload={executionId:'test-only-execution',purpose:'Observe',continuity:{contract:CONTINUITY_CONTRACT,scopeKind,identity,receiptEventId:'test-only-event',executionId:'test-only-execution',state:'DORMANT_NEW',passportVersion:'1.0',sourceCutoff:instant},journal:{reflectionStatus:'NOT_RECORDED',revisionStatus:'NOT_RECORDED'},requestedBy:'private actor',providerRawOutput:'PRIVATE_TRANSCRIPT'};
 const event={eventId:'test-only-event',eventName:'SFI_AGENT_EXECUTED',logbookId:'test-only-logbook',epistemicClass:'observed' as const,confidence:1,payload,source:{sourceId:role,sourceType:'runtime'},occurredAt:instant,schemaVersion:'test-only',checksum:hash(payload),lineage:[],hashPrev:null};
 return {event_id:event.eventId,event_name:event.eventName,logbook_id:event.logbookId,epistemic_class:event.epistemicClass,confidence:1,payload,source:event.source,occurred_at:instant,created_at:instant,schema_version:event.schemaVersion,checksum:event.checksum,lineage:[],hash_prev:null,hash_self:hashEpistemicEvent(event),sequence:1};
}
test('accepts canonical scoped fixture and omits actor IDs, arbitrary payload and raw transcript',()=>{
 const value=projectInstitutionalAgentReceipt(row(),role,cutoff);
 assert.ok(value);assert.equal(value.hash,row().hash_self);
 assert.equal(value.reflectionStatus,'NOT_RECORDED');assert.doesNotMatch(JSON.stringify(value),/private actor|PRIVATE_TRANSCRIPT/);
});
test('rejects different scope, identity, time, agent and tampered event hash',()=>{
 const tenant={kind:'TENANT_OWNER',tenantId:'tenant',ownerId:'other'} as const;
 assert.equal(projectInstitutionalAgentReceipt(row(stableAgentIdentity(tenant,role),'TENANT_OWNER'),role,cutoff),null);
 assert.equal(projectInstitutionalAgentReceipt(row('other'),'field_observer',cutoff),null);
 assert.equal(projectInstitutionalAgentReceipt(row(),'other',cutoff),null);
 assert.equal(projectInstitutionalAgentReceipt(row(),role,'2026-12-26T11:59:59Z'),null);
 const modified=row();modified.payload.purpose='Tampered';assert.equal(projectInstitutionalAgentReceipt(modified,role,cutoff),null);
});
test('institutional passport project is SFI only after scoped hash verification, not an external review',()=>{
 const value=projectInstitutionalAgentReceipt(row(),role,cutoff);
 assert.ok(value);assert.equal(value.project,'SFI');assert.equal(value.integrityStatus,'INTERNAL_HASH_VERIFIED');
 assert.equal(value.evidenceReviewStatus,'NOT_OBSERVED');assert.equal(value.externalAnchorStatus,'NOT_OBSERVED');
});
