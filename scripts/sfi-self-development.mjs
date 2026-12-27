#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { observePublicFieldTransport } from './field-transport-assurance.mjs';

const root = process.cwd();
const outDir = path.join(root, 'artifacts', 'self-development');
fs.mkdirSync(outDir, { recursive: true });

const exists = (p) => fs.existsSync(path.join(root, p));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const findings = [];
const add = (id, severity, kind, evidence, requiredAction, addMutation = false) => findings.push({ id, severity, kind, evidence, requiredAction, addMutation });

// Constitutional / program completeness checks.
for (const p of [
  'docs/program/SFI-MASTER-PROGRAM.md',
  'docs/program/SFI-CONTRACT-LOCK.md',
  'docs/program/DEPENDENCY-GRAPH.md',
  'src/root/selfObservability.ts',
  'src/root/selfReconstruction.ts',
  'src/app/api/cases/route.ts',
  'src/app/api/observatory/world/route.ts',
  'src/agents/runtime/registry.ts',
  'src/agents/runtime/convergedRegistry.ts',
  'src/agents/runtime/agentExecutionMap.ts',
  'src/agents/runtime/agentPassports.ts',
]) if (!exists(p)) add(`missing:${p}`, 'critical', 'KNOWN_INCOMPLETE', `Missing required artifact ${p}`, `Restore or implement ${p}`, true);

// FIELD is an intentional legacy alias to the canonical observatory.
// A literal in YAML neither proves reachability nor gives a model authority
// to edit workflow configuration. Observe public transport independently;
// leave authenticated production assurance as a separate, unresolved gate.
if (!exists('src/app/[scene]/page.tsx')) add('field:route-missing', 'critical', 'BROKEN', 'Dynamic scene route is missing', 'Restore a reachable /field route', true);
if (!exists('src/app/observatory/page.tsx')) add('field:canonical-route-missing', 'critical', 'BROKEN', 'Canonical observatory page is missing from the repository', 'Restore the canonical owner of the field projection', true);
const fieldTransport = await observePublicFieldTransport();
const assuranceGaps = [];
if (fieldTransport.transportVerdict !== 'PASS') assuranceGaps.push({
  id: 'field:public-transport', severity: 'high',
  verdict: fieldTransport.transportVerdict,
  evidence: fieldTransport.reason,
  requiredAction: 'Corroborate public transport and the served release; do not mutate code on the basis of an unavailable or stale deployment alone',
});
if (fieldTransport.fullFieldAssurance !== 'PASS') assuranceGaps.push({
  id: 'field:not-assured', severity: 'high', verdict: 'ABSTAIN',
  evidence: 'Authenticated rendered field, domain observations and deployed source identity are not established by public HTTP transport',
  requiredAction: 'Obtain authorized release-specific browser and data assurance before claiming field production readiness',
});

