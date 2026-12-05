# MESA — Repository Bootstrap Manifest

**Prepared:** 2026-12-05  
**Record owner:** System Friction Institute  
**Status:** READY TO TRANSFER / REPOSITORY NOT CREATED  
**Target repository:** `Aptymok/mesa`  
**Target default branch:** `main`

## Purpose

This document is an institutional handoff manifest for creating the independent MESA implementation repository. It is not MESA source code, does not constitute a running product, and does not move SFI's institutional runtime into MESA.

SFI retains the research method, epistemic contracts, provenance patterns, and the historical record of the Hackathon design. MESA will have its own application code, AWS account/resources, merchant data, operational authority, secrets, and production lifecycle.

## Repository boundary

Create `Aptymok/mesa` as a separate repository. Do not place MESA's operational code under the SFI repository, and do not connect merchant traffic to SFI's institutional Supabase, Case Platform, ROOT, Cognitive Spine, or C07 runtime.

The MESA repository should begin with:

```text
mesa/
├── README.md
├── AGENTS.md
├── .gitignore
├── .python-version
├── pyproject.toml
├── cdk.json
├── infra/
│   ├── app.py
│   └── mesa_stack.py
├── services/
│   └── api/
│       ├── handlers/
│       ├── domain/
│       ├── adapters/
│       │   ├── pey/
│       │   ├── shopify/
│       │   └── woocommerce/
│       └── tests/
├── contracts/
│   ├── events/
│   └── api/
├── docs/
│   ├── architecture.md
│   ├── security-and-payment-integrity.md
│   └── evidence-and-demo-protocol.md
└── tests/
    ├── contract/
    └── integration/
```

This is a proposed initial layout, not an assertion that these files or directories already exist.

## Initial implementation sequence

1. Establish repository and branch protection / permissions appropriate to the owner.
2. Add project instructions, Python dependency management, formatting, static checks, and test commands.
3. Define event and operation contracts before writing payment handlers.
4. Implement the append-only operation event model and DynamoDB conditional-write strategy.
5. Implement Pey QR creation, signed webhook verification against the raw body, transaction read-back, and idempotent payment processing.
6. Implement the one-time guarded fulfillment release.
7. Add the operation passport read model and tests.
8. Only after the general payment path is operational, add separate Shopify and WooCommerce adapter packages against confirmed bounty briefs.

## First vertical slice

The first demonstrable slice is one operation with a real merchant and buyer:

Need → current merchant offer → explicit human authorization → Pey CoDi QR → signed webhook → transaction read-back → one guarded business action → reconstructable operation passport.

No LLM or agent may create an authorization, assert payment success, or release fulfillment. Those transitions must be grounded in explicit human authorization and verified provider evidence.

## Reuse contract with SFI

Adapt concepts and patterns from the following SFI files; do not import the SFI runtime or its privileged infrastructure:

- `packages/events/src/schema.ts`: typed epistemic events, source and lineage.
- `src/lib/events/eventStore.ts`: canonicalization and event integrity concepts.
- `src/lib/events/atomicAppend.ts`: atomic append and concurrent-head handling pattern, reimplemented with DynamoDB conditional transactions.
- `src/core/case-platform/reportAssembler.ts`: evidence and timeline reconstruction pattern for the MESA Operation Passport.
- `src/core/cognitive-spine/contracts/decisionProvenance.ts`: future decision provenance reference, not required for the first payment slice.

MESA must define explicit mappings for its own states, including `NOT_OBSERVED`, `UNKNOWN`, and `CONTRADICTED`. Do not silently map absence of a provider event to payment rejection.

## Security and deployment constraints

- AWS CDK, API Gateway, Python Lambda, and DynamoDB form the published Hackathon infrastructure baseline.
- Store Pey credentials and webhook secrets in a managed secret store, never in source control or event payloads.
- Verify webhook signatures against the unmodified raw request body.
- Use provider transaction identity for idempotency.
- A distinct second transaction against one QR must be recorded as a separate payment/overpayment condition, without repeating fulfillment.
- A payment confirmation is not evidence of delivery.
- No production charge may be created without explicit human authorization and validated merchant, amount, destination, and QR association.
- No sandbox-only or fabricated success path may be presented as production evidence.

## Intellectual-property gate

Do not add a license file or describe newly created MESA code as pre-existing SFI material until the Hackathon bounty assignment boundary is resolved in writing. The MESA core is being designed during the Hackathon period. Shopify and WooCommerce deliverables must remain separately identifiable and separately packageable. A shared core must not be represented as pre-existing merely because SFI has prior methodological components.

## Current creation blocker

The connected GitHub integration available in this session can inspect repositories and write files to existing repositories, but it does not expose a repository-creation operation. A repository search for `Aptymok/mesa` returned no result. Therefore:

- `Aptymok/mesa` is **NOT CREATED / NOT OBSERVED**.
- No MESA code, AWS resources, Pey credentials, merchant onboarding, or payment has been created or exercised.
- This manifest is committed only as an SFI institutional handoff record.
- The next execution step is to create the empty GitHub repository `Aptymok/mesa` with default branch `main`, then transfer this proposed layout into it and begin the first vertical slice.

