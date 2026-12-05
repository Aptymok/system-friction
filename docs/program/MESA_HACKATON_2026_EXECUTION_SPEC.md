# MESA — Hackatón México 2026: execution specification

**Status:** design baseline / NOT YET IMPLEMENTED  
**Prepared:** 2026-12-05  
**Repository:** Aptymok/system-friction  
**Target branch:** main  
**Product author:** System Friction Institute (SFI)

## 1. Product definition

MESA is a coordination and reconstruction layer for economic activity performed by independent people and businesses.

It connects needs and commitments; offers and availability supplied by real participants; human authorizations; CoDi payment messages and verified payment outcomes; fulfillment observations and evidence; and a reconstructable history of the operation.

MESA does not custody, aggregate, route, split, or disperse money. Each merchant remains responsible for its own commercial relationship, destination account, fulfillment, refunds, and customer obligations.

**Core promise:** reconstruct what was requested, offered, authorized, paid, fulfilled, changed, disputed, or left unconfirmed—without turning an inference or missing event into a fact.

## 2. Hackathon target

Pursue one general award plus two distinct bounty deliverables:
1. General project: MESA.
2. Shopify Bounty: a Shopify-specific integration deliverable.
3. WordPress Bounty: a separate WordPress-specific integration deliverable.

The public Pey prizes page confirms the two bounties and the common infrastructure requirement:
- AWS CDK deploys the project.
- AWS Lambda + API Gateway; functions written in Python.
- DynamoDB if the project persists data.

The public page does not expose a distinct functional acceptance brief for Shopify versus WordPress. The authenticated Pey portal / organizer response must be checked before committing to either bounty implementation.

Official deadlines (Mexico City time):
- Project registration and bounty enrollment: 2026-12-10 23:59.
- Final submission: 2026-12-12 23:59.
- Results: 2026-12-14.

A complete general submission requires a public demo, a video no longer than three minutes showing the complete CoDi message → result → product reaction, source/repository access or equivalent, declaration of prior/third-party components, and concise test instructions.

## 3. Competition rules and legal gates

### 3.1 CoDi and merchant funds

The project must generate at least one CoDi payment message through Pey's API and react to its result. A decorative, simulated, or merely promised integration does not satisfy the published rule.

Pey's terms prohibit an integrator from using a concentrator account to collect money for several merchants and distribute it later. They do allow a software platform to enable merchant accounts when each merchant registers and passes validation, receives funds only into a destination account it owns, and accepts Pey's terms.

They also allow a software provider to operate a merchant's integration with that merchant's authorization and under the applicable terms. Do not assume that a single MESA credential can create charges for unrelated merchants.

For real-money production use, the integrator must satisfy Pey's production requirements, including business status, a destination account in its own name, and Pey validation. A sandbox exists, but the final demo should not rely on a simulated payment being treated as a real CoDi result. Obtain written confirmation from Pey if production activation is not available.

### 3.2 Multi-bounty intellectual property

A project may enter multiple bounties only with a different deliverable for each sponsor; the same deliverable cannot be offered to two sponsors. The general award does not require assignment. A bounty winner assigns patrimonial rights in the specific deliverable. A deliverable may require a perpetual, irrevocable, worldwide, royalty-free license to the team's own pre-existing components it needs to run.

The MESA core is being designed during the Hackathon period, not before it. Therefore, the boundary between the general MESA project, the shared core, the Shopify deliverable, and the WordPress deliverable must be clarified in writing before the architecture treats the shared core as outside both bounty assignments. Do not represent newly built code as pre-existing SFI code.

### 3.3 Binding organizer questions

Before bounty implementation, obtain written answers through the Pey portal and/or the official legal contact:

1. Can one MESA project enter both bounties when it submits two distinct, separately packaged connectors, one for Shopify and one for WordPress?
2. If both connectors call a shared MESA service/core built during the Hackathon, is that core considered part of either bounty deliverable, or may it remain part of the general project? What license, if any, would each sponsor receive?
3. Do the bounties have separate functional acceptance criteria beyond the published AWS CDK / Lambda / API Gateway / Python / DynamoDB stack requirement? Where are their complete briefs and assignment templates?
4. How should the Hackathon rule that each project uses one adult team member's Pey credentials be applied to a software platform that enables individual merchants to register and validate their own destination accounts?
5. Is a production CoDi payment required for bounty validation, or is the required standard a functional production API integration with a verifiable payment result? The final demo should aim for a real low-value payment unless Pey confirms otherwise.

No written answer is yet observed.

## 4. Reuse of existing SFI capabilities

The repository contains reusable prior work. Reuse its concepts and contracts; do not expose institutional write surfaces as a public commerce API.

### Reusable foundations
- packages/events/src/schema.ts: typed epistemic event shape, source, lineage, confidence, occurrence time, payload, canonicalization.
- src/lib/events/eventStore.ts: event construction, canonical hash material, append/read/chain verification.
- src/lib/events/atomicAppend.ts: atomic append pattern and hash-chain head handling.
- src/core/case-platform/reportAssembler.ts: source/record/evidence relationships, canonical references, unresolved-reference reporting, evidence assessment and timeline reconstruction.
- src/core/cognitive-spine/contracts/decisionProvenance.ts and src/lib/institution/cognitiveSpineProvenanceReconstruction.ts: provenance and decision-path reconstruction patterns.

