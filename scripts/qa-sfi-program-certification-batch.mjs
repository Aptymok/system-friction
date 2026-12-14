#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SFI_COMPLETION_CERTIFICATION_BATCH_CONTRACT = 'SFI-SFI08-COMPLETION-CERTIFICATION-BATCH-1.3';
const GLOBAL_REGRESSION_SCOPE = [
  'src/**',
  'scripts/**',
  'packages/**',
  'services/**',
  '.github/workflows/**',
  'public/**',
  'package.json',
  'package-lock.json',
  'docs/program/**',
  'docs/ROOT_WORLD_CASE_AND_DISCOVERY_ENGINE.md',
];
const TARGETED_CANONICAL_PROOFS = {
  'CTRL405-001': ['scripts/qa-sfi-root-hard-defect-directives.mjs'],
  'CTRL405-002': ['scripts/qa-sfi-root-hard-defect-directives.mjs'],
  'CTRL405-003': ['scripts/qa-sfi-root-hard-defect-directives.mjs','src/lib/sfi/cognitive-runtime/adaptiveTaskGraphTrajectory.test.ts'],
  'MASTER-03': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  // Target existing source-invariant tests; no external observation or authority invented.
  'MASTER-04': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-027': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-028': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-043': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-044': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-045': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-046': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-047': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-048': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-029': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-040': ['scripts/qa-sfi-ws01-ownership-boundary.ts'],
  'WS-02-001': ['scripts/qa-sfi-ws02-universal-twin-lineage.ts'],
  'WS-02-010': ["scripts/qa-sfi-ws02-universal-twin-lineage.ts","scripts/qa-sfi-public-mcp-readonly.ts","scripts/qa-sfi-discovery-public-live.ts"],
  'WS-02-011': ["src/lib/method-lab/researchAssurance.test.ts","src/lib/method-lab/researchPassportPreview.test.ts"],
  'WS-02-015': ["scripts/qa-sfi-ws02-universal-twin-lineage.ts","src/core/cognitive-twin/contract.test.ts"],
  'ISSUE154-001': ['scripts/qa-sfi-discovery-operational.ts'],
  'MASTER-20': ['scripts/qa-sfi-discovery-operational.ts'],
  'WS-05-003': ['scripts/qa-sfi-research-metadata.mjs'],
  'WS-05-015': ['scripts/qa-sfi-research-metadata.mjs'],
  'WS-05-008': ['scripts/qa-sfi-research-metadata.mjs'],
  'WS-06-004': ['src/lib/studio/audio/materialRegistryContract.test.ts','scripts/qa-sfi-audio-rights-separation.ts'],
  'WS-06-005': ['src/lib/studio/audio/materialRegistryContract.test.ts','scripts/qa-sfi-audio-rights-separation.ts'],
  'WS-06-010': ['src/lib/studio/audio/materialRegistryContract.test.ts','scripts/qa-sfi-audio-rights-separation.ts'],
  'WS-06-011': ['src/lib/studio/audio/materialRegistryContract.test.ts','scripts/qa-sfi-audio-rights-separation.ts'],
  'WS-06-008': ['src/lib/studio/audio/audioCapabilityGovernance.test.ts'],
  'WS-06-013': ['scripts/qa-sfi-audio-ephemeral-asset.ts'],
  'WS-06-015': ['src/lib/studio/audio/audioCapabilityGovernance.test.ts','scripts/qa-sfi-audio-ephemeral-asset.ts'],
  'MASTER-22': ['scripts/qa-sfi-audio-ephemeral-asset.ts','src/lib/studio/audio/materialRegistryContract.test.ts'],
  'MASTER-23': ['scripts/qa-sfi-audio-rights-separation.ts','src/lib/studio/audio/materialRegistryContract.test.ts'],
  'WS-06-006': ['scripts/qa-sfi-sfz-real-render.ts'],
  'WS-06-012': ['scripts/qa-sfi-sfz-real-render.ts'],
  'WS-06-003': ['scripts/qa-sfi-sfz-real-render.ts','scripts/qa-sfi-material-production-contract.ts'],
  'WS-06-007': ['scripts/qa-sfi-sfz-real-render.ts','scripts/qa-sfi-material-production-contract.ts'],
  'WS-01-057': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-030': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-031': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-032': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-033': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-034': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-002': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-003': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-004': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-023': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-036': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-007': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-008': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-009': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-011': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-016': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-020': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-005': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-013': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-014': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-018': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-019': ['src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts'],
  'WS-01-035': ['scripts/qa-sfi-verify-parallelism.ts'],
  'WS-01-037': ['src/lib/sfi/universalClosure.test.ts'],
  'WS-01-052': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-053': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-054': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-055': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-01-056': ['src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'],
  'WS-03-001': ['scripts/qa-sfi-discovery-integrity.ts','scripts/qa-sfi-discovery-public-live.ts'],
  'WS-03-004': ['scripts/qa-sfi-discovery-exposure.ts','scripts/qa-sfi-discovery-public-live.ts'],
  'WS-03-006': ['scripts/qa-sfi-discovery-integrity.ts','scripts/qa-sfi-discovery-public-live.ts'],
  'WS-03-005': ['scripts/qa-sfi-discovery-public-live.ts'],
  'WS-04-004': ['scripts/qa-sfi-discovery-public-live.ts'],
  'WS-04-001': ['scripts/qa-sfi-discovery-public-live.ts'],
  'WS-04-002': ['scripts/qa-sfi-agent-api-hardening.ts','src/lib/mcp/authenticatedGovernedMachineAdapter.test.ts'],
  'WS-04-008': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'MASTER-17': ['src/lib/mcp/authenticatedGovernedMachineAdapter.test.ts','scripts/qa-sfi-agent-api-hardening.ts'],
  'WS-04-005': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-006': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-007': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-009': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-010': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-013': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-017': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-04-020': ['scripts/qa-sfi-public-mcp-readonly.ts'],
  'WS-03-008': ['scripts/qa-sfi-temporal-surfaces.ts'],
  'WS-03-009': ['scripts/qa-sfi-temporal-surfaces.ts'],
  'WS-03-011': ['scripts/qa-sfi-temporal-surfaces.ts'],
  'WS-03-010': ['scripts/qa-sfi-temporal-surfaces.ts'],
  // Discovery/read-plane coalescing proven by owner tests and canonical discovery integrity QA.
  'WS-03-007': ['scripts/qa-sfi-discovery-integrity.ts','scripts/qa-sfi-readplane-efficiency.ts'],
};

