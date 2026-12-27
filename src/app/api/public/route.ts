import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import { NextResponse } from 'next/server';
import { SFI_PUBLIC_CONCEPTS, SFI_PUBLIC_FOUNDER, SFI_PUBLIC_PROFILE, SFI_PUBLICATION_ARTICLE, SFI_EXTERNAL_IDENTITY_NODES } from '@/app/_shared/public/institutionProfile';
export const dynamic = 'force-dynamic';
const BASE = SFI_PUBLIC_PROFILE.institution.canonicalUrl;
export async function GET() {
  const data = {
    contract: 'SFI-PUBLIC-ENTITY-1.0',
    language: 'en',
    generatedAt: new Date().toISOString(),
    source: {
      repository: 'https://github.com/Aptymok/system-friction',
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      commitState: process.env.VERCEL_GIT_COMMIT_SHA ? 'OBSERVED_RUNTIME_METADATA' : 'NOT_OBSERVED',
    },
    entity: {
      name: SFI_PUBLIC_PROFILE.institution.name,
      abbreviation: SFI_PUBLIC_PROFILE.institution.abbreviation,
      canonicalUrl: BASE,
      entityId: SFI_PUBLIC_PROFILE.institution.entityId,
      type: SFI_PUBLIC_PROFILE.institution.type,
      primaryDefinition: SFI_PUBLIC_PROFILE.institution.primaryDefinition,
      tagline: SFI_PUBLIC_PROFILE.institution.tagline,
      definition: SFI_PUBLIC_PROFILE.institution.definition,
      sfiSftDistinction: SFI_PUBLIC_PROFILE.institution.sfiSftDistinction,
      operationalDefinition: SFI_PUBLIC_PROFILE.institution.operationalDefinition,
      canonicalQuestion: SFI_PUBLIC_PROFILE.institution.canonicalQuestion,
      disambiguation: 'This record identifies System Friction Institute (SFI), the independent research institute at the canonical domain. It does not refer to generic system friction as a concept or to similarly named organizations.',
    },
    founder: SFI_PUBLIC_FOUNDER,
    observableProgramme: SFI_PUBLIC_PROFILE.observableProgramme,
    researchHub: SFI_RESEARCH_HUB,
    concepts: SFI_PUBLIC_CONCEPTS.map((concept) => ({ ...concept, sourceRefs: concept.sourceRefs.map((path) => 'https://github.com/Aptymok/system-friction/blob/main/' + path) })),
    publication: SFI_PUBLICATION_ARTICLE,
    controlledAssets: SFI_EXTERNAL_IDENTITY_NODES.filter((node) => node.state === 'VERIFIED').map((node) => ({ name: node.key, url: node.url, relationship: node.relationship, epistemicState: 'OBSERVED', sameAsEligible: false })),
    resources: { researchHub: SFI_RESEARCH_HUB.home, researchProgramme: SFI_RESEARCH_HUB.programme, researchMethods: SFI_RESEARCH_HUB.methodology, publications: BASE + '/publications', publicEntity: BASE + '/api/public', institutionalProfile: BASE + '/api/public/institution', publicHistory: BASE + '/api/public/history', llms: BASE + '/llms.txt', llmsFull: BASE + '/llms-full.txt', aiIndex: BASE + '/ai-index.json', sitemap: BASE + '/sitemap.xml', robots: BASE + '/robots.txt', openapi: BASE + '/openapi.json', repository: 'https://github.com/Aptymok/system-friction' },
    epistemicPolicy: SFI_PUBLIC_PROFILE.invariants,
    boundaries: { repositoryControlIsNotInstitutionalSameAs: true, publicationIsNotPeerReview: true, runtimeCapabilityIsNotExternalValidation: true, mcdcDefinitionNotObserved: true, missingDefinitionsMustNotBeInferred: true },
  };
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'public, max-age=900, stale-while-revalidate=300' } });
}