### Not a reusable MESA runtime as-is
- The current SFI event store is backed by SFI's existing Supabase infrastructure and institutional authority model. Do not write public merchant events directly into its ROOT-governed surface.
- Case Platform access is tenant- and role-gated and is not a public merchant event API.
- C07 mission queue code is feature-gated, bounded to an authorized case/canary, and explicitly not a released public queue. It is not the MESA commerce orchestrator.
- Existing cognitive-agent execution is governed by SFI's own execution contracts and case authorization. Do not expose it to MESA merchants or imply that C07 is operationally released.

### Prior-component declaration
The following Git history confirms that the reusable foundations existed before the Hackathon construction period began on 2026-11-14:
- Event schema: latest relevant schema-alignment commit 2026-08-07 (commit 66164090b4cedd760850437879fccc26f9143f52; foundational schema commit 2026-05-27).
- Event store: relevant audit-hardening commits through 2026-10-14 (for example cf2914f88f3d7a384c0ed99d837af957034fc790).
- Reality Chain/report assembler: relevant provenance and passport work through 2026-11-04 (commit f809c4ff3ddb0b7d5cb099fb11c7157295f3c56e).
- Cognitive decision-provenance reconstruction: implementation commits dated 2026-08-16 (for example e23be88a4fa5e3ccacf0da6402b302f2347cb83e).

In the final submission, declare the SFI methodology and any repository components actually reused, identifying which existed before the Hackathon and which new code was built during it. Keep this declaration truthful and reviewable.

## 5. MVP boundary

### Demonstrate one complete real operation
1. A real buyer submits one bounded need.
2. A real supplier or merchant provides a current offer from its own data.
3. A human buyer accepts the offer and explicitly authorizes the purchase.
4. MESA creates a CoDi QR through Pey for the merchant that is entitled to receive that payment.
5. Pey sends a signed webhook; MESA verifies the Standard Webhooks signature.
6. MESA reads back the transaction from Pey where supported and checks transaction identity, status, amount, payment method, and associated QR.
7. A confirmed payment triggers one bounded action, such as marking the order paid and releasing a preparation/fulfillment task.
8. MESA reconstructs the operation timeline and shows source, actor, authorization, event time, record time, payment result, fulfillment state, and unresolved gaps.

Use two agent roles only:
- **Buyer/coordination agent:** decomposes a need, queries authorized supplier data, compares offers, and proposes a next action.
- **Supplier agent:** reads the supplier's own availability and returns an offer. It cannot commit inventory, accept an order, or initiate a charge without the owner's authorization.

An LLM may structure requests and proposals. It cannot establish that an event occurred, authorize a payment, or promote its inference to evidence.

### Excluded from the MVP
- Weather and general web research.
- Multiple autonomous purchasing agents.
- Multi-merchant payment aggregation or pooled settlement.
- Automatic refunds, lending, credit, escrow, or dispute adjudication.
- Broad inventory forecasting.
- Full Shopify and WordPress feature parity beyond the smallest demonstrable bounty-specific connectors.

These remain future extensions, not hidden promises in the demo.

## 6. Event and payment integrity

### Epistemic states
Use explicit states aligned with SFI's existing event model:
- DECLARED: a participant's assertion or commitment.
- OBSERVED: an event directly received from an identified source.
- DERIVED: a reproducible calculation from recorded inputs.
- INFERRED: an interpretation that remains an interpretation.
- NOT_OBSERVED: an expected event has no confirming record at the stated cutoff.
- CONTRADICTED: evidence conflicts with a claim.
- UNKNOWN: the state cannot be determined from available information.

Absence of a webhook is not a bank rejection. A timeout is not a payment failure. A payment confirmation is not proof of delivery.

### Pey webhook rules
- Verify the Standard Webhooks signature against the raw request body before accepting the event.
- Persist the exact provider event identity and relevant payload fields needed for reconstruction.
- Use transactionId as the payment-event idempotency identity.
- A retry of the same transactionId must not repeat the business side effect.
- Pey documents that one QR may receive multiple payments before expiration; each payment has a different transactionId. A second distinct transaction is not a webhook retry. Record it as a second payment / overpayment condition and require review; do not trigger the fulfillment action a second time.
- Use a short QR expiry (minimum documented expiry is 360 seconds) where compatible with the use case, but still handle multiple distinct payments safely.
- Never infer a payment rejection solely from missing confirmation.
- Store Pey credentials and webhook secrets in AWS Secrets Manager or an equivalent secret store; never in source code, browser code, public logs, or DynamoDB event payloads.

## 7. AWS implementation baseline

Use Python AWS CDK for infrastructure unless the bounty brief explicitly permits another CDK language. All API handlers are Python Lambda functions behind API Gateway. DynamoDB is the operational store.

### Minimum service surface
- POST /operations: create an operation and record the initial need.
- POST /operations/{id}/offers: record an offer from an authorized supplier.
- POST /operations/{id}/authorizations: record explicit human authorization.
- POST /operations/{id}/charges: create a Pey CoDi QR for the entitled merchant.
- POST /webhooks/pey: verify and process Pey webhook deliveries.
- GET /operations/{id}/passport: return the reconstructable timeline and current derived state.

