# SFI · Canonical Information Architecture · 2026-08-12

Status: ACTIVE implementation decision and development preflight.

## Rule

SFI does not create a new surface when an existing implementation can be kept or absorbed. Git history is the archive; dead application code is deleted rather than quarantined.

Before modifying code, every human or agent must observe the current repository, the active contracts, the live persistence surface when relevant, and the governance state of the requested change. Development starts from the existing structure; it does not start from a blank architectural hypothesis.

## Mandatory development preflight

Every implementation must be able to answer, before creating files or writers:

1. **Owner** — Which canonical surface or supporting surface owns this capability?
2. **Existing capability** — What existing module, route, contract, reader, writer, agent capability or database object already serves part or all of this need?
3. **Absorb vs create** — Why can the change not be absorbed into that existing implementation? If it can be absorbed, no parallel file or subsystem is created.
4. **Single writer** — Which existing writer is authoritative for the institutional object being mutated? A UI, lens, agent or scheduler may not create a second writer merely for convenience.
5. **Persistence** — What is preserved before interpretation, and where are identity, provenance, epistemic class, time, lineage and authorization recorded?
6. **Front / back / DB delta** — What changes in frontend, backend and database respectively? `NONE` is a valid and preferred answer when no new layer is required.
7. **Replacement** — If a capability is absorbed or replaced, which redundant runtime file, route, component or writer is removed in the same change? Temporary coexistence requires an explicit external-contract reason and removal condition.
8. **Execution boundary** — What may execute automatically, what requires governed authorization, what RETURN/evidence is expected, and what remains ROOT-only?
9. **Rollback** — How is the change reversed without erasing evidence or history?
10. **Verification** — Which existing domain boundary check, typecheck, build and bounded observation of the affected capability prove the change did not fragment SFI?

If these questions cannot be answered, the change is not ready to be implemented.

## Reuse-before-build invariant

The required order for development is:

`observe existing structure → preserve relevant state → identify owner → reuse/absorb → extend only if necessary → test reversibly → record RETURN → remove redundancy → merge`

A new backend module, frontend component, API route, database object, registry, scheduler, agent or surface is a last resort, not a default implementation technique.

A file is justified only when it owns a responsibility that cannot be represented coherently by an existing owner. File count is not progress.

## Physical source ownership

The ten domains below locate the existing code; they do not create ten applications or ten writers. HTTP routes and URLs are unchanged.

| Directory | Responsibility |
|---|---|
| `src/core` | Institutional contracts, cycle, case platform, cognition, internal orchestration and safety. |
| `src/root` | Sovereign authority, governance, institutional review and ROOT projection. |
| `src/world` | WorldSpect, World Vector, observation, public World projection. |
| `src/methods` | MIHM, ScoreFriction, MOP-H, calibration, prediction and instrument logic. |
| `src/agents` | Governed capabilities, registry and execution; one cognitive cycle and one agent executor. |
| `src/lab` | Experimental, preregistered and controlled research execution; separate experimental mechanisms from live operation. |
| `src/studio` | Material, audio, multimedia and specialist analysis. |
| `src/memory` | Evidence, data planes, continuity records, AMV, institutional memory, atlas and documentary corpus. |
| `src/integrations` | External providers, OAuth, MCP, SDKs, Supabase connection, Python and adapters. |
| `src/app` | Next.js routes and shared presentation; institutional behavior stays in its domain. |

The governed cycle in `src/agents/runtime/cognitiveCycle.ts` is the single whole-cycle cognitive executor. Its agent execution path is `runCognitiveAgent` → the registered executor → the existing atomic epistemic event writer. The universal signal gateway owns admission; initial and resumed universal cycles share one lifecycle-run writer. Field, Studio and institutional cognition call the same cognitive cycle directly with their distinct authorized inputs. A cognitive execution receipt is not an empirical RETURN or authority to act.

O03 removes the fixed-order model pipeline, its 17-agent registry and duplicate executors, and the old low-injection aggregate writer (which could insert an active perturbation from global projections unrelated to the input case). The two unconsumed legacy POST contracts `/api/sfi/execution` and `/api/sfi/run` explicitly return 410 after their existing authority gate; they never reinterpret old raw payloads or grant new authority. Existing historical reads remain available; new cycle work uses `/api/external/v1/signal` with its existing scoped credential, or `/api/root/cognitive-runtime` for an explicitly authorized individual capability. Existing specialist methods, evidence, drafts and media persistence remain intact. Universal continuation only consumes its own logbooks, not specialist checkpoints.

No new files, tables, scheduled jobs or deployment paths are introduced. Git history permits rollback; no historical evidence is rewritten.

## O08 · One persistent institutional field (2026-12-21)

