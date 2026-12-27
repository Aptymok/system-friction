import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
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
    "name": "Multinode Homeostatic Integral Model",
    "definition": "MIHM is the Multinode Homeostatic Integral Model; the foundational programme names the parent in Spanish as Modelo Integral Homeostático Multinodo. It is a structural framework for representing bounded system state, relations, evidence, constraints and responses to perturbations. The separately versioned CIMPS 2026 submission is an application, not authority over the parent. Neither presence in code nor conference submission establishes universal predictive validity.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "docs/research/SFI-MIHM-FOUNDATION-RESEARCH-PROGRAM-001.md",
      "src/methods/mihm/methodologyRegistry.ts",
      "src/app/_shared/public/institutionProfile.ts"
    ]
  },
  {
    "key": "REALITY_CHAIN",
    "name": "Reality Chain",
    "definition": "The reconstructable path from the real world through signal, observation, evidence, inference, authority, execution and RETURN. It preserves chronology, provenance and the distinction between a claim, an authorized action and the outcome returned by reality.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "src/app/_ui/sfi/RealityChainWorkbench.tsx",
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
    "key": "RECONSTRUCTION_HORIZON",
    "name": "Reconstruction Horizon",
    "definition": "The boundary at which an episode can no longer be reconstructed from recoverable and verifiable evidence. SFI's optional case episode reconstruction exposes current retained records, source verification, missing references and removal receipts; it does not infer an exact loss time or historic actor access. A client can explicitly deposit private source material and request REBUILD without rewriting earlier knowledge. MISSING remains explicit when evidence cannot be recovered.",
    "epistemicState": "DECLARED",
    "sourceRefs": [
      "src/core/case-platform/temporalProvenance.ts",
      "src/core/case-platform/episodeReconstruction.ts",
      "src/core/case-platform/episodeSourceDeposit.ts"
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
    type: 'independent research institute',
    slogan: 'Nothing acts alone. Reality answers back.',
    socialImage: '/og/sfi-editorial/reality-answers-back.jpg',
    socialImages: [
      { url: '/og/sfi-editorial/reality-answers-back.jpg', title: 'Reality answers back', alt: 'SFI editorial illustration of Manhattan as an interconnected conceptual field; not measured data' },
      { url: '/og/sfi-editorial/world-we-see.jpg', title: 'The world we see', alt: 'SFI editorial illustration of an ordinary Manhattan avenue at dawn; artistic interpretation' },
      { url: '/og/sfi-editorial/what-remains-unseen.jpg', title: 'What remains unseen', alt: 'SFI editorial illustration of an urban intersection with conceptual relations; not measured data' },
    ],
    tagline: "Researching complexity, adaptation and uncertainty.",
    primaryDefinition: "An independent research institute studying complexity, systemic adaptation, uncertainty and the conditions underlying the stability and transformation of interconnected systems.",
    definition: [
      "The System Friction Institute (SFI) is an independent research institute investigating how complex systems maintain stability, adapt and transform under conditions of uncertainty.",
      "Through mathematical modelling, computational experimentation, empirical observation and formal verification, SFI examines how historical dependence, systemic constraints, environmental disturbances and information limitations shape the behaviour of interconnected systems across physical, social, technological and institutional contexts.",
      "Its research develops theoretical frameworks, analytical methods and instruments for distinguishing what can be observed from what is inferred, predictive relationships from causal explanations, and mathematical consistency from empirical validity.",
      "Rather than treating friction as a universal physical quantity, SFI investigates the conditions under which resistance, persistence and constraint sustain a system's function, limit its adaptation, or contribute to its transformation.",
      "The Institute's mission is not merely to explain how systems change, but to establish the conditions under which those explanations can be measured, reconstructed, independently evaluated and, when necessary, refuted."
    ],
    sfiSftDistinction: "System Friction Theory (SFT) is one research programme of SFI, not a synonym for the Institute. SFT is a working scientific framework: its hypotheses may be supported, revised or refuted. The Institute must remain capable of research even if a hypothesis or theory fails.",
    operationalDefinition: 'SFI develops evidence-governed instruments for observing signals within changing fields, testing bounded interventions and contrasting documented outcomes with predictions.',
    canonicalQuestion: 'What structural configuration of a signal, under what world state and field conditions, produces particular patterns of propagation, persistence, transformation or disappearance?',
  },
  researchHub: SFI_RESEARCH_HUB,
  /** Historical public documentary overview; not the current public research catalogue or a registry of live runtime results. */
  observableProgramme: {
    "title": "An observable research and institutional work programme",
    "authority": "SFI-00 · Control Room; existing workstream owners. SFI-08 is designated to provide independent assurance; no independent sign-off is inferred here.",
    "asOf": "2026-12-25",
    "sourceHead": "3c7b3d5478f100389d3b23190b1f83c402498927",
    "programme": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/program/SFI-MASTER-PROGRAM.md",
    "queue": "https://github.com/Aptymok/system-friction/issues/899",
    "statusRule": "Dated documentary source snapshot, not live operational telemetry. A declared instrument, implementation, executed test, production observation and independently reviewed empirical validation are distinct. None establishes the latter by itself.",
    "entries": [
      {
        "title": "System Friction Theory and MIHM",
        "owner": "Institutional science authority / Method Lab",
        "question": "Can a bounded system's viability, loss and recovery under perturbation be measured better than competent conventional alternatives?",
        "instruments": [
          "MIHM",
          "MIHM-T",
          "PPOI",
          "method-specific Phi family"
        ],
        "status": "Working scientific foundation; formal and software checks executed; not a validated universal law.",
        "observableEvidence": "A historical Manhattan proxy comparison did not beat its strongest comparator on three indicators; the original outcome is retained.",
        "nextTest": "Freeze estimand, independent reference, uncertainty, rivals, time-zero input availability and comparator before observing a new outcome.",
        "stopOrAbstain": "No validated mechanism or predictive claim without independent reference, identification, out-of-sample contrast and review.",
        "sources": [
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/SFI-MIHM-FOUNDATION-RESEARCH-PROGRAM-001.md",
          "https://github.com/Aptymok/system-friction/blob/a83d7e37700c5fe0fe31a232930a6657addcabc8/docs/research/evidence/MIHM-MANHATTAN-G2B-LAG2-RETROSPECTIVE-2026-10-28.json"
        ]
      },
      {
        "title": "Reality Grounding and formal validation",
        "owner": "Method Lab / SFI-08",
        "question": "Does the instrument measure the stated observable, distinguish alternatives, and support the proposed level of inference?",
        "instruments": [
          "Operational, convergent, discriminant, predictive and causal tests",
          "Identification diagnostics",
          "Lean"
        ],
        "status": "Source-level admission logic and selected formal obligations implemented; empirical validation not established.",
        "observableEvidence": "The reviewed source requires identification diagnostics and applicable Grounding levels before independent review. Its isolated formal run passed 27 obligations and 6,301 bounded parity checks. These check scoped logic, not structural or causal identifiability or empirical calibration.",
        "nextTest": "Acquire independent outcome and calibrated reference per method; predeclare identification strategy, support, uncertainty and discriminating criterion.",
        "stopOrAbstain": "Missing or unverified measurement, unsupported common support, failed discrimination or missing independent review.",
        "sources": [
          "https://github.com/Aptymok/system-friction/commit/3c7b3d5478f100389d3b23190b1f83c402498927",
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/src/methods/mihm/methodologyRegistry.ts",
          "https://github.com/Aptymok/system-friction/actions/runs/51869965146"
        ]
      },
      {
        "title": "World observation and source metrology",
        "owner": "Observatory / World / canonical source intake",
        "question": "What is actually observed in each independently bounded world domain, and what cannot be inferred from it?",
        "instruments": [
          "World Vector / WorldSpect",
          "Source provenance and coverage",
          "Native-unit observations"
        ],
        "status": "Historical source acquisition and newer source-admission controls; production not observed, aggregate pressure construct unvalidated.",
        "observableEvidence": "An earlier read-only diagnostic retrieved source context without admitting any as pressure. The later source-admission revision retired 17 mappings and added two sources, leaving five corroborated native observations and no pressure score. The new source code was not deployed at this snapshot. Database or search counts alone do not establish population conditions.",
        "nextTest": "Compare geophysical event to infrastructure disruption; temperature anomaly to exposure; NYC service records to recovery using independent time-matched references.",
        "stopOrAbstain": "Unknown units, denominator, scope, lag, common source, functional effect or discriminating control; no global pressure score.",
        "sources": [
          "https://github.com/Aptymok/system-friction/commit/47bf21c2318b7d7e0bc7c7302d3e427b5e91b8ab",
          "https://github.com/Aptymok/system-friction/issues/899#issuecomment-8078324366"
        ]
      },
      {
        "title": "Manhattan and public-system trajectories",
        "owner": "Manhattan Workbench / Method Lab / case-platform",
        "question": "Can time-bounded service records distinguish administrative closure, physical recovery, delayed response and competing explanations?",
        "instruments": [
          "MIHM-T",
          "PPOI",
          "Reality Chain",
          "Prospective Contract 002-C"
        ],
        "status": "Retrospective proxy analysis and a declared prospective commitment receipt (the public DOI resolver was not independently retrieved in this check); no outcome is claimed from that commitment.",
        "observableEvidence": "Historical NYC comparisons and a named prospective commitment receipt. The reference is retained as declared, not independently verified by this snapshot. Public evidence must remain time-stamped and source-vintage-aware.",
        "nextTest": "Read the fixed source at its required cutoff, assess physical/reference recovery independently, compare to baseline and retain missed predictions; account for holiday effects.",
        "stopOrAbstain": "Administrative complaint counts cannot alone establish physical heating failure or recovery; no historical data treated as prospectively available without proof.",
        "sources": [
          "https://doi.org/10.5281/zenodo.25615421",
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/SFI-MIHM-FOUNDATION-P4-PROSPECTIVE-2026-10-30.md",
          "https://data.cityofnewyork.us/"
        ]
      },
      {
        "title": "The Felt World: human experience and observable context",
        "owner": "Research authority / Method Lab",
        "question": "How do measured environmental or stimulus conditions relate to contemporaneous self-report and human variation?",
        "instruments": [
          "MOP-H",
          "I²E candidate design",
          "FAD acoustic descriptors",
          "Bounded external context"
        ],
        "status": "External research reviewed; preliminary local contrasts are not independent calibration of a native SFI human-experience instrument.",
        "observableEvidence": "The repository compatibility audit distinguishes acoustic features, context, participant reports and physiological observations. External paired indoor measurements and thermal reports are candidate comparators, not native SFI response measures or evidence of independent calibration.",
        "nextTest": "Preregister session estimand, scale, consent, within-person controls, demand and order effects; hold out participants or study groups and report failures.",
        "stopOrAbstain": "No direct inference of emotion or consciousness from audio, online attention or temperature; no participant data release without governance.",
        "sources": [
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/THE-FELT-WORLD-EVIDENCE-APPLICATION-001.md"
        ]
      },
      {
        "title": "Decision reconstruction and independent accountability",
        "owner": "ROOT / case-platform / SFI-08",
        "question": "Can a third party reconstruct who requested and independently authorized an exact action, what was known then, whether evidence is complete and what actually followed?",
        "instruments": [
          "Reality Chain",
          "Reality Passport",
          "Reconstruction Horizon",
          "Evidence-removal tests"
        ],
        "status": "Contract and isolated database tests executed; live independent signature, external anchor and whole-record completeness boundary remain unverified.",
        "observableEvidence": "Issue #899 documents signature/context/version protections and required real intervention/RETURN proof; public MyCity governance case motivates documentary reconstruction.",
        "nextTest": "Use one actual authorized case with distinct approver, exact context, signed evidence-linked append-only record, independent completeness statement, external timestamp anchor and measured RETURN; test reconstructability across time and evidence loss.",
        "stopOrAbstain": "No claim of independently verifiable full reconstruction when context, signer, completeness, external anchor, or outcome is missing.",
        "sources": [
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/engineering/reality-reconstruction-release.md",
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/engineering/case-evidence-removal.md",
          "https://github.com/Aptymok/system-friction/issues/899"
        ]
      },
      {
        "title": "Governed agent cognition and learning",
        "owner": "WS-01 Cognitive Fabric / WS-02 Twin + Method Lab",
        "question": "Can model substitution, correction and new information produce demonstrably different operational results without losing original records or expanding authority?",
        "instruments": [
          "Model broker",
          "Cognitive Passport",
          "Cognitive Twin",
          "S21 learning contrasts",
          "CHRONOS"
        ],
        "status": "Broker and append-only learning controls implemented and tested; real authorized model-route comparison, readback and confirmatory learning experiments outstanding.",
        "observableEvidence": "Public issue records scoped broker and lineage tests. The reviewed source includes explicit retrospective archive/holiday contrasts and identification gates, with prospective, independent operational-change tests still outstanding.",
        "nextTest": "Compare the same authorized operation under genuinely available models, hold input and authority fixed, retain cost, exact output and RETURN; preregister blinded placebo and operational-change contrasts for S21.",
        "stopOrAbstain": "No autonomous or scientific learning claim from a proposal, a changed answer, a simulation or an internal acceptance flag.",
        "sources": [
          "https://github.com/Aptymok/system-friction/issues/899",
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/src/lab/registry.ts",
          "https://github.com/Aptymok/system-friction/commit/3c7b3d5478f100389d3b23190b1f83c402498927"
        ]
      },
      {
        "title": "Institutional assurance and public research access",
        "owner": "SFI-00 / SFI-08 / WS-03 Discovery Mesh / WS-04 Machine Interfaces / WS-05 Research Graph",
        "question": "Can SFI expose the same canonical approved research object, its provenance and limitations while preserving private evidence and independent acceptance?",
        "instruments": [
          "SFI Institutional State",
          "Research Graph",
          "Governed MCP",
          "Independent requirement receipts"
        ],
        "status": "Documented reconciliation: 26 historical partial criteria grouped into eight owner slices rather than 26 new features. Selected exact-source tests passed; production RETURN not verified at this snapshot.",
        "observableEvidence": "Issue #899 documents 48 scoped tests passing on reviewed 60c5225 source, no receipt promotion; latest source head differs. The historical 205 items mix Master criteria, workstream fragments and directive records.",
        "nextTest": "Reconcile exact head with independent SFI-08 receipts, first prove acquisition and intervention end-to-end, then approved public object through existing site and interfaces; measure indexing and external readback separately.",
        "stopOrAbstain": "No completion label without requirement-level verification; published DOI, green CI, endpoint or deployment is not scientific validation or external adoption.",
        "sources": [
          "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/program/SFI-MASTER-PROGRAM.md",
          "https://github.com/Aptymok/system-friction/issues/899",
          "https://github.com/Aptymok/system-friction/issues/767"
        ]
      }
    ]
  },
  operatingPrinciple: 'Observation, evidence, inference, authorization, execution, return and memory remain distinguishable and traceable.',
  instruments: [
    { key: 'MIHM', name: 'Multinode Homeostatic Integral Model', role: 'Structural measurement and friction/homeostasis conditions with explicit evidence and missing-data handling.' },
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
    { path: '/institution', role: 'Research mission, source-linked programme and reconstructed public history' },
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