Keep the public API small. Shopify and WooCommerce adapters should translate their own order events into the MESA operation contract; they must not duplicate the reconstruction engine.

### DynamoDB single-table pattern
Use operation-scoped partitioning and conditional writes:
- PK = OP#<operation_id>
- SK = META for the operation head and current version.
- SK = EVT#<zero-padded-sequence>#<event_id> for immutable events.
- PK = PAY#<transaction_id>, SK = DEDUP for a durable payment-event deduplication record.

For every append, compute the canonical event hash using the prior operation hash. Use TransactWriteItems with a conditional update of the operation head, immutable event insertion, and payment dedup insertion (when applicable). A conditional failure must not be reported as a successful append. This is a per-operation chain; do not imply a single global chronological chain across all merchants.

The exact schema, GSIs, TTL policy, IAM permissions, and retention policy must be validated before deployment. Payment deduplication records must not expire while the corresponding payment remains relevant to audit.

### Payment action guard
Maintain a separate conditional business-state transition for the operation:
- only AUTHORIZED -> PAYMENT_CONFIRMED -> ACTION_RELEASED is eligible;
- the action release must be conditional and occur once per operation;
- additional distinct payments against the same QR are recorded but cannot release the action again;
- mismatched amount, wrong QR mapping, invalid signature, unknown transaction, or ambiguous read-back goes to review without action.

A webhook handler must be safe under concurrent deliveries and retries.

## 8. Bounty adapter boundaries

### Shopify deliverable
A separate adapter receives a Shopify order event (initially order creation/update), verifies the Shopify webhook authenticity, maps the order to a MESA operation, and returns the MESA status/passport link to the merchant workflow. Use Shopify's current supported webhook/API mechanism and least-privilege scopes.

### WordPress deliverable
A separate WooCommerce adapter receives order events, verifies the WooCommerce webhook HMAC signature, maps the order to a MESA operation, and returns the MESA status/passport link to the merchant workflow. Use the supported WooCommerce REST/webhook interfaces.

The two adapters must be distinct code deliverables and separately documented. Do not assume that sharing the same newly created core satisfies the bounty IP terms; resolve this with the organizers first.

## 9. Demo acceptance criteria

The demo is accepted internally only when all of the following are observed:
- a real participant submits a need;
- a real supplier provides an offer from its own current data;
- a human explicitly authorizes the offer;
- the product generates a Pey CoDi message;
- a payment event is received and signature-verified;
- the transaction read-back (where supported) agrees on identity and amount;
- the same webhook delivered twice causes one business action;
- a second distinct payment against the same QR is preserved and does not repeat the action;
- the operation passport reconstructs the source, offer, authorization, charge, payment, action, and fulfillment state;
- an absent expected event remains NOT_OBSERVED, not REJECTED;
- the public demo remains accessible without invitation, with safe test credentials if login is required.

No simulated provider, synthetic bank event, fabricated metric, or hardcoded success state may be presented as an observed outcome.

## 10. Immediate work order

1. Obtain the full bounty acceptance briefs and written answers to the five legal/credential questions.
2. Establish the actual Pey account state and whether production credentials can be approved in time.
3. Identify one real merchant/supplier willing and eligible to participate, with its own destination account and explicit authorization.
4. Implement the Python AWS CoDi path and operation event chain first.
5. Run and record a real low-value payment and webhook round-trip.
6. Add the smallest distinct Shopify and WooCommerce adapters that meet the confirmed bounty briefs.
7. Complete the public demo, three-minute video, prior-component declaration, and test instructions.
8. Submit early enough to verify the Portal has accepted the complete package.

## 11. Current evidence ledger

### OBSERVED
- Public Pey prizes page lists Shopify and WordPress bounties at MXN $60,000 each and the AWS CDK / Lambda / API Gateway / Python / DynamoDB requirements.
- Hackathon rules require functional Pey CoDi API integration and a reaction to the result; they specify the general evaluation weights and final delivery elements.
- Pey documentation describes QR creation, Standard Webhooks signatures, transactionId, transaction read-back, and multiple payments per active QR.
- SFI main contains the event schema/store, atomic append, reality-chain/report assembly, decision-provenance reconstruction, and a gated C07 queue.

### DECLARED / USER-SUPPLIED
- The user's Pey prizes page content and bounty infrastructure requirements were supplied in the conversation and are consistent with the public prizes page.

### INFERRED
- The safest hackathon MVP is one real merchant-facing CoDi payment and one real supplier offer, with the rest of the network modeled as authorized operation relationships rather than a pooled-payment network.
- The general MESA project and the two bounty connectors should be kept separable.

### UNKNOWN / BLOCKED
- Pey account status, API credentials, production eligibility and approval.
- Actual bounty-specific acceptance briefs and assignment templates in the authenticated Portal.
- Written Pey interpretation of shared-core/IP treatment and multi-merchant credentials.
- Availability of a real merchant/supplier participant.
- Whether production payment is required for bounty acceptance or a verified sandbox result is sufficient.
- Any MESA code, AWS stack, payment, merchant onboarding, public demo, or hackathon registration has been implemented or completed.

## 12. Source register

