#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateCompletionReceipt, loadCompletionReceiptLedger, requirementHash } from './lib/programCompletionReceipts.mjs';
import { writeTransparency } from './lib/programRequirementTransparency.mjs';

const root = process.cwd();
const artifactPath = path.join(root, 'artifacts/program-completion/completion.json');
const markdownPath = path.join(root, 'artifacts/program-completion/completion.md');
const ledgerPath = path.join(root, 'docs/program/SFI-COMPLETION-RECEIPTS.json');
const LEDGER_REPOSITORY_PATH = 'docs/program/SFI-COMPLETION-RECEIPTS.json';

if (!fs.existsSync(artifactPath)) throw new Error('SFI_PROGRAM_COMPLETION_BASE_ARTIFACT_MISSING');
const report = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
const ledger = loadCompletionReceiptLedger(ledgerPath);
const canonicalStatuses = ['SATISFIED','IN_PROGRESS','PARTIAL','MISSING','EXTERNAL_ACTION','SUPERSEDED_BY_AUTHORIZED_DECISION'];
const invalidReceipts = [];
let promoted = 0;

const SFI08_CERTIFICATION_CONTRACT = 'SFI-SFI08-COMPLETION-CERTIFICATION-BATCH-1.3';
const SFI08_WORKFLOW_NAME = 'SFI-08 Completion Certification Batch';