Founder-directed presentation decision: one interactive System Friction Institute interface, in English. The world field is continuously visible; the lower function rail opens a bounded reading and work area within the same mounted interface. URLs remain durable addresses to the existing authorized capabilities, not separate visual products. No instrument owns its own application screen merely because it has a name.

- Observe: world measurements, source provenance, territories, weak signals, historical states and trajectories.
- Investigate: competing explanations, experiments, conditional projections and material analysis; use the existing method registry and governed selector, not a new list of methods or parallel runners.
- Apply: accept a question from a person, institution or organization; project (declared attractor) → task/case → evidence links, with time, cutoff, horizon, method selection, authority and RETURN. A project is not a proven attractor; a visual link is not a causal relation.
- Knowledge: scientific developments, publications and the institutional record.
- Govern: authority-bound decisions, delegated capabilities, evidence admission, continuity and learning; access is controlled by the existing identity and API gates.
- Institute and Access: public institutional identity, collaboration and session/account operations.

WorldSpect provides admissible observed inputs. Temporal degradation, persistence, volatility and trust shape the numerical display. Streamlines are a visual model, not observed physics or validated project predictions. Project effects require compatible territorial/domain observations and bounded temporal hypotheses, with missing or contradictory signals explicit. Evidence remains in its original language and provenance. English applies to UI labels and instructions, not rewriting source records.

Remove duplicate scene consoles, parallel navigation, obsolete panorama art/video and generated decorative assets once the existing capability is reachable from this interface. Specialist functions preserve their internal controls; do not remove historical evidence, weaken permissions, or promote any implementation to operational RETURN by visual integration alone.

### World field identity and temporal screening

- The founder's gold hexagonal mark (six inner vertices and one displaced node) replaces the existing shared `public/icon.svg` asset; the same asset serves the header and browser favicon. No alternative brand assets or second navigation are added. The lower function rail is the sole global navigator.
- WorldSpect's existing longitudinal reader provides a bounded, read-only temporal screen of at most 16 persisted snapshots. It compares only a contiguous suffix of compatible source IDs/count and derivation mode; inadequate trust, degradation, source changes or ambiguous times break comparability. A minimum of five baseline samples and two held-out observations is required. The declared robust threshold is a screening rule, not a calibrated probability. Same-direction co-occurrences are displayed as derived links, never causal relations.
- Preserve the persisted observation timestamp rather than the current read time. The field only renders temporal candidates for its matching snapshot. Unavailable history, insufficient history and no detected deviation remain distinct; no missing measurement becomes zero change. Candidates are pointers for the existing investigation function and do not automatically open work, certify phenomena, authorize intervention, or bypass the governed mission queue.

### Event-driven world attention (first bounded autonomy)

After a successful current WorldSpect measurement (scheduled, authorized ingest or authenticated MCP), use the same cached 16-snapshot reader and temporal screen. Require matching primary snapshot identity and hash. Only the first or changed attention signature (candidate direction/class, inadequate history or scale boundary) is recorded through the existing atomic epistemic event writer, with deterministic per-snapshot identity and source lineage. No model inference, new agent, polling loop, scheduler, provider replication or historical recovery-triggered alert. ROOT reads the last recorded notice on demand; no sovereign decision, empirical RETURN, intervention, confirmed phenomenon or promotion is inferred. The existing continuity worker remains responsible for governed queue recovery. Missing reads and failed writes remain unconfirmed.

Initial retrospective pilot, 2026-12-21: the public longitudinal archive supplied 16 snapshots from December 17–21, cutoff 2026-12-21T14:28:57.240Z, snapshot aac80087-7c74-44e1-ae49-c45caa680b76. Applying the declared screening criteria in a read-only independent calculation yielded eight comparable domains, no threshold-crossing deviation, BIO and TECH at their scale boundary (1 throughout), CLIMATE with six and MEMETIC with three contiguous comparable samples. The result is a measurement-quality investigation target, not proof of world stability, validated detector performance, or a persisted production notice. Next contrast: a new authorized measurement and ROOT read-back of the resulting notice.

### Authenticated field interaction

- An empty-point probe reads the same relaxed model potential as the plotted field. Coordinates are semantic and viewport-relative, not geographical. Input contributions, snapshot recency and missing observations must be explicit.
- The authenticated index projects actual project membership and tasks from the Case Platform. Anonymous users see no private project topology. Project creation starts with name and declared goal; a task may start with the natural-language question in the generic research profile. Specialist classification and execution need evidence and authority; a generic declaration is not a completed cognitive interpretation.
- Existing case-source references may point to a specific admitted evidence object in a readable same-tenant source case. Preserve its identity, version/hash and original case; review is required before admission to the receiving case. A shared reference is not a new evidence object or a causal edge.
- Reality Chain provides the reconstruction check, gaps and documented next observation; it must not manufacture an answer before evidence supports it. Lab continuation reads the authorized case, retaining its question and allowing explicit preparation with recorded sources or supported official statistics. Missing inputs are surfaced, not silently filled. Agent observation planning and mission execution still use existing scope and authority gates.

