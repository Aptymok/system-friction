import assert from 'node:assert/strict';
const base = (process.env.SFI_GEO_BASE_URL || 'https://www.systemfriction.org').replace(/\/$/,'');
const startedAt = new Date().toISOString();
const observations = [];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve,ms));
async function observe(path, accept, ready, attempts=12) {
  let last = null;
  for (let i=0;i<attempts;i++) {
    const response = await fetch(new URL(path,base), { redirect:'follow', cache:'no-store', headers:{accept,'user-agent':'SFI-GEO-BENCHMARK-2026/1.0'}, signal:AbortSignal.timeout(18000) });
    const body = await response.text();
    last = {status:response.status,body,url:response.url,headers:Object.fromEntries(response.headers.entries())};
    observations.push({path,status:last.status,finalUrl:last.url,bytes:Buffer.byteLength(body),attempt:i+1});
    if (!ready || ready(last)) return last;
    if (i<attempts-1) await delay(10000);
  }
  return last;
}
async function main() {
  const home = await observe('/', 'text/html', x=>x.status===200&&x.body.includes('https://www.systemfriction.org/#sfi'));
  assert.equal(home.status,200,'PUBLIC_HOME_UNAVAILABLE');
  assert.match(home.body,/<html[^>]+lang="en"/i,'PUBLIC_HTML_LANGUAGE_NOT_EN');
  assert.match(home.body,/<link[^>]+rel="canonical"[^>]+href="https:\/\/www\.systemfriction\.org\/?"/i,'CANONICAL_LINK_MISSING_OR_WRONG');
  const api = await observe('/api/public','application/json',x=>x.status===200&&x.body.includes('SFI-PUBLIC-ENTITY-1.0'));
  assert.equal(api.status,200,'PUBLIC_ENTITY_API_UNAVAILABLE');
  const entity = JSON.parse(api.body);
  assert.equal(entity.ok,true);assert.equal(entity.data.language,'en');assert.equal(entity.data.entity.name,'System Friction Institute');
  assert.equal(entity.data.entity.canonicalUrl,base);assert.equal(entity.data.founder.name,'Juan Antonio Marín Liera');
  for(const key of ['MIHM','REALITY_CHAIN','DISCOVERY_MESH','REALITY_PASSPORT']) assert.ok(entity.data.concepts.some(x=>x.key===key&&x.definition),'CONCEPT_MISSING:'+key);
  assert.ok(entity.data.concepts.some(x=>x.key==='MCDC'&&x.epistemicState==='NOT_OBSERVED'&&x.definition===null));
  for(const concept of entity.data.concepts.filter(x=>x.definition)){assert.equal(concept.epistemicState,'DECLARED');assert.ok(concept.sourceRefs.length>0,'PUBLIC_CONCEPT_WITHOUT_SOURCE_REFS:'+concept.key);}
  const [short,full,index,robots,sitemap]=await Promise.all([
    observe('/llms.txt','text/plain',x=>x.status===200&&x.body.includes('Canonical language: English')),
    observe('/llms-full.txt','text/plain',x=>x.status===200&&x.body.includes('CANONICAL ENTITY AND ATTRIBUTION')),
    observe('/ai-index.json','application/json',x=>x.status===200&&x.body.includes('www.systemfriction.org')),
    observe('/robots.txt','text/plain',x=>x.status===200&&x.body.includes('OAI-SearchBot')),
    observe('/sitemap.xml','application/xml',x=>x.status===200&&x.body.includes('www.systemfriction.org')),
  ]);
  for(const [name,value] of [['llms',short],['llmsFull',full],['aiIndex',index],['robots',robots],['sitemap',sitemap]]) assert.equal(value.status,200,name.toUpperCase()+'_UNAVAILABLE');
  const machineIndex=JSON.parse(index.body);assert.equal(machineIndex.language,'en');assert.equal(machineIndex.canonical_url,base);assert.equal(machineIndex.founder.name,'Juan Antonio Marín Liera');
  assert.match(short.body,/MCDC: NOT_OBSERVED/i);assert.match(full.body,/MCDC: NOT_OBSERVED/i);
  assert.match(robots.body,/Allow:\s*\/api\/public/im);assert.match(robots.body,/Disallow:\s*\/api\//im);
  assert.match(robots.body,/User-agent:\s*OAI-SearchBot/im);assert.match(robots.body,/User-agent:\s*PerplexityBot/im);
  assert.match(sitemap.body,/<loc>https:\/\/www\.systemfriction\.org\/api\/public<\/loc>/);assert.match(sitemap.body,/<loc>https:\/\/www\.systemfriction\.org\/juan<\/loc>/);
  const scripts=[...home.body.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>{try{return JSON.parse(m[1]);}catch{return null;}}).filter(Boolean);
  const graph=scripts.flatMap(x=>Array.isArray(x['@graph'])?x['@graph']:[x]);
  for(const type of ['ResearchOrganization','Person','DefinedTermSet','SoftwareSourceCode','TechArticle']) assert.ok(graph.some(x=>x['@type']===type),'JSONLD_TYPE_MISSING:'+type);
  const org=graph.find(x=>x['@type']==='ResearchOrganization');assert.equal(org['@id'],entity.data.entity.entityId);
  const sameAs=org.sameAs??[];assert.deepEqual(sameAs,machineIndex.verified_same_as??sameAs);
  for(const [name,body] of [['llms',short.body],['llmsFull',full.body],['aiIndex',index.body]]) assert.doesNotMatch(body,/Language: Spanish|Spanish \(Mexico\)|investigación|eyectores|solicitar una evaluación/i,'SPANISH_MIX_IN_'+name);
  console.log(JSON.stringify({contract:'SFI-GEO-BENCHMARK-2026',observation:'LIVE_PUBLIC_NETWORK',startedAt,completedAt:new Date().toISOString(),canonicalHost:new URL(base).host,entityDisambiguation:'STRUCTURE_PRESENT',founderAttribution:'STRUCTURE_PRESENT',claimToEvidence:'SOURCE_REFS_PRESENT_FOR_DEFINED_CONCEPTS',mcdc:'NOT_OBSERVED_PRESERVED',schemaTypes:['ResearchOrganization','Person','DefinedTermSet','SoftwareSourceCode','TechArticle'],observations,externalLlmQueryScores:'NOT_OBSERVED — requires independent model runs',result:'PASS'}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
