export const SFI_DISCOVERY_CRAWLER_POLICY_CONTRACT = 'SFI-DISCOVERY-CRAWLER-POLICY-1.1' as const;

export const SFI_PUBLIC_DISCOVERY_PATHS = Object.freeze([
  '/',
  '/observatory',
  '/repository',
  '/publications',
  '/publications/',
  '/research/',
  '/feed.xml',
  '/feed.atom',
  '/feed.json',
  '/llms.txt',
  '/llms-full.txt',
  '/ai-index.json',
  '/ai-policy',
  '/field-schema.json',
  '/openapi.json',
  '/api/external/v1/manifest',
  '/api/public',
  '/api/public/institution',
  '/api/public/history',
] as const);

export const SFI_PUBLIC_DISCOVERY_API_PATHS = Object.freeze([
  '/api/external/v1/manifest',
  '/api/public',
  '/api/public/institution',
  '/api/public/history',
] as const);

export const SFI_PRIVATE_DISCOVERY_PREFIXES = Object.freeze([
  '/root',
  '/method-lab',
  '/login',
  '/api/',
  '/api/root',
  '/api/oauth',
  '/api/external/v1/observe',
  '/api/external/v1/propose',
  '/api/external/v1/execute',
  '/api/external/v1/lab',
  '/api/external/v1/result',
  '/api/external/v1/cognitive',
  '/api/external/v1/cases',
] as const);

export const SFI_SEARCH_DISCOVERY_BOTS = Object.freeze([
  'Googlebot',
  'Bingbot',
  'OAI-SearchBot',
  'PerplexityBot',
] as const);

export const SFI_TRAINING_REUSE_BOTS = Object.freeze([
  'GPTBot',
  'CCBot',
  'ClaudeBot',
  'Google-Extended',
] as const);

export const SFI_DISCOVERY_CRAWLER_POLICY = Object.freeze({
  contract: SFI_DISCOVERY_CRAWLER_POLICY_CONTRACT,
  searchDiscovery: {
    state: 'ALLOWED_PUBLIC_ONLY' as const,
    bots: SFI_SEARCH_DISCOVERY_BOTS,
    allow: SFI_PUBLIC_DISCOVERY_PATHS,
    publicApiAllowlist: SFI_PUBLIC_DISCOVERY_API_PATHS,
    disallow: SFI_PRIVATE_DISCOVERY_PREFIXES,
    purpose: 'Permit search/retrieval discovery of already-public SFI canonical representations while keeping the API surface deny-by-default.',
  },
  modelTrainingDataReuse: {
    state: 'DISALLOWED_BY_POLICY' as const,
    bots: SFI_TRAINING_REUSE_BOTS,
    disallow: ['/'] as const,
    purpose: 'Discovery permission is not blanket permission for model training or bulk data reuse.',
  },
  private: {
    state: 'NEVER_PUBLIC_DISCOVERY' as const,
    prefixes: SFI_PRIVATE_DISCOVERY_PREFIXES,
  },
  authorityBoundary: {
    crawlerAccessIsNotPublicationAuthority: true,
    crawlerAccessIsNotCanon: true,
    crawlerAccessIsNotTrainingConsent: true,
    apiDiscoveryIsAllowlistedOnly: true,
    privateMaterialNeverPromotedByCrawlerPolicy: true,
  },
});

export function sfiRobotsRules() {
  // robots.txt matches Allow rules by prefix unless anchored. Without '$',
  // /api/public would allow crawling arbitrary descendants, including write
  // endpoints. Only the explicitly listed public GET resources are exceptions.
  const allow = SFI_PUBLIC_DISCOVERY_PATHS.map((path) =>
    path.startsWith('/api/') ? `${path}$` : path,
  );
  return [
    {
      userAgent: '*',
      allow: [...allow],
      disallow: [...SFI_PRIVATE_DISCOVERY_PREFIXES],
    },
    {
      userAgent: [...SFI_SEARCH_DISCOVERY_BOTS],
      allow: [...allow],
      disallow: [...SFI_PRIVATE_DISCOVERY_PREFIXES],
    },
    {
      userAgent: [...SFI_TRAINING_REUSE_BOTS],
      disallow: ['/'],
    },
  ];
}
