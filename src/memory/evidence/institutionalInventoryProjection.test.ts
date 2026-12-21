import test from 'node:test';
import assert from 'node:assert/strict';
import {
  projectRootEvidence, projectLedgerEvidence, projectOperationalEvent,
} from './institutionalInventoryProjection';

test('ROOT capture is not a verified claim and does not leak payload', () => {
  const item = projectRootEvidence({
    id: 'root-a', title: 'Document captured', evidence_type: 'document',
    evidence_hash: 'hash1', created_at: '2026-10-21T06:00:00Z',
    content: 'PRIVATE CASE TEXT', actor_id: 'PRIVATE_ACTOR',
    payload: { secret: 'PRIVATE_SENSITIVE_CONTENT' },
  });
  assert.equal(item.admission, 'ROOT_CAPTURED_UNVERIFIED_CLAIMS');
  assert.equal(item.source, 'root_evidence_entries');
  assert.equal(item.contentHash, 'hash1');
  assert.ok(!JSON.stringify(item).includes('PRIVATE_'));
});

test('institutional ledger is recorded, not automatically verified', () => {
  const item = projectLedgerEvidence({
    id: 'ledger-a', source_name: 'Operational continuity',
    evidence_kind: 'operational_state', observed_at: '2026-10-21T06:00:00Z',
    public_summary: { secret: 'PRIVATE_SUMMARY' },
  });
  assert.equal(item.admission, 'LEDGER_RECORDED_CHECK_STATUS');
  assert.equal(item.kind, 'operational_state');
  assert.ok(!JSON.stringify(item).includes('PRIVATE_'));
});

test('an observed event remains a non-admitted operational trace', () => {
  const item = projectOperationalEvent({
    event_id: 'evt-a', event_name: 'SFI_AGENT_EXECUTED', epistemic_class: 'observed',
    occurred_at: '2026-10-21T06:00:00Z', actor_id: 'PRIVATE_ACTOR',
    source: { id: 'PRIVATE_REFERENCE' }, payload: { customer: 'PRIVATE_CUSTOMER' },
  });
  assert.equal(item.epistemicClass, 'observed');
  assert.equal(item.admission, 'EVENT_NOT_ADMITTED');
  assert.equal(item.contentHash, null);
  assert.ok(!JSON.stringify(item).includes('PRIVATE_'));
});

test('missing metadata remains missing rather than fabricating an evidence id or timestamp', () => {
  const item = projectOperationalEvent({ event_name: 'UNKNOWN_EVENT' });
  assert.equal(item.ref, '');
  assert.equal(item.recordedAt, null);
  assert.equal(item.admission, 'EVENT_NOT_ADMITTED');
});

test('a captured record with missing hash does not fabricate cryptographic integrity', () => {
  const item = projectRootEvidence({ id: 'root-without-hash', title: 'Source without digest' });
  assert.equal(item.contentHash, null);
  assert.equal(item.recordedAt, null);
  assert.equal(item.admission, 'ROOT_CAPTURED_UNVERIFIED_CLAIMS');
});

test('reconstruction is a separate read-back assessment, never source admission', async () => {
  const {projectReconstruction}=await import('./institutionalInventoryProjection');
  const value=projectReconstruction({event_id:'recon-a',hash_self:'digest',occurred_at:'2026-12-21T00:00:00Z',payload:{kind:'RECONSTRUCTED',counts:{RECORDED_ORIGINAL:3,INFERRED:1,UNKNOWN:8,CONFLICTED:2},relatedEventRefs:['ev1'],fields:{secret:'PRIVATE_VALUE'}}});
  assert.equal(value?.status,'RECONSTRUCTED');
  assert.equal(value?.unknown,8);
  assert.equal(value?.inferred,1);
  assert.equal(value?.conflicted,2);
  assert.ok(!JSON.stringify(value).includes('PRIVATE_VALUE'));
  assert.equal(projectReconstruction({event_id:'missing-receipt',payload:{kind:'RECONSTRUCTED'}}),undefined);
});

test('institutional evidence reconstruction projects exact links but leaves claim and authority unknown', async () => {
  const {reconstructEvidenceMetadata,isEvidenceAfterCursor}=await import('../events/eventStore');
  const result=reconstructEvidenceMetadata('root_evidence_entries',{id:'root-a',evidence_hash:'abc',epistemic_event_id:'event-ref',created_at:'2026-12-20T00:00:00Z',content:'PRIVATE_CONTENT'},[{id:'ledger-a',evidence_hash:'abc'},{id:'unrelated',evidence_hash:'not-abc'}]);
  assert.deepEqual(result.relatedRefs,['ledger-a']);
  assert.equal(result.fields.claimValidity,'UNKNOWN');
  assert.equal(result.fields.authority,'UNKNOWN');
  assert.equal(result.sourceObservedAt,null);
  assert.ok(!JSON.stringify(result).includes('PRIVATE_CONTENT'));
  assert.equal(isEvidenceAfterCursor({at:'2026-12-21T00:00:00.000002+00:00',id:'a'},{at:'2026-12-21T00:00:00.000001+00:00',id:'z'}),true);
  assert.equal(isEvidenceAfterCursor({at:'2026-12-21T00:00:00.000001Z',id:'a'},{at:'2026-12-21T00:00:00.000001+00:00',id:'z'}),false);
});