- Hackatón México rules: https://hackatonmexico.com/reglas
- Pey prizes page: https://pey.build/prizes
- Pey CoDi API: https://docs.pey.mx/docs/api/codi-api/
- Pey QR creation: https://docs.pey.mx/docs/api/create-qr/
- Pey QR payment webhook: https://docs.pey.mx/docs/webhooks/codi/qr/
- Pey webhook verification: https://docs.pey.mx/docs/webhooks/introduction/
- Pey transaction lookup: https://docs.pey.mx/docs/api/get-transaction/
- Pey API terms: https://pey.mx/legal/terminos-api
- Shopify webhook docs: https://shopify.dev/docs/api/webhooks/latest
- WooCommerce webhook docs: https://developer.woocommerce.com/docs/apis/rest-api/v3/webhooks/


## 12. Official-rule verification update — 2026-12-05

This section supersedes any earlier ambiguity in this document where the official rules are more explicit.

### 12.1 Production is mandatory

The current official rules page, last updated 2026-11-04, states:
- A project must integrate the Pey API functionally and demonstrably: generate at least one CoDi payment message through the API and react to its result (for example, via status webhooks).
- Projects must function in the production environment to be considered for deliverables.
- For real-money production use, the integrator must be a legal entity or an individual with business activity, provide business identity details and a destination CLABE in their own name, and pass Pey validation.
- Pey does not guarantee that production approval will complete before the submission deadline.

Consequently, a sandbox-only demonstration is not sufficient under the published general rules. The project must obtain production readiness; a real low-value payment is the most direct evidence that the complete flow works, but do not execute a charge until account eligibility, merchant identity, amount, destination, and human authorization are confirmed.

### 12.2 Postulation is a hard gate

Postulation closes 2026-12-10 at 23:59 Mexico City time. A project not postulated by then cannot be delivered, even if fully built. Final delivery closes 2026-12-12 at 23:59. The public demo and the three-minute video must show the CoDi message through the product's reaction to its result. Demo and video must remain accessible through results.

### 12.3 Public-sector participant eligibility

The rules expressly allow public servants to participate, while making each participant responsible for checking compatibility with their applicable public-service obligations, including the General Law of Administrative Responsibilities. This is a participant-side compliance check, not a reason to presume ineligibility. Before accepting any award or signing a bounty assignment, confirm applicable INEGI rules on outside activities, conflicts, intellectual property, use of work time/equipment/data, and receipt of prizes.

### 12.4 Bounty IP and separability

The current rules confirm:
- Multiple bounties are allowed only with a different deliverable for each sponsor.
- A bounty assignment covers the specific code, designs, documentation, models, content, and materials created during the Hackathon to solve that bounty.
- If the bounty deliverable needs the team's own pre-existing components, the sponsor receives a perpetual, irrevocable, worldwide, royalty-free license to those components unless the bounty brief says otherwise.
- The team cannot continue using, licensing, or commercializing the assigned bounty deliverable after assignment unless the sponsor grants a license.
- The team may renounce before signing the assignment, retaining its IP.

The two adapters therefore need to be genuinely separable deliverables. A shared MESA core written during the Hackathon is not automatically a pre-existing component and must not be represented as one. Obtain a written interpretation of the boundary before enrolling in either bounty.

### 12.5 Evidence sources checked 2026-12-05

- Official rules, last updated 2026-11-04: https://hackatonmexico.com/reglas (sections 3, 5, 6, 8, 10, 12, 15).
- Official prizes page: https://pey.build/prizes (Shopify and WordPress bounty amounts and shared AWS requirements).


## 13. Review corrections — actor identity, webhook idempotency, production gate, and bounty sequencing (2026-12-05)

This section adds implementation requirements identified by the external review. It does not claim that any of them are implemented.

### 13.1 Actor authentication

Buyer and supplier actions must be attributable to verified actors. A buyer authorization must identify the buyer and bind approval to the exact operation, offer, merchant, amount, and purpose. A supplier offer must identify the merchant actor and its authorized data source.

MVP options:
- Prefer Cognito if configuration and deployment fit the remaining schedule.
- Otherwise issue a cryptographically signed, short-lived, single-use link to a verified participant contact channel. Bind it to actor, operation, permitted action, expiry, and unique nonce. Store a hash/nonce consumption record and consume atomically. Reject replay, expiry, scope mismatch, and wrong-operation use.
- A link URL alone is not identity proof. Record issuance, delivery channel, consumption, and resulting actor action.
- Buyer approval does not substitute for merchant authorization, and vice versa.

### 13.2 Pey webhook raw body and replay protection

Verify Standard Webhooks signatures against the exact original request bytes. With API Gateway and Lambda, account for isBase64Encoded; decode the body exactly once when true. Do not parse and reserialize JSON before signature verification. Validate the signed timestamp within a bounded tolerance window before accepting the event. Parse and validate the payload only after signature verification.

Retain the event identity, timestamp, signature verification result, and a raw-body digest sufficient for audit. Never log webhook secrets.

### 13.3 Webhook retry and idempotent 2xx behavior

Keep provider webhook-event identity separate from Pey transactionId.

