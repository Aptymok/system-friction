import type { MetadataRoute } from 'next';
import { sfiRobotsRules } from '@/core/discovery/crawlerPolicy';
import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';

const BASE = SFI_PUBLIC_PROFILE.institution.canonicalUrl;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: sfiRobotsRules(),
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
