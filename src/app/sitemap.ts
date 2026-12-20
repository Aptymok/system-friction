import type { MetadataRoute } from 'next';
import { discoverySitemapEntries } from '@/core/discovery/discoveryEmitter';
import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';

const BASE=SFI_PUBLIC_PROFILE.institution.canonicalUrl;

export default function sitemap():MetadataRoute.Sitemap{
  const publicSurfaces=['','repository','observatory','privacy','terms','accessibility','juan'].map((path)=>({
    url:`${BASE}/${path}`.replace(/\/$/,''),
    lastModified:new Date(),
    changeFrequency:'daily' as const,
    priority:path?0.7:1,
  }));

  const machine=['llms.txt','llms-full.txt','ai-index.json','api/public','ai-policy','field-schema.json','feed.xml','feed.atom','feed.json'].map((path)=>({
    url:`${BASE}/${path}`,
    lastModified:new Date(),
    changeFrequency:'daily' as const,
    priority:0.7,
  }));

  return [...publicSurfaces,...machine,...discoverySitemapEntries()];
}