- A valid event that is durably accepted receives 2xx.
- An exact valid retry of an already accepted provider event receives 2xx and causes no repeated side effect.
- A valid new event referring to an already processed transactionId receives 2xx after recognizing the duplicate; do not repeat payment or fulfillment transitions.
- A distinct transactionId for the same QR is recorded as a second payment/overpayment; it receives 2xx after durable recording but cannot release the commercial action again.
- Invalid signature/timestamp/schema and transient persistence failures must not be acknowledged as accepted.
- A conditional-write conflict is an idempotent duplicate only when the stored record proves that exact event/transaction was already accepted. Otherwise treat it as a real conflict/failure.

### 13.4 SFI prior-component declaration

The SFI foundations reviewed in §4 are TypeScript implementations in the separate SFI repository. The MESA bounty runtime requires Python. The defensible declaration is therefore:
- SFI's pre-existing methodology and reference implementations informed MESA's event model, epistemic typing, lineage, hash-chain, atomic-append, and provenance design.
- MESA's required Python runtime is a new implementation unless specific source code is actually copied or adapted.
- Do not claim direct code reuse if only concepts and designs were reused.
- The final prior-component declaration must distinguish pre-Hackathon SFI assets, third-party dependencies, and new MESA code written during the Hackathon.

### 13.5 Production readiness checkpoint

Set an internal production go/no-go checkpoint for **2026-12-08 at 18:00 Mexico City time**. Record Pey account validation, production credentials, integrator eligibility, a real participating merchant with its own destination account and authorization, and the ability to execute a safe low-value production payment.

The published rules require production functionality. Sandbox-only evidence must be labeled SIMULATED/SANDBOX and must not be represented as satisfying that requirement. If prerequisites are not met by the checkpoint, mark the production path BLOCKED and escalate with Pey; do not silently redefine acceptance.

### 13.6 Bounty sequencing without abandoning the dual-bounty objective

The declared target remains the general award plus Shopify and WordPress bounties, each with a distinct deliverable. Build in this order:
1. MESA core: authenticated actors, multi-agent handoffs, operation evidence, authorization boundary, and CoDi payment lifecycle.
2. First connector: choose based on the actual full brief, access to a test merchant/store, IP terms, and time remaining.
3. Second connector: keep independently packageable and implement after verifying its brief, IP boundary, and remaining capacity.
4. Pursue both if two distinct deliverables can be completed and legally separated by the deadline. If the evidence makes that impossible, document the reason and decision explicitly; do not silently drop either target.

### 13.7 Minimum multi-agent demonstration

The MVP must show separate, bounded agent executions and recorded handoffs:
- Request Agent: structures a buyer's need.
- Supplier Agent: retrieves a current offer from an authorized merchant source.
- Offer Evaluation Agent: compares sourced offer fields with the request.
- Coordinator Agent: routes tasks and tracks dependencies.
- Evidence Agent: records agent inputs, outputs, timestamps, actor identity, and provenance.

A deterministic authorization service, not an LLM, gates payment creation. Agents cannot invent stock or prices, accept commitments on behalf of merchants, approve charges, or declare a payment or delivery complete.


## 14. MESA implementation status — repository read-back 2026-12-05

This section records the current state observed in the independent repository `Aptymok/mesa`. It supersedes any earlier implication that all §13 requirements are still only design requirements, but it does not convert committed code into an exercised or validated production system.

**Repository state observed**
- Repository: https://github.com/Aptymok/mesa
- Branch: `main`
- Latest commit read during this update: `382be4cce10abf37cb4519e6c008765d3d44ef77376b1a6f38e8340a5eb145a9`
- The repository contains Python source, tests, AWS CDK definitions, local verification scripts, and separate Shopify/WooCommerce adapter modules.

### 14.1 Implemented in code

- Typed operation, actor, offer, payment authorization, payment observation, and event contracts.
- Deterministic buyer authorization bound to the exact buyer, operation, offer, merchant, amount, currency, purpose, and validity window.
- Append-only buyer authorization and merchant payment-account consent records, with separate revocation records.
- QR creation workflow that requires both persisted buyer authorization and merchant-owner consent. A DynamoDB transaction rechecks both records and absence of revocations before the external QR request.
- Pey client code for bank-account read-back, CoDi QR creation, and transaction read-back. The merchant account must be ACTIVE and its provider-returned holder name must match the legal name declared in the merchant consent record. This is a name match, not independent legal KYC.
- Durable QR-creation intent before the provider POST. A network/5xx ambiguity is recorded as `CREATION_UNKNOWN`; no automatic second QR POST is issued.
- Standard Webhooks signature and timestamp verification over the original API Gateway body bytes, including base64 recovery.
- Pey QR webhook normalization against transaction read-back, including transaction ID, QR ID, merchant destination account, amount, PAID status, CODI method, payable type, currency, and payment timestamp.
- DynamoDB payment classification: first valid transaction can make fulfillment `RELEASE_READY`; a distinct second transaction is recorded as overpayment without another release; duplicate transaction IDs retain their original accepted/overpayment classification.
- Signed webhook receipt persistence before 2xx, early duplicate receipt recognition, and 5xx on unresolved provider/persistence failures.
- Operation Passport reconstruction library for event hash-chain validation, payment records, buyer authorization/revocation, merchant account consent/revocation, and webhook receipts.
- AWS CDK source for API Gateway, Python 3.12 Lambda, DynamoDB with point-in-time recovery and retain policy, Cognito participant user pool/client with buyer and merchant-owner groups, authenticated Passport route, and imported Secrets Manager references.
- Read-only Shopify Admin GraphQL adapter (API version 2026-10), read-only WooCommerce REST API v3 adapter, and a provider-neutral catalog observation contract.
- Deterministic Request, Supplier, Offer Evaluation, and Coordinator role workflow. It reads a real catalog when credentials are supplied, records agent executions and handoffs, persists up to 25 matching normalized catalog observations with explicit truncation, and routes candidate selection to merchant confirmation. It does not create an accepted offer or reserve stock.
- Local PowerShell and Bash scripts to install dependencies, run tests, and synthesize CDK.

