import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SFI_CANONICAL_OBJECT_REGISTRY, canonicalPublicationDisposition } from '@/core/discovery/canonicalObjectRegistry';
import { RepositoryConsole, type RepositoryDiscovery } from './RepositoryConsole';
import { publicRepositoryRecord, publicPublicationRecord, publicRecordMetadata, repositoryIndexMetadata, observatoryIndexMetadata, projectPublicRepositoryObjects } from './publicRecordRoute';

const all = SFI_CANONICAL_OBJECT_REGISTRY.filter(r => canonicalPublicationDisposition(r).disposition === 'PUBLISH');
const publications = all.filter(r => r.objectType === 'PUBLICATION');

test('every admitted publication gets its exact stable URL and distinct record metadata; old query IDs resolve to it', () => {
  assert.equal(publications.length,17);
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const record of publications) {
    assert.equal(publicPublicationRecord(record.slug)?.id,record.id);
    assert.equal(publicRepositoryRecord(record.slug)?.id,record.id);
    assert.equal(publicRepositoryRecord(record.id)?.id,record.id);
    const meta=publicRecordMetadata(record);
    assert.equal(meta?.title,record.title);
    assert.equal(meta?.description,record.summary);
    assert.equal(meta?.alternates?.canonical,record.canonicalUrl);
    assert.equal(meta?.openGraph?.url,record.canonicalUrl);
    titles.add(String(meta?.title));descriptions.add(String(meta?.description));
  }
  assert.equal(titles.size,publications.length);
  assert.equal(descriptions.size,publications.length);
  assert.equal(repositoryIndexMetadata.alternates?.canonical,'https://www.systemfriction.org/repository');
  assert.equal(observatoryIndexMetadata.alternates?.canonical,'https://www.systemfriction.org/observatory');
});

test('private, unapproved, unknown, ambiguous, wrong-class and tampered canonical records never produce a publication or metadata', () => {
  const record=publications[0]!;
  const privateRecord=structuredClone(record);
  privateRecord.publicState='PRIVATE';
  privateRecord.eligibility.privacyClass='PRIVATE';
  privateRecord.eligibility.publicEligible=false;
  privateRecord.title='PRIVATE_SECRET_SENTINEL';
  privateRecord.summary='PRIVATE_SECRET_SENTINEL';
  assert.equal(publicPublicationRecord(privateRecord.slug,[privateRecord]),null);
  assert.equal(publicRepositoryRecord(privateRecord.id,[privateRecord]),null);
  assert.equal(publicRecordMetadata(privateRecord),null);
  const blocked=structuredClone(record);blocked.publication.state='APPROVED_FOR_PUBLICATION';
  assert.equal(publicPublicationRecord(blocked.slug,[blocked]),null);
  assert.equal(publicRecordMetadata(blocked),null);
  const forged=structuredClone(record);forged.canonicalUrl='https://evil.invalid/secret';
  assert.equal(publicPublicationRecord(forged.slug,[forged]),null);
  assert.equal(publicRecordMetadata(forged),null);
  assert.equal(publicPublicationRecord('missing-unknown'),null);
  assert.equal(publicRepositoryRecord('missing-unknown'),null);
  assert.equal(publicRepositoryRecord(['a','b']),null);
  assert.equal(publicPublicationRecord(record.slug,[record,record]),null);
  const research=all.find(r=>r.objectType==='PAPER')!;
  assert.equal(publicPublicationRecord(research.slug),null);
  assert.equal(publicRepositoryRecord(research.slug)?.canonicalUrl,research.canonicalUrl);
});

test('SSR reader opens the selected public record with actual content and crawlable canonical links, not another default record', () => {
  const objects=projectPublicRepositoryObjects().filter(record=>record.objectType==='PUBLICATION');
  const item=objects.find(o=>o.id!==objects[0]?.id&&o.editorial?.sections.some(section=>section.paragraphs.length))!;
  assert(item);
  const discovery:RepositoryDiscovery={ownedMachineSurfaceCount:0,channels:[],lifecycle:[],machineLinks:[],crawlerBots:[],trainingReuse:'',publicApiPaths:[]};
  const html=renderToStaticMarkup(createElement(RepositoryConsole,{objects,initialObject:item.slug,discovery,publicReadings:{}}));
  const escape=(x:string)=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#x27;');
  assert(html.includes('<h1 class="repoPassportTitle">'+escape(item.title)+'</h1>'));
  for(const obj of objects)assert(html.includes('href="'+obj.canonicalUrl+'"'),obj.slug);
  const paragraph=item.editorial!.sections.find(s=>s.paragraphs.length)!.paragraphs[0]!;
  assert(html.includes(escape(paragraph)));
  const incomplete=objects.find(o=>!o.editorial?.sections.length);
  if(incomplete){
    const sparse=renderToStaticMarkup(createElement(RepositoryConsole,{objects,initialObject:incomplete.id,discovery,publicReadings:{}}));
    assert(sparse.includes('<h1 class="repoPassportTitle">'+escape(incomplete.title)+'</h1>'));
    assert(sparse.includes(escape(incomplete.summary)));
    assert(sparse.includes('NOT MATERIALIZED')||sparse.includes('Published document'));
  }
});
