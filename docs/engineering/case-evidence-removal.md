# Case evidence removal · v1

**Scope:** one persisted `EVIDENCE` row in the authorized Case Platform, not a
global privacy-erasure promise. This includes closed cases without revising their
historical conclusions. Reports exported previously, source material, other cases,
other storage, backups and third-party archives are deliberately outside scope.
An observed deletion from the case does not prove those copies are unavailable.

## Governed operation
- POST `/api/cases/{caseId}/evidence-removals` with
  `{"operation":"request","objectId":"<case object UUID>","reason":"<short justification>"}`.
  A verified, active tenant OWNER/ADMIN/OPERATOR registers the exact evidence
  reference, version, hash, row digest, scope, requester, timestamp and 24-hour
  validity in the existing case audit ledger. No raw evidence is copied.
- Independently, an active OWNER/ADMIN with verified email sends
  `{"operation":"prepare","requestId":"<UUID>","decision":"APPROVE"|"DENY","justification":"<reason>"}`.
  The returned `signedBytes` is the exact UTF-8 string to sign. Review the case
  record and the returned packet before signing. No automatic signer exists.
- Sign those bytes with the approver's own Ed25519 private key outside the server;
  send the base64url signature (no padding) with the same fields and
  `operation:"decide"`. Neither key material nor raw evidence belongs in the
  request/decision justification. The server binds the public key to the authenticated
  approver, not a key supplied by the request. Missing, duplicate or untrusted keys
  fail closed.
- `GET ...?requestId=<UUID>` retrieves an authorized request and its persisted receipt.
  A signed DENY creates a decision receipt and leaves the object untouched.
- PostgreSQL serializes against case changes, confirms current requester and
  independent approver roles, validity and exact evidence row digest, then appends
  the signed decision and removes the case row in one transaction. Retries cannot
  silently repeat a decision. A tombstone blocks reinsertion of the retired
  semantic identity; a future restoration must be a separately approved operation.
  Direct evidence update/delete and lifecycle-audit rewrite are blocked.

## Trust and deployment boundary

Provision `SFI_EVIDENCE_APPROVER_PUBLIC_KEYS_JSON` **only after independently
verifying identity and proof of possession**: object keyed by the active authorized
user UUID, value public Ed25519 JWK `{kty:"OKP",crv:"Ed25519",x:"<base64url>"}`.
No shared keys, no Neon machine identity, no private key in Vercel or Supabase.
Verification is performed on the authenticated server; RPCs are service-role only
and the database remains a trusted administrative boundary. Signed request context
and receipt hash are internally verifiable; this is not independent time-stamping.
Publish only a separately authorized non-sensitive receipt commitment with a
third-party timestamp; never automatically publish the evidence, signed reason,
user identity or a low-entropy content hash.

The Reality Chain incorporates verified removal receipts into its current input
hash and blocks certification when the evidence was removed or a receipt cannot
be verified. The Passport and Horizon show case-copy removal time, reference and
receipt hash, not a claim that the original source has disappeared or that the
full reconstruction horizon was crossed. Older reports are kept historical; they
are not silently rewritten. Historical report exports may still contain data:
complete physical erasure/retention and external anchoring require separate
inventory and authorized handling. No production migration or actual key
enrollment is performed by this change; verify with an authorized isolated tenant,
two distinct enrolled approvers/requesters and read-back before release.
