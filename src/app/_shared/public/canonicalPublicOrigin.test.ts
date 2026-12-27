import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SFI_CANONICAL_IDENTITY_FINGERPRINT, SFI_PUBLIC_PROFILE, SFI_PUBLIC_CONCEPTS } from './institutionProfile';
import { GET as policy } from '../../ai-policy/route';
import { GET as contact } from '../../juan/contact.vcf/route';
import AccessibilityPage from '../../accessibility/page';
import TermsPage from '../../terms/page';
import PrivacyPage from '../../privacy/page';
import { GET as publicEntity } from '../../api/public/route';
import { readFileSync } from 'node:fs';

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


test('institution public definition is the approved research statement, not a claim of scientific validation', async()=>{
 const page=readFileSync('src/app/institution/page.tsx','utf8');
 const profile=SFI_PUBLIC_PROFILE.institution;
 assert.equal(profile.tagline,'Researching complexity, adaptation and uncertainty.');
 for(const paragraph of [
  'The System Friction Institute (SFI) is an independent research institute investigating how complex systems maintain stability, adapt and transform under conditions of uncertainty.',
  'Through mathematical modelling, computational experimentation, empirical observation and formal verification, SFI examines how historical dependence, systemic constraints, environmental disturbances and information limitations shape the behaviour of interconnected systems across physical, social, technological and institutional contexts.',
  'Its research develops theoretical frameworks, analytical methods and instruments for distinguishing what can be observed from what is inferred, predictive relationships from causal explanations, and mathematical consistency from empirical validity.',
  "Rather than treating friction as a universal physical quantity, SFI investigates the conditions under which resistance, persistence and constraint sustain a system's function, limit its adaptation, or contribute to its transformation.",
  "The Institute's mission is not merely to explain how systems change, but to establish the conditions under which those explanations can be measured, reconstructed, independently evaluated and, when necessary, refuted.",
 ])assert(profile.definition.some(value=>value===paragraph),paragraph);
 assert(profile.sfiSftDistinction.includes('System Friction Theory (SFT) is one research programme of SFI'));
 assert(profile.sfiSftDistinction.includes('not a synonym for the Institute'));
 assert(page.includes('Reconstructed public history'));
 assert(page.includes('/api/public/history'));
 assert(page.includes('projectSfiInstitutionHistory'));
 assert(page.includes('No current production operation or external empirical validation is established by this source inventory.'));
 const short='An independent research institute studying complexity, systemic adaptation, uncertainty and the conditions underlying the stability and transformation of interconnected systems.';
 assert.equal(SFI_PUBLIC_PROFILE.institution.primaryDefinition,short);
 const entity=await(await publicEntity()).json();
 assert.equal(entity.data.entity.primaryDefinition,short);
 assert.equal(entity.data.entity.definition.length,5);
 const index=JSON.parse(readFileSync('public/ai-index.json','utf8'));
 assert.equal(index.primary_definition,short);
 for(const file of ['public/llms.txt','public/llms-full.txt'])assert(readFileSync(file,'utf8').includes(short),file);
 assert.equal(SFI_PUBLIC_CONCEPTS.find(x=>x.key==='MIHM')?.name,'Multinode Homeostatic Integral Model');
 assert(!JSON.stringify(SFI_PUBLIC_PROFILE).includes('Integrated Multivariable Homeostasis Framework'));
});

test('public history reconstruction uses documentary evidence, not inferred historical custody',async()=>{
  const {projectSfiInstitutionHistory,SFI_INSTITUTION_HISTORY}=await import('./institutionHistory');
  const legacy={id:'qa-history-old',occurredAt:'2026-02-01T00:00:00Z',title:'QA document',summary:'QA only',epistemicClass:'OBSERVED' as const,sourceType:'github_commit' as const,sourceUrl:'https://example.invalid/document',sourceLabel:'QA public ref'};
  const verified={...legacy,id:'qa-history-new',verifiedAt:'2026-12-25T00:00:00Z',resultEpistemicClass:'DERIVED' as const,nextObservation:'independent outcome'};
  const invalidClock={...legacy,id:'qa-history-invalid',verifiedAt:'2026-01-01T00:00:00Z'};
  const read=projectSfiInstitutionHistory([legacy,verified,invalidClock]);
  assert.equal(read.coverage.milestones,3);
  assert.equal(read.coverage.sourceInspectionTimeRecorded,1);
  assert.equal(read.entries[0].knowledgeTime.now.knownAt,null);
  assert.equal(read.entries[1].knowledgeTime.now.knownAt,'2026-12-25T00:00:00.000Z');
  assert.equal(read.entries[1].knowledgeTime.then.knownAt,null);
  assert.equal(read.entries[1].knowledgeTime.now.recordUpdatedAt,null,'public inspection is not a source-record update');
  assert.equal(read.entries[2].knowledgeTime.now.knownAt,null);
  assert.equal(read.horizon.status,'READ_INCOMPLETE');
  assert.equal(read.horizon.horizonCrossedAt,null);
  assert(read.entries.every(e=>e.passport.authority.mayMintReturn===false&&e.passport.persistence.represented===false));
  assert.equal(read.canonicalGraphPersisted,false);
  assert.equal(read.realityChain.nodes.length,6);
  assert(read.realityChain.edges.every(e=>read.realityChain.nodes.some(n=>n.nodeId===e.sourceNodeId)&&read.realityChain.nodes.some(n=>n.nodeId===e.targetNodeId)));
  assert.equal(projectSfiInstitutionHistory().milestones.length,SFI_INSTITUTION_HISTORY.length);
});