function loadSfi08CertificationOverlay() {
  const artifactRef = String(process.env.SFI08_CERTIFICATION_RETURN_PATH || '').trim();
  const runId = String(process.env.SFI08_CERTIFICATION_RUN_ID || '').trim();
  if (!artifactRef && !runId) return { effectiveLedger: ledger, state: null };
  if (!artifactRef || !runId) throw new Error('SFI08_CERTIFICATION_HANDOFF_INCOMPLETE');
  if (!/^\d+$/.test(runId)) throw new Error('SFI08_CERTIFICATION_RUN_ID_INVALID');

  const artifactFile = path.resolve(artifactRef);
  if (!fs.existsSync(artifactFile) || !fs.statSync(artifactFile).isFile()) {
    throw new Error('SFI08_CERTIFICATION_RETURN_NOT_OBSERVED');
  }
  const certification = JSON.parse(fs.readFileSync(artifactFile, 'utf8'));
  if (certification.contract !== SFI08_CERTIFICATION_CONTRACT) throw new Error('SFI08_CERTIFICATION_CONTRACT_INVALID');
  if (certification.verifier !== 'SFI-08') throw new Error('SFI08_CERTIFICATION_VERIFIER_INVALID');
  if (certification.authority !== 'ASSURANCE_ONLY') throw new Error('SFI08_CERTIFICATION_AUTHORITY_EXPANDED');
  if (!['RETURN_PASS', 'RETURN_FAIL'].includes(certification.returnState)) {
    throw new Error('SFI08_CERTIFICATION_RETURN_STATE_INVALID');
  }
  if (!Number.isInteger(certification.failedProofCount) || certification.failedProofCount < 0) {
    throw new Error('SFI08_CERTIFICATION_FAILED_PROOF_COUNT_INVALID');
  }
  if (certification.canonicalStatusMutation !== false) throw new Error('SFI08_CERTIFICATION_CANONICAL_MUTATION_FORBIDDEN');
  if (certification.autoReceiptWrite !== false) throw new Error('SFI08_CERTIFICATION_AUTO_RECEIPT_WRITE_FORBIDDEN');
  if (certification.head !== report.head || certification.expectedHead !== report.head) {
    throw new Error('SFI08_CERTIFICATION_HEAD_MISMATCH');
  }
  if (!Array.isArray(certification.regressionScope) || certification.regressionScope.length === 0) {
    throw new Error('SFI08_CERTIFICATION_REGRESSION_SCOPE_REQUIRED');
  }
  if (!Array.isArray(certification.requirements)) throw new Error('SFI08_CERTIFICATION_REQUIREMENTS_REQUIRED');
  if (certification.selectedCount !== certification.requirements.length) {
    throw new Error('SFI08_CERTIFICATION_SELECTED_COUNT_MISMATCH');
  }

  // A failed SFI-08 return rejects its overlay, but must not suppress the
  // independent audit of the canonical receipt ledger below.
  if (certification.returnState !== 'RETURN_PASS' || certification.failedProofCount !== 0) {
    const rejectionReason = certification.returnState !== 'RETURN_PASS'
      ? 'SFI08_CERTIFICATION_RETURN_NOT_PASS'
      : 'SFI08_CERTIFICATION_FAILED_PROOFS_PRESENT';
    return {
      effectiveLedger: ledger,
      state: {
        source: 'IMMUTABLE_EXACT_HEAD_SFI08_ARTIFACT',
        workflow: SFI08_WORKFLOW_NAME,
        workflowRunId: runId,
        head: certification.head,
        returnState: certification.returnState,
        overlayReceiptCount: 0,
        canonicalLedgerMutation: false,
        verifierAuthority: certification.authority,
        accepted: false,
        rejectionReason,
        failedProofCount: certification.failedProofCount,
      },
    };
  }

  const reportRequirements = new Map((report.requirements ?? []).map((requirement) => [requirement.id, requirement]));
  const overlay = {};
  const ids = new Set();
  for (const certified of certification.requirements) {
    const id = String(certified?.id || '').trim();
    if (!id || ids.has(id)) throw new Error('SFI08_CERTIFICATION_REQUIREMENT_ID_INVALID');
    ids.add(id);
    const requirement = reportRequirements.get(id);
    if (!requirement) throw new Error(`SFI08_CERTIFICATION_UNKNOWN_REQUIREMENT:${id}`);
    const expectedHash = requirementHash(requirement);
    if (certified.requirementHash !== expectedHash) throw new Error(`SFI08_CERTIFICATION_REQUIREMENT_HASH_MISMATCH:${id}`);
    if (certified.proofPass !== true) throw new Error(`SFI08_CERTIFICATION_PROOF_NOT_PASS:${id}`);
    if (!Array.isArray(certified.scopePaths) || certified.scopePaths.length === 0
      || certified.scopePaths.some(value => typeof value !== 'string' || !value.trim())) {
      throw new Error(`SFI08_CERTIFICATION_SCOPE_REQUIRED:${id}`);
    }
    if (!Array.isArray(certified.proofPaths) || certified.proofPaths.length === 0) {
      throw new Error(`SFI08_CERTIFICATION_PROOF_PATH_REQUIRED:${id}`);
    }
    overlay[id] = {
      status: 'SATISFIED',
      requirementHash: expectedHash,
      head: certification.head,
      scopePaths: certified.scopePaths?.length ? [...certified.scopePaths] : [...certification.regressionScope],
      evidence: [
        { kind: 'WORKFLOW_RUN', ref: runId },
        { kind: 'GIT_COMMIT', ref: certification.head },
      ],
      verifiedBy: 'SFI-08',
      verificationWorkflow: SFI08_WORKFLOW_NAME,
      returnState: 'RETURN_PASS',
    };
  }

  return {
    effectiveLedger: {
      ...ledger,
      receipts: { ...(ledger.receipts ?? {}), ...overlay },
    },
    state: {
      source: 'IMMUTABLE_EXACT_HEAD_SFI08_ARTIFACT',
      workflow: SFI08_WORKFLOW_NAME,
      workflowRunId: runId,
      head: certification.head,
      returnState: certification.returnState,
      overlayReceiptCount: Object.keys(overlay).length,
      canonicalLedgerMutation: false,
      verifierAuthority: certification.authority,
      accepted: true,
    },
  };
}

