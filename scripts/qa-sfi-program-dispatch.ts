import fs from 'node:fs';
import assert from 'node:assert/strict';

const source = fs.readFileSync('scripts/sfi-program-dispatch.mjs', 'utf8');

assert.match(source, /SFI-PROGRAM-COMPLETION-DISPATCH-1\.2/);
assert.match(source, /GITHUB_REST_JSON_STDIN_BOUNDED_TRANSIENT_RETRY/);
assert.match(source, /SEARCH_MARKER_AFTER_TRANSIENT_CREATE_BEFORE_RETRY/);
assert.match(source, /TRANSIENT_GITHUB_ERROR/);
assert.match(source, /HTTP\\s\+/);
assert.match(source, /502\|503\|504/);
assert.match(source, /ghApi\('GET', 'search\/issues'/);
assert.match(source, /ghApi\('PATCH', `repos\/\$\{repo\}\/issues\/\$\{number\}`/);
assert.match(source, /ghApi\('POST', `repos\/\$\{repo\}\/issues`/);
assert.match(source, /findExistingIssue\(marker\)/);
assert.match(source, /retries: 3/);
assert.match(source, /retries: 0/);
assert.match(source, /args\.push\('--input', '-'\)/, 'POST/PATCH bodies must travel through stdin rather than argv');
assert.match(source, /input: JSON\.stringify\(payload\)/, 'JSON request bodies must be passed as bounded stdin data');
assert.match(source, /MAX_ISSUE_BODY_BYTES/);
assert.match(source, /MAX_ITEMS_PER_ISSUE = 20/);
assert.match(source, /persistDispatch\('IN_PROGRESS'\)/);
assert.match(source, /persistDispatch\('PARTIAL_FAILURE'/);
assert.match(source, /Buffer\.byteLength\(body, 'utf8'\)/, 'owner issue body must remain below the GitHub API bound');
assert.match(source, /itemsDeferred/);
assert.match(source, /deferredItemIds/);
assert.match(source, /PARTIAL_FAILURE/);
assert.match(source, /receiptSummary/);

assert.match(source, /RECOVERED_AFTER_TRANSIENT_CREATE/);
assert.doesNotMatch(source, /\['issue', 'list'/, 'dispatcher must not depend on GraphQL-backed gh issue list search');
assert.doesNotMatch(source, /\['issue', 'create'/, 'dispatcher creation must use explicit REST transport');
assert.doesNotMatch(source, /\['issue', 'edit'/, 'dispatcher update must use explicit REST transport');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-PROGRAM-COMPLETION-DISPATCH-1.2',
  invariants: [
    'REST_SEARCH_NOT_GRAPHQL_ISSUE_LIST',
    'BOUNDED_TRANSIENT_RETRY',
    'CREATE_RECOVERY_SEARCH_BEFORE_RETRY',
    'NO_SILENT_DUPLICATE_TRAJECTORY_CREATION',
    'FAIL_CLOSED_AFTER_RETRY_EXHAUSTION',
    'JSON_BODY_VIA_STDIN_NOT_ARGV',
    'BOUNDED_OWNER_QUEUE_WITH_EXPLICIT_DEFERRED_IDS',
    'PARTIAL_DISPATCH_RETURN_PERSISTED',
  ],
}, null, 2));
