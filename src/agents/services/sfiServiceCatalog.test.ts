import test from 'node:test';
import assert from 'node:assert/strict';
import {qualifyExternalDemand} from './sfiServiceCatalog';

test('published response date is not the earlier mandatory participation deadline',()=>{
  const q=qualifyExternalDemand({organization:'Public agency',sourceUrl:'https://example.gov/notice',dueDate:'2027-01-05',evidenceState:'OFFICIAL_NOTICE',demand:'Interested firms must contact the agency by December 15, 2026 to participate.'},'2027-01-01');
  assert.equal(q.state,'PARTICIPATION_DATE_ELAPSED');
  assert.equal(q.earlierParticipationDate,'2026-12-15');
  assert.equal(q.contactApproved,false);
});
test('RSS leads cannot be promoted to an open bid',()=>{
  const q=qualifyExternalDemand({organization:'News headline',sourceUrl:'https://example.com/news',dueDate:'2027-01-05',evidenceState:'REPORTED_SIGNAL'},'2027-01-01');
  assert.equal(q.state,'SOURCE_VERIFICATION_REQUIRED');
  assert.equal(q.contactApproved,false);
});
test('a primary published future notice still requires eligibility review',()=>{
  const q=qualifyExternalDemand({organization:'Public agency',sourceUrl:'https://example.gov/notice',dueDate:'2027-01-05',evidenceState:'OFFICIAL_NOTICE'},'2027-01-01');
  assert.equal(q.state,'PRIMARY_NOTICE_REVIEW_REQUIRED');
  assert.equal(q.requiresEligibilityReview,true);
});

test('a participation-only public comment or RFI is not a paid commercial demand',()=>{
  const q=qualifyExternalDemand({organization:'Public agency',title:'Request for Information',sourceUrl:'https://example.gov/notice',dueDate:'2027-01-05',evidenceState:'OFFICIAL_NOTICE'},'2027-01-01');
  assert.equal(q.state,'NONCOMMERCIAL_SIGNAL_REVIEW_REQUIRED');
  assert.equal(q.contactApproved,false);
});