const certificationSource = fs.readFileSync('scripts/sfi-program-certification-batch.mjs', 'utf8');
const genericStart = certificationSource.indexOf('const GENERIC_PROOF_TERMS = new Set([');
const genericEnd = certificationSource.indexOf(']);', genericStart);
const genericProofTerms = genericStart >= 0 && genericEnd > genericStart ? certificationSource.slice(genericStart, genericEnd) : '';
assert.ok(genericProofTerms.split(',').some(term => term.trim().replaceAll("'", '') === 'and'), 'conjunctions must not count as semantic proof identifiers');

const root = process.cwd();
const reportPath = path.join(root, 'artifacts', 'program-completion', 'completion.json');
const returnPath = path.join(root, 'artifacts', 'program-completion', 'certification-return.json');

assert.equal(fs.existsSync(reportPath), true, 'completion report required');
assert.equal(fs.existsSync(returnPath), true, 'certification return required');

const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const certification = JSON.parse(fs.readFileSync(returnPath, 'utf8'));
const actualHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

assert.equal(certification.contract, SFI_COMPLETION_CERTIFICATION_BATCH_CONTRACT);
assert.equal(certification.verifier, 'SFI-08');
assert.equal(certification.authority, 'ASSURANCE_ONLY');
assert.equal(certification.head, actualHead);
assert.equal(certification.expectedHead, actualHead);
assert.equal(certification.head, report.head);
assert.equal(certification.canonicalStatusMutation, false);
assert.equal(certification.autoReceiptWrite, false);
assert.deepEqual(certification.regressionScope, GLOBAL_REGRESSION_SCOPE);
assert.deepEqual(certification.targetedCanonicalProofs, TARGETED_CANONICAL_PROOFS);
assert.deepEqual(Object.keys(certification.targetedCanonicalProofs).sort(), Object.keys(TARGETED_CANONICAL_PROOFS).sort(), 'canonical proof keyset must match independently declared immutable map');
assert.ok(certification.selectedCount <= certification.batchLimit);
assert.equal(certification.selectedCount, certification.requirements.length);
assert.equal(certification.failedProofCount, 0);
assert.equal(certification.returnState, 'RETURN_PASS');
assert.deepEqual(certification.canonicalCountsBefore, report.counts);
assert.equal(certification.invalidReceiptEligibleCount >= certification.selectedInvalidReceiptCount, true);

