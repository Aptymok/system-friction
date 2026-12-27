# Exact authorized Research Hub publication

Method Lab remains the single research-object writer. The public Research Hub
is a versioned derivative, not a second research ledger or scientific authority.

## Authority and byte identity

1. Register a research object with explicit public-only fields. Optional
   `publicExperiment` contains a public protocol text, hypotheses
   `{id,statement,falsifier}`, and public dataset descriptors
   `{title,identity,sourceUrl,scope}`. Do not copy raw experiment inputs,
   private evidence references or credentials. Missing public fields remain missing.
2. Generate the 1.1 review package. A promotion request freezes its exact sanitized
   file strings and package hash in the existing epistemic ledger **before**
   the subsequent PROMOTION_REQUESTED snapshot changes state and timestamp.
   Legacy proposals without that freeze only qualify if the historical
   pre-proposal insertion-time projection reproduces every approved file hash
   and the complete package digest exactly.
3. ROOT decides the existing `research_hub_promotion` proposal. Generic
   design approval/queueing, status or a model assertion is not disclosure
   permission. The authenticated ROOT Method Lab screen additionally requires
   explicit `authorize_hub_publication` confirmation, exact proposal ID,
   version and package hash. The backend checks the actual immutable ROOT
   decision event, sovereign profile and exact frozen file identities; it
   appends one idempotent authorization event containing the authorized bytes.
   The generic proposal lifecycle is not changed. This is not independent
   scientific review, a RETURN, a DOI, or automatic canon adoption.
4. The authorized institutional executor uses existing MCP
   `operateSfiLab` with user-bound sovereign ROOT OAuth, `execute` and
   `lab:read`: `pending_hub_publications` discovers bounded currently
   authorized selectors; `export_hub_package` accepts one exact selector
   `{proposalId,expectedVersion,expectedPackageHash}`. This rechecks the
   current proposal, genuine ROOT decision, explicit immutable authorization
   and exact byte identities. It returns only the sanitized package plus its
   scoped public authorization receipt. No ROOT IDs or private evidence IDs
   enter the public receipt. A receipt digest is not an independent signature.
5. The external executor transports exactly that envelope using the existing
   authorized GitHub connector to the **independent** Hub repository. The Hub's
   `python scripts/sync_research_hub.py --ingest envelope.json` verifies file,
   package and receipt identities, writes only the immutable version target
   `05_RESEARCH_OBJECTS/{objectId}/versions/{version}/` (or `05_AUDITS`),
   verifies exact local readback, and updates the existing derived index.
   Commit only those verified paths, with expected main parent and no force.
   Repeated exact delivery is idempotent; same version/different package fails.
6. After commit/deployment, the authorized executor calls
   `verify_hub_delivery` using the same selector. SFI independently reads
   public GitHub main's pinned file bytes, public receipt, and the live Hub
   authorized-publication index, object page, all eight served public file
   bytes and served publication receipt. Repository success before live
   index/page success is **REPOSITORY_VERIFIED_SITE_PENDING**, not published.
   Only verified dual readback appends an OBSERVED transport-return event.
   Method Lab displays this separately from scientific state, and does not
   rewrite earlier registered snapshots or imply scientific RETURN/canon.
   The pending selector disappears on a valid recorded delivery.

## Operational prerequisite and boundary

Ordinary MCP report exposes bounded public metadata, not exact package bytes.
PRIVATE/WORKING research fields are withheld; a genuine sovereign review may
request reviewerPreview with lab:read and governance:decide, but that is not
transport authorization. Exact command receipts are requester-bound; legacy
unbound receipts require sovereign review. Only the authorized export operation
can supply public transport bytes. Hub offline intake verifies integrity only;
its authorization provenance rests on authenticated export and controlled main.

There is no configured SFI runtime cross-repository GitHub writer shown in
this repository. The existing external connector is the transport capability;
a separately authenticated executor with authorized Hub main write permission
must perform and verify the Git operation. This change adds no secret,
provider, scheduler, service, migration, or automatic deployment. Locally
verified contract behavior does not establish that such an executor is
currently connected. Readback is public, scoped and credential-free;
authorization and data export remain authenticated. No current credential
or production action was exercised by the implementation tests.

The authorize/export checks are fail-closed for rejected/frozen/superseded
proposals, invalid data, missing Root events and package mismatches. The
executor must recheck the exact authorization immediately before transport;
without a cross-service transaction a later withdrawal cannot retroactively
recall bytes already disclosed. Each later research version and conclusion
requires a new matching approval.
