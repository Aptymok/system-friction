import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const layout = read('src/app/layout.tsx');
const auth = read('src/components/auth/AuthProvider.tsx');
const account = read('src/app/api/account/me/route.ts');
const proxy = read('src/proxy.ts');
const actions = read('src/lib/auth/actions.ts');
const access = read('src/lib/system/access/server.ts');
const entry = read('src/app/entry/page.tsx');

if (layout.includes('SfiNeuralNavigation')) throw new Error('retired SFI neural navigation is still mounted/imported');
if (fs.existsSync(path.join(root, 'src/components/sfi/SfiNeuralNavigation.tsx'))) throw new Error('retired SFI neural navigation component still exists');
if (!auth.includes("fetch('/api/account/me'")) throw new Error('client identity must hydrate from the server account endpoint');
if (!auth.includes('credentials: \'same-origin\'') || !auth.includes("cache: 'no-store'")) throw new Error('identity fetch must send same-origin cookies and bypass caches');
if (!auth.includes('void refreshIdentity()')) throw new Error('identity hydration must run independently of Supabase browser configuration');
if (!auth.includes('usePathname()') || !auth.includes('[supabase, pathname]')) throw new Error('identity must refresh after client-side route transitions');
if (!auth.includes("response.status === 401") || !auth.includes("status: 'anonymous'")) throw new Error('expected anonymous 401 must not be treated as auth outage');
if (!auth.includes("response.status === 503") || !auth.includes("status: 'unavailable'")) throw new Error('auth provider outage must remain distinct from anonymous state');
if (!account.includes('getServerUserContext()') || !account.includes("ctx.authState === 'unavailable'")) throw new Error('account endpoint must resolve server-verified Supabase/Neon identity');
if (!proxy.includes('if (supabaseUrl && supabaseKey)')) throw new Error('proxy must not require Supabase config before attempting Neon');
if (!proxy.includes('identity = await readNeonProxyIdentity(request)')) throw new Error('protected route proxy must validate the Neon session cookie');
if (!actions.includes('getVerifiedNeonServerUser()')) throw new Error('login must verify the persisted Neon cookie before redirecting');
if (!access.includes('getVerifiedNeonServerUser()')) throw new Error('server guards must support verified Neon identity');
if (!entry.includes('const ctx = await getServerUserContext()')) throw new Error('post-login entry must resolve server identity before redirect');
console.log('PASS · retired navigation removed; server-authoritative identity; Neon cookie verified before protected redirect');
