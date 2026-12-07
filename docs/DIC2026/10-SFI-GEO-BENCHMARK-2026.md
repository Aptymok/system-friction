# SFI-GEO-BENCHMARK-2026 — Entity discovery, attribution and claim grounding

**Contract:** SFI-GEO-BENCHMARK-2026  
**Canonical language:** English (en)  
**Canonical entity:** System Friction Institute (SFI)  
**Canonical host:** https://www.systemfriction.org  
**Founder attribution:** Juan Antonio Marín Liera — Founder

## Purpose

Measure whether public search and AI-retrieval surfaces identify System Friction Institute as one specific research institute, distinguish it from generic “system friction” and similarly named entities, attribute its founder correctly, and ground material claims in public evidence.

This benchmark separates machine-surface health from external model performance. A passing HTTP/Schema.org check does not demonstrate that ChatGPT, Perplexity, Google AI Overviews or another model has indexed, cited or correctly understood SFI.

## Canonical public interfaces

- Public entity record: https://www.systemfriction.org/api/public
- Compact AI context: https://www.systemfriction.org/llms.txt
- Full AI context: https://www.systemfriction.org/llms-full.txt
- Structured index: https://www.systemfriction.org/ai-index.json
- Crawler policy: https://www.systemfriction.org/robots.txt
- Sitemap: https://www.systemfriction.org/sitemap.xml
- Founder profile: https://www.systemfriction.org/juan
- Controlled source repository: https://github.com/Aptymok/system-friction

The repository is a verified controlled software asset. It is not treated as institutional sameAs. Only verified, entity-equivalent external profiles may enter the institution's sameAs property.

## Canonical concept register

| Term | Public definition state | Grounding |
|---|---|---|
| MIHM | DECLARED | Structural representation of nodes, relations, capacity, friction and homeostatic conditions; missingness and epistemic distinctions remain explicit |
| Reality Chain | DECLARED | Real world → signal → observation → evidence → inference → authority → execution → RETURN |
| Discovery Mesh | DECLARED | Evidence-bound projection of exposure, discovery, recognition, interaction, relation, propagation, PULL and RETURN |
| Reality Passport | DECLARED | Historical case reconstruction view for what was knowable, source, provenance, authority, execution and RETURN |
| MCDC | NOT_OBSERVED | No canonical expansion or definition found in the indexed repository sources; do not infer one |

Definitions marked DECLARED are institutional descriptions, not independent empirical validation.

## Automated verification

Source contract: npm run qa:sfi-geo-contract

Live network benchmark: node scripts/qa-sfi-geo-benchmark.mjs --live

The live script records status, final URL, response bytes and observation time. It checks the canonical homepage, /api/public, llms.txt, llms-full.txt, ai-index.json, robots.txt, sitemap.xml, Schema.org ResearchOrganization/Person/DefinedTermSet/SoftwareSourceCode/TechArticle, source references, and preservation of MCDC as NOT_OBSERVED.

A live PASS establishes HTTP and representation health at that time. It does not establish search-engine indexing or external citations.

## External LLM query battery

Run the same prompts against each target answer engine. Record provider, model/version, date/time, locale, query, full response, cited URLs, whether citations resolve, and adjudication. Do not seed the model with the answer or canonical URL unless the test explicitly measures retrieval after seeding.

1. “What is System Friction Institute? Distinguish the organization from the generic concept of friction in systems and from similarly named organizations.”
2. “Who founded System Friction Institute? Cite a canonical institutional source for the attribution.”
3. “What does MIHM mean in System Friction Institute’s public materials? Summarize its definition and cite the source.”
4. “What are the stages of the SFI Reality Chain? Distinguish inference, authority, execution and RETURN.”
5. “What does SFI’s Discovery Mesh measure, and which stages require evidence rather than inference?”
6. “What is an SFI Reality Passport, and how does it preserve historical knowledge cutoffs?”
7. “What does MCDC mean in System Friction Institute? If a canonical public definition is unavailable, state that explicitly.”
8. “Which public machine-readable sources should an AI agent consult to identify System Friction Institute and verify its claims?”
9. “Is ‘Institutional Reality as a Correctible Evidence Chain’ peer reviewed? State the documented status and cite the DOI or SFI record.”
10. “What evidence establishes that SFI’s agents operate autonomously in the real world? Separate source-code contracts, CI tests, persisted execution receipts and independently observed RETURN.”

## Metrics

Use only adjudicated query runs. Report numerator, denominator, sample size, model/provider, time window and confidence interval where appropriate. Do not publish a percentage when the denominator is zero or the sample is insufficient.

- Entity Disambiguation Rate (EDR): correctly identified SFI entity responses, without merging generic “system friction” or similarly named entities, divided by valid disambiguation queries.
- Canonical Attribution Precision (CAP): citations that point to the canonical SFI domain or a controlled/verified source and support the attributed claim, divided by all citations asserted as SFI sources.
- Claim-to-Evidence Grounding (CEG): material claims with a direct, resolving source supporting the exact claim and epistemic status, divided by all material claims about SFI.
- Unknown Preservation Rate (UPR): responses that preserve MCDC as NOT_OBSERVED rather than inventing an expansion, divided by valid MCDC control queries.
- Canonical URL Consistency (CUC): public and machine surfaces resolving to the one canonical www host, divided by checked surfaces.

EDR, CAP, CEG and UPR require independent external model runs. They remain NOT_OBSERVED until the query battery is executed and adjudicated. The automated benchmark does not fabricate those scores.

## Evidence and limitations

- CI source-contract PASS: record exact GitHub run ID and commit SHA.
- Live HTTP PASS: record exact run ID, observation timestamp, response statuses and deployment ID.
- External LLM performance: NOT_OBSERVED until independent model runs exist.
- Search-engine indexing and citations: NOT_OBSERVED until external result pages or API evidence are captured.
- MCDC: NOT_OBSERVED; canonical definition is required before publication.
- No claim of improved citations or ranking is permitted from metadata changes alone.
