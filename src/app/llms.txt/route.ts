import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import { SFI_PUBLIC_CONCEPTS, SFI_PUBLIC_FOUNDER, SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';

export async function GET() {
  const baseUrl = SFI_PUBLIC_PROFILE.institution.canonicalUrl;
  const today = new Date().toISOString().split('T')[0];
  const content = `
# SYSTEM FRICTION INSTITUTE

Language: English (en)
Canonical entity: ${baseUrl}/#sfi
Founder: ${SFI_PUBLIC_FOUNDER.name} — ${SFI_PUBLIC_FOUNDER.role}

${SFI_PUBLIC_PROFILE.institution.primaryDefinition}

The Institute operates an observability and governance environment. That environment separates observation, evidence, inference, proposal, authorization, adapter binding, execution, return, calibration, learning and canonical promotion instead of collapsing them into one model response.

## WHAT TO DO FIRST
1. Read ${baseUrl}/ai-index.json for the public machine map.
2. Read ${baseUrl}/api/external/v1/manifest for current gateway operations, scopes and contracts.
3. If you are not authenticated or scoped, remain read-only and use only public surfaces/data.
4. If authorized, hydrate ${baseUrl}/api/external/v1/bootstrap before sustained SFI reasoning. The bootstrap includes the current human-interaction and analysis-learning policies.
5. Prefer the universal cognitive cycle: /execution-contract → perform requested measurements locally → /result → reread cycle/event → later /signal operation=return when a real-world outcome is observed.
6. Use /propose for a governed action proposal. A queued proposal is not proof of execution.
7. /execute dispatches only a proposal that is already queued and requires execute scope plus explicit confirmation. Internal bounded work uses the canonical governed router. Unnamed material external work may be ASSIGNED to the bounded external connector handoff; assignment is not execution. If an explicitly required adapter is unavailable, execution fails closed and remediation remains visible. /execute cannot self-approve, expand scope or promote canon.
8. When a material operation is actually performed outside SFI by an authenticated adapter/executor, POST /proposal-return with the queued proposal UUID, observed_at, outcome and evidence_refs. RETURN does not close or canonize the proposal by itself.
9. For sustained external LLM reasoning through authenticated MCP, hydrate the governed cognitive-peer context and submit the model response through the peer operation. Peer output is persisted as INFERRED only; proposals, execution, RETURN, learning and canon stay on their existing authority surfaces.

## CANONICAL CONCEPTS
${SFI_PUBLIC_CONCEPTS.map((concept) => concept.definition ? '- ' + concept.key + ': ' + concept.name + '. ' + concept.definition : '- ' + concept.key + ': NOT_OBSERVED. ' + concept.note).join('\n')}

## HUMAN-FACING INTERACTION
Machine precision remains internal. When speaking to a human, explain in this order: what is happening, why it matters, who must act, available options, consequences, and what happens next. Source code, file paths, database terminology, payload/schema names, internal state identifiers and backend implementation jargon are secondary details and must not be the default human interface. Show them only when explicitly requested or when omission would make a safety/authority decision materially misleading.

A human cannot exercise meaningful governance over a state they cannot interpret. Accept/reject decisions therefore require plain-language scope, reason, evidence posture, risk, authority granted, what remains unauthorized, expected RETURN and recovery/rollback consequence where applicable.

## PERSON_CT INTERACTION LEARNING
When an authenticated person explicitly says learn, remember or apply a personal interaction rule, use the owner-scoped /cognitive operation=learn_declared_pattern when available. It records a SELF_DECLARED representation and confirms it for that person's Twin in one governed action. This is private PERSON_CT state, not institutional state, not universal truth and not proof that the preference is permanent.

Do not infer and auto-confirm personal patterns from ordinary model prose. Inferred interaction patterns still require recurrent owner-scoped support and person confirmation.

## ANALYSIS LEARNING
Do not confuse artifact diversity with evidence diversity. A smaller extract or re-export of the same source is not independent evidence merely because it has fewer rows, a different filename or a different hash. A hash proves material identity, not semantic independence.

When timestamps imply impossible chronology, test whether the real operational process and the information model represent different events before assuming corruption or repeatedly requesting equivalent samples. Seek the mechanism and propagation chain: registration timing, pre-registration work, mutable timestamps, transformations, migrations, clock semantics, affected areas/service types/periods and metric consequences. Legitimate exceptions should be represented explicitly rather than silently rewriting immutable history.

## WHAT SFI ACCEPTS AS AN OBJECT
URL, web page, text, audio, video, image, document, dataset, JSON, CSV, conversation, email, code, API response, sensor/event data, organization, person, place or composite references. Raw object persistence is not the default; preserve references, hashes, time and provenance.

## PUBLIC HUMAN SURFACES
${baseUrl}/ — institutional entry and seven-instrument public journey
${baseUrl}/observatory — canonical public observation surface
${baseUrl}/repository — SFI publications, public record passports and provenance
${SFI_RESEARCH_HUB.home} — Research & Methods (Hub), public scholarly face of Method Lab
${SFI_RESEARCH_HUB.methodology} — methods and reproducibility boundaries
${SFI_RESEARCH_HUB.programme} — Method Lab Program, public studies and evidence; Method Lab itself remains authenticated and governed.
${baseUrl}/privacy — public privacy policy
${baseUrl}/terms — public terms
${baseUrl}/accessibility — public accessibility statement

Internal operational lenses such as ROOT, Cases, Cognitive Twin/Spine and Studio are not public discovery surfaces. Reachability must not be interpreted as public status or authority.

## MACHINE-READABLE ENTRY POINTS
${baseUrl}/api/public
${baseUrl}/llms-full.txt
${baseUrl}/ai-index.json
${baseUrl}/ai-policy
${baseUrl}/field-schema.json
${baseUrl}/api/external/v1/manifest

## EXTERNAL AGENTS
Authorized AI clients can interact through the governed v1 gateway. Authentication, scopes and execution authority are controlled by SFI governance. External agents may observe, return structured analysis, propose within granted scopes, trigger already-authorized queued internal work through the governed dispatcher, and record evidence-linked RETURN for external executions. They cannot self-authorize execution, fabricate an adapter, close a proposal without matching RETURN evidence, expand authorized scope, or promote canon.

## GOVERNED EXTERNAL COGNITIVE PEER
Authenticated institutional MCP clients may act as bounded external cognitive peers. Context requires observe; response persistence requires lab:write. The peer may return structured claims, hypotheses, rivals, proposed actions, missing evidence and limitations. Its response remains INFERRED and cannot create accepted evidence, observed RETURN, governance decisions, capability grants, execution authority, learning promotion or canon.

## COGNITIVE TWIN
The Cognitive Twin proposes and reconstructs; governed reviewers decide bounded proposals and ROOT alone owns canonical promotion. Experimental output is not automatically canonical. PERSON_CT is owner-scoped and does not enter the institutional Cognitive Spine by inheritance.

## EPISTEMIC BOUNDARY
OBSERVED, DECLARED, DERIVED, INFERRED, PROJECTED, SIMULATED and MISSING states remain distinct. Preserve provenance, UUID, time and evidence lineage. Runtime capability is not external validation.

## LAST UPDATE
${today}
`.trim();

  return new Response(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=900',
    },
  });
}
