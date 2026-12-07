import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const migration = read('supabase/migrations/20260911013000_sfi_account_access_grants.sql');
const invite = read('src/lib/auth/institutionalInvitation.ts');
const signup = read('src/app/signup/page.tsx');
const verify = read('src/components/sfi/VerifyEmailSurface.tsx');
const authoritySupersession = read('src/lib/persistence/authorityJournalSupersession.ts');
const invitationEligibility = read('src/app/api/account/invitation-session/route.ts');
const supersessionMigration = read('scripts/db/mem003-authority-semantic-supersession.sql');
const invitationDelivery = read('src/lib/auth/institutionalInvitationDelivery.ts');
const externalRootOperate = read('src/app/api/external/v1/root/operate/route.ts');
const rootAccess = read('src/app/root/access/page.tsx');
const forgot = read('src/app/forgot/page.tsx');
const reset = read('src/components/sfi/PasswordResetSurface.tsx');
const publicGateway = read('src/components/sfi/PublicEntryGateway.tsx');
const activate = read('src/app/api/account/activate/route.ts');
const accessServer = read('src/lib/system/access/server.ts');
const productionBackend = read('src/lib/server/productionBackend.ts');
const login = read('src/components/sfi/LoginSurface.tsx');
const entry = read('src/app/entry/page.tsx');
const continuityAccess = read('src/app/continuity-access/page.tsx');
const authActions = read('src/lib/auth/actions.ts');
const neonPasswordBootstrap = read('src/lib/auth/neonPasswordBootstrap.ts');
const continuityPostgres = read('src/lib/sfi/continuityPostgres.ts');

assert.match(migration, /sfi_account_access_grants/);
assert.match(migration, /INSTITUTIONAL_OBSERVER/);
assert.match(migration, /INSTITUTIONAL_OPERATOR/);
assert.doesNotMatch(migration, /'root'\s*,|'system'\s*,|'controller'\s*,/i);
assert.match(migration, /not an institutional appointment/i);

assert.match(invite, /requireFounder\(\)/);
assert.match(invite, /deliverInstitutionalInvitation/);
assert.match(invitationDelivery, /auth\.admin\.generateLink/);
assert.match(invitationDelivery, /https:\/\/api\.resend\.com\/emails/);
assert.match(invitationDelivery, /RESEND_API_KEY/);
assert.match(invitationDelivery, /EMAIL_FROM/);
assert.match(invitationDelivery, /System Friction Institute · Invitación de acceso/);
assert.match(invitationDelivery, /ACCESS ≠ AUTHORITY/);
assert.match(invitationDelivery, /CONFIRMAR Y ACTIVAR/);
assert.match(invitationDelivery, /auth\.admin\.inviteUserByEmail/, 'default provider fallback must remain available when branded mail is not configured');
assert.match(invitationDelivery, /existingUserId/, 'reinvite must reuse existing Supabase Auth identity');
assert.ok(invitationDelivery.includes('auth.admin.getUserById'), 'resend must verify Auth user ID before issuing recovery');
assert.ok(invitationDelivery.includes('existing_invitation_identity_mismatch'), 'identity mismatch must fail closed');
assert.ok(publicGateway.includes('window.history.replaceState'), 'one-time callback credentials must be cleared from browser history');
assert.ok(publicGateway.includes('auth.setSession'), 'implicit callback must verify session');
assert.ok(publicGateway.includes('exchangeCodeForSession'), 'PKCE callback must verify code');
assert.ok(publicGateway.includes("metadata.sfi_invitation === true"), 'marked institutional sessions must resolve to invite recovery, while personal signup resolves to /entry');

