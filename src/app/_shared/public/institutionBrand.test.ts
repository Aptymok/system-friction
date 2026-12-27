import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (path:string)=>readFileSync(path,'utf8');
const expectedFonts = {
  'plex.woff': '2e22bc327a6b24c3446ce60d2f081f5f5bc7aeacf68520f4af06e6c9033abd3d',
  'plexbold.woff': 'c49b4712a85e11e86ea5f2798fb2c891e04592addc37bf3a46ae3f0bb3202d56',
  'display.woff': 'aceac0457c692d771c7400903ec0cb132e8a646ab6b03d5c6958a066c0fa671d',
  'mono.woff': '4f94d7eee66c4462a27dbfb4898a42b405a7c090bc8e6bac4f9c4ed27fe66109',
};
const emblemHash='444c8798813c54c9ee4b4d259480b9fb93890cc3754d2640b79336fbd16f5e12';
const expectedPalette = {
  ink:'#171512',night:'#131211',night2:'#1c1917',paper:'#f6f4ef',white:'#fffcf6',
  gold:'#b38b47',pale:'#d1b578',muted:'#67665d',rule:'#d8d2c5',
  blue:'#466d87',research:'#4a6f8f',umber:'#947341',institution:'#a78b40',
};

test('institutional brand uses the exact Research Hub fonts, licensed assets, palette and emblem',()=>{
 const root='public/assets/';
 const manifest=JSON.parse(read(root+'institutional-brand.json'));
 assert.equal(manifest.contract,'SFI-INSTITUTIONAL-BRAND-1.0');
 assert.deepEqual(manifest.palette,expectedPalette);
 assert.equal(manifest.emblem.sha256,emblemHash);
 assert.equal(manifest.emblem.path,'/icon.svg');
 assert.equal(createHash('sha256').update(readFileSync('public/icon.svg')).digest('hex'),emblemHash);
 const css=read(root+'institutional-brand.css');
 for(const [name,hex] of Object.entries(expectedPalette))assert(css.includes('--sfi-brand-'+name+':'+hex));
 for(const [file,hash] of Object.entries(expectedFonts)){
  const asset=manifest.fonts.find((f:{path:string})=>f.path==='/assets/'+file);
  assert.equal(asset?.sha256,hash);
  assert.equal(createHash('sha256').update(readFileSync(root+file)).digest('hex'),hash);
  assert(css.includes("url('./"+file+"')"));
  assert.match(read('public'+asset.license),/SIL OPEN FONT LICENSE/i);
 }
 assert.match(css,/\[data-sfi-theme="dark"\]/);
 assert.match(css,/\[data-sfi-theme="light"\]/);
});

test('the live SFI shell loads the shared local design and distinguishes brand from operational colors',()=>{
 const layout=read('src/app/layout.tsx');
 const global=read('src/app/globals.css');
 const field=read('src/app/_ui/sfi/SfiGenerativeDay.css');
 const institution=read('src/app/institution/institution.css');
 assert(layout.includes('data-sfi-theme="dark"'));
 assert(layout.includes('href="/assets/institutional-brand.css"'));
 assert(global.includes('--sfi-display:var(--sfi-font-display)'));
 assert(global.includes('--sfi-screen:var(--sfi-font-sans)'));
 assert(global.includes('--sfi-trace:var(--sfi-font-mono)'));
 assert(field.includes('background:var(--sfi-brand-institution)'));
 assert(field.includes('--sfi-field-gold:var(--sfi-brand-pale)'));
 assert(field.includes('var(--sfi-theme-background)'));
 assert(institution.includes('--editorial-gold:var(--sfi-brand-pale)'));
 assert(institution.includes('var(--sfi-font-display)'));
 assert(institution.includes('var(--sfi-font-sans)'));
 assert(layout.includes("icon: '/icon.svg'"));
 assert(read('src/app/_ui/sfi/SfiGenerativeDay.tsx').includes('src="/icon.svg"'));
});

test('public homepage uses the canonical institutional slogan visibly beneath the title',()=>{
 const home=read('src/app/page.tsx');
 const gateway=read('src/app/_ui/sfi/PublicEntryGateway.tsx');
 const field=read('src/app/_ui/sfi/SfiGenerativeDay.css');
 assert(home.includes('slogan={SFI_PUBLIC_PROFILE.institution.slogan}'));
 assert.match(gateway,/<h1>[\s\S]*?<\/h1>\s*<p className="sfiFieldSlogan">\{slogan\}<\/p>/);
 assert.match(field,/\.sfiFieldSlogan\{[^}]*text-transform:uppercase/);
});