const requirementById = new Map((report.requirements || []).map((item) => [item.id, item]));
const seen = new Set();
let seenAbsent = false;
for (const item of certification.requirements) {
  assert.equal(seen.has(item.id), false, `duplicate certification id: ${item.id}`);
  seen.add(item.id);
  const source = requirementById.get(item.id);
  assert.ok(source, `unknown completion requirement: ${item.id}`);
  assert.equal(source.status, item.canonicalStatus, `canonical status mutated: ${item.id}`);
  const targetedPaths = TARGETED_CANONICAL_PROOFS[item.id] || [];
  const targeted = targetedPaths.length > 0;
  if (!targeted) assert.equal(source.diagnostic?.state, 'IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED');
  else assert.ok(['IMPLEMENTATION_EVIDENCE_PRESENT_UNCERTIFIED','IMPLEMENTATION_INCOMPLETE_OR_UNPROVEN'].includes(source.diagnostic?.state), `unsupported targeted diagnostic state: ${item.id}`);
  assert.ok(['ABSENT', 'INVALID'].includes(source.completionReceipt?.state), `unsupported prior receipt state: ${item.id}`);
  assert.equal(item.previousReceiptState, source.completionReceipt.state);
  if (item.previousReceiptState === 'ABSENT') seenAbsent = true;
  if (seenAbsent) assert.notEqual(item.previousReceiptState, 'INVALID', `invalid receipts must be prioritized before absent receipts: ${item.id}`);
  assert.equal(item.diagnosticState, source.diagnostic.state);
  assert.equal(item.targetedProofBinding, targeted);
  assert.ok(Array.isArray(item.proofPaths) && item.proofPaths.length > 0, `proof path required: ${item.id}`);
  assert.equal(item.proofPass, true, `proof must pass: ${item.id}`);
  assert.ok(Array.isArray(item.scopePaths) && item.scopePaths.length > 0, `bound regression scope required: ${item.id}`);
  if (['WS-03-001','WS-03-004','WS-03-005','WS-03-006','WS-04-004'].includes(item.id)) {
    for (const proofPath of item.proofPaths) assert.ok(item.scopePaths.includes(proofPath), `independent live proof omitted from regression scope: ${item.id}`);
    assert.equal(item.scopePaths.includes('src/**'), false, `live public boundary scope must not cover unrelated SFI organs: ${item.id}`);
    assert.ok(item.scopePaths.includes('src/lib/public/institutionProfile.ts'), `WS-03 canonical identity owner missing: ${item.id}`);
    if (['WS-03-005','WS-04-004'].includes(item.id)) {
      assert.ok(item.proofPaths.includes('scripts/qa-sfi-discovery-public-live.ts'), `live HTTP proof required: ${item.id}`);
      const execution = certification.proofExecutions.find((item) => item.path === 'scripts/qa-sfi-discovery-public-live.ts');
      assert.equal(execution?.liveAudit?.contract, 'SFI-03-LIVE-PUBLIC-BOUNDARY-1.0');
      assert.equal(execution.liveAudit.result, 'PASS');
      assert.ok(execution.liveAudit.observations.some((item) => item.path === '/' && item.status === 200), 'public home not observed');
      assert.ok(execution.liveAudit.observations.some((item) => item.path === '/api/external/v1/manifest' && item.status === 200), 'public manifest not observed');
      assert.ok(execution.liveAudit.observations.some((item) => item.path === '/api/root/discovery' && [401,403,404].includes(item.status)), 'private ROOT rejection not observed');
    }
  }
  assert.equal(item.semanticSupport.length, item.proofPaths.length, `semantic support required per proof: ${item.id}`);
  for (const proofPath of item.proofPaths) {
    assert.ok(certification.proofCatalog.includes(proofPath), `proof must come from SFI Verify run commands: ${item.id}:${proofPath}`);
    assert.ok(item.evidencePaths.includes(proofPath), `proof must be bound into certification evidence: ${item.id}:${proofPath}`);
    assert.equal(fs.existsSync(path.join(root, proofPath)), true, `proof file missing: ${proofPath}`);
    const support = item.semanticSupport.find((entry) => entry.path === proofPath);
    assert.ok(support?.supported, `proof linkage required: ${item.id}:${proofPath}`);
    if (targetedPaths.includes(proofPath)) {
      assert.equal(support.binding, 'TARGETED_CANONICAL_PROOF');
      assert.ok(TARGETED_CANONICAL_PROOFS[item.id].includes(proofPath), `targeted proof not allowlisted: ${item.id}:${proofPath}`);
    } else {
      assert.equal(support.binding, 'SEMANTIC');
      const idCount = support.matchedIdentifiers?.length || 0;
      const termCount = support.matchedTerms?.length || 0;
      assert.ok(idCount >= 2 || (idCount >= 1 && termCount >= 2) || termCount >= 3,
        `tight semantic evidence threshold not met: ${item.id}:${proofPath}`);
    }
  }
}

