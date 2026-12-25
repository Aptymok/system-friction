import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hasVerifiedEmail, resolveFounderAuthority } from './founderAuthority';

function withFounderEnv(
  values: { SYSTEM_ROOT_EMAIL?: string; SFI_FOUNDER_EMAILS?: string; SFI_FOUNDER_USER_IDS?: string },
  run: () => void,
) {
  const previous = {
    SYSTEM_ROOT_EMAIL: process.env.SYSTEM_ROOT_EMAIL,
    SFI_FOUNDER_EMAILS: process.env.SFI_FOUNDER_EMAILS,
    SFI_FOUNDER_USER_IDS: process.env.SFI_FOUNDER_USER_IDS,
  };
  try {
    for (const key of Object.keys(previous) as Array<keyof typeof previous>) {
      const value = values[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    run();
  } finally {
    for (const key of Object.keys(previous) as Array<keyof typeof previous>) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('canonical founder identity survives unavailable profile projections', () => {
  withFounderEnv({}, () => {
    assert.deepEqual(
      resolveFounderAuthority({
        userId: 'c0a71851-9c8b-4e1c-83fc-9f1f0c783fa2',
        email: 'jmarin@systemfriction.org',
        profile: null,
      }),
      { isFounder: true, source: 'canonical_founder_identity' },
    );
    assert.equal(
      resolveFounderAuthority({ email: 'other@systemfriction.org', profile: null }).isFounder,
      false,
    );
  });
});

test('configured founder user id is sovereign without relying on profile projection', () => {
  withFounderEnv({ SFI_FOUNDER_USER_IDS: 'founder-id' }, () => {
    assert.deepEqual(
      resolveFounderAuthority({ userId: 'founder-id', email: 'other@example.com', profile: null }),
      { isFounder: true, source: 'configured_user_id' },
    );
  });
});

test('all configured founder email channels resolve identically', () => {
  withFounderEnv({ SYSTEM_ROOT_EMAIL: 'root@example.com', SFI_FOUNDER_EMAILS: 'founder@example.com' }, () => {
    assert.equal(resolveFounderAuthority({ email: 'ROOT@example.com' }).isFounder, true);
    assert.equal(resolveFounderAuthority({ email: 'Founder@example.com' }).isFounder, true);
  });
});

test('explicit root profile still requires full_access', () => {
  withFounderEnv({}, () => {
    assert.equal(resolveFounderAuthority({
      email: 'legacy@example.com',
      profile: { role: 'root', module_access: { root: true, root_observe: true } },
    }).isFounder, false);

    assert.deepEqual(resolveFounderAuthority({
      email: 'sovereign@example.com',
      profile: { role: 'root', module_access: { full_access: true } },
    }), { isFounder: true, source: 'explicit_sovereign_profile' });
  });
});

test('registered institutional member cannot become founder through profile flags', () => {
  withFounderEnv({}, () => {
    assert.equal(resolveFounderAuthority({
      email: 'edwin.tzolkin@gmail.com',
      profile: { role: 'root', module_access: { full_access: true } },
    }).isFounder, false);
  });
});


test('Founder and ROOT admission require a verified email', () => {
  assert.equal(hasVerifiedEmail({ email: 'jmarin@systemfriction.org', email_confirmed_at: null }), false);
  assert.equal(hasVerifiedEmail({ email: 'jmarin@systemfriction.org', email_confirmed_at: '2026-12-05T00:00:00Z' }), true);
  assert.equal(hasVerifiedEmail({ user_metadata: { email_verified: true } }), false);
  assert.equal(hasVerifiedEmail({ app_metadata: { email_verified: true } }), true);
  assert.equal(hasVerifiedEmail({ user_metadata: { email_verified: false } }), false);
});

test('server and proxy authority gates require verified email metadata', () => {
  const backend = readFileSync('src/integrations/server/productionBackend.ts', 'utf8');
  const access = readFileSync('src/root/system/access/server.ts', 'utf8');
  const runtime = readFileSync('src/integrations/supabase/server.ts', 'utf8');
  const proxy = readFileSync('src/proxy.ts', 'utf8');
  assert.match(backend, /const emailVerified = hasVerifiedEmail\(user\)/);
  assert.match(backend, /canObserveRoot:[\s\S]*?emailVerified/);
  assert.match(access, /if \(!hasVerifiedEmail\(context\.user\)\)/);
  assert.match(runtime, /supabase\.auth\.getClaims\(\)/);
  assert.match(runtime, /sessionUser\?\.id === subject/);
  assert.match(proxy, /verified\.data\.user\?\.id === subject/);
  assert.match(proxy, /emailVerified: hasVerifiedEmail\(user\)/);
  assert.match(proxy, /identity\.emailVerified/);
});


const oauthAuthorize = readFileSync('src/app/api/oauth/authorize/route.ts', 'utf8');
const oauthClients = readFileSync('src/app/api/oauth/clients/route.ts', 'utf8');
const accessServer = readFileSync('src/root/system/access/server.ts', 'utf8');
assert.match(oauthAuthorize, /hasVerifiedEmail\(context\.user\)/);
assert.match(oauthClients, /requireVerifiedOAuthProfile/);
assert.match(accessServer, /EMAIL_VERIFICATION_REQUIRED/);

test('Supabase is the sole session identity provider; retired Neon cookies cannot authenticate', () => {
  const runtime = readFileSync('src/integrations/supabase/server.ts', 'utf8');
  const proxy = readFileSync('src/proxy.ts', 'utf8');
  assert.match(runtime, /createServerClient\(/);
  assert.match(runtime, /supabase\.auth\.getClaims\(\)/);
  assert.match(proxy, /isConfiguredFounderIdentity\(\{ userId, email \}\)/);
  assert.match(proxy, /cookies\.set\('sfi_neon_auth_session', '',/);
  assert.doesNotMatch(proxy, /cookies\.get\('sfi_neon_auth_session'\)/);
  assert.doesNotMatch(proxy, /readContinuityProfileByEmail/);
  assert.doesNotMatch(runtime, /readContinuityProfileByEmail/);
});

const readModel = readFileSync('src/root/founder-console/readModel.ts', 'utf8');
const productionBackend = readFileSync('src/integrations/server/productionBackend.ts', 'utf8');
assert.match(productionBackend, /emailVerified = false/);
assert.match(productionBackend, /return emailVerified &&/);
test('Founder console shares the verified-email gate with production admission', () => {
  assert.match(readModel, /isRootUser\(role, user\.email, hasVerifiedEmail\(user\)\)/);
});

test('founder-state endpoint uses requireRootActor as the single sovereign admission gate', () => {
  const route = readFileSync('src/app/api/root/founder-state/route.ts', 'utf8');
  assert.match(route, /requireRootActor\('founder-state\.read'\)/);
  assert.doesNotMatch(route, /if \(!state\.access\.authorized\)/, 'founder-state must not apply a second divergent authority denial');
  assert.match(route, /authorized:\s*true/);
  assert.match(route, /userId:\s*gate\.ctx\.user\.id/);
});
