# WELL, HERE WE ARE. Journal Integration

## Purpose

WELL, HERE WE ARE. is an independent editorial journal. SFI receives bounded records from it to build institutional continuity without taking over its editorial authority.

## Direction and ownership

- Journal → SFI: repository progress metadata and already-public article records.
- SFI → Journal: future read-only reuse of existing SFI methods, research outputs and public-safe tools. This second direction is not implemented by the initial intake route.
- The journal remains the source of truth for its articles, drafts, private notes and editorial decisions.
- SFI remains the source of truth for its own methods, evidence ledger, research governance and institutional decisions.

## Inbound endpoint

`POST /api/external/v1/journal`

Required external credential scope: `journal:write`.

Accepted event types:

- `repository_commit`: commit SHA, branch and changed file paths.
- `publication`: public article ID, title, slug, category, publication timestamp, excerpt, public URL and bounded body text.

Events are appended to the SFI epistemic event store under logbook `WHA` with event name `external.well_here_we_are.record.persisted`.

Each request must carry a stable `commandId`. SFI derives a deterministic event ID, checks the existing command receipt and rejects reuse of the same command ID with a different payload. The endpoint uses explicit field allowlists.

## Epistemic and authority boundaries

- Repository commit metadata is imported evidence of a repository change, not evidence of deployment, runtime behavior or operational validation.
- A publication record establishes that public content was available to the bridge at ingestion time. It does not validate the article's claims.
- Ingestion is not a research review, ROOT decision, canonical promotion, DOI release or permission to publish from the journal.
- Private journey notes, drafts, credentials, local archive files and media binaries are not accepted by this route.
- SFI may classify and reuse ingested material in analysis. Any institutional promotion remains governed by existing SFI authority.

## Current implementation status

- SFI intake route committed to `main`.
- Journal GitHub Actions workflow committed to `main`.
- Journal-side setup instructions committed to `main`.
- Runtime activation is pending external credential configuration and a successful workflow receipt.
- The journal's existing filesystem-backed archive durability is outside this bridge and has not been validated here.
- SFI-to-journal capability consumption remains a separate read-only integration step; no SFI action can publish or edit journal content.
