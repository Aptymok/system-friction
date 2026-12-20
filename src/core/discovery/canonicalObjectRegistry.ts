import type { PublicationStatus } from '../../root/system/contracts';
import { SFI_PUBLIC_PROFILE } from '../../app/_shared/public/institutionProfile';
import { SFI_EDITORIAL_OBSERVATIONS, SFI_REALITY_CHAIN_BRIEF, SFI_REALITY_CHAIN_RESEARCH, SFI_YEARS_THAT_DID_EXIST_LAB_NOTE } from '../../memory/publications/editorialContent';

export const SFI_CANONICAL_OBJECT_CONTRACT = 'SFI-CANONICAL-OBJECT-1.0' as const;
export const SFI_CANONICAL_NAMESPACE_CONTRACT = 'SFI-CANONICAL-NAMESPACE-1.0' as const;

export const SFI_CANONICAL_OBJECT_TYPES = [
  'CONCEPT',
  'METHOD',
  'INSTRUMENT',
  'OBSERVATION',
  'DATASET',
  'REPORT',
  'PAPER',
  'SOFTWARE',
  'RELEASE',
  'RETURN',
  'PUBLICATION',
] as const;

export type SfiCanonicalObjectType = (typeof SFI_CANONICAL_OBJECT_TYPES)[number];
export type SfiCanonicalPublicState = 'PRIVATE' | 'REVIEW_REQUIRED' | 'PUBLIC';
export type SfiCanonicalPrivacyClass = 'PUBLIC' | 'INTERNAL' | 'PRIVATE';
export type SfiCanonicalRightsState = 'OPEN' | 'RESTRICTED' | 'UNKNOWN' | 'NOT_APPLICABLE';
export type SfiCanonicalEvidenceIdentityState = 'VALID' | 'INVALID' | 'UNKNOWN';
export type SfiCanonicalEntityRelation = 'DEFINED_BY' | 'OBSERVED_BY' | 'PUBLISHED_BY' | 'MAINTAINED_BY';
export type SfiCanonicalPublicationDisposition = 'PUBLISH' | 'BLOCK';

export type SfiCanonicalPublicabilityPrivacy = 'PUBLIC' | 'NOT_PUBLIC';
export type SfiCanonicalPublicabilityRights = 'CLEARED' | 'NOT_CLEARED';
export type SfiCanonicalPublicabilityGovernance = 'PUBLICABLE' | 'NOT_PUBLICABLE';
export type SfiCanonicalPublicabilityEvidenceIdentity = 'VALID' | 'INVALID';

export interface SfiCanonicalPublicabilityAssessment {
  privacy: SfiCanonicalPublicabilityPrivacy;
  rights: SfiCanonicalPublicabilityRights;
  governance: SfiCanonicalPublicabilityGovernance;
  evidenceIdentity: SfiCanonicalPublicabilityEvidenceIdentity;
}

export const SFI_CANONICAL_EPISTEMIC_STATES = [
  'OBSERVED',
  'DECLARED',
  'DERIVED',
  'INFERRED',
  'PROJECTED',
  'SIMULATED',
  'MISSING',
  'ARCHIVED',
  'CANONICAL',
] as const;

export type SfiCanonicalEpistemicState = (typeof SFI_CANONICAL_EPISTEMIC_STATES)[number];