## Five operational surfaces

### `/root` — Authority and institutional work queue
Purpose: review what changed, inspect agent mandate/execution, resolve governed proposals and decisions, and read the institutional logbook.

Owned capabilities: governance, agents, Cognitive Twin decision candidates, audit/logbook, bounded sovereign actions.

Not owned: the end-to-end case pipeline, public observatory, Field execution, laboratory simulation, Studio specialist analysis.

ROOT is an observability and authority surface, not a recurring manual transition operator. Routine routing, assignment, execution, calibration and retry may proceed automatically when an already-governed contract permits it. Human intervention is reserved for explicit authority boundaries, sensitive mutation, scope expansion, external/irreversible action, publication, conflict resolution and canon promotion.

### `/pipeline` — End-to-end institutional cycle
Purpose: run one traceable cycle from object and evidence through method selection, laboratory, optional Studio analysis, Field return, contrast, Cognitive Twin learning and ROOT closure.

Studio is optional specialist analysis, not a dependency of the institutional core.

### `/field` — Observed intervention and return
Purpose: run governed MOP-H / Field cases against reality, preserve evidence, intervention identity, return window, observed return and contrast.

`/field` is not a separate product or role surface. Its useful capture constraints are absorbed into Field; static or duplicate scaffolds are removed.

### `/method-lab` — Controlled experimentation
Purpose: execute simulations, CRL, CHRONOS, Cognitive Twin reentry and bounded sociotechnical/economic tests without converting simulation into observation.

The existing Apex sociotechnical pilot belongs here. It is not a separate laboratory or namespace. Cognitive Twin experiments extend the existing Cognitive Twin/Method Lab contracts rather than creating `ct-specs` or `ecosystems` applications.

### `/observatory` — Longitudinal published observation
Purpose: expose publicable world state, phenomena and trajectories without leaking private cases or turning inference into observation.

Target layers: current state, phenomena, trajectories, attractor/regime reading and weak-signal promotion when evidence supports it.

The human posture is primarily observational: one place should make current state, change, blocked work, execution, RETURN, calibration and required decisions legible without requiring navigation through implementation modules.

## Supporting surfaces

### `/studio`
Specialist analysis workspace. It may participate in a pipeline cycle, but the core institutional cycle must not depend on it.

### `/library`
Durable documentary corpus and publication surface. It is not an execution engine.

## Visual lenses are not surfaces

The routes represented by the dynamic SFI scene system — including `systems`, `archive`, `falsification`, `optionality`, `governance`, `authority`, `agents`, `identity`, `models` and `genai` — are **visual/semantic lenses over canonical read contracts**. They are not independent bounded contexts.

A lens may:

- select and annotate an authorized read model;
- change visual emphasis or navigation;
- expose a focused question about the same institutional state.

A lens may not:

- own a private database table merely because it has a route name;
- introduce a parallel writer;
- create a duplicate agent registry, memory, ontology or state machine;
- become an independent operational application without a new explicit architectural decision.

If a lens needs new durable state, the state must be owned by one of the canonical surfaces/capabilities and then projected into the lens.

## Capabilities that are not independent apps

- AMV: internal orchestration/memory capability consumed by ROOT, Method Lab and the pipeline.
- World Vector / WorldSpect: observational context owned by Observatory and consumed elsewhere with provenance.
- ScoreFriction: instrument/product capability. It does not justify another ROOT dashboard merely because it has components.
- Cognitive Twin: the versioned developmental/decision-learning representation (including CT-A01 and its reentry/Decision Transfer contracts). It is not a surface and it does not inherit truth or canon authority.
- Cognitive Spine: the already-existing institutional reconstruction/projection/integration layer under `src/core/cognitive-spine`. It materializes sealed, profile-bounded snapshots and carries allowed context across Runtime, Studio, ROOT, Field, Method Lab, Decision Transfer, WorldSpect, Atlas and Library. It may expose bounded Twin memory/decision context through explicit adapters, but it does not turn context into evidence, does not grant truth authority and is not a second Twin implementation.
- Atlas: longitudinal reference function. Private operational views belong inside ROOT; public longitudinal representation belongs in Observatory. No third parallel Atlas implementation.

`Cognitive Spine` is the correct name for the transversal operational anatomy. A visual anatomy may expose CT-A01 as a developmental organ inside that anatomy, but visualization must reuse the existing Spine contracts/status rather than create a parallel `Spine` or `Twin` backend.

