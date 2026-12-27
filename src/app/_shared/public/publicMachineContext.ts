import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import { createHash } from 'node:crypto';
import { SFI_PUBLIC_CONCEPTS, SFI_PUBLIC_FOUNDER, SFI_PUBLIC_PROFILE, SFI_PUBLICATION_ARTICLE } from '@/app/_shared/public/institutionProfile';

/** Single public rendering source for the route and bootstrap identity. */
export function renderSfiPublicMachineContext(capturedAt: string) {
  const baseUrl = SFI_PUBLIC_PROFILE.institution.canonicalUrl;
  const canonicalInstant = new Date(capturedAt).toISOString();
  if (canonicalInstant !== capturedAt) throw new Error('non_canonical_constitution_timestamp');
  const today = canonicalInstant.split('T')[0];
  const content = `
# SYSTEM FRICTION INSTITUTE — MACHINE-READABLE ARCHITECTURE

${SFI_PUBLIC_PROFILE.institution.primaryDefinition}

The Institute operates an institutional observability and governance environment. Public human surfaces, machine-readable representations and governed operational interfaces are distinct layers; no route is treated as authority merely because it is reachable.

## CANONICAL HOST
${baseUrl}

## CANONICAL ENTITY AND ATTRIBUTION

- Canonical entity: System Friction Institute (SFI), ${baseUrl}/#sfi
- Canonical language: English (en)
- Founder: ${SFI_PUBLIC_FOUNDER.name} — ${SFI_PUBLIC_FOUNDER.role}; ${SFI_PUBLIC_FOUNDER.url}
- Controlled software source asset: https://github.com/Aptymok/system-friction. This is a verified repository asset, not an institutional sameAs identity.
- Working paper: ${SFI_PUBLICATION_ARTICLE.title}; ${SFI_PUBLICATION_ARTICLE.url}. Status: author-approved working paper, not peer reviewed; H1–H4 and independent external RETURN remain unverified.

## CANONICAL CONCEPTS
${SFI_PUBLIC_CONCEPTS.map((concept) => concept.definition ? '- ' + concept.key + ' — ' + concept.name + ': ' + concept.definition : '- ' + concept.key + ': NOT_OBSERVED. ' + concept.note).join('\n')}

## CANONICAL PUBLIC HUMAN SURFACES
- ${baseUrl}/ — institutional entry and seven-instrument public journey
- ${baseUrl}/observatory — canonical public observation surface
- ${baseUrl}/repository — SFI publications, public record passports and provenance
- ${SFI_RESEARCH_HUB.home} — Research & Methods (Hub), public scholarly face of Method Lab
- ${SFI_RESEARCH_HUB.methodology} — methods and reproducibility boundaries
- ${SFI_RESEARCH_HUB.programme} — Method Lab Program, public studies and evidence; Method Lab itself remains authenticated and governed.
- ${baseUrl}/privacy — public privacy policy
- ${baseUrl}/terms — public terms
- ${baseUrl}/accessibility — public accessibility statement

ROOT, Cases, Cognitive Twin/Spine and Studio are internal operational lenses/workspaces, not independent public institutional surfaces. Their data contracts may remain operational without being advertised as public architecture.

## MACHINE DISCOVERY
- ${baseUrl}/llms.txt — compact AI orientation
- ${baseUrl}/llms-full.txt — extended AI orientation
- ${baseUrl}/ai-index.json — structured public AI index
- ${baseUrl}/ai-policy — epistemic and governance policy
- ${baseUrl}/field-schema.json — public evidence schema
- ${baseUrl}/api/external/v1/manifest — external-agent capability manifest
- ${baseUrl}/sitemap.xml — search-engine discovery
- ${baseUrl}/robots.txt — crawler policy

## GOVERNED EXTERNAL AGENT INTERFACE
Authorized external agents may use the v1 gateway to observe, propose, run supported internal/laboratory operations and return evidence. Authentication and scopes are user-managed. Proposal authority, adapter binding, execution, return, calibration and canonical promotion are distinct.

Important execution boundary:
- POST /api/external/v1/execute validates that a proposal is already queued and inspects persisted adapter state. It does NOT self-authorize, write executed_at or mark the proposal accepted.
- Unnamed material external work may be assigned to external_connector_handoff_v1. That persisted assignment only exports the approved scope to an authenticated external executor; it does not claim the side effect occurred.
- If the proposal explicitly requires another adapter and that adapter is unavailable, /execute fails closed and remediation remains required.
- After a real execution occurs through the authenticated external executor, POST /api/external/v1/proposal-return with proposal_id, observed_at, outcome and evidence_refs.
- proposal-return records OBSERVED return evidence with proposal UUID lineage but does not close the proposal, claim causal proof, complete calibration or promote canon.
- ROOT outcome recording must reference a RETURN event belonging to the same proposal.

Endpoints:
- GET /api/external/v1/console
- GET|POST /api/external/v1/cognitive-peer
- POST /api/external/v1/execution-contract
- POST /api/external/v1/result
- GET|POST /api/external/v1/signal
- POST /api/external/v1/observe
- POST /api/external/v1/propose
- POST /api/external/v1/execute
- POST /api/external/v1/proposal-return
- POST /api/external/v1/lab

## OPERATIONAL FLOW
proposal → authorization → routing/readiness → assignment → adapter-specific execution → proposal-scoped RETURN → calibration → candidate learning → ROOT canon/close.

The governed execution router and self-healing bootstrap remain bounded capabilities. Internal work may auto-dispatch only after authorization. External connector handoff may assign already-authorized material work, but the external side effect and its RETURN remain separately observable and evidence-bound.

## GOVERNED EXTERNAL COGNITIVE PEER
The authenticated MCP may project an institutional user-bound LLM into SFI as a governed external cognitive peer. GET /api/external/v1/cognitive-peer hydrates bounded Cognitive Spine/institutional context under observe. POST /api/external/v1/cognitive-peer persists a structured peer response under lab:write as INFERRED only. The route rejects attempts to mint observed RETURN, truth/canon, governance decisions, authority/capability grants, execution receipts or learning promotion. Any next action must traverse the existing evidence, proposal, execution, RETURN, calibration and promotion owners separately.

## COGNITIVE TWIN
The Cognitive Twin is a governed proposal and reconstruction system. It can generate proposals in normal language, reconstruct operational state from evidence and longitudinal traces, and participate in laboratory protocols. Delegated controllers may decide bounded operational proposals where authorized; ROOT alone owns canonical promotion.

## EPISTEMIC STATES
OBSERVED, DECLARED, DERIVED, INFERRED, PROJECTED, SIMULATED and MISSING states are not interchangeable. Runtime capability does not constitute external validation. Every claim should preserve provenance, time, UUID and evidence lineage.

## PRIVACY
Authenticated ROOT state, private evidence, credentials, account memory and non-public laboratory material are not public evidence and must not be inferred from the public surfaces.

## LAST UPDATE
${today}
`.trim();

  return { content, renderedUtcDate: today };
}

/** Measure public bytes; never substitute another file or an unverifiable hash. */
export function readSfiPublicMachineContextIdentity(capturedAt: string) {
  try {
    const { content, renderedUtcDate } = renderSfiPublicMachineContext(capturedAt);
    return {
      ref: '/llms-full.txt',
      hash: createHash('sha256').update(content, 'utf8').digest('hex'),
      bytes: Buffer.byteLength(content, 'utf8'),
      renderedUtcDate,
    };
  } catch (error) {
    return {
      ref: '/llms-full.txt',
      hash: null,
      bytes: null,
      renderedUtcDate: null,
      warning: `constitution_read_failed:${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