assert.match(invitationDelivery, /type: 'recovery'/, 'existing invited user must receive recovery rather than duplicate invite token');
assert.match(invitationDelivery, /auth\.resetPasswordForEmail/, 'default mail recovery is required for already registered users');
assert.match(invite, /existingUserId: existingGrant\.data\?\.user_id/, 'founder resend must bind to the existing auth identity');
assert.match(externalRootOperate, /existingUserId: existingGrant\.data\?\.user_id/, 'ROOT API resend must reuse existing identity');
assert.match(authActions, /institutionalGrant\?\.user_id/, 'forgot password must resolve institutional grant first');
assert.match(authActions, /resetPasswordForEmail/, 'invited Supabase accounts must recover through Supabase Auth');
assert.match(authActions, /mode=invite/, 'institutional recovery must land on the activation screen');
assert.doesNotMatch(invitationDelivery, /password\s*:/i, 'delivery must never generate or transmit a temporary password');
assert.match(externalRootOperate, /deliverInstitutionalInvitation/, 'external ROOT invitation must share the canonical delivery path');
assert.match(invite, /listInstitutionalAccountAccessGrants/);
assert.match(invite, /\.from\('sfi_account_access_grants'\)/);
assert.doesNotMatch(invite, /password\s*:/i, 'invitation must never generate or transmit a temporary password');
assert.match(invite, /INSTITUTIONAL_OBSERVER/);
assert.match(invite, /INSTITUTIONAL_OPERATOR/);
assert.match(invite, /previousStatus === 'INVITED'/, 'a failed resend must not erase an already-sent invitation state');
assert.match(invite, /limite_correo/, 'mail-provider rate limits must be represented explicitly');
assert.doesNotMatch(invite, /from\('profiles'\)/, 'INVITE must not provision institutional authorization profile before activation');
assert.match(invite, /profileProvisioned: false/);
assert.match(invite, /readContinuityInstitutionalAccountAccessGrants/, 'ROOT access listing must reuse Neon continuity during primary failure');
assert.match(invite, /source: 'NEON_CONTINUITY'/, 'ROOT access listing must expose its continuity read source');
assert.match(invite, /source: 'UNAVAILABLE'/, 'ROOT access listing must fail closed without throwing the human surface away');
assert.match(continuityPostgres, /readContinuityInstitutionalAccountAccessGrants/, 'continuity layer must expose bounded institutional grant listing');
assert.match(continuityPostgres, /order by created_at desc/, 'continuity grant listing must preserve recency ordering');

