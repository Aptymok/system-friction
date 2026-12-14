import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluateCompletionReceipt, requirementHash } from './lib/programCompletionReceipts.mjs';

const requirement = { id: 'QA-REQUIREMENT-001', source: 'QA canonical source', requirement: 'A bounded internal capability must preserve evidence and return proof.' };
const hash = requirementHash(requirement);
const verifiedHead = 'qa-code-head-001';
const descendantHead = 'qa-descendant-head-002';
const observedEvidence = [
  { kind: 'GIT_COMMIT', ref: verifiedHead },
  { kind: 'WORKFLOW_RUN', ref: 'qa-workflow-001' },
  { kind: 'RETURN_RECEIPT', ref: 'artifacts/qa/return.json', sha256: 'sha256:qa' },
];
const verifyEvidence = (evidence) => ({ ok: observedEvidence.some((candidate) => candidate.kind === evidence.kind && candidate.ref === evidence.ref) });
const valid = {
  contract: 'SFI-PROGRAM-COMPLETION-RECEIPTS-1.3',
  receipts: { [requirement.id]: {
    status: 'SATISFIED', requirementHash: hash, head: verifiedHead, scopePaths: ['src/lib/qa-owner/', 'scripts/qa-owner.ts'],
    evidence: observedEvidence, verifiedBy: 'SFI-08', returnState: 'RETURN_PASS',
  } },
};

assert.equal(evaluateCompletionReceipt(requirement, valid, { currentHead: verifiedHead, verifyEvidence }).satisfied, true, 'exact verified head remains valid');
assert.equal(evaluateCompletionReceipt(requirement, valid, {
  currentHead: descendantHead,
  verifyReceiptHead: (_receiptHead, _currentHead, receipt) => ({ ok: receipt.scopePaths.includes('src/lib/qa-owner/') }),
  verifyEvidence,
}).satisfied, true, 'unrelated descendant changes may preserve a scoped receipt');
assert.equal(evaluateCompletionReceipt(requirement, valid, { currentHead: descendantHead, verifyEvidence }).error, 'VERIFIED_HEAD_RESOLVER_REQUIRED');
assert.equal(evaluateCompletionReceipt(requirement, valid, {
  currentHead: 'changed-owner-head',
  verifyReceiptHead: () => ({ ok: false, error: 'RECEIPT_SCOPE_INVALIDATED_BY_CHANGE:src/lib/qa-owner/runtime.ts' }),
  verifyEvidence,
}).error, 'RECEIPT_SCOPE_INVALIDATED_BY_CHANGE:src/lib/qa-owner/runtime.ts');

const noScope = structuredClone(valid); delete noScope.receipts[requirement.id].scopePaths;
assert.equal(evaluateCompletionReceipt(requirement, noScope, { currentHead: verifiedHead, verifyEvidence }).error, 'REGRESSION_SCOPE_REQUIRED');
const emptyScope = structuredClone(valid); emptyScope.receipts[requirement.id].scopePaths = [];
assert.equal(evaluateCompletionReceipt(requirement, emptyScope, { currentHead: verifiedHead, verifyEvidence }).error, 'REGRESSION_SCOPE_REQUIRED');
const unsafeScope = structuredClone(valid); unsafeScope.receipts[requirement.id].scopePaths = ['../escape'];
assert.equal(evaluateCompletionReceipt(requirement, unsafeScope, { currentHead: verifiedHead, verifyEvidence }).error, 'REGRESSION_SCOPE_REQUIRED');

