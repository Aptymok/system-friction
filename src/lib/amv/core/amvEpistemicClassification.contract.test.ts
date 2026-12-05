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

test('ScoreFriction aggregate trust cannot become verified while unclassified observations remain', () => {
  assert.match(scoreFriction, /trust: selectedContext\.tables\.verifications === selectedContext\.evidence_count && selectedContext\.evidence_count > 0 \? 'verified' : 'unknown'/);
  assert.match(scoreFriction, /unclassified,/);
});

test('AMV imports the canonical ROOT execution reader from its actual readers directory', () => {
  assert.match(canonical, /import \\{ readRootExecution \\} from '@\\/lib\\/root\\/sovereign\\/readers\\/readRootExecution'/);
});

test('AMV date aggregation normalizes nullable source timestamps before maxDate', () => {
  assert.match(canonical, /source\.observedAt \?\? undefined/);
});