assert.match(rootAccess, /inviteInstitutionalAccountAction/);
assert.match(rootAccess, /listInstitutionalAccountAccessGrants/);
assert.doesNotMatch(rootAccess, /createServiceSupabaseClient/);
assert.doesNotMatch(rootAccess, /\.from\(/, 'human interface must not own raw persistence access');
assert.match(rootAccess, /Observer — may read/);
assert.match(rootAccess, /Operator — may work/);
assert.match(rootAccess, /does not create ROOT, sovereignty or institutional authority/i);
assert.match(rootAccess, /limite_correo/);
assert.match(rootAccess, /lastInviteError/);
assert.match(rootAccess, /NEON_CONTINUITY/, 'ROOT access must visibly distinguish continuity reads');
assert.match(rootAccess, /No access was modified/, 'unavailable read planes must not imply a successful mutation');

assert.match(forgot, /forgotPasswordAction/);
assert.match(reset, /updateUser\(\{ password \}\)/);
assert.match(reset, /password\.length < 12/);
assert.match(reset, /SFI never needs to send you a temporary password/);
assert.match(reset, /data-sfi-auth-surface="institutional-access"/, 'invitation confirmation must use the canonical SFI institutional access surface');
assert.match(reset, /SYSTEM FRICTION INSTITUTE/);
assert.match(reset, /INVITATION/);
assert.match(reset, /IDENTITY/);
assert.match(reset, /ACCESS/);
assert.match(reset, /ACCESS ≠ AUTHORITY/, 'confirmation must visibly preserve the access/authority boundary');
assert.match(reset, /CONFIRMAR Y ACTIVAR/, 'invited user must receive a clear bounded activation action');
assert.match(reset, /mode === 'invite'/, 'institutional activation must be required only for invite completion');
assert.match(reset, /activationBody\.activated !== true/, 'invite UI must not redirect before institutional activation is confirmed');
assert.match(reset, /The password was saved, but SFI did not confirm institutional access/);
assert.doesNotMatch(reset, /fetch\('\/api\/account\/activate'[\s\S]*?\.catch\(\(\) => null\)/, 'activation failure must never be swallowed');

assert.match(activate, /requireAuthenticatedUser\(\)/);
assert.match(activate, /\.eq\('email', email\)/);
assert.match(activate, /display_name,title,access_class,last_invite_error/);
assert.match(activate, /institutional_account: true/);
assert.match(activate, /profileWrite/);
assert.match(activate, /activation_profile_provision_failed/);
assert.match(activate, /found\.data\.status === 'INVITED'/, 'activation requires a delivered/accepted invitation state');
assert.match(activate, /found\.data\.status === 'ACTIVE'/, 'active access may be reconciled idempotently');
assert.match(activate, /retryingVerifiedProfileProvision/, 'only verified profile-provision failures may retry from INVITE_FAILED');
assert.match(activate, /last_invite_error === 'activation_profile_provision_failed'/);
assert.doesNotMatch(activate, /\.in\('status', \['PENDING'/, 'PENDING grants must never be promotable by activation');
assert.match(activate, /status: 'ACTIVE'/);
assert.match(activate, /\.select\('id,status,activated_at'\)/, 'activation must verify that the grant actually became ACTIVE');
assert.match(activate, /ACCOUNT_INVITATION_ACTIVATED/);
for (const invariant of [
  'full_access: false',
  'executor: false',
  'root_execution: false',
  'governance_write: false',
  'sovereign_actions: false',
  'canonical_promotion: false',
  'institutional_appointment: false',
]) assert.ok(activate.includes(invariant), `missing bounded-access invariant at activation: ${invariant}`);

assert.match(accessServer, /hasActiveInstitutionalAccountGrant/);
assert.match(accessServer, /grant\.data\.status === 'ACTIVE'/);
assert.match(accessServer, /access\.institutional_account === true[\s\S]*?hasActiveInstitutionalAccountGrant\(context\.user\)/);
assert.match(productionBackend, /hasActiveInstitutionalAccountGrant/);
assert.match(productionBackend, /observerRoleAuthorized/);
assert.match(productionBackend, /Boolean\(institutionalMember\) \|\| activeInstitutionalAccount/);

assert.match(entry, /if \(ctx\.isRoot\) redirect\('\/root'\)/, 'only founder ROOT may be the automatic post-login destination');
assert.doesNotMatch(entry, /if \(ctx\.canObserveRoot\) redirect\('\/root'\)/, 'operator/observer must not be misrouted to founder-only ROOT');
assert.match(login, /\/forgot/);
assert.doesNotMatch(
  authActions.match(/export async function loginAction[\s\S]*?export async function activateContinuityPasswordAction/)?.[0] ?? '',
  /activateNeonPasswordWithBootstrap/,
  'normal login must never mutate credentials',
);
assert.match(authActions, /export async function activateContinuityPasswordAction/);
assert.match(authActions, /activateNeonPasswordWithBootstrap/, 'explicit continuity activation must own the one-time password bootstrap');
assert.match(continuityAccess, /Activate continuity/);
assert.match(continuityAccess, /temporary SFI code/);
assert.match(continuityAccess, /repeat password/);
const loginBlock = authActions.match(/export async function loginAction[\s\S]*?export async function activateContinuityPasswordAction/)?.[0] ?? '';
assert.match(loginBlock, /let neon: Awaited<ReturnType<typeof signInWithNeonAuth>>/, 'Neon login result must remain available to the fallback decision');
assert.match(loginBlock, /catch \(error\)[\s\S]*?error instanceof SfiAuthUnavailableError/, 'Neon transport/session failures must be caught explicitly');
assert.match(loginBlock, /NEON_AUTH_UNAVAILABLE/, 'Neon transport failures must be classified as provider unavailable');
assert.match(loginBlock, /signInWithNeonAuth/, 'normal login must try Neon continuity credentials first');
assert.match(loginBlock, /supabase\.auth\.signInWithPassword/, 'normal login must retain Supabase compatibility for invited institutional accounts');
assert.ok(
  loginBlock.indexOf('signInWithNeonAuth') < loginBlock.indexOf('supabase.auth.signInWithPassword'),
  'Supabase compatibility must never precede Neon continuity login',
);
assert.match(loginBlock, /neon\.status === 429[\s\S]*?rate_limit/, 'Neon rate limits must not be bypassed through the secondary provider');
assert.match(loginBlock, /primaryStatus === 402 \|\| primaryStatus >= 500/, 'restricted primary auth must be represented as unavailable, not bad credentials');
assert.match(loginBlock, /let primaryUserId: string \| null = null[\s\S]*?if \(primaryUserId\) \{[\s\S]*?redirect\(await resolvePostLoginPath/, 'successful primary login must redirect outside the provider try/catch');
const primaryProviderTry = loginBlock.match(/try \{\s*const supabase = await createServerSupabaseClient\(\)[\s\S]*?supabase\.auth\.signInWithPassword[\s\S]*?\} catch/)?.[0] ?? '';
assert.doesNotMatch(primaryProviderTry, /redirect\(/, 'NEXT_REDIRECT must never be swallowed by the Supabase compatibility catch');
assert.match(loginBlock, /getVerifiedNeonServerUser\(\)/, 'Neon login must verify the persisted session cookie before routing');
assert.match(loginBlock, /verifiedNeonUser\.email\?\.trim\(\)\.toLowerCase\(\) === email/, 'post-login session identity must match the submitted account');
assert.match(authActions, /try \{[\s\S]*?createServiceSupabaseClient\(\)[\s\S]*?\} catch \{[\s\S]*?primaryProfile = null/, 'post-login routing must degrade cleanly when the primary profile plane is unavailable');
assert.match(authActions, /await readContinuityProfile\(userId\)\.catch\(\(\) => null\)/, 'post-login routing must use the Neon continuity profile when the primary profile plane is unavailable');
assert.match(authActions, /neon\.status === 429[\s\S]*?'rate_limit'/, 'upstream Neon rate limits must remain explicit');
assert.match(authActions, /rateLimitKey\('continuity-bootstrap', 'founder'\)/, 'bootstrap activation must use a single bounded rate-limit bucket');
assert.match(authActions, /\^SFI-\[A-Za-z0-9_-\]\{24,64\}\$/, 'bootstrap code format must be bounded');
assert.match(neonPasswordBootstrap, /createHash\('sha256'\)/, 'bootstrap code must be represented by a digest in persistence');
assert.match(neonPasswordBootstrap, /v\."expiresAt" > now\(\)/, 'expired bootstrap verifications must fail');
assert.match(neonPasswordBootstrap, /a\.password is null/, 'ordinary bootstrap must not overwrite an initialized credential');
assert.ok(neonPasswordBootstrap.includes('reset-password:'), 'credential recovery must use managed reset-token semantics');
assert.match(neonPasswordBootstrap, /resetNeonPassword\(password, resetToken\)/, 'managed Neon Auth must own final password hashing');
assert.match(neonPasswordBootstrap, /insert into neon_auth\.verification/, 'managed reset token must be materialized only for the bounded recovery');
assert.match(neonPasswordBootstrap, /FOUNDER_RECOVERY_IDENTIFIER/, 'founder recovery must be digest-bound');
assert.match(neonPasswordBootstrap, /FOUNDER_RECOVERY_AUTH_USER_ID/, 'founder recovery must be bound to one existing auth user');
assert.match(neonPasswordBootstrap, /FOUNDER_RECOVERY_EMAIL/, 'founder recovery must be bound to the institutional email');
assert.match(neonPasswordBootstrap, /FOUNDER_SUPERSEDED_CREDENTIAL_DIGEST/, 'founder repair must target only the exact superseded credential state');
assert.match(neonPasswordBootstrap, /managedHash === existingHash/, 'activation must verify that Neon actually replaced the credential hash');
assert.match(neonPasswordBootstrap, /Remove this seal after observed login RETURN/, 'recovery seal must be explicitly temporary');
assert.doesNotMatch(neonPasswordBootstrap, /scrypt|SCRYPT_N|hashBetterAuthPassword/, 'SFI must not implement password hashing locally');
assert.equal(existsSync('src/app/signup/page.tsx'), true, 'public personal account signup must be available');
assert.match(signup, /registerAction/);
assert.match(signup, /does not confer ROOT/, 'self-service signup must not grant ROOT');
assert.match(verify, /exchangeCodeForSession/, 'email verification must handle provider PKCE callbacks');
assert.match(verify, /setSession/, 'email verification must handle implicit callbacks');
assert.match(invite, /recoverInstitutionalAccountAction/, 'existing grants need a separate founder recovery path');
assert.match(externalRootOperate, /operation === 'account_recover'/, 'ROOT API must support identity-preserving recovery');
assert.match(reset, /exchangeCodeForSession/, 'invited users need direct PKCE recovery on /reset');
assert.match(reset, /\/api\/account\/invitation-session/, 'password setup requires server-verified grant and identity');
assert.match(invitationEligibility, /context.authProvider !== 'supabase'/, 'institutional password setup must require canonical provider identity');
assert.match(invitationEligibility, /grant.data\?\.user_id === context.user.id/, 'invitation session must bind grant to verified user id');
assert.match(invitationDelivery, /type: 'recovery'/, 'existing personal registrant may receive later operator invitation without duplicate identity');
assert.match(authoritySupersession, /readPrimaryAuthorityRow/, 'protected parity must be checked against the real Supabase PRIMARY');
assert.match(authoritySupersession, /semanticProjection/, 'administrative timestamps must not alter semantic authority equivalence');
assert.match(publicGateway, /\/api\/account\/invitation-session/, 'Home auth redirect fallback must check institutional identity from canonical grant');
assert.match(authoritySupersession, /SUPERSEDED_BY_PRIMARY/, 'superseded source images must never be mislabeled as replayed');
assert.match(supersessionMigration, /SUPERSEDED_BY_PRIMARY/);
assert.doesNotMatch(authoritySupersession, /status='REPLAYED'/, 'semantic supersession is not a primary replay receipt');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-ACCOUNT-INVITATION-LIFECYCLE-1.7',
  institutionalAccessInvitationOnly: true,
  temporaryPasswordGenerated: false,
  founderAdminRequired: true,
  accountAccessCreatesAppointment: false,
  sovereignAuthorityGrantedByInvite: false,
  publicSignupEnabled: true,
  verifiedPasswordResetAvailable: true,
  humanInterfaceOwnsPersistence: false,
  activationFailureCanBeSilent: false,
  activationRequiresInstitutionalProfile: true,
  activeGrantRequiredForInstitutionalAccount: true,
  pendingGrantCanActivate: false,
  deliveryFailedGrantCanActivate: false,
  verifiedProfileProvisionFailureCanRetry: true,
  failedResendPreservesExistingInvite: true,
  rootAccessContinuityReadFallback: true,
  dualProviderInstitutionalLogin: true,
  sfiInvitationVisualGrammar: true,
  brandedInstitutionalInvitationEmail: true,
  defaultAuthProviderDeliveryFallback: true,
}, null, 2));
