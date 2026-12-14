#!/usr/bin/env node
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const reportPath = 'artifacts/program-completion/completion.json';
if (!fs.existsSync(reportPath)) throw new Error('SFI_PROGRAM_COMPLETION_REPORT_REQUIRED');
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const repo = process.env.GITHUB_REPOSITORY || 'Aptymok/system-friction';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
if (!token) throw new Error('SFI_PROGRAM_DISPATCH_GITHUB_TOKEN_REQUIRED');

const MAX_ISSUE_BODY_BYTES = 50_000;
const MAX_ITEMS_PER_ISSUE = 30;

// Invalid historical or exact-head completion receipts are actionable defects,
// not a reason to strand the entire completion queue before owner dispatch.
const invalidReceiptIds = new Set((report.completionReceiptState?.invalidReceipts || []).map((r) => r.requirementId));
const dispatchable = (report.requirements || []).filter((r) =>
  (['MISSING', 'PARTIAL', 'IN_PROGRESS'].includes(r.status) || invalidReceiptIds.has(r.id))
  && r.owner
  && r.owner !== 'SFI-00'
  && (r.trajectoryRef === '#405' || r.trajectoryKind === 'CONTROL_ROOM_COMPLETION_QUEUE' || invalidReceiptIds.has(r.id))
);

const byOwner = new Map();
for (const item of dispatchable) {
  const current = byOwner.get(item.owner) || [];
  current.push(item);
  byOwner.set(item.owner, current);
}
const ownerEntries = [...byOwner.entries()].sort(([a], [b]) => a.localeCompare(b));

const TRANSIENT_GITHUB_ERROR = /(HTTP\\s+(?:502|503|504)|Bad Gateway|Service Unavailable|Gateway Timeout|temporar(?:y|ily) unavailable|connection reset|ECONNRESET|ETIMEDOUT)/i;

function sleep(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function errorText(error) {
  return [error?.message, error?.stdout, error?.stderr]
    .filter(Boolean)
    .map(String)
    .join('\\n');
}

function isTransientGithubError(error) {
  return TRANSIENT_GITHUB_ERROR.test(errorText(error));
}

function gh(args, { retries = 2, input } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return execFileSync('gh', args, {
        encoding: 'utf8',
        env: { ...process.env, GH_TOKEN: token },
        stdio: input === undefined ? ['ignore', 'pipe', 'pipe'] : ['pipe', 'pipe', 'pipe'],
        ...(input === undefined ? {} : { input }),
        timeout: 60_000,
        maxBuffer: 4 * 1024 * 1024,
      }).trim();
    } catch (error) {
      lastError = error;
      if (!isTransientGithubError(error) || attempt === retries) throw error;
      sleep(1_000 * (2 ** attempt));
    }
  }
  throw lastError;
}

function ghApi(method, endpoint, fields = [], options = {}) {
  const args = ['api', '--method', method, endpoint, '-H', 'Accept: application/vnd.github+json'];
  if (method === 'GET') {
    for (const [key, value] of fields) args.push('-f', `${key}=${value}`);
    return gh(args, options);
  }
  const payload = Object.fromEntries(fields);
  args.push('--input', '-');
  return gh(args, { ...options, input: JSON.stringify(payload) });
}

function findExistingIssue(marker) {
  const query = `repo:${repo} is:issue is:open "${marker}" in:body`;
  const raw = ghApi('GET', 'search/issues', [
    ['q', query],
    ['per_page', '20'],
  ], { retries: 3 });
  const payload = JSON.parse(raw || '{}');
  return Array.isArray(payload.items) ? (payload.items[0] || null) : null;
}

function updateIssue(number, title, body) {
  ghApi('PATCH', `repos/${repo}/issues/${number}`, [
    ['title', title],
    ['body', body],
  ], { retries: 3 });
}

