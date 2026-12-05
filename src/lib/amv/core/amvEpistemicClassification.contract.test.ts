import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const canonical = readFileSync('src/lib/amv/core/amvCanonicalStateConnector.ts', 'utf8');
const scoreFriction = readFileSync('src/lib/amv/scopes/scorefriction/scorefrictionStateConnector.ts', 'utf8');

test('ScoreFriction never promotes imported or extracted provenance to verified evidence', () => {
  assert.match(scoreFriction, /if \(klass === 'observed' \|\| klass === 'verified'\) return 'verified'/);
  assert.doesNotMatch(scoreFriction, /klass === 'imported' \|\| klass === 'extracted'.*return 'verified'/);
});

test('ScoreFriction keeps raw observations separate from explicit verification records', () => {
  assert.match(scoreFriction, /const verified = selectedContext\.tables\.verifications/);
  assert.match(scoreFriction, /const unclassified = selectedContext\.tables\.observations/);
  assert.doesNotMatch(scoreFriction, /latestReliability >= 0\.7 \|\| verifications\.length > 0 \? 'observed'/);
});

test('ScoreFriction regime and attractor gates use verification returns linked to the latest case', () => {
  assert.match(scoreFriction, /const latestCasePrototypeIds = new Set\(prototypes\.filter/);
  assert.match(scoreFriction, /verificationsForLatestCase: latestCaseVerifications\.length/);
  assert.match(scoreFriction, /selectedContext\.tables\.verificationsForLatestCase > 0/);
  assert.doesNotMatch(scoreFriction, /canSupportAttractor = verified > 0/);
});

test('ScoreFriction aggregate trust cannot become verified while unclassified observations remain', () => {
  assert.match(scoreFriction, /trust: selectedContext\.tables\.verifications === selectedContext\.evidence_count && selectedContext\.evidence_count > 0 \? 'verified' : 'unknown'/);
  assert.match(scoreFriction, /unclassified,/);
});

test('AMV imports the canonical ROOT execution reader from its actual readers directory', () => {
  assert.ok(canonical.includes("import { readRootExecution } from '@/lib/root/sovereign/readers/readRootExecution';"));
});

test('AMV aggregate trust keeps unclassified evidence unknown instead of relabeling it inferred', () => {
  assert.match(canonical, /if \(\(input\.unclassified \?\? 0\) > 0\) return 'unknown'/);
  assert.match(canonical, /trust: aggregateEvidenceTrust\(input\)/);
});

test('AMV date aggregation normalizes nullable source timestamps before maxDate', () => {
  assert.match(canonical, /source\.observedAt \?\? undefined/);
});
