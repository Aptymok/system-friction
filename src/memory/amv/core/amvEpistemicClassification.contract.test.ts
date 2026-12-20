import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const canonical = readFileSync('src/memory/amv/core/amvCanonicalStateConnector.ts', 'utf8');
const scoreFriction = readFileSync('src/memory/amv/scopes/scorefriction/scorefrictionStateConnector.ts', 'utf8');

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
  assert.match(scoreFriction, /const latestCasePrototypeIds = new Set\(latestObservation && latestCaseId[\s\S]*?prototypes\.filter\(\(prototype\) => str\(prototype\.case_id\) === latestCaseId\)/);
  assert.match(scoreFriction, /verificationsForLatestCase: latestCaseVerifications\.length/);
  assert.match(scoreFriction, /selectedContext\.tables\.verificationsForLatestCase > 0/);
  assert.match(scoreFriction, /canFeedRegime = liveEnough && !selectedContext\.manual_test && selectedContext\.tables\.verificationsForLatestCase > 0/);
  assert.doesNotMatch(scoreFriction, /canFeedRegime = .*latestReliability >= 0\.7/);
  assert.doesNotMatch(scoreFriction, /canSupportAttractor = verified > 0/);
});

test('ScoreFriction never borrows a vector from a different observation', () => {
  assert.match(scoreFriction, /const latestVectors = latestObservation\s*\?\s*vectors\.find\(\(row\) => str\(row\.observation_id\) === str\(latestObservation\.id\)\) \?\? null/);
  assert.doesNotMatch(scoreFriction, /vectors\.find\(\(row\) => str\(row\.observation_id\)[\s\S]{0,100}\?\? vectors\[0\]/);
  assert.match(scoreFriction, /scorefriction_latest_observation_vector_missing/);
});

test('ScoreFriction cannot use orphaned case verifications to support an attractor', () => {
  assert.match(scoreFriction, /latestObservation && latestCaseId/);
  assert.match(scoreFriction, /canSupportAttractor = liveEnough && selectedContext\.tables\.verificationsForLatestCase > 0/);
});

test('ScoreFriction aggregate trust cannot become verified while unclassified observations remain', () => {
  assert.match(scoreFriction, /trust: selectedContext\.tables\.verifications === selectedContext\.evidence_count && selectedContext\.evidence_count > 0 \? 'verified' : 'unknown'/);
  assert.match(scoreFriction, /unclassified,/);
});

test('AMV imports the canonical ROOT execution reader from its actual readers directory', () => {
  assert.ok(canonical.includes("import { readRootExecution } from '@/root/sovereign/readers/readRootExecution';"));
});

test('AMV distinguishes audit evidence from unknown evidence', () => {
  assert.match(canonical, /else if \(klass === 'audit'\) result\.audit \+= 1/);
  assert.match(canonical, /if \(klass === 'audit'\) return 'audit'/);
  assert.match(canonical, /audit: input\.audit \?\? 0/);
});

test('AMV mixed evidence classes do not collapse into one misleading trust label', () => {
  assert.match(canonical, /populated\.length === 1 \? populated\[0\]\.trust : 'unknown'/);
  assert.match(canonical, /classes\.reduce\(\(sum, item\) => sum \+ item\.count, 0\) !== input\.count/);
});

test('ROOT and Cluster Atlas preserve explicit epistemic classes and do not infer missing classes', () => {
  assert.match(canonical, /trust: evidenceTrustForItem\(item\)/);
  assert.match(canonical, /return 'unknown'/);
});

test('AMV aggregate trust keeps unclassified evidence unknown instead of relabeling it inferred', () => {
  assert.match(canonical, /input\.count <= 0 \|\| \(input\.unclassified \?\? 0\) > 0\) return 'unknown'/);
  assert.match(canonical, /trust: aggregateEvidenceTrust\(input\)/);
});

test('AMV maxDate compares timezone-aware instants instead of lexicographic strings', () => {
  assert.match(canonical, /sort\(\(left, right\) => Date\.parse\(left\) - Date\.parse\(right\)\)/);
});

test('AMV date aggregation normalizes nullable source timestamps before maxDate', () => {
  assert.match(canonical, /source\.observedAt \?\? undefined/);
});