for (const targetedId of Object.keys(TARGETED_CANONICAL_PROOFS)) {
  const source = requirementById.get(targetedId);
  assert.ok(source, `targeted canonical requirement missing: ${targetedId}`);
  const selected = certification.requirements.some((item) => item.id === targetedId && item.targetedProofBinding === true);
  if (source.status === 'SATISFIED' && source.completionReceipt?.state === 'VALID') {
    assert.equal(selected, false, `already valid targeted receipt must not be recertified: ${targetedId}`);
  } else if (['WS-03-008','WS-03-009','WS-03-011'].includes(targetedId)
      && certification.independentProductionReturn?.state !== 'VERIFIED') {
    assert.equal(selected, false, `unobserved production must not be certified: ${targetedId}`);
  } else {
    assert.equal(selected, true, `targeted canonical proof was not exercised: ${targetedId}`);
  }
}

for (const rejected of certification.rejectedSemanticLinks || []) {
  assert.ok(Array.isArray(rejected.declaredProofs) && rejected.declaredProofs.length > 0);
  assert.ok(['ABSENT', 'INVALID'].includes(rejected.previousReceiptState));
  assert.ok((rejected.support || []).every((entry) => entry.supported === false), `rejected item contains supported proof: ${rejected.id}`);
}

for (const execution of certification.proofExecutions || []) {
  assert.equal(execution.ok, true, `executed proof failed: ${execution.path}`);
  assert.ok(certification.proofCatalog.includes(execution.path), `executed proof outside catalog: ${execution.path}`);
}

for (const id of ['WS-01-030','WS-01-031','WS-01-032','WS-01-033','WS-01-034']) {
  const item = certification.requirements.find(entry => entry.id === id);
  const original = requirementById.get(id);
  if (original?.status === 'SATISFIED' && original?.completionReceipt?.state === 'VALID') {
    assert.equal(item, undefined, 'do not recertify an already valid receipt: ' + id);
    continue;
  }
  assert.ok(item, 'bounded passport authority invariant requires proof: ' + id);
  assert.ok(item.proofPaths.includes('src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'), 'real passport QA required: ' + id);
  assert.ok(item.scopePaths.includes('src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.ts'), 'actual passport owner must be in regression scope: ' + id);
  assert.equal(item.scopePaths.includes('src/**'), false, 'unrelated system must not invalidate scoped receipt: ' + id);
  assert.equal(item.productionObservation, null, 'code-only passport contract must not claim production observation: ' + id);
}

for (const id of ['WS-01-052','WS-01-053','WS-01-054','WS-01-055','WS-01-056']) {
  const item = certification.requirements.find(entry => entry.id === id);
  const original = requirementById.get(id);
  if (original?.status === 'SATISFIED' && original?.completionReceipt?.state === 'VALID') {
    assert.equal(item, undefined, 'do not duplicate a valid existing receipt: ' + id);
    continue;
  }
  assert.ok(item, 'canonical passport invariant must be independently tested: ' + id);
  assert.ok(item.proofPaths.includes('src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts'), 'actual passport QA required: ' + id);
  assert.ok(item.scopePaths.includes('src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.ts'), 'canonical owner scope required: ' + id);
  assert.equal(item.scopePaths.includes('src/**'), false, 'unrelated subsystem changes cannot invalidate passport receipt: ' + id);
  assert.equal(item.productionObservation, null, 'do not invent production observation for code-contract QA: ' + id);
}


const ws01OwnerProofs = {"WS-01-002":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-003":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-004":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-023":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-036":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-007":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-008":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-009":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-011":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-016":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-020":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-005":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts"};
for (const [id, proofPath] of Object.entries(ws01OwnerProofs)) {
  const source = requirementById.get(id);
  assert.ok(source, 'canonical requirement must exist: ' + id);
  const selected = certification.requirements.find(item => item.id === id);
  if (source.status === 'SATISFIED' && source.completionReceipt?.state === 'VALID') {
    assert.equal(selected, undefined, 'preserve prior valid receipt: ' + id);
    continue;
  }
  assert.ok(selected, 'execute existing SFI Verify-owned proof: ' + id);
  assert.ok(selected.proofPaths.includes(proofPath), 'actual code proof missing: ' + id);
  assert.ok(selected.scopePaths.includes(proofPath), 'regression must cover executable proof: ' + id);
  assert.equal(selected.scopePaths.includes('src/**'), false, 'no unrelated global regression scope: ' + id);
  assert.equal(selected.productionObservation, null, 'internal QA must not invent external production observation: ' + id);
}


