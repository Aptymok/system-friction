import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const cron = read('src/app/api/cron/sfi-public-runtime/route.ts');
const contact = read('src/app/api/public/contact/route.ts');
const newsletter = read('src/app/api/public/newsletter/route.ts');
const migration = read('supabase/migrations/20261207054409_sfi_public_intake_rate_limit_v1.sql');

assert.match(cron, /if \(!expected\) return false;/, 'public runtime cron must fail closed when no secret is configured');
assert.doesNotMatch(cron, /if \(!expected\) return true;/, 'missing cron secret must never authorize a write');
assert.ok(cron.indexOf('if (!authorized(request))') < cron.indexOf('writePublicRuntimeSnapshot('), 'cron authorization must precede the service-role write');
assert.ok(cron.indexOf('if (!authorized(request))') < cron.indexOf('buildSfiWorldInterfaceState()'), 'cron authorization must precede runtime-state collection');

for (const [name, route, write] of [
  ['contact', contact, ".from('sfi_public_contact_submissions').insert("],
  ['newsletter', newsletter, ".from('sfi_public_newsletter_subscribers').upsert("],
]) {
  assert.match(route, /rpc\('sfi_admit_public_intake_request_v1'/, name + ' must use distributed database admission');
  assert.match(route, /if\(admission\.error\).*status:503/s, name + ' must fail closed when admission storage is unavailable');
  assert.match(route, /decision\.admitted!==true.*status:429/s, name + ' must reject over-quota public writes');
  assert.ok(route.indexOf("rpc('sfi_admit_public_intake_request_v1'") < route.indexOf(write), name + ' must obtain admission before writing');
  assert.match(route, /sha256\(ip\)/, name + ' must hash the caller IP before storage');
  assert.match(route, /sha256\(address\)/, name + ' must hash the normalized email before storage');
  assert.match(route, /x-real-ip/);
  assert.match(route, /x-forwarded-for/);
}

assert.match(migration, /enable row level security/);
assert.match(migration, /revoke all on table public\.sfi_public_intake_rate_limit_buckets from public, anon, authenticated/);
assert.match(migration, /grant select, insert, update, delete on table public\.sfi_public_intake_rate_limit_buckets to service_role/);
assert.match(migration, /security invoker/);
assert.match(migration, /pg_advisory_xact_lock/);
assert.match(migration, /v_global >= 120/);
assert.match(migration, /v_ip >= 3/);
assert.match(migration, /v_email >= 5/);
assert.match(migration, /updated_at < v_now - interval '3 days'/);
assert.ok(migration.includes("p_ip_hash !~ '^[0-9a-f]{64}$'"), 'IP admission key must be a SHA-256 hex digest');
assert.ok(migration.includes("p_email_hash !~ '^[0-9a-f]{64}$'"), 'email admission key must be a SHA-256 hex digest');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-API-WRITE-AUTHORITY-1.0',
  cronMissingSecret: 'DENY',
  publicIntakeAdmission: 'POSTGRES_ATOMIC',
  limits: { perIpPerMinute: 3, perEmailPerDay: 5, perChannelPerDay: 120 },
  rawIpOrEmailStoredInLimiter: false,
}, null, 2));
