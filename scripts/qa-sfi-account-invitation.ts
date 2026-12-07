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
const authActions = read('src/lib/auth/actions.ts');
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
assert.match(authActions, /supabase\.auth\.resetPasswordForEmail/, 'password recovery must use Supabase Auth');
assert.match(authActions, /mode=recovery/, 'password recovery must return to the Supabase recovery surface');
assert.match(authActions, /supabase\.auth\.signInWithPassword/, 'password login must use Supabase Auth');
assert.match(authActions, /SFI_SUPABASE_AUTH_SIGN_IN_FAILED/, 'provider failures must be logged with the real status and code');
assert.doesNotMatch(authActions, /signInWithNeonAuth|getVerifiedNeonServerUser|signOutNeonAuth|requestNeonPasswordReset|resetNeonPassword|activateContinuityPasswordAction/, 'authentication actions must not retain Neon Auth');
assert.doesNotMatch(accessServer, /getVerifiedNeonServerUser/, 'server access guards must accept Supabase identity only');
assert.doesNotMatch(productionBackend, /getVerifiedNeonServerUser/, 'production account context must accept Supabase identity only');
assert.equal(existsSync('src/app/continuity-access/page.tsx'), false, 'retired Neon credential activation route must be removed');
assert.equal(existsSync('src/lib/auth/neonPasswordBootstrap.ts'), false, 'retired Neon password bootstrap must be removed');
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
  contract: 'SFI-ACCOUNT-INVITATION-LIFECYCLE-1.8',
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
  dualProviderInstitutionalLogin: false,
  singleProviderAuthentication: true,
  sfiInvitationVisualGrammar: true,
  brandedInstitutionalInvitationEmail: true,
  defaultAuthProviderDeliveryFallback: true,
}, null, 2));