for (const [id, proofPath] of Object.entries({"WS-01-013":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-014":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-018":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-019":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-035":"scripts/qa-sfi-verify-parallelism.ts","WS-01-037":"src/lib/sfi/universalClosure.test.ts"})) {
  const requirement = requirementById.get(id);
  assert.ok(requirement, 'normative source requirement must exist: ' + id);
  const item = certification.requirements.find(entry => entry.id === id);
  if (requirement.status === 'SATISFIED' && requirement.completionReceipt?.state === 'VALID') {
    assert.equal(item, undefined, 'do not recertify valid receipt: ' + id);
    continue;
  }
  assert.ok(item, 'independent canonical proof must execute: ' + id);
  assert.ok(item.proofPaths.includes(proofPath), 'bound owner proof missing: ' + id);
  assert.ok(item.scopePaths.includes(proofPath), 'regression excludes canonical test: ' + id);
  assert.equal(item.scopePaths.includes('src/**'), false, 'overbroad regression scope forbidden: ' + id);
  assert.equal(item.productionObservation, null, 'no synthetic production observation for internal code-contract requirement: ' + id);
}

const sourceInvariantProofs = {"MASTER-04":"src/lib/sfi/cognitive-runtime/capabilityBroker.test.ts","WS-01-027":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-028":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-043":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-044":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-045":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-046":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-047":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts","WS-01-048":"src/lib/sfi/cognitive-runtime/cognitivePassportRegistry.test.ts"};
for (const [id, sourceProof] of Object.entries(sourceInvariantProofs)) {
  const requirement = requirementById.get(id);
  assert.ok(requirement, 'requirement missing: '+id);
  const item = certification.requirements.find(x => x.id===id);
  if (requirement.status==='SATISFIED' && requirement.completionReceipt?.state==='VALID') { assert.equal(item, undefined); continue; }
  assert.ok(item, 'targeted proof must be selected: '+id);
  assert.ok(item.proofPaths.includes(sourceProof), 'exact-head executable proof missing: '+id);
  assert.ok(item.scopePaths.includes(sourceProof), 'proof must be regression-scoped: '+id);
  assert.equal(item.scopePaths.includes('src/**'),false,'no global code scope: '+id);
  assert.equal(item.productionObservation,null,'internal contract not independent production event: '+id);
}
const publicMcpOwnerIds = ["WS-04-005","WS-04-006","WS-04-007","WS-04-009","WS-04-010","WS-04-013","WS-04-017","WS-04-020"];
for (const id of publicMcpOwnerIds) {
 const source=requirementById.get(id);
 assert.ok(source,'public MCP requirement missing: '+id);
 const selected=certification.requirements.find(item=>item.id===id);
 if(source.status==='SATISFIED'&&source.completionReceipt?.state==='VALID') {assert.equal(selected,undefined);continue;}
 assert.ok(selected,'public MCP proof must execute: '+id);
 assert.ok(selected.proofPaths.includes('scripts/qa-sfi-public-mcp-readonly.ts'),'actual public MCP QA missing: '+id);
 assert.ok(selected.scopePaths.includes('src/lib/mcp/publicMcpServer.ts'),'actual MCP owner scope missing: '+id);
 assert.equal(selected.scopePaths.includes('src/**'),false,'public scope must remain bounded: '+id);
 assert.equal(selected.productionObservation,null,'read-only code proof cannot assert production observation: '+id);
}
const externalMachineProofs = {"WS-04-001":["scripts/qa-sfi-discovery-public-live.ts"],"WS-04-002":["scripts/qa-sfi-agent-api-hardening.ts","src/lib/mcp/authenticatedGovernedMachineAdapter.test.ts"],"WS-04-008":["scripts/qa-sfi-public-mcp-readonly.ts"],"MASTER-17":["src/lib/mcp/authenticatedGovernedMachineAdapter.test.ts","scripts/qa-sfi-agent-api-hardening.ts"]};
for (const [id,paths] of Object.entries(externalMachineProofs)) {
  const source=requirementById.get(id);assert.ok(source,'source required: '+id);
  const receipt=certification.requirements.find(item=>item.id===id);
  if(source.status==='SATISFIED'&&source.completionReceipt?.state==='VALID'){assert.equal(receipt,undefined);continue;}
  assert.ok(receipt,'exact-head machine proof must run: '+id);
  for(const path of paths){assert.ok(receipt.proofPaths.includes(path),'required independent code/live proof missing: '+id+':'+path);assert.ok(receipt.scopePaths.includes(path),'regression scope missing owner QA: '+id+':'+path);}
  assert.equal(receipt.scopePaths.includes('src/**'),false,'unrelated subsystem must not become scope: '+id);
  assert.equal(receipt.productionObservation,null,'contract proof does not make external operation claim: '+id);
}
const citationProofIds=["WS-05-003","WS-05-015","WS-05-008"];
for (const id of citationProofIds){
 const source=requirementById.get(id);assert.ok(source,'citation requirement absent: '+id);
 const item=certification.requirements.find(x=>x.id===id);
 if(source.status==='SATISFIED'&&source.completionReceipt?.state==='VALID'){assert.equal(item,undefined);continue;}
 assert.ok(item,'citation proof required: '+id);
 assert.ok(item.proofPaths.includes('scripts/qa-sfi-research-metadata.mjs'),'repository metadata assertion must run: '+id);
 for(const owned of ['CITATION.cff','scripts/qa-sfi-research-metadata.mjs'])assert.ok(item.scopePaths.includes(owned),'citation owner missing regression scope: '+id+':'+owned);
 assert.equal(item.scopePaths.includes('src/**'),false,'research metadata cannot own unrelated sources: '+id);
 assert.equal(item.productionObservation,null,'citation metadata is not external DOI/registry observation: '+id);
}
assert.equal(certification.requirements.some(item=>item.id==='WS-05-006'),false,'unverified external ROR must not be certified by internal citation metadata');
assert.ok(!certification.requirements.some(item=>item.id==='WS-05-008'&&item.productionObservation!==null),'internal metadata cannot be treated as an external observation');
const boundedAudioRightsIds = ["WS-06-004","WS-06-005","WS-06-010","WS-06-011"];
for (const id of boundedAudioRightsIds) {
  const source=requirementById.get(id);
  assert.ok(source, 'material rights requirement missing: '+id);
  const receipt=certification.requirements.find(entry=>entry.id===id);
  if (source.status==='SATISFIED' && source.completionReceipt?.state==='VALID') { assert.equal(receipt,undefined,'prior rights receipt cannot be duplicated'); continue; }
  assert.ok(receipt,'existing audio rights proofs must be exercised: '+id);
  for (const p of ["src/lib/studio/audio/materialRegistryContract.test.ts","scripts/qa-sfi-audio-rights-separation.ts"]) {
    assert.ok(receipt.proofPaths.includes(p),'real audio rights proof missing:'+id+':'+p);
    assert.ok(receipt.scopePaths.includes(p),'proof regression scope missing:'+id+':'+p);
  }
  assert.ok(receipt.scopePaths.includes('src/lib/studio/audio/materialRegistryContract.ts'),'rights contract owner absent:'+id);
  assert.ok(receipt.scopePaths.includes('supabase/migrations/20260905143000_create_material_audio_rights_registries.sql'),'SQL rights guard must invalidate receipt:'+id);
  assert.equal(receipt.scopePaths.includes('src/**'),false,'rights scope may not include unrelated owners:'+id);
  assert.equal(receipt.productionObservation,null,'contract QA is not a real material production RETURN:'+id);
}
const twinBarrierProofs = {"WS-02-010":["scripts/qa-sfi-ws02-universal-twin-lineage.ts","scripts/qa-sfi-public-mcp-readonly.ts","scripts/qa-sfi-discovery-public-live.ts"],"WS-02-011":["src/lib/method-lab/researchAssurance.test.ts","src/lib/method-lab/researchPassportPreview.test.ts"],"WS-02-015":["scripts/qa-sfi-ws02-universal-twin-lineage.ts","src/core/cognitive-twin/contract.test.ts"]};
for (const [id, paths] of Object.entries(twinBarrierProofs)) {
 const req=requirementById.get(id);
 assert.ok(req,'canonical WS-02 invariant absent:'+id);
 const item=certification.requirements.find(x=>x.id===id);
 if(req.status==='SATISFIED'&&req.completionReceipt?.state==='VALID'){assert.equal(item,undefined);continue;}
 assert.ok(item,'existing boundary proof not exercised:'+id);
 for(const p of paths) { assert.ok(item.proofPaths.includes(p),'proof not run:'+id+':'+p); assert.ok(item.scopePaths.includes(p),'proof scope missing:'+id+':'+p); }
 assert.ok(item.scopePaths.includes('src/core/cognitive-twin/contract.ts')||item.scopePaths.includes('src/lib/mcp/publicMcpServer.ts'),'canonical private owner missing:'+id);
 assert.equal(item.scopePaths.includes('src/**'),false,'global scope forbidden:'+id);
 assert.equal(item.productionObservation,null,'internal negative QA cannot invent empirical observation:'+id);
}
const studioEpistemicAndCleanupProofs = {"WS-06-008":["src/lib/studio/audio/audioCapabilityGovernance.test.ts"],"WS-06-013":["scripts/qa-sfi-audio-ephemeral-asset.ts"],"WS-06-015":["src/lib/studio/audio/audioCapabilityGovernance.test.ts","scripts/qa-sfi-audio-ephemeral-asset.ts"]};
for (const [id,proofs] of Object.entries(studioEpistemicAndCleanupProofs)) {
  const source=requirementById.get(id);assert.ok(source,'missing Studio contract requirement:'+id);
  const selected=certification.requirements.find(item=>item.id===id);
  if(source.status==='SATISFIED'&&source.completionReceipt?.state==='VALID'){assert.equal(selected,undefined);continue;}
  assert.ok(selected,'Studio right-path proof unexercised:'+id);
  for(const proof of proofs){assert.ok(selected.proofPaths.includes(proof),'Studio proof missing:'+id+':'+proof);assert.ok(selected.scopePaths.includes(proof),'Studio proof scope missing:'+id+':'+proof);}
  assert.ok(selected.scopePaths.includes('src/lib/studio/audio/acoustic/executeSfzRender.ts'),'real renderer regression scope must be included:'+id);
  assert.ok(selected.scopePaths.includes('supabase/migrations/20260906221500_create_sfi_audio_render_runs.sql'),'render receipt persistence regression scope required:'+id);
  assert.equal(selected.scopePaths.includes('src/**'),false,'unrelated ownership scope forbidden:'+id);
  assert.equal(selected.productionObservation,null,'internal audio QA cannot invent public observation:'+id);
}
for(const id of ['WS-06-006','WS-06-012','WS-06-003','WS-06-007']){
 const canonical=requirementById.get(id);
 assert.ok(canonical,'real audio requirement missing:'+id);
 const item=certification.requirements.find(req=>req.id===id);
 if(canonical.status==='SATISFIED'&&canonical.completionReceipt?.state==='VALID'){assert.equal(item,undefined);continue;}
 if(certification.independentAudioTestReturn?.state!=='VERIFIED_TEST_RENDER_ONLY'){assert.equal(item,undefined,'unverified audio cannot certify:'+id);continue;}
 assert.ok(item,'real audio test proof must be selected:'+id);
 assert.ok(item.proofPaths.includes('scripts/qa-sfi-sfz-real-render.ts'));
 if(id==='WS-06-003'||id==='WS-06-007')assert.ok(item.proofPaths.includes('scripts/qa-sfi-material-production-contract.ts'),'material lineage contract QA required:'+id);
 assert.ok(item.scopePaths.includes('src/lib/studio/audio/acoustic'));
 assert.equal(item.scopePaths.includes('src/**'),false);
 const proof=item.audioTestEvidence;
 assert.equal(proof?.state,'VERIFIED_TEST_RENDER_ONLY');
 assert.equal(proof?.source,'INDEPENDENT_GITHUB_ACTIONS_WAV_HASH_AND_REOBSERVATION');
 assert.equal(proof?.certificationHead,actualHead);
 assert.equal(proof?.outputEpistemicClass,'GENERATED_RENDER');
 assert.equal(proof?.culturalEvidenceEligible,false);
 assert.equal(proof?.externalProductionObserved,false);
 assert.match(String(proof?.sha256||''),/^sha256:[0-9a-f]{64}$/);
 assert.ok(proof?.wavBytes>1000);
 assert.ok(proof?.renderedEventCount>=1);
 assert.equal(proof?.cleanup,'CLEANED');
 for(const key of ['runId','artifactId']) assert.match(String(proof?.[key]||''),/^\d+$/);
}

const masterAudioSourceProofs = {"MASTER-22":["scripts/qa-sfi-audio-ephemeral-asset.ts","src/lib/studio/audio/materialRegistryContract.test.ts"],"MASTER-23":["scripts/qa-sfi-audio-rights-separation.ts","src/lib/studio/audio/materialRegistryContract.test.ts"]};
for(const [id,proofs] of Object.entries(masterAudioSourceProofs)) {
 const source=requirementById.get(id);assert.ok(source,'master audio requirement missing: '+id);
 const item=certification.requirements.find(x=>x.id===id);
 if(source.status==='SATISFIED'&&source.completionReceipt?.state==='VALID'){assert.equal(item,undefined,'already certified must not duplicate');continue;}
 assert.ok(item,'master source QA not exercised: '+id);
 for(const p of proofs){assert.ok(item.proofPaths.includes(p),'canonical proof absent: '+id+':'+p);assert.ok(item.scopePaths.includes(p),'canonical regression scope absent: '+id+':'+p);}
 assert.equal(item.scopePaths.includes('src/**'),false,'unbounded regression for '+id);
 assert.equal(item.productionObservation,null,'internal contract is not public production return: '+id);
}
const ws0310Source=requirementById.get('WS-03-010');
assert.ok(ws0310Source,'WS-03-010 requirement must exist');
const ws0310=certification.requirements.find(r=>r.id==='WS-03-010');
if(ws0310Source.status==='SATISFIED'&&ws0310Source.completionReceipt?.state==='VALID'){assert.equal(ws0310,undefined);}else {
 assert.ok(ws0310,'WS-03-010 guard must be certified');
 assert.ok(ws0310.proofPaths.includes('scripts/qa-sfi-temporal-surfaces.ts'));
 assert.ok(ws0310.scopePaths.includes('src/components/sfi/ObservatoryConsole.tsx'));
 assert.equal(ws0310.productionObservation,null,'code guard is not production observation');
}
const discoveryReadSource=requirementById.get('WS-03-007');assert.ok(discoveryReadSource,'WS-03-007 required');
const discoveryReadReceipt=certification.requirements.find(x=>x.id==='WS-03-007');
if(discoveryReadSource.status==='SATISFIED'&&discoveryReadSource.completionReceipt?.state==='VALID'){assert.equal(discoveryReadReceipt,undefined);}else {
 assert.ok(discoveryReadReceipt,'read-plane evidence must be tested');
 for(const p of ['scripts/qa-sfi-discovery-integrity.ts','scripts/qa-sfi-readplane-efficiency.ts']){assert.ok(discoveryReadReceipt.proofPaths.includes(p),'read-plane proof absent:'+p);assert.ok(discoveryReadReceipt.scopePaths.includes(p),'read-plane scope absent:'+p);}
 assert.ok(discoveryReadReceipt.scopePaths.includes('src/lib/sfi/readPlaneCache.ts'));
 assert.equal(discoveryReadReceipt.productionObservation,null,'read coalescence source test is not itself external observation');
}
assert.ok(!certification.requirements.some((item) => item.canonicalStatus === 'SATISFIED'), 'already satisfied requirement must not be recertified');
const observedRequirementIds = new Set(['WS-03-008','WS-03-009','WS-03-011']);
for (const item of certification.requirements.filter(item => observedRequirementIds.has(item.id))) {
  const proof = item.productionObservation;
  assert.equal(proof?.state, 'VERIFIED', 'independent production observation required: '+item.id);
  assert.equal(proof?.source, 'INDEPENDENT_PRODUCTION_GITHUB_ACTIONS_ARTIFACT');
  assert.equal(proof?.exactHead, actualHead);
  assert.equal(proof?.productionReturn, 'PASS');
  assert.equal(proof?.canonicalTarget, 'https://www.systemfriction.org');
  assert.match(String(proof?.deployedSha || ''), /^[0-9a-f]{40}$/);
  for (const name of ['deploymentRunId','smokeRunId','smokeArtifactId']) {
    assert.match(String(proof?.[name] || ''), /^\d+$/, 'source identity required: '+item.id+':'+name);
  }
  const requiredGates = item.id === 'WS-03-008' ? ['falseZero','actualZero','ssr','browser']
    : item.id === 'WS-03-009' ? ['apis','browser'] : ['hypothesisAbsence','browser'];
  for (const gate of requiredGates) assert.equal(proof.gates?.[gate], 'PASS', item.id+':'+gate+' missing independent PASS');
  assert.ok(item.proofPaths.includes('scripts/qa-sfi-temporal-surfaces.ts'), 'exact-head functional QA required: '+item.id);
  assert.ok(item.scopePaths.includes('src/components/sfi/ObservatoryConsole.tsx'), 'observatory owner scope missing: '+item.id);
  assert.equal(item.scopePaths.includes('src/**'), false, 'observatory evidence must not include unrelated modules: '+item.id);
}
assert.ok(!certification.requirements.some(item => item.diagnosticState === 'PRODUCTION_RETURN_PENDING'
  && (!observedRequirementIds.has(item.id) || item.productionObservation?.state !== 'VERIFIED')),
  'repository QA without independently observed production RETURN cannot certify production requirements');
assert.ok(!certification.requirements.some((item) => item.diagnosticState === 'EXTERNAL_ACTION_PENDING'), 'external action cannot be certified from repository QA');

const exercisedTargetedProofs = certification.requirements.filter((item) => item.targetedProofBinding === true).map((item) => item.id);
console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-SFI08-COMPLETION-CERTIFICATION-BATCH-QA-1.3',
  head: actualHead,
  selectedCount: certification.selectedCount,
  selectedInvalidReceiptCount: certification.selectedInvalidReceiptCount,
  semanticRejectedCount: certification.semanticRejectedCount,
  targetedProofBindings: exercisedTargetedProofs,
  proofExecutionCount: certification.proofExecutions.length,
  canonicalStatusMutation: false,
  autoReceiptWrite: false,
  returnState: certification.returnState,
}));