function externalRequirement(requirement) {
  return /\b(external-only|external action|registry submission|directory submission|account ownership|platform acceptance|LinkedIn|Medium|YouTube|Bluesky|Mastodon|Hugging Face|(?<!\.)Zenodo|ORCID|ROR|ResearchGate|Postman|OSF)\b/i.test(`${requirement?.source ?? ''} ${requirement?.requirement ?? ''}`);
}
function sha256File(filePath) { return `sha256:${createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')}`; }
function safeRepositoryPath(value) {
  const candidate = path.resolve(root, String(value || ''));
  const relative = path.relative(root, candidate);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('EVIDENCE_PATH_OUTSIDE_REPOSITORY');
  return candidate;
}
function normalizeRepoPath(value) { return String(value || '').trim().replaceAll('\\', '/').replace(/^\.\//, ''); }
function pathWithinScope(file, scope) {
  const normalizedFile = normalizeRepoPath(file);
  const normalizedScope = normalizeRepoPath(scope).replace(/\/\*\*$/, '/').replace(/\/\*$/, '/');
  if (!normalizedFile || !normalizedScope) return false;
  if (normalizedScope.endsWith('/')) return normalizedFile.startsWith(normalizedScope);
  return normalizedFile === normalizedScope;
}

function verifyReceiptHead(verifiedHead, currentHead, receipt) {
  try {
    execFileSync('git', ['cat-file', '-e', `${verifiedHead}^{commit}`], { cwd: root, stdio: 'ignore' });
    execFileSync('git', ['merge-base', '--is-ancestor', verifiedHead, currentHead], { cwd: root, stdio: 'ignore' });
    // Disable rename collapsing so moving an in-scope file out of its scope is observed as
    // an in-scope deletion plus an out-of-scope addition rather than a single destination path.
    const changed = execFileSync('git', ['diff', '--no-renames', '--name-only', verifiedHead, currentHead], { cwd: root, encoding: 'utf8' })
      .split('\n').map((value) => value.trim()).filter(Boolean);
    const scopePaths = Array.isArray(receipt?.scopePaths) ? receipt.scopePaths.map(normalizeRepoPath).filter(Boolean) : [];
    if (!scopePaths.length) return { ok: false, error: 'RECEIPT_REGRESSION_SCOPE_REQUIRED' };
    const touchedScope = changed.filter((file) => file !== LEDGER_REPOSITORY_PATH && scopePaths.some((scope) => pathWithinScope(file, scope)));
    if (touchedScope.length) return { ok: false, error: `RECEIPT_SCOPE_INVALIDATED_BY_CHANGE:${touchedScope.join(',')}` };
    return { ok: true, verifiedHead, currentHead, changed, scopePaths, touchedScope: [] };
  } catch { return { ok: false, error: 'RECEIPT_VERIFIED_HEAD_NOT_ANCESTOR' }; }
}

function verifyObservedEvidence(evidence, context) {
  const kind = String(evidence?.kind || '');
  const ref = String(evidence?.ref || '').trim();
  if (!ref) return { ok: false, error: 'EVIDENCE_REF_REQUIRED' };
  if (kind === 'GIT_COMMIT') {
    try { execFileSync('git', ['cat-file', '-e', `${ref}^{commit}`], { cwd: root, stdio: 'ignore' }); return { ok: true, observed: `git:${ref}` }; }
    catch { return { ok: false, error: 'GIT_COMMIT_NOT_OBSERVED' }; }
  }
  if (kind === 'WORKFLOW_RUN') {
    if (!/^\d+$/.test(ref)) return { ok: false, error: 'WORKFLOW_RUN_ID_REQUIRED' };
    try {
      const repository = process.env.GITHUB_REPOSITORY || report.repository || 'Aptymok/system-friction';
      const raw = execFileSync('gh', ['api', `repos/${repository}/actions/runs/${ref}`], {
        cwd: root, encoding: 'utf8', env: { ...process.env, GH_TOKEN: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '' },
        stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000,
      });
      const run = JSON.parse(raw);
      if (run.conclusion !== 'success') return { ok: false, error: 'WORKFLOW_RUN_NOT_SUCCESS' };
      if (run.head_sha !== context.receipt.head) return { ok: false, error: 'WORKFLOW_RUN_VERIFIED_HEAD_MISMATCH' };
      if (context.receipt?.verificationWorkflow && run.name !== context.receipt.verificationWorkflow) {
        return { ok: false, error: 'WORKFLOW_RUN_VERIFIER_MISMATCH' };
      }
      return { ok: true, observed: `workflow:${ref}@${run.head_sha}` };
    } catch { return { ok: false, error: 'WORKFLOW_RUN_NOT_OBSERVED' }; }
  }
  if (['RETURN_RECEIPT','PRODUCTION_OBSERVATION','EXTERNAL_RECEIPT'].includes(kind)) {
    try {
      const filePath = safeRepositoryPath(ref);
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return { ok: false, error: 'EVIDENCE_FILE_NOT_OBSERVED' };
      if (typeof evidence.sha256 !== 'string' || !evidence.sha256.startsWith('sha256:')) return { ok: false, error: 'EVIDENCE_FILE_DIGEST_REQUIRED' };
      const observedHash = sha256File(filePath);
      if (observedHash !== evidence.sha256) return { ok: false, error: 'EVIDENCE_FILE_DIGEST_MISMATCH' };
      return { ok: true, observed: `${kind}:${ref}:${observedHash}` };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  }
  return { ok: false, error: `UNSUPPORTED_EVIDENCE_KIND:${kind}` };
}

const { effectiveLedger, state: certificationOverlay } = loadSfi08CertificationOverlay();

for (const requirement of report.requirements ?? []) {
  const external = externalRequirement(requirement);
  const assessment = evaluateCompletionReceipt(requirement, effectiveLedger, {
    external, currentHead: report.head, verifyReceiptHead, verifyEvidence: verifyObservedEvidence,
  });
  requirement.completionReceipt = { state: assessment.state, error: assessment.error ?? null, requirementHash: assessment.expectedHash ?? null, externalRequirement: external };
  if (assessment.state === 'INVALID') { invalidReceipts.push({ requirementId: requirement.id, error: assessment.error, expectedHash: assessment.expectedHash }); continue; }
  if (!assessment.satisfied) continue;
  requirement.status = 'SATISFIED';
  requirement.evidence = [...new Set([...(requirement.evidence ?? []), ...(assessment.evidence ?? []).map((value) => `${value.kind}:${value.ref}`)])];
  requirement.trajectoryRef = `completion-receipt:${requirement.id}`;
  requirement.trajectoryKind = 'VERIFIED_COMPLETION_RECEIPT';
  requirement.nextAction = 'Preserve evidence and observe scoped regression/RETURN conditions; reopen only on falsifying evidence.';
  requirement.returnCondition = 'Already met by the bound RETURN_PASS receipt; changes inside its declared regression scope invalidate it.';
  requirement.completionReceipt.receipt = assessment.receipt;
  requirement.completionReceipt.evidenceResults = assessment.evidenceResults;
  promoted += 1;
}

report.counts = Object.fromEntries(canonicalStatuses.map((status) => [status, (report.requirements ?? []).filter((r) => r.status === status).length]));
report.counts.UNCLASSIFIED = (report.requirements ?? []).filter((r) => !canonicalStatuses.includes(r.status)).length;
report.contract = 'SFI-PROGRAM-COMPLETION-CONTROLLER-1.4';
report.completionReceiptContract = ledger.contract;
report.completionReceiptState = {
  ledgerPath: LEDGER_REPOSITORY_PATH,
  receiptCount: Object.keys(effectiveLedger.receipts ?? {}).length,
  canonicalReceiptCount: Object.keys(ledger.receipts ?? {}).length,
  promotedSatisfiedCount: promoted,
  invalidReceiptCount: invalidReceipts.length,
  invalidReceipts,
  currentHead: report.head,
  independentVerifier: 'SFI-08',
  certificationOverlay,
  evidenceResolution: 'OBSERVED_REFERENCE_REQUIRED',
  verifiedHeadRule: 'EXACT_OR_ANCESTOR_WITH_UNTOUCHED_DECLARED_REGRESSION_SCOPE',
};
report.qa = { ...(report.qa ?? {}), satisfiedReachableThroughBoundReceipt: true, completionReceiptsFailClosed: invalidReceipts.length === 0,
  externalClassificationIndependentOfMutableStatus: true, selfAssertedEvidenceRejected: true, unrelatedCodeDoesNotInvalidateScopedReceipt: true,
  scopedRegressionInvalidatesReceipt: true, scopeRenameCannotBypassInvalidation: true };
for (const invalid of invalidReceipts) {
  report.hardDefects ??= [];
  report.hardDefects.push({ id: `${invalid.requirementId}:invalid-completion-receipt`, rule: 'INVALID_COMPLETION_RECEIPT', requirementId: invalid.requirementId, receiptError: invalid.error, trajectoryRef: '#405' });
}
const incomplete = (report.requirements ?? []).some((r) => !['SATISFIED','EXTERNAL_ACTION','SUPERSEDED_BY_AUTHORIZED_DECISION'].includes(r.status));
report.nextProgramAction = invalidReceipts.length ? 'REPAIR_INVALID_COMPLETION_RECEIPTS' : certificationOverlay?.accepted === false ? 'REPAIR_SFI08_CERTIFICATION_RETURN' : incomplete ? 'EXECUTE_COMPLETION_TRAJECTORIES' : 'RUN_FINAL_ASSURANCE_AND_RETURN_GATE';
fs.writeFileSync(artifactPath, `${JSON.stringify(report, null, 2)}\n`);
// Read-only transparency report; invalid receipts remain invalid and fail the canonical controller.
const transparencyResult = writeTransparency(report);
console.log(JSON.stringify({ transparency: transparencyResult, mappingAuthority: 'CANDIDATE_NOT_VERIFIED' }));
const md = [
  '# SFI · Autonomous Program Completion Controller','',`**Contract:** ${report.contract}  `,`**HEAD:** ${report.head}  `,`**Generated:** ${report.generatedAt}  `,`**Receipt contract:** ${ledger.contract}  `,'',
  '## Classification',...Object.entries(report.counts).map(([key,value]) => `- ${key}: ${value}`),'','## Completion receipt assurance',
  `- receipts: ${report.completionReceiptState.receiptCount}`,`- promoted SATISFIED: ${promoted}`,`- invalid receipts: ${invalidReceipts.length}`,
  `- current HEAD: ${report.head}`,`- SFI-08 overlay: ${certificationOverlay ? (certificationOverlay.accepted ? 'ACCEPTED' : `REJECTED (${certificationOverlay.rejectionReason})`) : 'NOT_PROVIDED'}`,'- verifier: SFI-08 only','- verified head: exact current HEAD or an ancestor whose declared regression scope has not changed',
  '- rule: a changed path inside receipt.scopePaths invalidates that receipt; unrelated changes do not','- rule: code/file presence and green CI alone never promote SATISFIED',
  '- rule: every evidence reference must resolve to observed immutable state',
  '- rule: exact-head SFI-08 certification may be consumed ephemerally; it never rewrites the canonical receipt ledger',
  '- external-only requirements require externalObserved=true','',
  '## Hard defects',...((report.hardDefects ?? []).length ? report.hardDefects.map((d) => `- ${d.rule}: ${d.requirementId}`) : ['- none']),'',
  '## Active completion trajectories',...(report.requirements ?? []).filter((r) => !['SATISFIED','SUPERSEDED_BY_AUTHORIZED_DECISION'].includes(r.status)).map((r) => `- **${r.id} · ${r.status} · ${r.owner} · ${r.trajectoryRef}** — ${r.requirement} — NEXT: ${r.nextAction}`),'',
  '## Authority',report.rootGateRule,
].join('\n');
fs.writeFileSync(markdownPath, `${md}\n`);
console.log(JSON.stringify({ ok: invalidReceipts.length === 0, contract: report.contract, receiptCount: report.completionReceiptState.receiptCount,
  promotedSatisfiedCount: promoted, invalidReceiptCount: invalidReceipts.length, counts: report.counts, nextProgramAction: report.nextProgramAction }));
if (invalidReceipts.length || certificationOverlay?.accepted === false) process.exitCode = 2;
