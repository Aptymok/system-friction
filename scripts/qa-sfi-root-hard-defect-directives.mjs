#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const completion = fs.readFileSync('scripts/sfi-program-completion.mjs', 'utf8');
const selfDevelopment = fs.readFileSync('scripts/sfi-self-development.mjs', 'utf8');
const selfDevelopmentWorkflow = fs.readFileSync('.github/workflows/sfi-self-development.yml', 'utf8');
const adaptiveRuntime = fs.readFileSync('src/lib/sfi/cognitive-runtime/adaptiveTaskGraphRuntime.ts', 'utf8');
const adaptiveTests = fs.readFileSync('src/lib/sfi/cognitive-runtime/adaptiveTaskGraphTrajectory.test.ts', 'utf8');

// CTRL405-001 — known incomplete work without an active completion trajectory is a defect.
assert.ok(completion.includes('const hardDefects = [];'), 'completion controller must maintain an explicit hard-defect register');
assert.ok(completion.includes("rule: 'KNOWN_INCOMPLETE_AND_NO_ACTIVE_COMPLETION_TRAJECTORY'"),
  'completion controller must detect known incomplete work without an active trajectory');
assert.ok(completion.includes('Boolean(r.owner && r.trajectoryRef && r.nextAction)'),
  'every incomplete requirement must retain an owner, trajectory, and next action');
assert.ok(completion.includes('allIncompleteHaveTrajectory'),
  'completion controller must expose the all-incomplete-trajectory invariant');

// CTRL405-002 — every observed self-development finding must carry a repair action
// and the existing workflow must persist the report as institutional work.
assert.ok(selfDevelopment.includes('requiredAction'), 'self-development findings must declare a required repair action');
assert.ok(selfDevelopment.includes('Required action: ${f.requiredAction}'),
  'the human-readable return must preserve each finding repair action');
assert.ok(selfDevelopmentWorkflow.includes("if: ${{ steps.state.outputs.needs_repair == 'true' || steps.state.outputs.health != 'PASS' }}"),
  'observed findings and degraded assurance reports must be persisted');
assert.ok(selfDevelopmentWorkflow.includes('SFI-SELF-DEVELOPMENT-UNRESOLVED'),
  'self-development return must be attached to its existing institutional issue');
assert.ok(selfDevelopmentWorkflow.includes('gh issue comment "$existing"'),
  'the workflow must update an existing repair trajectory issue');
assert.ok(selfDevelopmentWorkflow.includes('gh issue create --title'),
  'the workflow must create a repair trajectory issue when none exists');
assert.equal(selfDevelopmentWorkflow.includes('gh pr create'), false,
  'bounded self-development must not create pull requests');
assert.equal(selfDevelopmentWorkflow.includes('git switch -c'), false,
  'bounded self-development must remain on main');
assert.equal(selfDevelopmentWorkflow.includes('git checkout -b'), false,
  'bounded self-development must remain on main');

// CTRL405-003 — a required capability request must always retain generation trajectory lineage.
assert.ok(adaptiveRuntime.includes('trajectoryId: input.request.trajectoryId'), 'generated capability node must inherit the request trajectory');
assert.ok(adaptiveRuntime.includes('CAPABILITY_GENERATION_TRAJECTORY_MISSING'), 'runtime must reject generated capability nodes without trajectory lineage');
assert.ok(adaptiveTests.includes('CAPABILITY_GENERATION_TRAJECTORY_MISSING'), 'runtime QA must falsify a missing capability trajectory');
assert.ok(adaptiveTests.includes('assert.equal(child.trajectoryId, req.trajectoryId)'),
  'admitted capability child must retain its generation trajectory');
assert.ok(adaptiveTests.includes('assert.equal(waiting?.trajectoryId, req.trajectoryId)'),
  'evidence/authority waiting capability must retain its generation trajectory');
assert.ok(adaptiveTests.includes('assert.equal(replacement?.trajectoryId, req.trajectoryId)'),
  're-entered capability must retain its generation trajectory');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-ROOT-HARD-DEFECT-DIRECTIVES-1.0',
  CTRL405_001: 'CONTROLLER_INCOMPLETE_TRAJECTORY_CHECKED',
  CTRL405_002: 'SELF_DEVELOPMENT_FINDINGS_PERSISTENCE_PATH_CONFIGURED',
  CTRL405_003: 'REQUIRED_CAPABILITY_GENERATION_LINEAGE_TESTED',
  mainOnly: true,
}));