export interface SfiCanonicalObject {
  id: string;
  objectKey: string;
  objectType: SfiCanonicalObjectType;
  slug: string;
  canonicalUrl: string;
  title: string;
  summary: string;
  bodyRef: string | null;
  epistemicState: SfiCanonicalEpistemicState;
  version: string;
  language: string;
  authors: string[];
  methods: string[];
  relatedObjects: string[];
  sourceRefs: string[];
  publicState: SfiCanonicalPublicState;
  license: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SfiCanonicalMissingField {
  field: string;
  reason: string;
  sourceRef: string;
}

export interface SfiCanonicalObjectRecord extends SfiCanonicalObject {
  contract: typeof SFI_CANONICAL_OBJECT_CONTRACT;
  entity: {
    entityId: string;
    relation: SfiCanonicalEntityRelation;
  };
  publication: {
    state: PublicationStatus;
    explicit: true;
  };
  eligibility: {
    privacyClass: SfiCanonicalPrivacyClass;
    publicEligible: boolean;
    securityEligible: boolean;
  };
  rights: {
    state: SfiCanonicalRightsState;
  };
  evidenceIdentity: {
    state: SfiCanonicalEvidenceIdentityState;
    refs: string[];
  };
  limitations: string[];
  missing: SfiCanonicalMissingField[];
}

export interface SfiCanonicalPublicProjection {
  contract: typeof SFI_CANONICAL_OBJECT_CONTRACT;
  id: string;
  objectKey: string;
  objectType: SfiCanonicalObjectType;
  canonicalUrl: string;
  entityId: string;
  entityRelation: SfiCanonicalEntityRelation;
  title: string;
  summary: string;
  epistemicState: SfiCanonicalEpistemicState;
  version: string;
  language: string;
  authors: string[];
  methods: string[];
  relatedObjects: string[];
  sourceRefs: string[];
  publicState: 'PUBLIC';
  publicationState: 'PUBLISHED';
  license: string | null;
  limitations: string[];
  missing: SfiCanonicalMissingField[];
  publicability: {
    privacy: 'PUBLIC';
    rights: 'CLEARED';
    governance: 'PUBLICABLE';
    evidenceIdentity: 'VALID';
  };
}

const OBJECT_NAMESPACE: Record<SfiCanonicalObjectType, string> = {
  CONCEPT: '/concepts',
  METHOD: '/methods',
  INSTRUMENT: '/instruments',
  OBSERVATION: '/observations',
  DATASET: '/datasets',
  REPORT: '/research',
  PAPER: '/research',
  SOFTWARE: '/software',
  RELEASE: '/releases',
  RETURN: '/returns',
  PUBLICATION: '/publications',
};

const PUBLICATION_STATES: readonly PublicationStatus[] = [
  'DRAFT',
  'REVIEWED',
  'APPROVED_FOR_PUBLICATION',
  'PUBLISHED',
  'SUPERSEDED',
  'RETRACTED',
];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SFI_ENTITY_ID = SFI_PUBLIC_PROFILE.institution.entityId;
const BASE = SFI_PUBLIC_PROFILE.institution.canonicalUrl;

function clean(value: string): string {
  return value.trim();
}

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function isIsoDate(value: string): boolean {
  return Number.isFinite(Date.parse(value));
}

function isInternalEventRef(value: string): boolean {
  return /^(event|epistemic_event|internal_event):/i.test(clean(value));
}

export function canonicalObjectKey(objectType: SfiCanonicalObjectType, slug: string): string {
  if (!SFI_CANONICAL_OBJECT_TYPES.includes(objectType)) throw new Error(`unsupported_object_type:${objectType}`);
  if (!SLUG_PATTERN.test(slug)) throw new Error(`invalid_slug:${slug}`);
  return `${objectType.toLowerCase()}:${slug}`;
}

export function canonicalNamespaceFor(objectType: SfiCanonicalObjectType): string {
  if (!SFI_CANONICAL_OBJECT_TYPES.includes(objectType)) throw new Error(`unsupported_object_type:${objectType}`);
  return OBJECT_NAMESPACE[objectType];
}

export function canonicalUrlFor(objectType: SfiCanonicalObjectType, slug: string): string {
  canonicalObjectKey(objectType, slug);
  return `${BASE}${canonicalNamespaceFor(objectType)}/${slug}`;
}

export function canonicalPublicabilityAssessment(record: SfiCanonicalObjectRecord): SfiCanonicalPublicabilityAssessment {
  const evidenceRefsValid = record.evidenceIdentity.refs.length > 0
    && unique(record.evidenceIdentity.refs)
    && record.evidenceIdentity.refs.every((ref) => clean(ref) && record.sourceRefs.includes(ref));

  return {
    privacy: record.eligibility.privacyClass === 'PUBLIC' ? 'PUBLIC' : 'NOT_PUBLIC',
    rights: record.rights.state === 'OPEN' || record.rights.state === 'NOT_APPLICABLE' ? 'CLEARED' : 'NOT_CLEARED',
    governance: record.publicState === 'PUBLIC'
      && record.publication.state === 'PUBLISHED'
      && record.publication.explicit === true
      && record.eligibility.publicEligible
      && record.eligibility.securityEligible
      ? 'PUBLICABLE'
      : 'NOT_PUBLICABLE',
    evidenceIdentity: record.evidenceIdentity.state === 'VALID' && evidenceRefsValid ? 'VALID' : 'INVALID',
  };
}

export function validateCanonicalObject(record: SfiCanonicalObjectRecord): string[] {
  const errors: string[] = [];
  const push = (code: string) => errors.push(code);

  if (record.contract !== SFI_CANONICAL_OBJECT_CONTRACT) push('CONTRACT_MISMATCH');
  if (!SFI_CANONICAL_OBJECT_TYPES.includes(record.objectType)) push('OBJECT_TYPE_UNSUPPORTED');
  if (!clean(record.id)) push('ID_REQUIRED');
  if (!SLUG_PATTERN.test(record.slug)) push('SLUG_INVALID');

  if (SFI_CANONICAL_OBJECT_TYPES.includes(record.objectType) && SLUG_PATTERN.test(record.slug)) {
    if (record.objectKey !== canonicalObjectKey(record.objectType, record.slug)) push('OBJECT_KEY_MISMATCH');
    if (record.canonicalUrl !== canonicalUrlFor(record.objectType, record.slug)) push('CANONICAL_URL_MISMATCH');
  }

  if (!clean(record.title)) push('TITLE_REQUIRED');
  if (!clean(record.summary)) push('SUMMARY_REQUIRED');
  if (!clean(record.version)) push('VERSION_REQUIRED');
  if (!clean(record.language)) push('LANGUAGE_REQUIRED');
  if (!SFI_CANONICAL_EPISTEMIC_STATES.includes(record.epistemicState)) push('EPISTEMIC_STATE_UNSUPPORTED');
  if (!['PRIVATE', 'REVIEW_REQUIRED', 'PUBLIC'].includes(record.publicState)) push('PUBLIC_STATE_UNSUPPORTED');
  if (!PUBLICATION_STATES.includes(record.publication.state)) push('PUBLICATION_STATE_UNSUPPORTED');
  if (record.publication.explicit !== true) push('PUBLICATION_MUST_BE_EXPLICIT');

  if (record.entity.entityId !== SFI_ENTITY_ID) push('CANONICAL_ENTITY_MISMATCH');
  if (!['DEFINED_BY', 'OBSERVED_BY', 'PUBLISHED_BY', 'MAINTAINED_BY'].includes(record.entity.relation)) push('ENTITY_RELATION_UNSUPPORTED');

  for (const [name, values] of [
    ['AUTHORS', record.authors],
    ['METHODS', record.methods],
    ['RELATED_OBJECTS', record.relatedObjects],
    ['SOURCE_REFS', record.sourceRefs],
    ['LIMITATIONS', record.limitations],
    ['EVIDENCE_IDENTITY_REFS', record.evidenceIdentity.refs],
  ] as const) {
    if (!unique(values)) push(`${name}_DUPLICATE`);
    if (values.some((value) => !clean(value))) push(`${name}_EMPTY_VALUE`);
  }

  if (!['VALID', 'INVALID', 'UNKNOWN'].includes(record.evidenceIdentity.state)) push('EVIDENCE_IDENTITY_STATE_UNSUPPORTED');
  for (const evidenceRef of record.evidenceIdentity.refs) {
    if (!record.sourceRefs.includes(evidenceRef)) push('EVIDENCE_IDENTITY_REF_NOT_IN_LINEAGE');
  }

  if (!isIsoDate(record.createdAt)) push('CREATED_AT_INVALID');
  if (!isIsoDate(record.updatedAt)) push('UPDATED_AT_INVALID');
  if (isIsoDate(record.createdAt) && isIsoDate(record.updatedAt) && Date.parse(record.updatedAt) < Date.parse(record.createdAt)) push('UPDATED_AT_BEFORE_CREATED_AT');

  const missingFields = new Set<string>();
  for (const missing of record.missing) {
    if (!clean(missing.field) || !clean(missing.reason) || !clean(missing.sourceRef)) push('MISSING_ENTRY_INCOMPLETE');
    if (missingFields.has(missing.field)) push('MISSING_ENTRY_DUPLICATE');
    missingFields.add(missing.field);
    if (clean(missing.sourceRef) && !record.sourceRefs.includes(missing.sourceRef)) push('MISSING_SOURCE_NOT_IN_LINEAGE');
  }
  if (record.epistemicState === 'MISSING' && record.missing.length === 0) push('MISSING_STATE_REQUIRES_LINEAGE');

  if (!['PUBLIC', 'INTERNAL', 'PRIVATE'].includes(record.eligibility.privacyClass)) push('PRIVACY_CLASS_UNSUPPORTED');
  if (!['OPEN', 'RESTRICTED', 'UNKNOWN', 'NOT_APPLICABLE'].includes(record.rights.state)) push('RIGHTS_STATE_UNSUPPORTED');
  if (record.rights.state === 'OPEN' && !clean(record.license ?? '')) push('OPEN_RIGHTS_REQUIRE_LICENSE');
  if (record.rights.state === 'NOT_APPLICABLE' && record.license !== null) push('NOT_APPLICABLE_RIGHTS_REQUIRE_NULL_LICENSE');

  if (record.publicState === 'PUBLIC') {
    if (record.publication.state !== 'PUBLISHED') push('PUBLIC_REQUIRES_PUBLISHED_STATE');
    if (record.eligibility.privacyClass !== 'PUBLIC') push('PUBLIC_REQUIRES_PUBLIC_PRIVACY');
    if (!record.eligibility.publicEligible) push('PUBLIC_ELIGIBILITY_REQUIRED');
    if (!record.eligibility.securityEligible) push('PUBLIC_SECURITY_ELIGIBILITY_REQUIRED');
    if (record.sourceRefs.length === 0) push('PUBLIC_LINEAGE_REQUIRED');
    if (record.sourceRefs.length > 0 && record.sourceRefs.every(isInternalEventRef)) push('PUBLIC_CANNOT_DERIVE_ONLY_FROM_INTERNAL_EVENT');
    if (record.rights.state === 'RESTRICTED' || record.rights.state === 'UNKNOWN') push('PUBLIC_RIGHTS_NOT_ELIGIBLE');
    if (record.evidenceIdentity.state !== 'VALID') push('PUBLIC_EVIDENCE_IDENTITY_REQUIRED');
    if (record.evidenceIdentity.refs.length === 0) push('PUBLIC_EVIDENCE_IDENTITY_REFS_REQUIRED');
  } else if (record.publication.state === 'PUBLISHED') {
    push('PUBLISHED_REQUIRES_PUBLIC_STATE');
  }

  if (record.publicState === 'PRIVATE') {
    if (record.eligibility.publicEligible) push('PRIVATE_CANNOT_BE_PUBLIC_ELIGIBLE');
    if (record.eligibility.privacyClass === 'PUBLIC') push('PRIVATE_CANNOT_HAVE_PUBLIC_PRIVACY');
  }

  return [...new Set(errors)].sort();
}

export function canonicalPublicationDisposition(record: SfiCanonicalObjectRecord): {
  disposition: SfiCanonicalPublicationDisposition;
  reasons: string[];
} {
  const reasons = validateCanonicalObject(record);
  if (reasons.length) return { disposition: 'BLOCK', reasons };

  const publicability = canonicalPublicabilityAssessment(record);
  const publicabilityReasons: string[] = [];
  if (publicability.privacy !== 'PUBLIC') publicabilityReasons.push('PUBLICABILITY_PRIVACY_NOT_PUBLIC');
  if (publicability.rights !== 'CLEARED') publicabilityReasons.push('PUBLICABILITY_RIGHTS_NOT_CLEARED');
  if (publicability.governance !== 'PUBLICABLE') publicabilityReasons.push('PUBLICABILITY_GOVERNANCE_NOT_PUBLICABLE');
  if (publicability.evidenceIdentity !== 'VALID') publicabilityReasons.push('PUBLICABILITY_EVIDENCE_IDENTITY_INVALID');

  return publicabilityReasons.length > 0
    ? { disposition: 'BLOCK', reasons: publicabilityReasons }
    : { disposition: 'PUBLISH', reasons: [] };
}

/**
 * PUBLIC is a governed projection of canonical institutional state.
 * It is not a downstream cognitive stage after ROOT, and publication does not
 * manufacture observation, external recognition, interaction, PULL or RETURN.
 */
export function publicProjectionForCanonicalObject(record: SfiCanonicalObjectRecord): SfiCanonicalPublicProjection | null {
  if (canonicalPublicationDisposition(record).disposition !== 'PUBLISH') return null;
  return {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: record.id,
    objectKey: record.objectKey,
    objectType: record.objectType,
    canonicalUrl: record.canonicalUrl,
    entityId: record.entity.entityId,
    entityRelation: record.entity.relation,
    title: record.title,
    summary: record.summary,
    epistemicState: record.epistemicState,
    version: record.version,
    language: record.language,
    authors: [...record.authors],
    methods: [...record.methods],
    relatedObjects: [...record.relatedObjects],
    sourceRefs: [...record.sourceRefs],
    publicState: 'PUBLIC',
    publicationState: 'PUBLISHED',
    license: record.license,
    limitations: [...record.limitations],
    missing: record.missing.map((entry) => ({ ...entry })),
    publicability: {
      privacy: 'PUBLIC',
      rights: 'CLEARED',
      governance: 'PUBLICABLE',
      evidenceIdentity: 'VALID',
    },
  };
}

export function validateCanonicalObjectRegistry(records: readonly SfiCanonicalObjectRecord[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const objectKeys = new Set<string>();
  const canonicalUrls = new Set<string>();

  records.forEach((record, index) => {
    for (const error of validateCanonicalObject(record)) errors.push(`${index}:${record.id || 'missing-id'}:${error}`);
    if (ids.has(record.id)) errors.push(`${index}:${record.id}:DUPLICATE_ID`);
    ids.add(record.id);
    if (objectKeys.has(record.objectKey)) errors.push(`${index}:${record.id}:DUPLICATE_OBJECT_KEY`);
    objectKeys.add(record.objectKey);
    if (canonicalUrls.has(record.canonicalUrl)) errors.push(`${index}:${record.id}:DUPLICATE_CANONICAL_URL`);
    canonicalUrls.add(record.canonicalUrl);
  });

  return [...new Set(errors)].sort();
}

const EDITORIAL_PUBLICATIONS_SOURCE = 'https://github.com/Aptymok/system-friction/blob/a419070288fa28bd67b982472aaad4e4cadd5c04/src/lib/publications/editorialContent.ts';
const NOTAS_TEMPORALES_SOURCE = EDITORIAL_PUBLICATIONS_SOURCE;
const REALITY_CHAIN_EDITORIAL_SOURCE = 'https://github.com/Aptymok/system-friction/blob/main/src/memory/publications/editorialContent.ts';
const REALITY_CHAIN_PDF_SOURCE = 'https://drive.google.com/file/d/1JVhlwdjyagNCx5UhUVmRMFQXsQPTmeyc/view?usp=drivesdk';
const YEARS_THAT_DID_EXIST_PDF_SOURCE = 'https://drive.google.com/file/d/1QX1ulmXiWJFZU6GDVdeDxUsf0_PanCa3/view?usp=drivesdk';

function canonicalObservationPublication(publication: (typeof SFI_EDITORIAL_OBSERVATIONS)[number]): SfiCanonicalObjectRecord {
  const sourceRefs = publication.mediumUrl
    ? [EDITORIAL_PUBLICATIONS_SOURCE, publication.mediumUrl]
    : [EDITORIAL_PUBLICATIONS_SOURCE];

  return {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: publication.canonicalId,
    objectKey: canonicalObjectKey('PUBLICATION', publication.slug),
    objectType: 'PUBLICATION',
    slug: publication.slug,
    canonicalUrl: canonicalUrlFor('PUBLICATION', publication.slug),
    title: publication.title,
    summary: publication.deck,
    bodyRef: `src/memory/publications/editorialContent.ts#${publication.canonicalId}`,
    epistemicState: 'DECLARED',
    version: '1.0',
    language: publication.language,
    authors: ['System Friction Institute'],
    methods: ['Discovery Mesh', 'Longitudinal observation'],
    relatedObjects: [],
    sourceRefs,
    publicState: 'PUBLIC',
    license: 'CC BY 4.0',
    createdAt: publication.publishedAt,
    updatedAt: Date.parse(publication.publishedAt) > Date.parse('2026-09-12T15:00:00-06:00')
      ? publication.publishedAt
      : '2026-09-12T15:00:00-06:00',
    entity: {
      entityId: SFI_ENTITY_ID,
      relation: 'PUBLISHED_BY',
    },
    publication: {
      state: 'PUBLISHED',
      explicit: true,
    },
    eligibility: {
      privacyClass: 'PUBLIC',
      publicEligible: true,
      securityEligible: true,
    },
    rights: {
      state: 'OPEN',
    },
    evidenceIdentity: {
      state: 'VALID',
      refs: [EDITORIAL_PUBLICATIONS_SOURCE],
    },
    limitations: [
      'Editorial observation is not accepted evidence merely because it is published.',
      'Publication establishes EXPOSURE only. Discovery, Recognition, Interaction, PULL and RETURN require independent evidence.',
      'Where a Medium URL exists it is preserved as distribution/origin lineage; the SFI canonical URL remains the institutional discovery target.',
    ],
    missing: publication.coverImage ? [] : [{
      field: 'coverImage',
      reason: 'No repository-backed cover asset is materialized for this publication yet.',
      sourceRef: EDITORIAL_PUBLICATIONS_SOURCE,
    }],
  };
}

// Runtime/event/database-derived objects have no automatic path into canon.
// This collection intentionally remains empty; explicit repository admission is the only publication source.
export const SFI_RUNTIME_DERIVED_CANONICAL_OBJECTS: readonly SfiCanonicalObjectRecord[] = Object.freeze([]);

export const SFI_CANONICAL_OBJECT_REGISTRY: readonly SfiCanonicalObjectRecord[] = Object.freeze([
  {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: 'SFI-PUB-NT-001',
    objectKey: canonicalObjectKey('PUBLICATION', 'notas-temporales-v1'),
    objectType: 'PUBLICATION',
    slug: 'notas-temporales-v1',
    canonicalUrl: canonicalUrlFor('PUBLICATION', 'notas-temporales-v1'),
    title: 'Notas Temporales',
    summary: 'Publicación institucional mensual de SFI para fijar un corte temporal de señales, evidencia, convergencias, contradicciones y preguntas sin confundir observación con predicción.',
    bodyRef: 'src/memory/publications/editorialContent.ts#SFI_NOTAS_TEMPORALES_V1',
    epistemicState: 'DECLARED',
    version: '1.0',
    language: 'es',
    authors: ['System Friction Institute'],
    methods: ['World Spector Vector 16x16', 'Discovery Mesh'],
    relatedObjects: [],
    sourceRefs: [NOTAS_TEMPORALES_SOURCE],
    publicState: 'PUBLIC',
    license: 'CC BY 4.0',
    createdAt: '2026-09-12T00:00:00-06:00',
    updatedAt: '2026-09-12T15:00:00-06:00',
    entity: {
      entityId: SFI_ENTITY_ID,
      relation: 'PUBLISHED_BY',
    },
    publication: {
      state: 'PUBLISHED',
      explicit: true,
    },
    eligibility: {
      privacyClass: 'PUBLIC',
      publicEligible: true,
      securityEligible: true,
    },
    rights: {
      state: 'OPEN',
    },
    evidenceIdentity: {
      state: 'VALID',
      refs: [NOTAS_TEMPORALES_SOURCE],
    },
    limitations: [
      'Notas Temporales is a monthly institutional PDF series; individual web essays are classified separately as Observaciones.',
      'Publication establishes EXPOSURE only. Discovery, Recognition, Interaction, PULL and RETURN require independent evidence.',
      'Derived relationships and model output remain distinct from observed external evidence.',
    ],
    missing: [],
  },
  {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: SFI_REALITY_CHAIN_BRIEF.canonicalId,
    objectKey: canonicalObjectKey('PUBLICATION', SFI_REALITY_CHAIN_BRIEF.slug),
    objectType: 'PUBLICATION',
    slug: SFI_REALITY_CHAIN_BRIEF.slug,
    canonicalUrl: canonicalUrlFor('PUBLICATION', SFI_REALITY_CHAIN_BRIEF.slug),
    title: SFI_REALITY_CHAIN_BRIEF.title,
    summary: SFI_REALITY_CHAIN_BRIEF.deck,
    bodyRef: 'src/memory/publications/editorialContent.ts#SFI_REALITY_CHAIN_BRIEF',
    epistemicState: 'DERIVED',
    version: '1.0',
    language: SFI_REALITY_CHAIN_BRIEF.language,
    authors: ['System Friction Institute'],
    methods: ['Public-source friction analysis', 'Comparative case audit', 'Benchmark triangulation'],
    relatedObjects: [],
    sourceRefs: [REALITY_CHAIN_EDITORIAL_SOURCE, REALITY_CHAIN_PDF_SOURCE],
    publicState: 'PUBLIC',
    license: 'CC BY 4.0',
    createdAt: SFI_REALITY_CHAIN_BRIEF.publishedAt,
    updatedAt: SFI_REALITY_CHAIN_BRIEF.publishedAt,
    entity: {
      entityId: SFI_ENTITY_ID,
      relation: 'PUBLISHED_BY',
    },
    publication: {
      state: 'PUBLISHED',
      explicit: true,
    },
    eligibility: {
      privacyClass: 'PUBLIC',
      publicEligible: true,
      securityEligible: true,
    },
    rights: {
      state: 'OPEN',
    },
    evidenceIdentity: {
      state: 'VALID',
      refs: [REALITY_CHAIN_EDITORIAL_SOURCE, REALITY_CHAIN_PDF_SOURCE],
    },
    limitations: [
      'The brief does not establish extraterrestrial origin for any UAP case.',
      'The documentary audit supports a derived hypothesis, not a universal causal law.',
      'Reality Chain Benchmark v0 is designed but has not yet completed an independent multi-model SFI execution.',
    ],
    missing: [],
  },
  {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.canonicalId,
    objectKey: canonicalObjectKey('PUBLICATION', SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.slug),
    objectType: 'PUBLICATION',
    slug: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.slug,
    canonicalUrl: canonicalUrlFor('PUBLICATION', SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.slug),
    title: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.title,
    summary: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.deck,
    bodyRef: 'src/memory/publications/editorialContent.ts#SFI_YEARS_THAT_DID_EXIST_LAB_NOTE',
    epistemicState: 'DERIVED',
    version: '1.0',
    language: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.language,
    authors: ['System Friction Institute'],
    methods: ['Public-source historical synthesis', 'Falsification', 'Comparative case audit', 'Holdout stress testing'],
    relatedObjects: [],
    sourceRefs: [REALITY_CHAIN_EDITORIAL_SOURCE, YEARS_THAT_DID_EXIST_PDF_SOURCE],
    publicState: 'PUBLIC',
    license: 'CC BY 4.0',
    createdAt: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.publishedAt,
    updatedAt: SFI_YEARS_THAT_DID_EXIST_LAB_NOTE.publishedAt,
    entity: {
      entityId: SFI_ENTITY_ID,
      relation: 'PUBLISHED_BY',
    },
    publication: {
      state: 'PUBLISHED',
      explicit: true,
    },
    eligibility: {
      privacyClass: 'PUBLIC',
      publicEligible: true,
      securityEligible: true,
    },
    rights: {
      state: 'OPEN',
    },
    evidenceIdentity: {
      state: 'VALID',
      refs: [REALITY_CHAIN_EDITORIAL_SOURCE, YEARS_THAT_DID_EXIST_PDF_SOURCE],
    },
    limitations: [
      'The strong literal Phantom Time chronology claim is rejected; the paper does not validate every medieval documentary attribution.',
      'CH-EW, RCF and ASC are analytical constructs developed during the investigation and are not validated predictive instruments.',
      'The comparative sample is retrospective and the framework requires independent coding and preregistered validation before predictive use.',
    ],
    missing: [],
  },

  {
    contract: SFI_CANONICAL_OBJECT_CONTRACT,
    id: SFI_REALITY_CHAIN_RESEARCH.canonicalId,
    objectKey: canonicalObjectKey('PAPER', SFI_REALITY_CHAIN_RESEARCH.slug),
    objectType: 'PAPER',
    slug: SFI_REALITY_CHAIN_RESEARCH.slug,
    canonicalUrl: canonicalUrlFor('PAPER', SFI_REALITY_CHAIN_RESEARCH.slug),
    title: SFI_REALITY_CHAIN_RESEARCH.title,
    summary: SFI_REALITY_CHAIN_RESEARCH.deck,
    bodyRef: 'https://raw.githubusercontent.com/Aptymok/SFI-RESEARCH-HUB/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/Reality_Chain.pdf',
    epistemicState: 'DECLARED',
    version: 'UNNUMBERED',
    language: 'en',
    authors: ['Juan Antonio Marín Liera'],
    methods: ['Typed provenance reporting', 'Temporal knowledge cut-off', 'Independent evaluation protocol proposal'],
    relatedObjects: [],
    sourceRefs: ['https://raw.githubusercontent.com/Aptymok/SFI-RESEARCH-HUB/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/Reality_Chain.pdf', 'https://github.com/Aptymok/SFI-RESEARCH-HUB/blob/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/PUBLICATION_RECORD.md', 'https://github.com/Aptymok/SFI-RESEARCH-HUB/tree/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001'],
    publicState: 'PUBLIC',
    license: 'CC BY 4.0 (original text and editorial diagrams; exclusions apply)',
    createdAt: '2026-11-17T01:09:08Z',
    updatedAt: '2026-11-17T01:10:03Z',
    entity: { entityId: SFI_ENTITY_ID, relation: 'PUBLISHED_BY' },
    publication: { state: 'PUBLISHED', explicit: true },
    eligibility: { privacyClass: 'PUBLIC', publicEligible: true, securityEligible: true },
    rights: { state: 'OPEN' },
    evidenceIdentity: { state: 'VALID', refs: ['https://raw.githubusercontent.com/Aptymok/SFI-RESEARCH-HUB/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/Reality_Chain.pdf', 'https://github.com/Aptymok/SFI-RESEARCH-HUB/blob/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/PUBLICATION_RECORD.md'] },
    limitations: [
      'Author-approved methodological working paper only; not peer reviewed. Zenodo DOI 10.5281/zenodo.24298387 was supplied by the founder; independent resolver metadata verification is NOT_OBSERVED.',
      'H1–H4 remain untested; no independent evaluation or externally observed scientific RETURN.',
      'Source registration and GitHub transport do not establish scientific validity.',
      'CC BY 4.0 applies solely to original author prose and diagrams; third-party sources and institutional signs are excluded.',
    ],
    missing: [
      {field:'peer_review',reason:'Independent scholarly review not performed.',sourceRef:'https://github.com/Aptymok/SFI-RESEARCH-HUB/blob/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/PUBLICATION_RECORD.md'},
      {field:'empirical_return',reason:'No external comparative empirical RETURN observed.',sourceRef:'https://github.com/Aptymok/SFI-RESEARCH-HUB/blob/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/PUBLICATION_RECORD.md'},
      {field:'doi_verification',reason:'Author-provided Zenodo DOI 10.5281/zenodo.24298387 is recorded, but Zenodo/DataCite resolver metadata and deposited-file identity were not independently read.',sourceRef:'https://github.com/Aptymok/SFI-RESEARCH-HUB/blob/main/05_RESEARCH_OBJECTS/SFI-RC-2026-METHOD-001/PUBLICATION_RECORD.md'},
    ],
  },
  ...SFI_EDITORIAL_OBSERVATIONS.map(canonicalObservationPublication),
]);

export function publicCanonicalObjectUrls(records: readonly SfiCanonicalObjectRecord[] = SFI_CANONICAL_OBJECT_REGISTRY): string[] {
  if (validateCanonicalObjectRegistry(records).length) return [];
  return records
    .filter((record) => canonicalPublicationDisposition(record).disposition === 'PUBLISH')
    .map((record) => record.canonicalUrl);
}