test('reconstructed institutional history preserves observed negative results and the archive day/record-date distinction',async()=>{
  const {projectSfiInstitutionHistory}=await import('./institutionHistory');
  const h=projectSfiInstitutionHistory();
  const negative=h.entries.find(e=>e.milestone.id==='SFI-HIST-20261028-MIHM-NEGATIVE')!;
  assert.equal(negative.milestone.eventTimePrecision,'DAY');
  assert.equal(negative.milestone.occurredAt,'2026-10-28');
  assert.equal(negative.milestone.documentaryRecordAt,'2026-10-30T06:48:30Z');
  assert.equal(negative.knowledgeTime.now.eventAt,null,'date-only observation must not become midnight');
  assert.equal(negative.passport.epistemicState,'DERIVED');
  const failed=h.entries.find(e=>e.milestone.id==='SFI-HIST-20261226-SELF-DEVELOPMENT-ABSTENTION')!;
  assert.match(failed.milestone.outcome??'',/FAILURE_NO_REPAIR_OR_FINAL_RETURN/);
  assert.equal(h.coverage.sourceInspectionTimeNotRecorded>=1,true);
  assert.equal(h.horizon.horizonCrossedAt,null);
  assert.equal(h.coverage.completeInstitutionalRegistry,false);
  assert(h.realityChain.edges.every(e=>h.realityChain.nodes.some(n=>n.nodeId===e.sourceNodeId)&&h.realityChain.nodes.some(n=>n.nodeId===e.targetNodeId)));
});

test('public machine routes preserve the approved institutional identity and historical correction',async()=>{
  const {GET:shortMachine}=await import('../../llms.txt/route');
  const {GET:fullMachine}=await import('../../llms-full.txt/route');
  const {GET:history}=await import('../../api/public/history/route');
  for (const route of [shortMachine,fullMachine]) {
    const body=await (await route()).text();
    assert(body.includes(SFI_PUBLIC_PROFILE.institution.primaryDefinition));
    assert(!body.includes('environment for complex sociotechnical systems'));
  }
  const result=await (await history()).json();
  assert.equal(result.epistemicClass,'DERIVED');
  const historical=result.milestones.find((m:{id:string})=>m.id==='SFI-HIST-20260822-LIVE');
  assert.equal(historical.epistemicClass,'DECLARED');
  assert.equal(historical.previousEpistemicClass,'OBSERVED');
  assert.equal(historical.verifiedAt,undefined);
});

test('public research surfaces expose the external public Method Lab programme without confusing it with institutional access or publications', async()=>{
 const {GET:shortMachine}=await import('../../llms.txt/route');
 const {GET:fullMachine}=await import('../../llms-full.txt/route');
 const hub='https://research.systemfriction.org/';
 for (const route of [shortMachine,fullMachine]) {
   const body=await(await route()).text();
   assert(body.includes(hub+'program/'));
   assert(body.includes(hub+'methodology/'));
   assert(body.includes(origin+'/repository'));
   assert.match(body,/Method Lab.{0,140}(authenticated|governed|internal)/i);
 }
 const entity=await(await publicEntity()).json();
 const {GET:aiIndex}=await import('../../ai-index.json/route');
 const index=await(await aiIndex()).json();
 assert.equal(index.research_hub.home,hub);
 assert.equal(index.research_hub.programme,hub+'program/');
 assert(index.start_here.human.includes(hub));
 assert(index.start_here.human.includes(origin+'/publications'));
 const fallback=JSON.parse(readFileSync('public/ai-index.json','utf8'));
 assert.equal(fallback.research_hub.home,hub);
 assert.equal(fallback.research_hub.programme,hub+'program/');
 for(const file of ['public/llms.txt','public/llms-full.txt'])assert(readFileSync(file,'utf8').includes(hub+'program/'),file);
 const {GET:profile}=await import('../../api/public/institution/route');
 assert.equal((await(await profile()).json()).data.researchHub.programme,hub+'program/');
 assert.equal(entity.data.resources.researchHub,hub);
 assert.equal(entity.data.resources.researchProgramme,hub+'program/');
 assert.equal(entity.data.resources.researchMethods,hub+'methodology/');
 assert.equal(entity.data.resources.publications,origin+'/publications');
 const page=readFileSync('src/app/institution/page.tsx','utf8');
 assert.match(page,/Research &amp; Methods|Research & Methods/);
 assert.match(page,/Method Lab Program/);
 assert.doesNotMatch(page,/programme\.entries\.map/,'current public catalogue belongs to the Hub, not a copied programme list');
 const nav=readFileSync('src/app/_ui/sfi/SfiGenerativeDay.tsx','utf8');
 assert.match(nav,/label:'Research & Methods \(Hub\)'/);
 assert.match(nav,/label:'Method Lab Program'/);
 assert.match(nav,/label:'Publications & records',href:'\/repository'/);
 assert.match(nav,/href:'\/method-lab',access:'signed-in'/);
});