// Human ingress is a reachable interaction + authoritative writer contract.
// Copy, labels or route presence alone are insufficient.
const humanCaseComponentPath = ['src/app/_ui/sfi/NewCaseIngress.tsx', 'src/app/_ui/sfi/HumanCaseIngress.tsx'].find(exists) ?? null;
const humanCaseComponent = humanCaseComponentPath ? read(humanCaseComponentPath) : '';
const humanCaseApi = exists('src/app/api/cases/route.ts') ? read('src/app/api/cases/route.ts') : '';
const humanCaseWired = exists('src/app/cases/new/page.tsx')
  && /fetch\(\s*['"]\/api\/cases['"]/.test(humanCaseComponent)
  && /resource\s*:\s*['"]CASE['"]/.test(humanCaseComponent)
  && humanCaseApi.includes('requireAuthenticatedUser')
  && humanCaseApi.includes('createOperationalCase');
if (!humanCaseWired) add(
  'human-ingress:new-case',
  'high',
  'KNOWN_INCOMPLETE',
  'No reachable human NEW CASE route wired to the canonical authenticated /api/cases writer was detected',
  'Expose human case creation through the canonical case contract and reenter the persisted CASE id',
  true,
);

const humanSignalRoutePaths = ['src/app/signals/new/page.tsx', 'src/app/signal/new/page.tsx'];
const humanSignalRoutePresent = humanSignalRoutePaths.some(exists);
const humanSignalComponent = exists('src/app/_ui/sfi/HumanSignalIngress.tsx') ? read('src/app/_ui/sfi/HumanSignalIngress.tsx') : '';
const humanSignalApi = exists('src/app/api/signal/route.ts') ? read('src/app/api/signal/route.ts') : '';
const humanSignalAdapter = exists('src/core/cycle/humanUniversalSignal.ts') ? read('src/core/cycle/humanUniversalSignal.ts') : '';
const humanSignalWired = humanSignalRoutePresent
  && /fetch\(\s*['"]\/api\/signal['"]/.test(humanSignalComponent)
  && humanSignalComponent.includes("operation:'intake'")
  && humanSignalComponent.includes("operation:'evidence'")
  && humanSignalComponent.includes("operation:'run'")
  && humanSignalComponent.includes("operation:'return'")
  && humanSignalApi.includes('requireAuthenticatedUser')
  && humanSignalApi.includes('readOwnedHumanUniversalCycle')
  && humanSignalAdapter.includes('persistUniversalSignal')
  && humanSignalAdapter.includes('runUniversalCognitiveCycle')
  && humanSignalAdapter.includes('recordUniversalReturn')
  && humanSignalAdapter.includes("eventName: 'SFI_UNIVERSAL_CYCLE_EVIDENCE_LINKED'");
if (!humanSignalWired) add(
  'human-ingress:new-signal',
  'high',
  'KNOWN_INCOMPLETE',
  'No reachable authenticated human NEW SIGNAL route was proven to reuse the canonical Universal Signal persistence/run/RETURN owners',
  'Expose bounded human signal intake over the canonical Universal Signal cycle without creating a second signal engine',
  true,
);

// Runtime agent truth belongs to the canonical registry/passport/execution owners.
// .github/agents/*.agent.md are repository operator/development declarations and do
// not become Cognitive Runtime agents merely because a prompt file exists.
const agentsDir = path.join(root, '.github', 'agents');
const declarationFiles = fs.existsSync(agentsDir)
  ? fs.readdirSync(agentsDir).filter(f => f.endsWith('.agent.md')).sort()
  : [];
const declarationIds = declarationFiles.map(f => f.replace(/\.agent\.md$/, ''));
const baseRegistryText = exists('src/agents/runtime/registry.ts')
  ? read('src/agents/runtime/registry.ts')
  : '';
const convergedRegistryText = exists('src/agents/runtime/convergedRegistry.ts')
  ? read('src/agents/runtime/convergedRegistry.ts')
  : '';
function boundedSection(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start < 0) return '';
  const end = source.indexOf(endMarker, start + startMarker.length);
  return end < 0 ? source.slice(start) : source.slice(start, end);
}
const runtimeAgentRegistrationText = [
  boundedSection(baseRegistryText, 'export const SFI_COGNITIVE_AGENT_REGISTRY', 'export const SFI_COGNITIVE_RUNTIME_MODES'),
  boundedSection(convergedRegistryText, 'const supplementalAgents', 'function canonicalTableName'),
].join('\n');
const executionText = exists('src/agents/runtime/agentExecutionMap.ts')
  ? read('src/agents/runtime/agentExecutionMap.ts')
  : '';
const runtimeRegisteredIds = [...new Set([...runtimeAgentRegistrationText.matchAll(/\bid\s*:\s*['"]([a-z0-9_:-]+)['"]/g)].map(match => match[1]))].sort();
const runtimeExecutableIds = [...new Set([...executionText.matchAll(/^\s*([a-z0-9_]+)\s*:\s*[A-Z][A-Za-z0-9_]*Agent\s*,?\s*$/gm)].map(match => match[1]))].sort();
const runtimeExecutableSet = new Set(runtimeExecutableIds);
const runtimeMissingExecutor = runtimeRegisteredIds.filter(id => !runtimeExecutableSet.has(id));
for (const id of runtimeMissingExecutor) {
  add(
    `agent-runtime:${id}:executor-missing`,
    'high',
    'IMPLEMENTED_NOT_WIRED',
    `${id} is present in the canonical Cognitive Runtime agent registry but has no executor in SFI_AGENT_EXECUTION_MAP`,
    'Wire the registered runtime capability to the canonical execution map or explicitly remove/supersede the runtime registration with lineage',
    false,
  );
}
const normalizedRuntimeIds = new Set(runtimeRegisteredIds.map(id => id.replace(/_/g, '-')));
const declarationOnlyIds = declarationIds.filter(id => !normalizedRuntimeIds.has(id));
const agentAudit = {
  contract: 'SFI-AGENT-RUNTIME-AUDIT-1.0',
  declarationPlane: '.github/agents/*.agent.md',
  runtimeRegistryOwner: 'SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY',
  runtimeExecutionOwner: 'SFI_AGENT_EXECUTION_MAP',
  runtimePassportOwner: 'agentPassports.ts',
  runtimeModePlaneExcludedFromAgentCount: true,
  declarationCount: declarationIds.length,
  runtimeRegisteredIds,
  runtimeExecutableIds,
  runtimeMissingExecutor,
  declarationOnlyIds,
  declarationFilesDoNotImplyRuntimeRegistration: true,
};

// Self-reconstruction may observe, test and repair without ROOT, but ADD/PROMOTE remains sovereign.
if (exists('src/root/selfReconstruction.ts')) {
  const r = read('src/root/selfReconstruction.ts');
  const obsoleteUniversalGate = r.includes('requires_human_approval: true') || r.includes('self_reconstruction_requires_human_control');
  const explicitBoundary = [
    "SFI-SELF-RECONSTRUCTION-AUTHORITY-1.0",
    'boundedRepairWithoutRoot: true',
    'verifyWithoutRoot: true',
    'addPromoteRequiresRoot: true',
    'canonicalPromotionAllowedDuringRepair: false',
    'root_add_required: true',
    'canonical_promotion_allowed: false',
  ].every((marker) => r.includes(marker));
  if (obsoleteUniversalGate || !explicitBoundary) {
    add(
      'governance:universal-self-repair-gate',
      'critical',
      'AUTHORITY_FRICTION',
      obsoleteUniversalGate
        ? 'Self reconstruction currently requires human control before bounded repair'
        : 'Self reconstruction does not expose the complete bounded-repair vs ROOT ADD/PROMOTE authority contract',
      'Allow observe/analyze/test/repair without ROOT while preserving explicit ROOT-only ADD/promotion and no canonical promotion during repair',
      true,
    );
  }
}

// Run cheap deterministic repository verification and preserve output as evidence.
const commands = [
  ['npm', ['run', 'typecheck']],
  ['node', ['--test', 'scripts/verification/self-development-field-assurance.test.mjs']],
];
const commandResults = [];
for (const [cmd, args] of commands) {
  try {
    const stdout = execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 8 * 60_000 });
    commandResults.push({ command: `${cmd} ${args.join(' ')}`, ok: true, output: stdout.slice(-12000) });
  } catch (error) {
    const output = `${error.stdout || ''}\n${error.stderr || ''}`.slice(-12000);
    commandResults.push({ command: `${cmd} ${args.join(' ')}`, ok: false, output });
    add(`verification:${cmd}-${args.join('-')}`, 'critical', 'BROKEN', output || 'Verification failed', 'Repair until verification passes', false);
  }
}

// Institutional self-observation must reconcile repository health with the
// canonical completion matrix. A green typecheck alone cannot mean SFI is done.
// This is read-only projection of the SAME sweep, not another database query.
const completionArtifact = path.join(root, 'artifacts/program-completion/completion.json');
const completionReport = fs.existsSync(completionArtifact)
  ? JSON.parse(fs.readFileSync(completionArtifact, 'utf8'))
  : null;
const programRequirements = Array.isArray(completionReport?.requirements) ? completionReport.requirements : [];
const unresolvedRequirements = programRequirements.filter(item =>
  !['SATISFIED', 'EXTERNAL_ACTION', 'SUPERSEDED_BY_AUTHORIZED_DECISION'].includes(item?.status)
);
// The self-development sweep runs BEFORE the independent SFI-08 receipt handoff.
// A raw 205-item classifier is not proof that 205 requirements remain unfinished.
// Claim an authoritative unresolved count only from a receipt-reconciled report.
const completionReconciled = completionReport?.completionReceiptState
  && typeof completionReport.completionReceiptState.promotedSatisfiedCount === 'number'
  && typeof completionReport.completionReceiptState.invalidReceiptCount === 'number';
const institutionalProgram = {
  observed: Boolean(completionReport && programRequirements.length),
  contract: completionReport?.contract ?? null,
  sourceHead: completionReport?.head ?? null,
  requirementCount: programRequirements.length,
  reconciliationState: completionReconciled ? 'RECEIPT_RECONCILED' : 'PRE_RECEIPT_CLASSIFICATION',
  unresolvedCount: completionReconciled ? unresolvedRequirements.length : null,
  preliminaryUnreconciledCount: completionReconciled ? null : unresolvedRequirements.length,
  certifiedCount: completionReconciled ? completionReport.completionReceiptState.promotedSatisfiedCount : null,
  invalidReceiptCount: completionReconciled ? completionReport.completionReceiptState.invalidReceiptCount : null,
  hardDefectCount: Array.isArray(completionReport?.hardDefects) ? completionReport.hardDefects.length : null,
  nextProgramAction: completionReport?.nextProgramAction ?? null,
  boundary: 'PRE_RECEIPT_CLASSIFICATION_IS_NOT_CERTIFIED_COMPLETION_STATE',
};
// Completion debt is not an observed runtime failure. A 205-row program includes
// historical fragments and external obligations; it must never make an otherwise
// healthy self-observation report DEGRADED merely because receipts are still open.
// Missing authoritative reconciliation is UNKNOWN, not a failed operational test.
const programIntegrityDefect = Boolean(institutionalProgram.observed
  && ((institutionalProgram.hardDefectCount ?? 0) > 0
    || (institutionalProgram.invalidReceiptCount ?? 0) > 0));
const programBacklogOpen = institutionalProgram.unresolvedCount !== null
  ? institutionalProgram.unresolvedCount > 0
  : null;
// An unobserved authoritative completion reconciliation is an assurance gap,
// never a PASS; an observed-but-open backlog alone is not a runtime failure.
const programIntegrityUnobserved = institutionalProgram.unresolvedCount === null;
const operationalAssuranceBoundary =
  'REPOSITORY_SELF_OBSERVATION_ONLY: PASS does not certify 205 requirements, production readiness, scientific validation or external outcomes.';
const now = new Date().toISOString();
const mutationCandidates = findings.filter(f => f.addMutation);
const report = {
  contract: 'SFI-SELF-DEVELOPMENT-1.0',
  generatedAt: now,
  epistemicState: 'OBSERVED_REPOSITORY_STATE',
  rootGateRule: 'ROOT approval is required only to ADD/PROMOTE a verified institutional mutation; observation, reconstruction, analysis, bounded repair, verification, RETURN and learning-candidate generation do not require ROOT.',
  health: findings.some(f => f.severity === 'critical') ? 'CRITICAL' : findings.length || assuranceGaps.length || programIntegrityDefect || programIntegrityUnobserved ? 'DEGRADED' : 'PASS',
  programIntegrityUnobserved,
  programBacklogOpen,
  programIntegrityDefect,
  operationalAssuranceBoundary,
  findings,
  assuranceGaps,
  fieldTransport,
  fieldAssuranceAction: assuranceGaps.length ? 'VERIFY_FIELD_PRODUCTION_ASSURANCE' : null,
  verification: commandResults,
  agentAudit,
  institutionalProgram,
  mutationCandidates,
  nextAction: findings.length ? 'AUTONOMOUS_REPAIR_TRAJECTORY_REQUIRED'
    : programIntegrityDefect ? 'REPAIR_CANONICAL_PROGRAM_INTEGRITY'
    : programIntegrityUnobserved ? 'RECONCILE_COMPLETION_RECEIPTS_BEFORE_HEALTH_PASS'
    : programBacklogOpen !== false ? 'CONTINUE_CANONICAL_COMPLETION_OWNER_DISPATCH'
    : assuranceGaps.length ? 'VERIFY_FIELD_PRODUCTION_ASSURANCE'
    : 'CONTINUE_OBSERVATION',
};
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

const md = `# SFI · Institutional Self-Development Report\n\n**Contract:** SFI-SELF-DEVELOPMENT-1.0  \n**Generated:** ${now}  \n**State:** ${report.health}  \n**Epistemic class:** OBSERVED_REPOSITORY_STATE\n\n## OBSERVATION\n${findings.length ? findings.map(f => `- **${f.severity.toUpperCase()} · ${f.kind} · ${f.id}** — ${f.evidence}\n  - Required action: ${f.requiredAction}`).join('\n') : '- No deterministic defect was observed by this run.'}\n\n## FIELD ASSURANCE (READ-ONLY)\n- Public HTTP transport: ${fieldTransport.transportVerdict} (${fieldTransport.reason})\n- Alias status: ${fieldTransport.aliasStatus ?? 'NOT_OBSERVED'}; canonical status: ${fieldTransport.canonicalStatus ?? 'NOT_OBSERVED'}\n- Canonical response SHA-256: ${fieldTransport.canonicalBodySha256 ?? 'NOT_OBSERVED'}\n- Observed at: ${fieldTransport.observedAt}\n- Authenticated rendering and deployed source identity: NOT_OBSERVED\n${assuranceGaps.map(g=>`- **${g.id} · ${g.verdict}** — ${g.evidence}\n  - Required action: ${g.requiredAction}`).join('\n')}\n- These are open assurance gaps, not scoped model repair candidates.\n\n## PROGRAM COMPLETION (READ-ONLY)
- Canonical matrix observed: ${institutionalProgram.observed}
- Program requirements: ${institutionalProgram.requirementCount}
- Reconciliation: ${institutionalProgram.reconciliationState}
- Certified requirements: ${institutionalProgram.certifiedCount ?? 'NOT_OBSERVED'}
- Unresolved requirements (receipt reconciled): ${institutionalProgram.unresolvedCount ?? 'NOT_OBSERVED'}
- Preliminary/unreconciled classified entries: ${institutionalProgram.preliminaryUnreconciledCount ?? 'NOT_APPLICABLE'}
- Hard defects: ${institutionalProgram.hardDefectCount ?? 'NOT_OBSERVED'}
- Next action: ${institutionalProgram.nextProgramAction ?? 'NOT_OBSERVED'}
- Boundary: repository PASS never certifies program or empirical completion
- Program backlog open (only after reconciliation): ${report.programBacklogOpen ?? 'NOT_OBSERVED'}
- Program integrity defect: ${report.programIntegrityDefect}
- Program reconciliation evidence missing: ${report.programIntegrityUnobserved}
- Repository assurance boundary: ${report.operationalAssuranceBoundary}

## AGENT RUNTIME AUDIT\n- Runtime registry owner: ${agentAudit.runtimeRegistryOwner}\n- Runtime execution owner: ${agentAudit.runtimeExecutionOwner}\n- Runtime passport owner: ${agentAudit.runtimePassportOwner}\n- Runtime registered: ${agentAudit.runtimeRegisteredIds.length}\n- Runtime executable: ${agentAudit.runtimeExecutableIds.length}\n- Runtime missing executor: ${agentAudit.runtimeMissingExecutor.length}\n- Runtime modes excluded from agent count: ${agentAudit.runtimeModePlaneExcludedFromAgentCount}\n- Repository operator/development declarations: ${agentAudit.declarationCount}\n- Declaration-only IDs: ${agentAudit.declarationOnlyIds.length}\n\n## EVIDENCE\n${commandResults.map(r => `- ${r.command}: ${r.ok ? 'PASS' : 'FAIL'}`).join('\n')}\n\n## HYPOTHESES / RIVAL / COUNTERFACTUAL\n- HYPOTHESIS: each finding represents a real implementation, wiring, operability, authority or assurance gap.\n- RIVAL: a finding may be a detector limitation; repair must prove the condition against executable state before mutation.\n- COUNTERFACTUAL: if the capability were fully operational, the corresponding deterministic detector and end-to-end assurance should pass without founder intervention.\n\n## ANALYSIS → RETURN → LEARN\n- Findings are candidates, never canon by inference.\n- A repair must be bounded, tested and independently observable.\n- Failed repair attempts remain evidence and must not be silently discarded.\n- Repository operator/development prompt files do not count as runtime implementation evidence.\n- Runtime modes do not count as runtime agents.\n\n## ADD\n${mutationCandidates.length ? mutationCandidates.map(f => `- ROOT REVIEW REQUIRED AFTER VERIFIED REPAIR: ${f.id} — ${f.requiredAction}`).join('\n') : '- No institutional mutation is ready for ROOT.'}\n\n## AUTHORITY\nObservation, reconstruction, analysis, repair attempts, verification and report generation require **no ROOT gate**. Only verified **ADD/PROMOTE** mutations are presented to ROOT for ACCEPT / DENY / REQUIRE MORE EVIDENCE.\n`;
fs.writeFileSync(path.join(outDir, 'report.md'), md);
console.log(JSON.stringify({ ok: true, health: report.health, findings: findings.length, assuranceGaps: assuranceGaps.length, fieldTransport: fieldTransport.transportVerdict, mutationCandidates: mutationCandidates.length, runtimeRegistered: agentAudit.runtimeRegisteredIds.length, runtimeMissingExecutor: agentAudit.runtimeMissingExecutor.length, report: 'artifacts/self-development/report.json' }));
process.exitCode = commandResults.some(r => !r.ok) ? 2 : 0;