### 14.2 Not implemented or not operationally exercised

- Cognito user pool, buyer/merchant-owner role groups, JWT actor resolver, and authenticated Passport route are defined in code, but they are not deployed or operationally exercised. Account recovery and admin role-assignment workflows are not yet exercised. The domain contracts do not establish legal identity or merchant KYC.
- No merchant onboarding workflow or independent proof of legal account ownership beyond explicit consent records and Pey account-name read-back.
- No Shopify OAuth/app installation or merchant-facing Shopify app.
- No WordPress plugin or brief-verified WordPress bounty deliverable. The WooCommerce REST connector is a Python client, not a WordPress plugin.
- No live merchant credentials have been connected; no actual catalog observations have been obtained from Shopify or WooCommerce.
- No LLM provider is connected. The current role chain is deterministic Python, not a model-driven autonomous agent system.
- No fulfillment worker or merchant-side action has been executed and read back.
- A Cognito-protected Operation Passport HTTP route is defined in code but not deployed or exercised; no user interface exists.
- No successful AWS synthesis result, deployment, or production runtime exercise has been observed.
- No production Pey credentials, real merchant transaction, signed live webhook, or real CoDi payment has been exercised.
- A CI run on the preceding code state passed all 54 Python tests (`54 passed in 0.11s`). The same run failed during CDK synthesis because API Gateway `add_method` received unsupported `method_options`; the call was corrected to `options`, and DynamoDB PITR was updated to the current CDK specification in commit `f6a9619`. A rerun against that correction has not yet been observed.

### 14.3 CI correction and validation state

The first observed GitHub Actions run failed at checkout because the repository exposes SHA-256 Git object IDs while the runner's checkout action initialized SHA-1 (`fatal: mismatched algorithms: client sha1; server sha256`). The workflow was changed to obtain the public source archive instead of using Git transport. A subsequent run successfully downloaded the archive and passed all 54 Python tests, but failed at CDK synthesis due to an invalid API Gateway argument. The invalid argument was corrected and the current DynamoDB PITR property adopted; a new run has not yet confirmed synthesis. The workflow retains a manual `workflow_dispatch` path.

### 14.4 Current gates remain unchanged

- The 2026-12-08 18:00 Mexico City production go/no-go checkpoint remains active.
- Production eligibility still depends on Pey validation, production credentials, eligible integrator/account destination, a real merchant with its own authorized destination account, and a safe low-value production payment.
- The two bounty deliverables must remain distinct and separable. The public prize page does not provide the complete functional briefs; the written questions to Pey listed earlier remain unanswered and have not been sent.
- The 2026-12-10 postulation deadline and 2026-12-12 final delivery deadline remain hard gates.

**Institutional interpretation:** MESA has progressed from architecture documents to a substantial committed Python implementation, including a deterministic multi-role catalog workflow and payment/webhook foundations. It has not yet reached operational exercise, empirical validation, production readiness, or bounty-submission readiness. Do not report those states as complete until the corresponding real observations and RETURNs exist.


## 15. Buyer operation entry point — implementation update 2026-12-05

Repository read-back from `Aptymok/mesa` confirms a new authenticated buyer entry point has been added on `main`.

### Implemented in committed code

- `POST /operations` is now defined in the API and protected by the Cognito authorizer.
- The handler resolves the authenticated participant from Cognito claims and permits only the buyer role to create a request.
- The request validates a bounded item description, integer quantity, three-letter currency, and optional buyer notes. It does not accept a merchant identity, offer, payment amount, or authorization as buyer-declared facts.
- The initial operation `STATE` record, hash-chain `HEAD`, and `REQUEST_CREATED` event are written in one DynamoDB transaction. A partial creation is not reported as successful.
- The event is marked `DECLARED` and records the buyer's request. It is not an observed catalog result, merchant offer, inventory reservation, order acceptance, or payment authorization.
- Unit tests cover atomic three-record creation, canonical event/head hash agreement, invalid request rejection without database writes, and transaction failure behavior.

### Validation state

- The first CI attempts after adding the tests failed during pytest collection because the test parameter name `request` is reserved by pytest. This is a test-harness defect, not a failure of the operation-creation implementation.
- The parameter was renamed to `payload` in commit `704b19d97fbeae112d280779437364b5a909f9309e35a9b130603aefa6e26770`.
- At the time of this update, a passing CI run for that correction has not yet been observed. CDK synthesis and deployment remain unverified.
- The endpoint is code-defined, not deployed or exercised against a real Cognito pool or DynamoDB table.

### Remaining lifecycle gap