## Agentic operating model

SFI is designed to minimize human mechanical intervention.

The intended cycle is:

`observe → diagnose → propose when authority is needed → authorize → route → assign → execute → RETURN → calibrate → learn → request canon/close only when appropriate`

Agents may observe, diagnose, decompose, route, execute bounded capabilities, retry reversible operations, generate remediation requests and return evidence under declared authority.

ROOT defines and observes authority. ROOT should not be required to click through intermediate states that carry no new decision.

Cognitive Spine may transport a sealed institutional context and Cognitive Twin may learn or deliberate only through lineage-preserving records under their declared epistemic boundaries. Context transport, learning, functional execution, validation, truth and canon remain distinct states.

## Agent development entrypoint

`/AGENTS.md` is the single repository-level machine/developer entrypoint. It must point agents to this architecture decision and the existing verification requirements before code changes. It does not duplicate this document; it is an instruction pointer and preflight checklist.

The previous misplaced `.github/workflows/copilot_instructions.md` is not an architecture owner and must not remain as a second source of development policy.

## Immediate destination decisions

| Existing object | Decision | Reason |
|---|---|---|
| duplicate pipeline wrappers | DELETE after canonical `/pipeline` promotion | duplicate wrapper |
| redundant technical ROOT entries | ABSORB into `/root` | ROOT owns sovereign observability/work queue |
| `/root/method-lab` aliases | DELETE after `/method-lab` promotion | location duplication |
| `/root/method-lab/crl` | DELETE | redirect-only alias; CRL is embedded in Method Lab |
| static Field scaffolds without persistence/execution | DELETE | no distinct runtime responsibility |
| `AcpAttractorFieldView` | DELETE | unconsumed parallel attractor visualization |
| `AcpFieldRegimeView` | DELETE | unconsumed parallel regime visualization |
| `RootLogbookConsole` | DELETE | static explanatory component, not a logbook |
| `LogbookSelectorPanel` | ABSORB into `src/root/ui/logbook` | reads actual persisted logbook entries |
| `AttractorFieldConsole` | KEEP pending absorption | contains unique sovereign attractor/experiment controls |
| `DynamicAttractorField` | KEEP pending Atlas merge | provides persisted longitudinal AMV view |
| Apex pilot contract | KEEP / expose in Method Lab | existing bounded pilot contract, not a new app |

## Non-negotiable boundaries

1. Simulation never becomes observation by persistence alone.
2. Missing data stays missing.
3. Evidence, inference, decision, execution, RETURN, learning and canon remain distinct.
4. A route exists only when it represents a distinct user task, visual lens or external contract; a lens is not automatically a bounded context.
5. A database object exists only when an active capability owns it, or when preserved history has an explicit read path.
6. No quarantine directory is used as a permanent destination.
7. No duplicate runtime implementation remains after its function is absorbed, except a time-bounded compatibility contract with an explicit removal condition.
8. One institutional object has one authoritative mutation path. Read projections may be many; writers may not proliferate by surface.
9. New files must belong to an existing declared owner. Unowned files are architecture failures.
10. Build, typecheck and domain boundaries must pass before merge. Use the existing operational evidence of the affected capability where needed; do not resurrect retired deployment-verification scripts or add parallel verification workflows. Controlled deployment and database consumption guards remain mandatory.

### O09 · Autonomous historical reconstruction and evidence visibility (2026-12-21)

The existing historical event reconstructor now participates in the authenticated primary continuity path, at most three original ledger events plus one ROOT capture and one institutional (account-independent) evidence-ledger record per batch. The existing cost switch and emergency-halt / primary-only authority apply. The existing wakeup can recognize a pending reconstruction-only batch and skip expensive unrelated heartbeat work. The same bounded operation is explicitly available to ROOT during restricted scheduled operation. No new scheduler, model, database object or provider replication. Newly generated reconstruction/progress and passport analysis events do not enter the historical source traversal. Append-only checkpoints use the existing atomic writer and read-back; original rows, their timestamps, claims and admission remain immutable. Exact hash and recorded references can reconstruct metadata relations, not independent corroboration. Tenant-scoped ledger content is excluded. Historical coverage is incremental and not certified until source traversal is observed.

RECONSTRUCTED is a separate epistemic assessment status in the event payload / read projection; the persisted event-store class stays derived or inferred, consistent with its canonical constraint. ROOT exposes assessed counts and unknowns independently of original class and the proposal queue. Delayed/unreadable sources stay explicit. Color changes are presentation-only: gold flow and candidate emphasis, blue volatility, no change to numerical field; Your field is collapsible without unmounting the world canvas. Conditional projection and empirical validation remain separate from metadata reconstruction.
