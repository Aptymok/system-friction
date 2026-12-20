export const SFI_ENTITY_COHERENCE_CONTRACT = 'SFI-ENTITY-COHERENCE-1.0' as const;

export const SFI_CANONICAL_IDENTITY_FINGERPRINT = Object.freeze({
  name: 'System Friction Institute',
  abbreviation: 'SFI',
  canonicalUrl: 'https://www.systemfriction.org',
  entityId: 'https://www.systemfriction.org/#sfi',
  preferredHandle: 'systemfriction',
  secondaryHandle: 'systemfrictioninstitute',
  avoidName: 'Systemic Friction Institute',
});

export type SfiExternalIdentityState = 'UNCLAIMED' | 'CLAIMED' | 'VERIFIED' | 'DEGRADED' | 'LOST';
export type SfiExternalIdentityClass = 'INSTITUTION_PROFILE' | 'CONTROLLED_ASSET' | 'RELATED_PERSON';

export type SfiExternalIdentityNode = Readonly<{
  key: string;
  url: string;
  state: SfiExternalIdentityState;
  identityClass: SfiExternalIdentityClass;
  relationship: string;
}>;

export const SFI_EXTERNAL_IDENTITY_NODES = Object.freeze([
  {
    key: 'github-repository',
    url: 'https://github.com/Aptymok/system-friction',
    state: 'VERIFIED',
    identityClass: 'CONTROLLED_ASSET',
    relationship: 'CONTROLLED_SOFTWARE_SOURCE_ASSET',
  },
  {
    key: 'medium-profile',
    url: 'https://medium.com/@systemfriction',
    state: 'CLAIMED',
    identityClass: 'INSTITUTION_PROFILE',
    relationship: 'EXTERNAL_DISTRIBUTION_PROFILE',
  },
  {
    key: 'linkedin-person-reference',
    url: 'https://es.linkedin.com/posts/juanliera_en-febrero-escrib%C3%AD-que-la-resiliencia-real-activity-7462671453969104896-xsQt',
    state: 'CLAIMED',
    identityClass: 'RELATED_PERSON',
    relationship: 'RELATED_PERSON_PUBLIC_REFERENCE',
  },
] satisfies readonly SfiExternalIdentityNode[]);

export const SFI_DISAMBIGUATION_RISKS = Object.freeze([
  {
    key: 'systemic-friction-institute',
    name: 'Systemic Friction Institute, Inc',
    url: 'https://www.systemfrictioninstitute.com/',
    classification: 'COLLISION_CANDIDATE / DISAMBIGUATION_RISK',
    observedCollision: false,
  },
] as const);

export type SfiSameAsDisposition = Readonly<{
  eligible: boolean;
  reason: 'ELIGIBLE' | 'STATE_NOT_VERIFIED' | 'NOT_ENTITY_EQUIVALENT' | 'INVALID_EXTERNAL_URL' | 'SELF_CANONICAL_URL';
}>;

function normalizedExternalUrl(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    parsed.hash = '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function institutionalSameAsDisposition(node: SfiExternalIdentityNode): SfiSameAsDisposition {
  if (node.state !== 'VERIFIED') return { eligible: false, reason: 'STATE_NOT_VERIFIED' };
  if (node.identityClass !== 'INSTITUTION_PROFILE') return { eligible: false, reason: 'NOT_ENTITY_EQUIVALENT' };

  const normalized = normalizedExternalUrl(node.url);
  if (!normalized) return { eligible: false, reason: 'INVALID_EXTERNAL_URL' };

  const canonical = normalizedExternalUrl(SFI_CANONICAL_IDENTITY_FINGERPRINT.canonicalUrl);
  if (normalized === canonical) return { eligible: false, reason: 'SELF_CANONICAL_URL' };

  return { eligible: true, reason: 'ELIGIBLE' };
}

export function verifiedInstitutionSameAs(
  nodes: readonly SfiExternalIdentityNode[] = SFI_EXTERNAL_IDENTITY_NODES,
): readonly string[] {
  const eligible = nodes
    .filter((node) => institutionalSameAsDisposition(node).eligible)
    .map((node) => normalizedExternalUrl(node.url))
    .filter((value): value is string => Boolean(value));

  return Object.freeze([...new Set(eligible)].sort());
}

const VERIFIED_INSTITUTION_SAME_AS = verifiedInstitutionSameAs();

