#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const completion = fs.readFileSync('scripts/sfi-program-completion.mjs', 'utf8');
const selfDevelopment = fs.readFileSync('scripts/sfi-self-development.mjs', 'utf8');
const selfDevelopmentWorkflow = fs.readFileSync('.github/workflows/sfi-self-development.yml', 'utf8');
const adaptiveRuntime = fs.readFileSync('src/lib/sfi/cognitive-runtime/adaptiveTaskGraphRuntime.ts', 'utf8');
const adaptiveTests = fs.readFileSync('src/lib/sfi/cognitive-runtime/adaptiveTaskGraphRuntime.test.ts', 'utf8');

// CTRL405-001 — known incomplete work without an active completion trajectory is a defect.
assert.match(completion, /const hardDefects = classified[\\s\\S]*?item\\.status !== 'SATISFIED' && !item\\.trajectoryRef/,
  'completion controller must detect incomplete requirements without an active trajectory');
assert.match(completion, /allIncompleteHaveTrajectory/,
  'completion controller must expose the all-incomplete-trajectory invariant');

// CTRL405-002 — every observed self-development finding must carry a repair action
// and the existing workflow must persist the report as institutional work.
assert.match(selfDevelopment, /requiredAction/,
  'self-development findings must declare a required repair action');
assert.match(selfDevelopment, /Required action: \\$\\{f\\.requiredAction\\}/,
  'the human-readable return must preserve each finding repair action');
assert.match(selfDevelopmentWorkflow,
  /steps\\.state\\.outputs\\.needs_repair == 'true' \\|\\| steps\\.state\\.outputs\\.health != 'PASS'/,
  'observed findings and degraded assurance reports must be persisted');
assert.match(selfDevelopmentWorkflow, /SFI-SELF-DEVELOPMENT-UNRESOLVED/,
  'self-development return must be attached to its existing institutional issue');
assert.match(selfDevelopmentWorkflow, /gh issue comment[\\s\\S]*?gh issue create/,
  'the workflow must update or create a repair trajectory issue');
assert.doesNotMatch(selfDevelopmentWorkflow, /gh pr create|git switch -c|git checkout -b/,
  'bounded self-development must remain main-only and must not create branches or PRs');

// CTRL405-003 — a required capability request must always retain generation trajectory lineage.
assert.match(adaptiveRuntime, /trajectoryId/,
  'adaptive capability runtime must preserve trajectory identity');
assert.match(adaptiveTests, /assert\\.equal\\(child\\.trajectoryId, req\\.trajectoryId\\)/,
  'admitted capability child must retain its generation trajectory');
assert.match(adaptiveTests, /assert\\.equal\\(waiting\\?\\.trajectoryId, req\\.trajectoryId\\)/,
  'evidence/authority waiting capability must retain its generation trajectory');
assert.match(adaptiveTests, /assert\\.equal\\(replacement\\?\\.trajectoryId, req\\.trajectoryId\\)/,
  're-entered capability must retain its generation trajectory');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-ROOT-HARD-DEFECT-DIRECTIVES-1.0',
  CTRL405_001: 'CONTROLLER_INCOMPLETE_TRAJECTORY_CHECKED',
  CTRL405_002: 'OBSERVED_FINDINGS_REQUIRE_ACTION_AND_ISSUE_TRAJECTORY',
  CTRL405_003: 'REQUIRED_CAPABILITY_GENERATION_LINEAGE_TESTED',
  mainOnly: true,
}));
