#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  COMPLETION_DIAGNOSTIC_STATES,
  SFI_PROGRAM_COMPLETION_DIAGNOSTICS_CONTRACT,
  completionDiagnosticFor,
  enrichCompletionDiagnostics,
} from './lib/programCompletionDiagnostics.mjs';
import { activeTrajectoryDisposition, matchRequirementIssue } from './lib/programCompletionRouting.mjs';

const fixtures = [
  { id: 'cert', status: 'SATISFIED', evidence: ['WORKFLOW_RUN:1'], requirement: 'verified', source: 'fixture' },
  { id: 'missing', status: 'MISSING', evidence: [], requirement: 'runtime behavior must exist', source: 'fixture' },
  { id: 'coded', status: 'IN_PROGRESS', evidence: ['src/example.ts'], requirement: 'runtime behavior must execute', source: 'fixture' },
  { id: 'prod', status: 'IN_PROGRESS', evidence: ['src/example.ts'], requirement: 'must be observed in production', source: 'fixture' },
  { id: 'external', status: 'IN_PROGRESS', evidence: ['docs/readiness.md'], requirement: 'Zenodo account ownership and registry submission', source: 'fixture' },
  { id: 'super', status: 'SUPERSEDED_BY_AUTHORIZED_DECISION', evidence: [], requirement: 'old requirement', source: 'fixture' },
];

assert.equal(SFI_PROGRAM_COMPLETION_DIAGNOSTICS_CONTRACT, 'SFI-PROGRAM-COMPLETION-DIAGNOSTICS-1.0');

const routingIssues = [
  {
    number: 761,
    title: 'FULL REMAKE · SFI-02 · Cognitive Twin and Method Lab',
    body: [
      'Owner: SFI-02',
      'WS-02-TWIN-METHOD-LAB',
      'MASTER-08 · Twin state remains external to model context;',
      'MASTER-09 · Method Lab can reproduce and compare experiments without contaminating observation;',
    ].join('\\n'),
  },
  {
    number: 763,
    title: 'FULL REMAKE · SFI-04 · Machine Interfaces',
    body: [
      'Owner: SFI-04',
      'WS-04-MACHINE-INTERFACES',
      'MASTER-17 · an authenticated client can use only explicitly granted scopes;',
      'No private Twin state is exposed through public MCP.',
    ].join('\\n'),
  },
];
assert.equal(
  matchRequirementIssue({
    id: 'MASTER-08',
    owner: 'SFI-02',
    source: 'docs/program/SFI-MASTER-PROGRAM.md#definition-of-program-completion',
    requirement: 'Twin state remains external to model context;',
  }, routingIssues)?.number,
  761,
  'MASTER-08 must route to the declared SFI-02 owner, not the lexically similar SFI-04 issue',
);
assert.equal(
  matchRequirementIssue({
    id: 'MASTER-17',
    owner: 'SFI-04',
    source: 'docs/program/SFI-MASTER-PROGRAM.md#definition-of-program-completion',
    requirement: 'an authenticated client can use only explicitly granted scopes;',
  }, routingIssues)?.number,
  763,
  'SFI-04 machine-interface requirements must remain with the SFI-04 owner',
);
assert.equal(
  matchRequirementIssue({
    id: 'WS-02-003',
    owner: 'SFI-02',
    source: 'docs/program/workstreams/WS-02-TWIN-METHOD-LAB.md',
    requirement: 'what later RETURN/outcome occurred;',
  }, routingIssues)?.number,
  761,
  'WS-02 requirements must route to the SFI-02 workstream trajectory',
);
assert.equal(
  matchRequirementIssue({
    id: 'MASTER-08',
    owner: 'SFI-02',
    source: 'docs/program/SFI-MASTER-PROGRAM.md#definition-of-program-completion',
    requirement: 'Twin state remains external to model context;',
  }, [routingIssues[1]]),
  null,
  'a missing owner trajectory must never fall back to another SFI owner',
);

assert.equal(
  matchRequirementIssue({
    id: 'MASTER-06',
    owner: 'SFI-00',
    source: 'docs/program/SFI-MASTER-PROGRAM.md#definition-of-program-completion',
    requirement: 'adding/removing a frontier model does not require architecture redesign;',
  }, [{
    number: 899,
    title: 'SFI-00 · Active Integration and Evidence-Reconciliation Trajectory',
    body: 'Owner: SFI-00\\nMASTER-06 adding/removing a frontier model does not require architecture redesign;',
  }])?.number,
  899,
  'SFI-00 requirements must route to the active Control Room queue, not the closed sweep #405',
);
assert.equal(
  activeTrajectoryDisposition({ owner: 'SFI-00' }, 8),
  'PARTIAL',
  'an active SFI-00 coordination queue must not promote an evidence-backed PARTIAL requirement to IN_PROGRESS',
);
assert.equal(
  activeTrajectoryDisposition({ owner: 'SFI-02' }, 8),
  'IN_PROGRESS',
  'implementation-owner trajectories retain IN_PROGRESS when actively assigned',
);
assert.equal(
  matchRequirementIssue({
    id: 'LEGACY154-004',
    owner: 'SFI-00',
    source: 'docs/ROOT_WORLD_CASE_AND_DISCOVERY_ENGINE.md',
    requirement: 'evidence and provenance;',
  }, [{
    number: 899,
    title: 'SFI-00 · Active Integration and Evidence-Reconciliation Trajectory',
    body: 'Owner: SFI-00\\nThis is the single active Control Room queue.',
  }])?.number,
  899,
  'SFI-00 routing must not depend on lexical overlap when one active Control Room queue exists',
);