const staleRequirement = structuredClone(valid); staleRequirement.receipts[requirement.id].requirementHash = 'sha256:stale';
assert.equal(evaluateCompletionReceipt(requirement, staleRequirement, { currentHead: verifiedHead, verifyEvidence }).error, 'REQUIREMENT_HASH_MISMATCH');
const emptyEvidence = structuredClone(valid); emptyEvidence.receipts[requirement.id].evidence = [];
assert.equal(evaluateCompletionReceipt(requirement, emptyEvidence, { currentHead: verifiedHead, verifyEvidence }).error, 'COMPLETION_EVIDENCE_REQUIRED');
const claimedEvidence = structuredClone(valid); claimedEvidence.receipts[requirement.id].evidence = [{ kind: 'WORKFLOW_RUN', ref: 'claimed-but-unobserved' }];
assert.equal(evaluateCompletionReceipt(requirement, claimedEvidence, { currentHead: verifiedHead, verifyEvidence }).error, 'OBSERVED_EVIDENCE_VERIFICATION_FAILED');
const unstructuredEvidence = structuredClone(valid); unstructuredEvidence.receipts[requirement.id].evidence = ['claimed'];
assert.equal(evaluateCompletionReceipt(requirement, unstructuredEvidence, { currentHead: verifiedHead, verifyEvidence }).error, 'STRUCTURED_EVIDENCE_REFERENCE_REQUIRED');
const wrongVerifier = structuredClone(valid); wrongVerifier.receipts[requirement.id].verifiedBy = 'self-asserted';
assert.equal(evaluateCompletionReceipt(requirement, wrongVerifier, { currentHead: verifiedHead, verifyEvidence }).error, 'INDEPENDENT_VERIFIER_REQUIRED');
assert.equal(evaluateCompletionReceipt(requirement, valid, { currentHead: verifiedHead }).error, 'EVIDENCE_RESOLVER_REQUIRED');
const externalWithoutObservation = structuredClone(valid);
assert.equal(evaluateCompletionReceipt(requirement, externalWithoutObservation, { currentHead: verifiedHead, verifyEvidence, external: true }).error, 'EXTERNAL_OBSERVATION_REQUIRED');
externalWithoutObservation.receipts[requirement.id].externalObserved = true;
assert.equal(evaluateCompletionReceipt(requirement, externalWithoutObservation, { currentHead: verifiedHead, verifyEvidence, external: true }).satisfied, true);
assert.equal(evaluateCompletionReceipt(requirement, { receipts: {} }, { currentHead: verifiedHead, verifyEvidence }).state, 'ABSENT');

const controllerWorkflow = fs.readFileSync('.github/workflows/sfi-program-completion.yml', 'utf8');
const reconcileSource = fs.readFileSync('scripts/sfi-program-completion-reconcile.mjs', 'utf8');

const classifierSource = fs.readFileSync('scripts/sfi-program-completion.mjs', 'utf8');
const extractExternalRule = (source) => {
  const line = source.split('\n').find(entry => entry.includes('external-only|external action|') && entry.includes('/i.test('));
  assert.ok(line, 'external classification rule required');
  const begin = line.indexOf('return /') + 'return /'.length;
  const end = line.indexOf('/i.test(', begin);
  assert.ok(begin >= 'return /'.length && end > begin, 'external rule must be a regex literal');
  return line.slice(begin, end);
};
const classifierRule = extractExternalRule(classifierSource);
assert.equal(classifierRule, extractExternalRule(reconcileSource), 'external classification must match at classification and reconciliation');
const externalNameRegex = new RegExp(classifierRule, 'i');

const diagnosticSource = fs.readFileSync('scripts/lib/programCompletionDiagnostics.mjs', 'utf8');
const diagnosticPattern = diagnosticSource.match(/^const EXTERNAL_PATTERN = \/(.+)\/i;$/m)?.[1];
assert.ok(diagnosticPattern, 'diagnostic external evidence rule must remain inspectable');
const diagnosticExternalRegex = new RegExp(diagnosticPattern, 'i');
for (const rule of [externalNameRegex, diagnosticExternalRegex]) {
  assert.equal(rule.test('Repository citation metadata: no CITATION.cff or .zenodo.json existed at the baseline.'), false,
    'repository filename cannot be interpreted as a real external registration');
  for (const actualExternal of ['Zenodo account state', 'Zenodo repository deposit', 'ROR registry submission', 'ORCID researcher identity']) {
    assert.equal(rule.test(actualExternal), true, 'real external identity remains gated: ' + actualExternal);
  }
}

for (const ordinary of [
  '`LOADING`, `DEGRADED`, `UNAVAILABLE`, and `ERROR` never map to numeric zero;',
  'Repository citation file `CITATION.cff` and `.zenodo.json` are not external account events.',
  'Internal execution error and degraded database response',
  'The error log records a failed internal pipeline operation',
]) assert.equal(externalNameRegex.test(ordinary), false, 'ordinary error must not trigger external observation');
for (const external of ['ROR', 'ORCID', 'external-only registration', 'Zenodo account registration', 'Zenodo deposit', 'OSF', 'external action']) {
  assert.equal(externalNameRegex.test(external), true, 'genuine external action remains gated: ' + external);
}