function createIssueWithRecovery(title, body, marker) {
  const create = () => {
    const raw = ghApi('POST', `repos/${repo}/issues`, [
      ['title', title],
      ['body', body],
    ], { retries: 0 });
    const payload = JSON.parse(raw || '{}');
    if (!payload.number) throw new Error('SFI_PROGRAM_DISPATCH_CREATE_RECEIPT_MISSING');
    return { number: Number(payload.number), recovered: false };
  };

  try {
    return create();
  } catch (error) {
    if (!isTransientGithubError(error)) throw error;
    let lastError = error;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      sleep(1_000 * (2 ** attempt));
      const existing = findExistingIssue(marker);
      if (existing?.number) return { number: Number(existing.number), recovered: true };
      try {
        return create();
      } catch (retryError) {
        lastError = retryError;
        if (!isTransientGithubError(retryError)) throw retryError;
      }
    }
    const existing = findExistingIssue(marker);
    if (existing?.number) return { number: Number(existing.number), recovered: true };
    throw lastError;
  }
}

function boundedText(value, max = 240) {
  const text = String(value ?? '').replace(/\\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function compactEvidence(evidence) {
  const entries = Array.isArray(evidence) ? evidence : [];
  const shown = entries.slice(0, 5).map((entry) => boundedText(entry, 110));
  const omitted = entries.length - shown.length;
  return `${shown.join(', ') || 'none demonstrated'}${omitted > 0 ? ` (+${omitted} more in controller artifact)` : ''}`;
}

function receiptSummary(receipt) {
  const state = boundedText(receipt?.state || 'NOT_OBSERVED', 48);
  const error = String(receipt?.error || '').trim();
  if (!error) return state;
  const code = error.split(':', 1)[0];
  if (code === 'RECEIPT_SCOPE_INVALIDATED_BY_CHANGE') {
    const changedPathCount = error.slice(code.length + 1).split(',').filter(Boolean).length;
    return `${state} · ${code} (${changedPathCount} changed paths; full detail in controller artifact)`;
  }
  return `${state} · ${boundedText(error, 180)}`;
}

function buildOwnerBody(owner, items) {
  const included = items.slice(0, MAX_ITEMS_PER_ISSUE);
  const deferred = items.slice(included.length);
  const runId = process.env.GITHUB_RUN_ID || 'unknown';
  const runUrl = `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${repo}/actions/runs/${runId}`;
  const lines = [
    'Parent: #405 / #389',
    `Owner: ${owner}`,
    `Controller contract: ${report.contract}`,
    `Controller HEAD: ${report.head}`,
    `Total queued: ${items.length}; included in this bounded slice: ${included.length}; deferred: ${deferred.length}`,
    `Full untruncated queue and receipt evidence: ${runUrl} (controller artifact: sfi-program-completion-${runId})`,
    '',
    'This issue is a durable autonomous completion trajectory generated from canonical program reconstruction. It is not authority expansion and does not imply the listed requirements are unsatisfied solely because code is absent. Each item must be verified through the evidence progression before closure.',
    '',
    'Evidence progression:',
    '`DECLARED -> IMPLEMENTED -> WIRED -> EXECUTED -> PERSISTED -> RECONSTRUCTABLE -> RETURN_PASS`',
    '',
    '## Current bounded queue',
    ...included.map((item) => [
      `- [ ] **${boundedText(item.id, 80)} · ${boundedText(item.status, 40)}** — ${boundedText(item.requirement, 220)}`,
      `  - source: ${boundedText(item.source, 160)}`,
      `  - evidence: ${compactEvidence(item.evidence)}`,
      `  - completion receipt: ${receiptSummary(item.completionReceipt)}`,
      `  - next: ${boundedText(item.nextAction, 220)}`,
      `  - RETURN: ${boundedText(item.returnCondition, 220)}`,
    ].join('\\n')),
    '',
    `Deferred IDs (remain in canonical matrix for the next bounded slice): ${deferred.map((item) => item.id).join(', ') || 'none'}`,
    '',
    '## Closure rule',
    'Do not close from documentation, isolated tests, route existence, or CI green alone. Close only when every queued item is either independently SATISFIED, moved to a more specific active issue/PR, explicitly EXTERNAL_ACTION, or superseded by an authorized decision with lineage.',
    '',
    '<!-- ' + `SFI-PROGRAM-COMPLETION-OWNER:${owner}` + ' -->',
  ];
  const body = lines.join('\\n');
  const bodyBytes = Buffer.byteLength(body, 'utf8');
  if (bodyBytes > MAX_ISSUE_BODY_BYTES) {
    throw new Error(`SFI_PROGRAM_DISPATCH_BODY_LIMIT_EXCEEDED:${owner}:${bodyBytes}`);
  }
  return {
    body,
    bodyBytes,
    itemsTotal: items.length,
    itemsIncluded: included.length,
    itemsDeferred: deferred.length,
    deferredItemIds: deferred.map((item) => item.id),
  };
}

const results = [];
const dispatchPath = 'artifacts/program-completion/dispatch.json';
fs.mkdirSync('artifacts/program-completion', { recursive: true });

function dispatchSnapshot(status, error = null) {
  const completedOwners = new Set(results.map((result) => result.owner));
  return {
    contract: 'SFI-PROGRAM-COMPLETION-DISPATCH-1.2',
    generatedAt: new Date().toISOString(),
    sourceHead: report.head,
    parent: '#405',
    totalDispatchableItems: dispatchable.length,
    dispatchedOwners: results.length,
    dispatches: results,
    pendingOwners: ownerEntries
      .filter(([owner]) => !completedOwners.has(owner))
      .map(([owner, items]) => ({ owner, items: items.length, itemIds: items.map((item) => item.id) })),
    status,
    ...(error ? { error: boundedText(error, 1_000) } : {}),
    rootGateRequired: false,
    transport: 'GITHUB_REST_JSON_STDIN_BOUNDED_TRANSIENT_RETRY',
    duplicateCreationGuard: 'SEARCH_MARKER_AFTER_TRANSIENT_CREATE_BEFORE_RETRY',
    maxIssueBodyBytes: MAX_ISSUE_BODY_BYTES,
    maxItemsPerOwnerIssue: MAX_ITEMS_PER_ISSUE,
    reason: 'Routine program reconstruction and bounded owner routing do not mutate institutional canon or expand authority.',
  };
}

function persistDispatch(status, error = null) {
  fs.writeFileSync(dispatchPath, JSON.stringify(dispatchSnapshot(status, error), null, 2));
}

persistDispatch('IN_PROGRESS');
try {
  for (const [owner, items] of ownerEntries) {
    const marker = `SFI-PROGRAM-COMPLETION-OWNER:${owner}`;
    const built = buildOwnerBody(owner, items);
    const title = `FULL REMAKE · ${owner} · Autonomous Completion Trajectory`;
    const existing = findExistingIssue(marker);
    let number;
    let action;
    if (existing) {
      number = Number(existing.number);
      updateIssue(number, title, built.body);
      action = 'UPDATED';
    } else {
      const created = createIssueWithRecovery(title, built.body, marker);
      number = created.number;
      action = created.recovered ? 'RECOVERED_AFTER_TRANSIENT_CREATE' : 'CREATED';
    }
    results.push({
      owner,
      issue: number,
      action,
      itemsTotal: built.itemsTotal,
      itemsIncluded: built.itemsIncluded,
      itemsDeferred: built.itemsDeferred,
      deferredItemIds: built.deferredItemIds,
      bodyBytes: built.bodyBytes,
    });
    persistDispatch('IN_PROGRESS');
  }
  persistDispatch('COMPLETE');
} catch (error) {
  persistDispatch('PARTIAL_FAILURE', errorText(error));
  throw error;
}

console.log(JSON.stringify(dispatchSnapshot('COMPLETE'), null, 2));