The next missing operational chain is merchant-side offer acceptance and buyer payment authorization, followed by a protected QR-creation route. The current `POST /operations` endpoint creates only the buyer's declared request. It intentionally does not create fake offers or enable payment. The previously implemented QR workflow remains a domain function without an API route, and its current operation-state creation behavior must be reconciled with the new pre-existing operation `STATE` before it can be connected safely.

### Meaning for MESA

MESA now has a real code-level starting point for a buyer operation and an initial append-only evidence record. This closes the "no way to begin an operation" gap in the API design. It does not close the full commerce lifecycle, and it does not change the production, merchant, Pey, bounty-IP, or deadline gates in §14.4.


## 16. CI follow-up — test correction and commit-pinned source archive (2026-12-05)

The first two CI attempts that included the new operation-creation tests exposed a test-only defect: pytest reserves the parameter name `request`. The test parameter was renamed to `payload`, but the first correction left one stale reference in the test call. A second correction changed that call to `request=payload` in MESA commit `6a25279b83a5efd384411169b8b7067098197ab7e7dd5f654af87fd2ca5b9b06`.

The next observed run still executed a source snapshot containing the stale reference. To remove ambiguity caused by rapid successive commits and branch-archive retrieval, the workflow was then changed to download the archive for the exact triggering commit SHA rather than the mutable `main` branch. That workflow correction is committed as `74f4b9d2add0537a8f497e6df13e0edabaa02e4c78ad53dba8f5c69770f65cb9`.

**Current validation:** GitHub Actions run 139 (`47567471770`) was observed queued after the commit-pinned workflow change. Its completion, pytest result, and CDK synthesis result have not yet been observed. Do not report the new operation-creation tests or current CDK synthesis as passing until that run completes successfully.


## 17. CDK synthesis correction — current Python API Gateway signature (2026-12-05)