export const SFI_PUBLIC_FOUNDER = Object.freeze({
  "name": "Juan Antonio Marín Liera",
  "role": "Founder",
  "title": "Founder and accountable human governor",
  "affiliation": "System Friction Institute",
  "url": "https://www.systemfriction.org/juan"
});
export const SFI_PUBLICATION_ARTICLE = Object.freeze({
  "title": "Institutional Reality as a Correctible Evidence Chain",
  "doi": "10.5281/zenodo.24298387",
  "url": "https://doi.org/10.5281/zenodo.24298387",
  "publishedAt": "2026-11-17T01:09:08Z",
  "language": "en",
  "status": "AUTHOR_APPROVED_WORKING_PAPER_NOT_PEER_REVIEWED",
  "independentResolverVerification": "NOT_OBSERVED",
  "pdfUrl": "https://raw.githubusercontent.com/Aptymok/SFI-RESEARCH-HUB/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/Reality_Chain.pdf",
  "license": "https://creativecommons.org/licenses/by/4.0/",
  "description": "Author-approved methodological working paper. H1–H4 remain untested; independent comparison, peer review and external empirical RETURN are not observed."
});
export const SFI_PUBLIC_CONCEPTS = Object.freeze([
  {
    "key": "MIHM",
    "name": "Integrated Multivariable Homeostasis Framework",
    "definition": "A structural framework for representing nodes, relations, capacity, friction and homeostatic conditions while preserving missing variables and epistemic distinctions. Its presence in code or a declared method contract is not evidence of universal predictive validity.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "public/ai-index.json",
      "public/llms-full.txt",
      "src/app/_shared/public/institutionProfile.ts"
    ]
  },
  {
    "key": "REALITY_CHAIN",
    "name": "Reality Chain",
    "definition": "The reconstructable path from the real world through signal, observation, evidence, inference, authority, execution and RETURN. It preserves chronology, provenance and the distinction between a claim, an authorized action and the outcome returned by reality.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "src/app/_ui/sfi/PublicInstrumentSurface.tsx",
      "src/core/graph/realityChainProjection.ts"
    ]
  },
  {
    "key": "DISCOVERY_MESH",
    "name": "Discovery Mesh",
    "definition": "SFI's institutional discovery layer for canonical public objects. It distinguishes exposure, discovery, recognition, interaction, relation, propagation, PULL and RETURN, and does not infer an external stage without admissible evidence.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "src/core/discovery/discoveryMesh.ts",
      "src/core/discovery/canonicalObjectRegistry.ts",
      "docs/program/workstreams/WS-03-DISCOVERY-MESH.md"
    ]
  },
  {
    "key": "REALITY_PASSPORT",
    "name": "Reality Passport",
    "definition": "A case-level reconstruction view that organizes what was knowable at a historical cutoff, including source, provenance, temporal state, authority, execution and RETURN. Its implementation does not imply complete coverage or empirical validation for every case.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "src/core/graph/realityChainProjection.ts",
      "src/core/graph/knowledgeTimeContrast.ts"
    ]
  },
  {
    "key": "MCDC",
    "name": "MCDC",
    "definition": null,
    "epistemicState": "NOT_OBSERVED",
    "sourceRefs": [],
    "note": "No canonical expansion or definition was found in the current indexed repository sources. SFI must not infer or publish an expansion until its canonical definition is identified."
  }
] as const);