assert.deepEqual(COMPLETION_DIAGNOSTIC_STATES, [
  'CERTIFIED',
  'IMPLEMENTATION_INCOMPLETE_OR_UNPROVEN',
  'IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED',
  'PRODUCTION_RETURN_PENDING',
  'EXTERNAL_ACTION_PENDING',
  'SUPERSEDED',
]);
assert.equal(completionDiagnosticFor(fixtures[0]).state, 'CERTIFIED');
assert.equal(completionDiagnosticFor(fixtures[1]).state, 'IMPLEMENTATION_INCOMPLETE_OR_UNPROVEN');
assert.equal(completionDiagnosticFor(fixtures[2]).state, 'IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED');
assert.equal(completionDiagnosticFor(fixtures[3]).state, 'PRODUCTION_RETURN_PENDING');
assert.equal(completionDiagnosticFor(fixtures[4]).state, 'EXTERNAL_ACTION_PENDING');
assert.equal(completionDiagnosticFor(fixtures[5]).state, 'SUPERSEDED');

const falseExternalErrorFixture = {
  id: 'false-external-error-token',
  status: 'IN_PROGRESS',
  evidence: ['scripts/qa-sfi-production-observatory-smoke.mjs'],
  requirement: '`LOADING`, `DEGRADED`, `UNAVAILABLE`, and `ERROR` never map to numeric zero;',
  source: 'docs/program/workstreams/WS-03-DISCOVERY-MESH.md',
  returnCondition: 'Exact-head QA evidence required by the source contract.',
};
const falseExternalAssessment = completionDiagnosticFor(falseExternalErrorFixture);
assert.equal(falseExternalAssessment.state, 'IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED', 'ERROR must not be misclassified as the ROR external identity');
assert.equal(falseExternalAssessment.needsExternalAction, false, 'false-zero assurance is internal certification work, not external identity work');

const canonicalStatusesBefore = fixtures.map((item) => item.status);
const report = enrichCompletionDiagnostics({
  contract: 'SFI-PROGRAM-COMPLETION-CONTROLLER-1.4',
  counts: { SATISFIED: 1, IN_PROGRESS: 3, PARTIAL: 0, MISSING: 1, EXTERNAL_ACTION: 0, SUPERSEDED_BY_AUTHORIZED_DECISION: 1, UNCLASSIFIED: 0 },
  requirements: fixtures.map((item) => ({ ...item })),
});
assert.deepEqual(report.requirements.map((item) => item.status), canonicalStatusesBefore, 'diagnostics must never rewrite canonical disposition');
assert.equal(report.counts.SATISFIED, 1, 'canonical counts must remain untouched');
assert.equal(report.diagnosticAuthority, 'NON_AUTHORITATIVE_SEQUENCING_AID');
assert.equal(report.requirements.every((item) => item.diagnostic?.authoritative === false), true);
assert.equal(report.diagnosticCounts.CERTIFIED, 1);
assert.equal(report.diagnosticCounts.IMPLEMENTATION_INCOMPLETE_OR_UNPROVEN, 1);
assert.equal(report.diagnosticCounts.IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED, 1);
assert.equal(report.diagnosticCounts.PRODUCTION_RETURN_PENDING, 1);
assert.equal(report.diagnosticCounts.EXTERNAL_ACTION_PENDING, 1);
assert.equal(report.diagnosticCounts.SUPERSEDED, 1);

const source = await import('node:fs').then(({ readFileSync }) => readFileSync('scripts/sfi-program-completion-reconcile.mjs', 'utf8'));
assert.match(source, /code\/file presence and green CI alone never promote SATISFIED/, 'strict receipt rule must remain in canonical reconcile output');
assert.match(source, /INVALID_COMPLETION_RECEIPT/, 'invalid completion receipts must remain hard defects');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-PROGRAM-COMPLETION-DIAGNOSTICS-QA-1.0',
  canonicalDispositionMutated: false,
  satisfiedPromotionByDiagnostic: false,
  strictReceiptRulePreserved: true,
  diagnosticStates: COMPLETION_DIAGNOSTIC_STATES,
}, null, 2));