assert.match(controllerWorkflow, /workflows:\s*\n\s*- SFI-08 Completion Certification Batch/, 'controller must be sequenced after SFI-08');
assert.doesNotMatch(controllerWorkflow, /^\s*pull_request:/m, 'controller must not race SFI-08 on pull requests');
assert.doesNotMatch(controllerWorkflow, /^\s*push:/m, 'controller must not race SFI-08 on main pushes');
assert.match(controllerWorkflow, /github\.event\.workflow_run\.head_branch == 'main'/, 'workflow_run controller must be restricted to canonical main');
assert.ok(controllerWorkflow.includes("github.event.workflow_run.conclusion != 'cancelled'"), 'cancelled SFI-08 runs must not start the controller');
assert.ok(controllerWorkflow.includes("github.event.workflow_run.conclusion != 'skipped'"), 'skipped SFI-08 runs must not start the controller');
assert.match(controllerWorkflow, /ref: \$\{\{ github\.event_name == 'workflow_run' && github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/, 'controller must checkout certified exact head');
assert.match(controllerWorkflow, /uses: actions\/download-artifact@v5/, 'controller must use immutable workflow artifact handoff');
assert.ok(controllerWorkflow.includes("if: ${{ github.event_name == 'workflow_run' }}"), 'controller must download SFI-08 RETURN for both passing and failing completed runs');
assert.equal(controllerWorkflow.includes("workflow_run.conclusion == 'success'"), false, 'failed SFI-08 artifacts must not be discarded');
assert.match(controllerWorkflow, /run-id: \$\{\{ github\.event\.workflow_run\.id \}\}/, 'artifact must come from triggering SFI-08 run');
assert.match(controllerWorkflow, /github-token: \$\{\{ github\.token \}\}/, 'cross-run artifact download must use bounded actions-read token');
assert.match(controllerWorkflow, /SFI08_CERTIFICATION_RETURN_PATH:/, 'controller must pass certification artifact path to reconciler');
assert.match(controllerWorkflow, /SFI08_CERTIFICATION_RUN_ID:/, 'controller must bind certification evidence to exact workflow run');

for (const token of [
  'SFI08_CERTIFICATION_CONTRACT',
  "authority !== 'ASSURANCE_ONLY'",
  "returnState !== 'RETURN_PASS'",
  'failedProofCount !== 0',
  'canonicalStatusMutation !== false',
  'autoReceiptWrite !== false',
  'certification.head !== report.head',
  'certified.requirementHash !== expectedHash',
  'certified.proofPass !== true',
  "source: 'IMMUTABLE_EXACT_HEAD_SFI08_ARTIFACT'",
  'canonicalLedgerMutation: false',
  'verificationWorkflow: SFI08_WORKFLOW_NAME',
]) assert.ok(reconcileSource.includes(token), `SFI-08 handoff invariant missing: ${token}`);
assert.equal(reconcileSource.includes('fs.writeFileSync(ledgerPath'), false, 'SFI-08 handoff must not rewrite canonical receipt ledger');
assert.ok(reconcileSource.includes('effectiveLedger: ledger'), 'a rejected SFI-08 return must fall back to canonical ledger for independent receipt audit');
assert.ok(reconcileSource.includes('accepted: false'), 'a non-pass SFI-08 return must be recorded as a rejected overlay');
assert.ok(reconcileSource.includes('if (invalidReceipts.length || certificationOverlay?.accepted === false) process.exitCode = 2'), 'canonical invalid receipts and rejected SFI-08 overlays must both fail the controller after being reported');

console.log(JSON.stringify({ ok: true, contract: 'SFI-PROGRAM-COMPLETION-RECEIPTS-1.3', exactHeadValid: true,
  unrelatedDescendantChangePreservesScopedReceipt: true, scopedRegressionFailsClosed: true, regressionScopeRequired: true,
  independentVerifierRequired: true, structuredEvidenceRequired: true, observedEvidenceResolverRequired: true, externalObservationRequired: true }));
