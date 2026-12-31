import type { Metadata } from 'next';
import { SFI_EDITORIAL_PUBLICATIONS } from '@/memory/publications/editorialContent';
import type { RepositoryObject } from './RepositoryConsole';
import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';
import {
  SFI_CANONICAL_OBJECT_REGISTRY,
  canonicalPublicationDisposition,
  type SfiCanonicalObjectRecord,
} from '@/core/discovery/canonicalObjectRegistry';

const base=SFI_PUBLIC_PROFILE.institution.canonicalUrl;
const institute=SFI_PUBLIC_PROFILE.institution.name;

/** Only existing, explicitly admitted public records; no ledger read or new publication. */
function findPublicRecord(
  key:unknown,
  records:readonly SfiCanonicalObjectRecord[],
  matches:(record:SfiCanonicalObjectRecord,key:string)=>boolean,
):SfiCanonicalObjectRecord|null {
  if(typeof key!=='string'||!key||key.length>240)return null;
  const candidates=records.filter(record=>matches(record,key));
  if(candidates.length!==1)return null;
  const record=candidates[0]!;
  return canonicalPublicationDisposition(record).disposition==='PUBLISH'?record:null;
}

export function publicPublicationRecord(slug:unknown,records:readonly SfiCanonicalObjectRecord[]=SFI_CANONICAL_OBJECT_REGISTRY){
  return findPublicRecord(slug,records,(r,k)=>r.objectType==='PUBLICATION'&&r.slug===k);
}

export function publicRepositoryRecord(key:unknown,records:readonly SfiCanonicalObjectRecord[]=SFI_CANONICAL_OBJECT_REGISTRY){
  return findPublicRecord(key,records,(r,k)=>r.slug===k||r.id===k);
}

export function publicRecordMetadata(record:SfiCanonicalObjectRecord):Metadata|null {
  if(canonicalPublicationDisposition(record).disposition!=='PUBLISH')return null;
  return {
    title:record.title,
    description:record.summary,
    alternates:{canonical:record.canonicalUrl},
    robots:{index:true,follow:true},
    openGraph:{
      type:'article',url:record.canonicalUrl,siteName:institute,
      title:record.title,description:record.summary,
    },
    twitter:{card:'summary',title:record.title,description:record.summary},
  };
}

function indexMetadata(path:string,title:string,description:string):Metadata{
  const url=base+path;
  return {title,description,alternates:{canonical:url},robots:{index:true,follow:true},
    openGraph:{type:'website',url,siteName:institute,title,description},
    twitter:{card:'summary',title,description}};
}

export const repositoryIndexMetadata=indexMetadata('/repository','Repository',
  'SFI institutional repository: canonical objects, publications, provenance, lineage, versions and discovery state in one reconstructible surface.');
export const observatoryIndexMetadata=indexMetadata('/observatory','Observatory',
  'System Friction Institute public observatory: explore the institutional observation surface and its available records.');

/** Same previously admitted public projection used by both the index and each record page. */
export function projectPublicRepositoryObjects():RepositoryObject[]{
  const editorialBySlug=new Map(SFI_EDITORIAL_PUBLICATIONS.map((publication)=>[publication.slug,publication]));

  return SFI_CANONICAL_OBJECT_REGISTRY
    .filter((record)=>canonicalPublicationDisposition(record).disposition==='PUBLISH')
    .map((record)=>{
      const editorial=editorialBySlug.get(record.slug);
      return {
        id:record.id,
        slug:record.slug,
        objectKey:record.objectKey,
        objectType:record.objectType,
        canonicalUrl:record.canonicalUrl,
        title:record.title,
        summary:record.summary,
        epistemicState:record.epistemicState,
        version:record.version,
        language:record.language,
        authors:[...record.authors],
        methods:[...record.methods],
        relatedObjects:[...record.relatedObjects],
        sourceRefs:[...record.sourceRefs],
        evidenceRefs:[...record.evidenceIdentity.refs],
        publicState:record.publicState,
        publicationState:record.publication.state,
        license:record.license,
        createdAt:record.createdAt,
        updatedAt:record.updatedAt,
        limitations:[...record.limitations],
        missing:record.missing.map((item)=>({...item})),
        editorial:editorial?{
          editorialKind:editorial.editorialKind,
          collection:editorial.collection,
          observationKind:editorial.observationKind,
          language:editorial.language,
          series:editorial.series,
          issue:editorial.issue,
          subtitle:editorial.subtitle,
          motto:editorial.motto,
          deck:editorial.deck,
          publishedAt:editorial.publishedAt,
          mediumUrl:editorial.mediumUrl,
          coverImage:editorial.coverImage,
          contentState:editorial.contentState,
          visuals:editorial.visuals.map((visual)=>({...visual})),
          renditions:editorial.renditions.map((rendition)=>({...rendition})),
          sections:editorial.sections.map((section)=>({...section,paragraphs:[...section.paragraphs],items:section.items?[...section.items]:undefined})),
          cadence:editorial.cadence.map((item)=>({...item})),
          domains:[...editorial.domains],
          epistemicBoundary:[...editorial.epistemicBoundary],
          temporalProfile:editorial.temporalProfile?{
            ...editorial.temporalProfile,
            followUpPrompts:[...editorial.temporalProfile.followUpPrompts],
          }:null,
        }:null,
      };
    })
    .sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)||a.title.localeCompare(b.title));
}
