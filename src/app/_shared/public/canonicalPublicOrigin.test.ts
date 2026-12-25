import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SFI_CANONICAL_IDENTITY_FINGERPRINT } from './institutionProfile';
import { GET as policy } from '../../ai-policy/route';
import { GET as contact } from '../../juan/contact.vcf/route';
import AccessibilityPage from '../../accessibility/page';
import TermsPage from '../../terms/page';
import PrivacyPage from '../../privacy/page';

const origin='https://www.systemfriction.org';

test('public machine policy and vCard consistently emit the existing canonical HTTPS origin',async()=>{
 assert.equal(SFI_CANONICAL_IDENTITY_FINGERPRINT.canonicalUrl,origin);
 const text=await (await policy()).text();
 assert(text.includes(`${origin}/api/external/v1/manifest`));
 assert(text.includes(`${origin}/api/mcp/public`));
 const vcard=await contact().text();
 assert(vcard.includes(`URL;TYPE=work:${origin}\n`));
 assert(vcard.includes(`URL;TYPE=profile:${origin}/juan\n`));
});

test('human-facing canonical labels agree with the public metadata origin',()=>{
 for(const [Component,path] of [[AccessibilityPage,'/accessibility'],[TermsPage,'/terms'],[PrivacyPage,'/privacy']] as const){
  const html=renderToStaticMarkup(createElement(Component));
  assert(html.includes(`Canonical: ${origin}${path}`));
 }
});
