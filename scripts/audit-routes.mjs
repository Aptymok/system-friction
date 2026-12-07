import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SOURCE_ROOT = path.join(ROOT, 'src');
const OUTPUT_ROOT = path.join(ROOT, 'docs/audit');
const GUARDS = [
  ['requireFounder', /\\brequireFounder\\s*\\(/g],
  ['canObserveRoot', /\\bcanObserveRoot\\s*\\(/g],
  ['isRootUser', /\\bisRootUser\\s*\\(/g],
  ['requireAuthenticatedUser', /\\brequireAuthenticatedUser\\s*\\(/g],
  ['requireCaseOwner', /\\brequireCaseOwner\\s*\\(/g],
  ['requireFieldUser', /\\brequireFieldUser\\s*\\(/g],
  ['requireSfiMember', /\\brequireSfiMember\\s*\\(/g],
  ['requireAccountAccess', /\\brequireAccountAccess\\s*\\(/g],
  ['getUserFromRequest', /\\bgetUserFromRequest\\s*\\(/g],
  ['supabase.auth.getUser', /\\.auth\\.getUser\\s*\\(/g],
  ['verifyCronSecret', /\\bverifyCronSecret\\s*\\(/g],
  ['authorizeCron', /\\b(?:authorizeCron|isAuthorizedCron|validateCron)\\s*\\(/g],
  ['AccessDeniedError', /\\bAccessDeniedError\\b/g],
  ['requireRoot', /\\brequireRoot\\s*\\(/g],
  ['requireAdmin', /\\brequireAdmin\\s*\\(/g],
];
const WRITES = [
  ['insert', /\\.insert\\s*\\(/g],
  ['update', /\\.update\\s*\\(/g],
  ['upsert', /\\.upsert\\s*\\(/g],
  ['delete', /\\.delete\\s*\\(/g],
  ['storage.upload', /\\.upload\\s*\\(/g],
  ['persist', /\\bpersist[A-Z_a-z0-9]*\\s*\\(/g],
  ['append', /\\bappend[A-Z_a-z0-9]*\\s*\\(/g],
  ['write', /\\bwrite[A-Z_a-z0-9]*\\s*\\(/g],
];
const RETURNS = [
  ['world_learning_events', /world_learning_events/g],
  ['world_hypothesis_outcomes', /world_hypothesis_outcomes/g],
  ['epistemic_events', /epistemic_events/g],
  ['appendEpistemicEvent', /appendEpistemicEvent/g],
  ['persistMethodLabRealityReturn', /persistMethodLabRealityReturn/g],
  ['recordMethodLabContrastLearningCandidate', /recordMethodLabContrastLearningCandidate/g],
  ['realityReturn', /realityReturn/g],
  ['returnEvidence', /returnEvidence/g],
  ['evidenceRefs', /evidenceRefs/g],
];
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
function hits(source, patterns) {
  return patterns.filter(([, regex]) => regex.test(source)).map(([name]) => name);
}
function routePath(file, kind) {
  const rel = path.relative(path.join(SOURCE_ROOT, 'app'), file).split(path.sep);
  rel.pop();
  if (kind === 'page') return '/' + rel.filter((x) => x !== '(site)' && x !== '(auth)').join('/');
  return '/api/' + rel.slice(1).join('/');
}
function methods(source) {
  return [...new Set([...source.matchAll(/export\\s+(?:async\\s+)?(?:function|const)\\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\\b/g)].map((m) => m[1]))].sort();
}
const files = walk(SOURCE_ROOT);
const pages = files.filter((f) => /src[\\/]+app[\\/].*page\\.(tsx|ts)$/.test(f));
const routes = files.filter((f) => /src[\\/]+app[\\/]+api[\\/].*route\\.(ts|tsx)$/.test(f));
const proxyFile = path.join(SOURCE_ROOT, 'proxy.ts');
const proxySource = fs.existsSync(proxyFile) ? fs.readFileSync(proxyFile, 'utf8') : '';
const proxyPrefixes = [...proxySource.matchAll(/pathname\\.startsWith\\(['"]([^'"]+)['"]\\)/g)].map((m) => m[1]);
function inspect(file, kind) {
  const source = fs.readFileSync(file, 'utf8');
  const localGuards = hits(source, GUARDS);
  const route = routePath(file, kind);
  const proxyGuard = proxyPrefixes.filter((prefix) => route === prefix || route.startsWith(prefix + '/'));
  const writes = hits(source, WRITES);
  const returns = hits(source, RETURNS);
  const hasGuard = localGuards.length > 0 || proxyGuard.length > 0;
  const authority = localGuards.length ? 'ROUTE_LOCAL_GUARD_PRESENT'
    : proxyGuard.length ? 'PROXY_PREFIX_GUARD_PRESENT'
    : 'NO_STATIC_GUARD_DETECTED';
  const risk = writes.length
    ? (hasGuard ? 'GUARDED_WRITE_REQUIRES_RUNTIME_REVIEW' : 'WRITE_WITHOUT_STATIC_GUARD_REVIEW_REQUIRED')
    : (hasGuard ? 'GUARDED_OR_PROXY_READ' : 'UNGUARDED_READ_CANDIDATE');
  return {
    kind, path: route, file: path.relative(ROOT, file).split(path.sep).join('/'),
    methods: kind === 'api' ? methods(source) : ['PAGE'],
    authority, localGuards, proxyPrefixes: proxyGuard, writeSignals: writes,
    returnSignals: returns, risk,
  };
}
const inventory = [
  ...pages.map((file) => inspect(file, 'page')),
  ...routes.map((file) => inspect(file, 'api')),
].sort((a, b) => a.path.localeCompare(b.path));
const summary = {
  generatedAt: new Date().toISOString(),
  commit: process.env.GITHUB_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  staticOnly: true,
  caveat: 'Pattern inventory only. It identifies visible guard/persistence/RETURN signals; it does not prove runtime authorization, database RLS, indirect helper behavior, or production execution.',
  pageCount: pages.length,
  apiRouteCount: routes.length,
  counts: {
    routeLocalGuard: inventory.filter((x) => x.authority === 'ROUTE_LOCAL_GUARD_PRESENT').length,
    proxyPrefixGuard: inventory.filter((x) => x.authority === 'PROXY_PREFIX_GUARD_PRESENT').length,
    noStaticGuard: inventory.filter((x) => x.authority === 'NO_STATIC_GUARD_DETECTED').length,
    writeWithoutStaticGuard: inventory.filter((x) => x.risk === 'WRITE_WITHOUT_STATIC_GUARD_REVIEW_REQUIRED').length,
    returnSignalPresent: inventory.filter((x) => x.returnSignals.length > 0).length,
  },
  inventory,
};
const md = [
  '# SFI Route and API Authority Inventory',
  '',
  `Generated: ${summary.generatedAt}`,
  `Commit: ${summary.commit ?? 'NOT_OBSERVED'}`,
  '',
  '> Static pattern inventory only. This does not prove runtime authorization, database RLS, indirect helper behavior, or production execution.',
  '',
  '## Summary',
  '',
  `- Pages: ${summary.pageCount}`,
  `- API routes: ${summary.apiRouteCount}`,
  `- Route-local guard signals: ${summary.counts.routeLocalGuard}`,
  `- Proxy-prefix guard signals: ${summary.counts.proxyPrefixGuard}`,
  `- No static guard detected: ${summary.counts.noStaticGuard}`,
  `- Writes without static guard: ${summary.counts.writeWithoutStaticGuard}`,
  `- RETURN signals: ${summary.counts.returnSignalPresent}`,
  '',
  '## Route matrix',
  '',
  '| Kind | Path | Methods | Authority signal | Write signals | RETURN signals | Review state |',
  '|---|---|---|---|---|---|---|',
  ...inventory.map((x) => `| ${x.kind} | ${x.path} | ${x.methods.join(', ') || 'NOT_DETECTED'} | ${x.authority} ${[...x.localGuards, ...x.proxyPrefixes].join(', ')} | ${x.writeSignals.join(', ') || 'NONE_DETECTED'} | ${x.returnSignals.join(', ') || 'NONE_DETECTED'} | ${x.risk} |`),
  '',
].join('\\n');
fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
fs.writeFileSync(path.join(OUTPUT_ROOT, 'ROUTE_SURFACE_INVENTORY.json'), JSON.stringify(summary, null, 2) + '\\n');
fs.writeFileSync(path.join(OUTPUT_ROOT, 'ROUTE_SURFACE_INVENTORY.md'), md + '\\n');
console.log(JSON.stringify({ pageCount: summary.pageCount, apiRouteCount: summary.apiRouteCount, ...summary.counts }, null, 2));