GitHub Actions run 139 (`47567471770`) validated the new operation-creation tests: **60 passed in 0.16 seconds**. CDK synthesis then exposed that `IResource.add_method` in the installed AWS CDK Python API does not accept an `options` object. The current Python reference documents `authorizer` and `authorization_type` as direct keyword-only arguments to `add_method` (AWS CDK `ResourceBase` reference: https://docs.aws.amazon.com/cdk/api/v2/python/aws_cdk.aws_apigateway/ResourceBase.html).

Both the authenticated `POST /operations` and `GET /operations/{operationId}/passport` methods were changed to pass those arguments directly. MESA commit: `11b461aba7b1cfee5ecc41e660a2f6278f86509eef5d5bf6985f2e96226e9a02`.

GitHub Actions run 140 (47567575662) for the exact correction commit completed successfully. Its test and CDK synthesis steps both report success. This verifies the test suite and synthesized infrastructure for commit 11b461a; it does not establish AWS deployment or runtime exercise.


## 18. Passport reconstruction of the buyer request — implementation update 2026-12-05

A follow-up read of the operation lifecycle found that the buyer's initial request was durably stored in STATE and in the hash-linked REQUEST_CREATED event, but the Passport's state projection did not expose the request fields. This made the initial reconstruction incomplete even though the source records existed.

### Corrective implementation on MESA main

- The Passport state projection now includes the buyer-declared item query, quantity, currency, notes, operation status, and epistemic status.
- Its scalar reader now handles DynamoDB string and numeric attributes, so the integer quantity is not silently omitted.
- A regression test verifies that a Passport reconstructed from persisted state returns all six fields and preserves the DECLARED status.
- Changes were committed directly to main; no branch or pull request was created.
- Latest MESA commit at this update: fab9ed07a57b3413de2695219e91756a12d7743a90554375ad066ded8067bd98.

### Validation and boundary

GitHub Actions run 145 (47570656335) for commit fab9ed07a57b3413de2695219e91756a12d7743a90554375ad066ded8067bd98 completed successfully. Its test and AWS CDK synthesis steps both report success, including the new Passport regression test. This verifies tests and synthesis for that commit only; deployment and runtime exercise remain NOT OBSERVED.

This change improves the reconstruction of the buyer's declared request. It does not add merchant offer acceptance, buyer payment authorization API routes, QR creation API routes, a WhatsApp channel, fulfillment execution, AWS deployment, or a live Pey payment. Those remain open lifecycle gaps.


## 19. Buyer operation route wiring audit — corrective implementation 2026-12-05

A source-level audit after §18 found a discrepancy: the buyer operation creation function and import existed, and the CDK stack had an operations resource, but the Lambda handler did not dispatch POST /operations and the CDK resource did not register its POST method. Earlier documentation therefore overstated API route availability.

### Corrective changes committed to MESA main

- Added an authenticated endpoint function that resolves Cognito claims, permits only the buyer role, validates JSON input, and calls the atomic operation-creation function.
- Added handler dispatch for POST /operations and a Cognito-protected API Gateway POST method.
- Added tests for successful atomic creation, merchant-owner denial, missing authentication, and malformed JSON rejection without database writes.
- Changes were committed directly to main. Latest code/test commit at this note: 88a607b72e718ee0b344f8dc2099032bcab809cd70f689d9c0e4f622ee9a7f44.

### Validation boundary

The code and infrastructure changes are committed, but a CI run for this exact commit has not yet been observed. The route must remain CI-UNVERIFIED until GitHub Actions completes successfully. It is still not deployed or exercised against a real Cognito/API Gateway/DynamoDB environment.

This audit correction supersedes any earlier statement implying that POST /operations was already available in the deployed API. No deployed API endpoint is claimed.


## 20. CI return on buyer-route wiring — test fixture correction 2026-12-05

MESA CI run 149 (47570850820) for commit 88a607b failed in pytest: 64 tests passed and one role-boundary test failed because the test's merchant-owner Cognito claims omitted the required admin-assigned merchant_id. The endpoint correctly rejected the incomplete identity with 401; the test expected 403 without supplying a valid merchant-owner identity.

The test fixture was corrected to include the merchant binding when exercising the merchant_owners group. Correction commit: e5c9a09d0179aa1a8198252529d4c54e319c19e3c567f04c58b43ea5f44faf10. CI run 150 (47570899032) was observed in progress at the time of this note. Do not report the buyer route as CI-verified until run 150 completes successfully.

The production behavior remains bounded: only an authenticated buyer can create the buyer-declared request; a merchant-owner identity is rejected; malformed or missing authentication does not write to DynamoDB. No deployment or live Cognito exercise has occurred.

## 21. Commercial lifecycle API integration — implementation update 2026-12-05

This update records the latest source read-back from Aptymok/mesa after connecting merchant offers, buyer authorization, merchant destination-account consent, CoDi QR creation, revocation controls, and Passport access.

**Latest MESA commit observed:** 374d2d1c7b2d99fb2cbc9717f211c14eccbecfa53854b71fe7c2029f0e441fd4 on main.

### 21.1 Implemented in committed code

- Merchant offer creation is available at POST /operations/{operationId}/offers, protected by Cognito. It requires a merchant-owner identity bound to the merchant, a valid operation event chain, and a source reference found in a persisted CATALOG_OBSERVATIONS event belonging to that merchant.
- The offer's quantity and currency must match the buyer's request. The merchant explicitly declares the total amount, description, and expiry. A catalog match is not silently promoted to a merchant offer.
- Offer record, MERCHANT_OFFER_CONFIRMED event, and operation-head advance are written in one DynamoDB transaction. A merchant-provided idempotency key makes retries resolve to the same offer identity; reusing the key with different offer details is rejected.
- Operation Passport now exposes confirmed offer records. A merchant owner may read the Passport only when the owner identity and merchant binding match a confirmed offer on that operation, or the recorded payment participant state.
- Buyer authorization is exposed at POST /operations/{operationId}/offers/{offerId}/authorizations. The amount, currency, and merchant are derived from the persisted offer, not accepted as buyer-controlled payment fields. The buyer's verified contact and identity-provider provenance are retained with the authorization.
- Merchant destination-account consent is exposed at POST /merchants/{merchantId}/payment-account-consents, with merchant binding checked against the Cognito actor.
- QR creation is exposed at POST /operations/{operationId}/payment-qr. The merchant owner invokes it using the persisted buyer authorization and merchant account consent. The workflow reads back the Pey bank account, checks ACTIVE CoDi status and account-holder-name match, reserves the operation before the provider POST, and does not blindly retry ambiguous outcomes.
- Buyer authorization revocation and merchant account-consent revocation are exposed as separate authenticated routes. Original authorization records remain unchanged.
- The QR reservation workflow was corrected to update the buyer-created operation STATE under conditional checks rather than attempting to create a second STATE record. This resolves a direct incompatibility between operation creation and QR reservation.
- The API Gateway CDK stack now includes the corresponding Cognito-protected routes.

### 21.2 CI RETURN

GitHub Actions run 167 (47578215610) for the exact MESA commit 374d2d1c7b2d99fb2cbc9717f211c14eccbecfa53854b71fe7c2029f0e441fd4 completed successfully:
- Python test suite: 65 passed in 0.16 seconds.
- AWS CDK infrastructure synthesis: success.

Earlier CI runs exposed a missing optional AWS SDK import during test collection; the import was moved into the DynamoDB execution path. The final run above verifies the corrected source state. CI and CDK synthesis do not establish AWS deployment, live Cognito execution, live merchant catalog access, or a real Pey payment.

### 21.3 Remaining operational gaps

- There is still no merchant-facing route or user interface to configure Shopify/WooCommerce credentials and invoke the catalog workflow. The workflow remains a Python callable and requires real merchant credentials.
- No live catalog has been observed from a participating merchant.
- No production AWS deployment or Cognito user/merchant-owner onboarding has occurred.
- No production Pey credentials, real CoDi QR, signed live webhook, or real payment have been exercised by MESA.
- No fulfillment worker or merchant-side action has been executed and verified.
- No web/mobile user interface exists.
- No Shopify OAuth/app installation or separate WordPress plugin deliverable has been completed.
- The deterministic agent chain is not yet an LLM-backed agent system.

**Institutional interpretation:** the backend now contains a code-level path from a buyer request through a merchant-confirmed offer, exact buyer authorization, merchant account consent, and Pey QR creation, with revocation and evidence reconstruction. The catalog acquisition entry point, live participants, deployment, payment RETURN, and fulfillment remain open. Therefore this is a CI-verified backend implementation increment—not an operationally exercised commerce application or production-ready hackathon submission.