export const SFI_PUBLIC_PROFILE = {
  contract: 'SFI-PUBLIC-INSTITUTION-PROFILE-1.0',
  generatedFrom: ['README.md', 'public/ai-index.json', 'src/app/api/external/v1/manifest/route.ts', 'public GitHub history'],
  institution: {
    name: SFI_CANONICAL_IDENTITY_FINGERPRINT.name,
    abbreviation: SFI_CANONICAL_IDENTITY_FINGERPRINT.abbreviation,
    canonicalUrl: SFI_CANONICAL_IDENTITY_FINGERPRINT.canonicalUrl,
    entityId: SFI_CANONICAL_IDENTITY_FINGERPRINT.entityId,
    verifiedSameAs: VERIFIED_INSTITUTION_SAME_AS,
    type: 'independent structural-field research institute',
    slogan: 'Nothing acts alone. Reality answers back.',
    socialImage: '/og/sfi-editorial/reality-answers-back.jpg',
    socialImages: [
      { url: '/og/sfi-editorial/reality-answers-back.jpg', title: 'Reality answers back', alt: 'SFI editorial illustration of Manhattan as an interconnected conceptual field; not measured data' },
      { url: '/og/sfi-editorial/world-we-see.jpg', title: 'The world we see', alt: 'SFI editorial illustration of an ordinary Manhattan avenue at dawn; artistic interpretation' },
      { url: '/og/sfi-editorial/what-remains-unseen.jpg', title: 'What remains unseen', alt: 'SFI editorial illustration of an urban intersection with conceptual relations; not measured data' },
    ],
    primaryDefinition: 'System Friction Institute makes visible the friction that systems learn to normalize.',
    operationalDefinition: 'An evidence-governed instrument for observing a signal inside a changing field, proposing a minimal intervention and learning from the documented difference between prediction and outcome.',
    canonicalQuestion: 'What structural configuration of a signal, under what world state and field conditions, produces particular patterns of propagation, persistence, transformation or disappearance?',
  },
  operatingPrinciple: 'Observation, evidence, inference, authorization, execution, return and memory remain distinguishable and traceable.',
  instruments: [
    { key: 'MIHM', name: 'Integrated Multivariable Homeostasis Framework', role: 'Structural measurement and friction/homeostasis conditions with explicit evidence and missing-data handling.' },
    { key: 'MOP-H', name: 'Minimal Observation and Perturbation Protocol', role: 'Governed minimal-intervention hypothesis, return preservation and later comparison against T0.' },
    { key: 'WorldSpect', name: 'World Spectrum Observation', role: 'Persist world-state snapshots, source health, confidence and longitudinal domain observations.' },
    { key: 'World Vector', name: 'World Vector', role: 'Represent current domain values, tensions, dominant signals and observed context.' },
    { key: 'AMV', name: 'Adaptive Meta-Observer', role: 'Accumulate signal measurements, evidence, provisional predictions, interventions, outcomes and governed learning.' },
    { key: 'Atlas', name: 'Atlas / SFI Reference Bank', role: 'Normalize observable cases and connect evidence, prediction-at-T0, outcomes and model versions.' },
    { key: 'Cognitive Twin', name: 'Cognitive Twin', role: 'Governed longitudinal reconstruction, interpretation and proposal layer; not autonomous institutional authority.' },
    { key: 'Method Lab', name: 'Method Lab', role: 'Governed experimental and simulation environment that preserves SIMULATED/DERIVED apart from OBSERVED/VERIFIED_CONTRAST.' },
  ],
  lifecycle: [
    'OBSERVATION',
    'EVIDENCE',
    'INFERENCE',
    'HYPOTHESIS / PREDICTION',
    'METHOD LAB / MINIMAL INTERVENTION',
    'PROPOSAL',
    'ROOT AUTHORIZATION',
    'EXECUTION',
    'RETURN / OUTCOME',
    'REALITY CALIBRATION',
    'GOVERNED MEMORY',
  ],
  epistemicClasses: ['OBSERVED', 'DECLARED', 'DERIVED', 'INFERRED', 'PROJECTED', 'SIMULATED', 'WEAK_SIGNAL', 'MISSING', 'ARCHIVED'],
  invariants: [
    'MISSING remains MISSING; absence is not converted to zero.',
    'MODEL OUTPUT is not OBSERVATION.',
    'SIMULATION is not OBSERVATION.',
    'RELATION is not CAUSALITY.',
    'PUBLICATION or ENGAGEMENT is not validation.',
    'GOVERNANCE is not truth.',
    'Cognitive Twin proposal is not institutional authorization.',
    'Canonical promotion requires the applicable governed authority.',
  ],
  publicSurfaces: [
    { path: '/', role: 'Institutional public threshold and entry membrane' },
    { path: '/observatory', role: 'Live field observation, sources, hypotheses, trajectory and contrast' },
    { path: '/repository', role: 'Unified institutional memory: canonical objects, publications, provenance, lineage and discovery state' },
    { path: '/privacy', role: 'Privacy and external-agent data policy' },
    { path: '/juan', role: 'Founder identity and institutional attribution' },
  ],
  externalAi: {
    discovery: '/api/external/v1/manifest',
    openapi: '/openapi.json',
    console: '/api/external/v1/console',
    operations: ['observe', 'propose', 'execute', 'lab'],
    authentication: 'X-SFI-Token or Bearer token with explicit scopes',
    governance: 'External agents may operate only inside their granted scopes; ROOT approval and canonical promotion remain separate governed decisions.',
  },
  machineResources: ['/llms.txt', '/llms-full.txt', '/ai-index.json', '/api/public', '/field-schema.json', '/openapi.json', '/api/external/v1/manifest', '/api/public/history'],
  calibration: {
    minimumClosedCasesDeclaredByCurrentPublicIndex: 30,
    automaticActiveModelMutation: false,
    promotionAuthority: 'ROOT explicit human confirmation',
    note: 'The threshold is a declared calibration contract, not evidence that 30 eligible cases are already closed.',
  },
} as const;