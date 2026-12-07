import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(path, 'utf8');
const paths = [
  'src/lib/public/institutionProfile.ts','src/app/api/public/route.ts','src/app/layout.tsx',
  'src/lib/discovery/crawlerPolicy.ts','src/app/robots.ts','src/app/sitemap.ts',
  'src/app/llms.txt/route.ts','src/app/llms-full.txt/route.ts','src/app/ai-index.json/route.ts',
  'public/llms.txt','public/llms-full.txt','public/ai-index.json','public/robots.txt','src/app/juan/page.tsx'
];
const d = await Promise.all(paths.map(read));
assert.match(d[0],/canonicalUrl: 'https:\/\/www\.systemfriction\.org'/);
assert.match(d[0],/entityId: 'https:\/\/www\.systemfriction\.org\/#sfi'/);
assert.match(d[0],/Integrated Multivariable Homeostasis Framework/);
for (const term of ['MIHM','REALITY_CHAIN','DISCOVERY_MESH','REALITY_PASSPORT','MCDC']) assert.ok(d[0].includes(term),'canonical_term_missing:'+term);
const mcdcIndex = d[0].indexOf('"key": "MCDC"');
assert.ok(mcdcIndex >= 0);
assert.ok(d[0].indexOf('"definition": null', mcdcIndex) > mcdcIndex);
assert.ok(d[0].indexOf('"epistemicState": "NOT_OBSERVED"', mcdcIndex) > mcdcIndex);
assert.match(d[1],/SFI-PUBLIC-ENTITY-1\.0/);
assert.match(d[1],/VERCEL_GIT_COMMIT_SHA/,'public identity must expose runtime source commit when available');
assert.match(d[1],/commitState/,'public identity must type source-commit availability');
assert.match(d[1],/SFI_PUBLIC_CONCEPTS/);
assert.match(d[1],/sameAsEligible: false/);
assert.doesNotMatch(d[1],/SUPABASE_SERVICE_ROLE_KEY|ROOT_ADMIN_SECRET|VERCEL_TOKEN/);
for (const type of ['ResearchOrganization','Person','DefinedTermSet','SoftwareSourceCode','TechArticle']) assert.ok(d[2].includes(type),'schema_type_missing:'+type);
assert.match(d[2],/verifiedSameAs/);
assert.doesNotMatch(d[13],/sameAs:\[LINKEDIN_JUAN\]/);
assert.match(d[3],/\/api\/public/);
assert.match(d[3],/OAI-SearchBot/);
assert.match(d[3],/PerplexityBot/);
assert.match(d[4],/SFI_PUBLIC_PROFILE/);
assert.match(d[5],/juan/);
assert.match(d[5],/api\/public/);
assert.match(d[6],/Language: English/);
assert.match(d[7],/CANONICAL CONCEPTS/);
assert.match(d[8],/core_concepts: SFI_PUBLIC_CONCEPTS/);
assert.match(d[9],/Canonical language: English/);
assert.match(d[10],/Canonical entity and attribution/);
assert.match(d[11],/"language": "en"/);
assert.match(d[11],/https:\/\/www\.systemfriction\.org/);
assert.match(d[12],/User-agent: OAI-SearchBot/);
assert.match(d[12],/User-agent: PerplexityBot/);
assert.match(d[12],/Sitemap: https:\/\/www\.systemfriction\.org\/sitemap\.xml/);
for (const content of [d[9],d[10],d[11]]) assert.doesNotMatch(content,/Language: Spanish|Spanish \(Mexico\)|investigación|eyectores|solicitar una evaluación/i,'canonical_machine_resources_must_be_English');
console.log(JSON.stringify({contract:'SFI-GEO-SOURCE-CONTRACT-1.0',result:'PASS',canonicalHost:'www.systemfriction.org',language:'en',concepts:['MIHM','REALITY_CHAIN','DISCOVERY_MESH','REALITY_PASSPORT'],mcdc:'NOT_OBSERVED',schemaTypes:['ResearchOrganization','Person','DefinedTermSet','SoftwareSourceCode','TechArticle']}));
