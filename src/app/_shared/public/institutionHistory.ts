import type { CanonicalGraphNode, CanonicalGraphEdge } from '../../../../packages/graph/src';
import { buildRealityPassport } from '../../../core/graph/realityChainProjection';
import { projectKnowledgeTimeContrast } from '../../../core/graph/knowledgeTimeContrast';
import { projectCaseReconstructionHorizon, compareTemporalFact } from '../../../core/case-platform/temporalProvenance';

export type SfiInstitutionMilestone = {
  id: string;
  occurredAt: string;
  title: string;
  summary: string;
  epistemicClass: 'OBSERVED' | 'DECLARED' | 'DERIVED';
  previousEpistemicClass?: 'OBSERVED' | 'DECLARED' | 'DERIVED';
  classificationRevisedAt?: string;
  sourceType: 'github_repository' | 'github_pr' | 'github_commit' | 'live_site' | 'github_action' | 'github_source' | 'doi_record' | 'official_publication';
  sourceUrl: string;
  sourceLabel: string;
  /** Actual read of the public source. Never inferred from the source event date. */
  verifiedAt?: string;
  /** Documentary existence is observed; interpretation/result may be derived or declared. */
  resultEpistemicClass?: 'OBSERVED' | 'DERIVED' | 'DECLARED' | 'UNKNOWN';
  limitations?: string;
  nextObservation?: string;
  eventTimePrecision?: 'DAY' | 'INSTANT';
  documentaryRecordAt?: string;
  evidence?: Array<{label:string;url:string;kind:string;integrityRef?:string;sourceRecordAt?:string}>;
  outcome?: string;
  whatChanged?: string;
  relatedMilestones?: string[];
};

export const SFI_INSTITUTION_HISTORY: SfiInstitutionMilestone[] = [
  {
    id: 'SFI-HIST-20260222-REPOSITORY',
    occurredAt: '2026-02-22T00:26:38Z',
    title: "Public system-friction repository created",
    summary: "First verifiable technical origin of the current public repository. It documents the observable beginning of the code archive without turning that date into a claim about the institute’s earlier conceptual origin.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_repository',
    sourceUrl: 'https://github.com/Aptymok/system-friction',
    sourceLabel: 'GitHub repository metadata',
    verifiedAt: '2026-12-26T00:35:14.241876+00:00',
    limitations: 'Public repository creation timestamp matched on re-inspection. This is not proof of the Institute’s conceptual or legal founding date.',
  },
  {
    id: 'SFI-HIST-20260514-CT-EARLY',
    occurredAt: '2026-05-14T23:47:41-06:00',
    title: "First verifiable Cognitive Twin milestone in the repository",
    summary: "Public history records a commit dedicated to cognitive_twin. It is preserved as the first verifiable point of that technical line in the current repository.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/e79a16cae509cde264b9fc57d80c1694194efc23',
    sourceLabel: 'commit e79a16ca',
    verifiedAt: '2026-12-26T00:34:41.310Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260521-CT-PHASE15',
    occurredAt: '2026-05-21T22:12:54-06:00',
    title: "Cognitive Twin formalized as an architecture phase",
    summary: "The repository records Phase15: Cognitive Twin, showing that the Twin moved from an isolated component to an explicit phase of the developing architecture.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/714c15a83a6bc43ac8ee3d4a7099746f99dc5d80',
    sourceLabel: 'commit 714c15a8',
    verifiedAt: '2026-12-26T00:34:41.036Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260529-OBS-MIHM-CT',
    occurredAt: '2026-05-29T00:21:24-06:00',
    title: "Observatory, MIHM and Cognitive Twin converge on one field dataset",
    summary: "The Observatory runtime, static field dataset, MIHM matrix and a Cognitive Twin seed were reconciled, creating one of the first verifiable connections among observation, method and cognitive reconstruction.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/e0fb0e8e8ab7d1dc8b0f273df2d07cc224199e37',
    sourceLabel: 'commit e0fb0e8e / PR #54',
    verifiedAt: '2026-12-26T00:34:41.176Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260529-MIHM-SCHEMA',
    occurredAt: '2026-05-29T02:58:24-06:00',
    title: "MIHM aligned with the real persistent schema",
    summary: "The MIHM process was aligned with the actual mihm_analyses table and the runtime began reading the vector from the persistent schema instead of a parallel representation.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/5635daba7d85f73a852206707c007f7a04e5b83f',
    sourceLabel: 'commit 5635daba / PR #58',
    verifiedAt: '2026-12-26T00:34:40.985Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260531-CT-EVIDENCE',
    occurredAt: '2026-05-31T18:59:45-06:00',
    title: "Cognitive Twin proposals anchored to field evidence",
    summary: "Twin proposals were linked to evidence from the field seed. This milestone makes the separation between cognitive proposal and supporting evidence explicit.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/559d9efb9f563f96cdfd68bc335ae4c1f0674295',
    sourceLabel: 'commit 559d9efb / PR #63',
    verifiedAt: '2026-12-26T00:34:41.026Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260607-ROOT',
    occurredAt: '2026-06-07T16:04:52-06:00',
    title: "ROOT closes foundational phases 0–11",
    summary: "ROOT integrated live nodes, logbook, viewer, Twin, World State/Vector, MIHM, attractor and governance. The repository records phases 0–11 as a shared operational foundation.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/7f35a0937dd9cf964ee73cf6b168516fdd9e1ab4',
    sourceLabel: 'commit 7f35a093 / PR #79',
    verifiedAt: '2026-12-26T00:34:41.694Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260711-STUDIO-CONTEXT',
    occurredAt: '2026-07-11T06:42:00-06:00',
    title: "Studio interprets objects against world context and partial MIHM",
    summary: "Studio incorporated persistent-context synthesis, gating by declared attractor, MIHM variables with coverage, longitudinal Cultural/WorldSpect context, verification and falsification criteria, and reversible intervention candidates.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/44ac99a47ebf045a26d349f6dfa0fc4172c039b6',
    sourceLabel: 'commit 44ac99a4',
    verifiedAt: '2026-12-26T00:34:41.759Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260716-INSTRUMENT-STATES',
    occurredAt: '2026-07-16T23:59:30-06:00',
    title: "Instrument states normalized across MIHM, World Vector, PPOI and Φ",
    summary: "The architecture introduced explicit instrument-state contracts and joint normalization across MIHM, World Vector, PPOI and Φ to reduce divergence between surfaces and runtime.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/256e3ecc0d4b4b5e7379e867ecb0ed00e538d82f',
    sourceLabel: 'commit 256e3ecc',
    verifiedAt: '2026-12-26T00:34:41.754Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260805-MIHM-REGISTRY',
    occurredAt: '2026-08-05T18:11:29-06:00',
    title: "Canonical MIHM methodology registry",
    summary: "A canonical registry for MIHM methodology selection was added, followed by a central resolver linking ROOT cases to an explicit and verifiable method selection.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/95396b31d121140bdb6ebaf2a0664cab5353ea3a',
    sourceLabel: 'commit 95396b31',
    verifiedAt: '2026-12-26T00:34:41.774Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260806-METHOD-LAB-CANON',
    occurredAt: '2026-08-06T17:42:23-06:00',
    title: "Method Lab and simulation canon",
    summary: "Method Lab appears formally as the governed container for simulation and experimentation, preserving the distinction between simulated results and observation of the world.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/f777db1f3135142bf6cd3b70c1b45f6eb2f0b97b',
    sourceLabel: 'commit f777db1f',
    verifiedAt: '2026-12-26T00:34:41.740Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260806-CT-AUTHORITY',
    occurredAt: '2026-08-06T17:43:08-06:00',
    title: "Authority canon for Cognitive Twin and agents",
    summary: "An explicit authority canon was introduced to separate Twin and agent capabilities from institutional decision authority.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/5a4b1594f3cbb0f2d9dab5eb2dbc4d0a549e381f',
    sourceLabel: 'commit 5a4b1594',
    verifiedAt: '2026-12-26T00:34:41.848Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260807-CT-CORE',
    occurredAt: '2026-08-07T06:24:45-06:00',
    title: "Model-independent Cognitive Twin core",
    summary: "A model-provider-independent Cognitive Twin core was established with governed persistence, authority invariants and runtime views readable by operators.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/3dcf995d8c131eb2666113b53b385b6b4ae3084e',
    sourceLabel: 'commit 3dcf995d',
    verifiedAt: '2026-12-26T00:34:42.513Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260807-INSTITUTIONAL-CYCLE',
    occurredAt: '2026-08-07T09:35:12-06:00',
    title: "Institutional cycle linked to evidence",
    summary: "SFI connected persisted evidence with Twin memory, the institutional attractor, cognitive cycles, active runtime contracts and a public surface that fails closed when verifiable storage is unavailable.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/66164090b4cedd760850437879fccc26f9143f52',
    sourceLabel: 'commit 66164090 / PR #167',
    verifiedAt: '2026-12-26T00:34:42.423Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260809-TWIN-LLM',
    occurredAt: '2026-08-09T10:04:38-06:00',
    title: "Cognitive agents augmented through a Twin-linked LLM gateway",
    summary: "The existing runtime introduced an LLM gateway connected to the Cognitive Twin to augment agents without converting model output into canonical authority.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/0afe0534f9636558d990f0e4000ee042ff43b3be',
    sourceLabel: 'commit 0afe0534',
    verifiedAt: '2026-12-26T00:34:42.379Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260809-LONGITUDINAL-ROOT',
    occurredAt: '2026-08-09T10:44:22-06:00',
    title: "ROOT becomes longitudinal, contextual and conversational",
    summary: "Twin LLM deliberation, historical WorldSpect reconstruction, prediction cases, a longitudinal temporal observer, a decision queue and retrospective semantic context were introduced while preserving missing values as missing.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/f80ccb12cd16055255a4170a5334ddd4dd5165df',
    sourceLabel: 'commit f80ccb12',
    verifiedAt: '2026-12-26T00:34:42.379Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260810-EVIDENCE-GRAPH',
    occurredAt: '2026-08-10T19:54:09-06:00',
    title: "Canonical evidence graph reconstructed",
    summary: "Evidence identity was canonicalized across ROOT and the ledger, the graph was rebuilt as a derived projection, and ROOT was connected to the real Cognitive Twin state while visible predictive placeholders were removed.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/b8804ab0d5375d8d721982426185e5df396996c9',
    sourceLabel: 'commit b8804ab0 / PR #199',
    verifiedAt: '2026-12-26T00:34:42.415Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260811-METHOD-LAB-UNIFIED',
    occurredAt: '2026-08-11T01:45:48-06:00',
    title: "CHRONOS, CRL and simulations converge in one Method Lab",
    summary: "CHRONOS/Cognitive Olympics, CRL and sociotechnical/economic simulations were consolidated under one Method Lab contract, keeping SIMULATED separate from OBSERVED and exposing protocol health in ROOT.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/01a588dfb7fb694e7d9973882a8d3dc90378f0f2',
    sourceLabel: 'commit 01a588df / PR #201',
    verifiedAt: '2026-12-26T00:34:42.494Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260811-CT-LONGITUDINAL',
    occurredAt: '2026-08-11T10:13:03-06:00',
    title: "Longitudinal Cognitive Twin circuit completed",
    summary: "A development journal, governed snapshots, experimental forks, mutation proposals and reconciliation with World Vector and MOP-S were added while keeping promotion and authority separate.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/f92db304a8f01fd8de55599f56350f7642a11c0f',
    sourceLabel: 'commit f92db304',
    verifiedAt: '2026-12-26T00:34:42.940Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260811-FIELD-RETURN',
    occurredAt: '2026-08-11T13:17:38-06:00',
    title: "Studio → Field → RETURN wired as a verifiable cycle",
    summary: "Studio began emitting immutable handoffs; Field preserves identity through T0 and RETURN, freezes rivals and stopping terms, and requires Return/Contrast before closing the cycle.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/5bf0faeab4d0f16545f9630ce5bb7aeb758181d6',
    sourceLabel: 'commit 5bf0faea / PR #206',
    verifiedAt: '2026-12-26T00:34:43.068Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260811-LAB-TO-TWIN',
    occurredAt: '2026-08-11T13:49:36-06:00',
    title: "Method Lab runs feed Cognitive Twin experience",
    summary: "Laboratory executions were explicitly connected to Twin experience while preserving the epistemic mode of each run during synchronization.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/cf6c679d57963087ae117dfb69941b564ebf75ef',
    sourceLabel: 'commit cf6c679d',
    verifiedAt: '2026-12-26T00:34:42.960Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260815-DECISION-TRANSFER',
    occurredAt: '2026-08-15T18:33:25-06:00',
    title: "Decision Transfer operationalized in Method Lab",
    summary: "Method Lab incorporated the decision-transfer phase with explicit validation limits: simulation and derivation remain diagnostic until sufficient observed/verified contrast exists.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/57dbd26d41e19a50f7649196805d1e586757e112',
    sourceLabel: 'commit 57dbd26d',
    verifiedAt: '2026-12-26T00:34:43.055Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260816-SYSTEM-AI',
    occurredAt: '2026-08-16T14:47:03Z',
    title: "System / AI Assurance V1 domain",
    summary: "A tenant-scoped domain was consolidated for system observability, AI implementation diagnosis, integration/adoption and governance assurance on the existing Case Platform.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_pr',
    sourceUrl: 'https://github.com/Aptymok/system-friction/pull/245',
    sourceLabel: 'PR #245',
    verifiedAt: '2026-12-26T00:34:44.063Z',
    limitations: "Public merge metadata and recorded event time matched on re-inspection; the merge does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260816-LIVING-MEMBRANE',
    occurredAt: '2026-08-16T15:30:25Z',
    title: "Navigable institutional membrane",
    summary: "The institutional entry was reorganized as a continuous surface for observation, interaction and access while preserving boundaries among presentation, evidence, simulation, governance and authority.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_pr',
    sourceUrl: 'https://github.com/Aptymok/system-friction/pull/248',
    sourceLabel: 'PR #248',
    verifiedAt: '2026-12-26T00:34:43.912Z',
    limitations: "Public merge metadata and recorded event time matched on re-inspection; the merge does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260816-EMERGENCE',
    occurredAt: '2026-08-16T16:42:45Z',
    title: "Public governed-emergence program",
    summary: "SFI materialized a public layer for observing its own emergence with explicit separation among publication, attention, engagement, evidence and causality.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_pr',
    sourceUrl: 'https://github.com/Aptymok/system-friction/pull/251',
    sourceLabel: 'PR #251',
    verifiedAt: '2026-12-26T00:34:45.380Z',
    limitations: "Public merge metadata and recorded event time matched on re-inspection; the merge does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260821-CONVERGENCE',
    occurredAt: '2026-08-21T10:26:00Z',
    title: "Convergence on observation, evidence and RETURN",
    summary: "Heuristic routes and remaining synthetic state were removed, requiring real cases and evidence, execution traceability and persisted RETURN without creating a parallel architecture.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_pr',
    sourceUrl: 'https://github.com/Aptymok/system-friction/pull/260',
    sourceLabel: 'PR #260',
    verifiedAt: '2026-12-26T00:34:45.529Z',
    limitations: "Public merge metadata and recorded event time matched on re-inspection; the merge does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260821-FRONTEND',
    occurredAt: '2026-08-21T23:34:16Z',
    title: "Full frontend replacement and external agent gateway",
    summary: "The legacy frontend was replaced by live scenes while preserving the existing backend. Manifest, observe, propose, execute and Method Lab capabilities were added for governed AI clients.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_pr',
    sourceUrl: 'https://github.com/Aptymok/system-friction/pull/262',
    sourceLabel: 'PR #262',
    verifiedAt: '2026-12-26T00:34:48.398Z',
    limitations: "Public merge metadata and recorded event time matched on re-inspection; the merge does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260822-METHODLAB-FIX',
    occurredAt: '2026-08-22T07:53:54Z',
    title: "Persistent Method Lab read corrected",
    summary: "Ambiguity in reading sfi_lab_analyses that produced a WITHIN GROUP error on the mode column was corrected.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/44ec16a53e9b7034a30e0a78886d1b44c3031486',
    sourceLabel: 'commit 44ec16a5',
    verifiedAt: '2026-12-26T00:34:44.453Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260822-AI-CONSOLE',
    occurredAt: '2026-08-22T08:10:23Z',
    title: "Consolidated console for AI agents",
    summary: "The external API added a consolidated read of Method Lab, reports, Cognitive Twin, proposals, evidence, runs and agent capabilities for authorized clients.",
    epistemicClass: 'OBSERVED',
    sourceType: 'github_commit',
    sourceUrl: 'https://github.com/Aptymok/system-friction/commit/79665191fb7b99bcc775c25b0e836497ff8203fc',
    sourceLabel: 'commit 79665191',
    verifiedAt: '2026-12-26T00:34:44.528Z',
    limitations: "Public commit metadata and recorded event time matched on re-inspection; this does not establish production operation or empirical validity.",
  },
  {
    id: 'SFI-HIST-20260822-LIVE',
    occurredAt: '2026-08-22T19:06:25Z',
    title: "Current observable technical state",
    summary: "The public repository remains active on main and the canonical public surface is presented as a LIVE OBSERVATION SURFACE at systemfriction.org.",
    epistemicClass: 'DECLARED',
    previousEpistemicClass: 'OBSERVED',
    classificationRevisedAt: '2026-12-26T00:40:00Z',
    sourceType: 'live_site',
    sourceUrl: 'https://systemfriction.org',
    sourceLabel: 'systemfriction.org + GitHub repository metadata',
    resultEpistemicClass: 'DECLARED',
    limitations: 'Earlier live-site statement retained from the existing chronology. A contemporaneous public-site capture has not been recovered; today’s website cannot verify that earlier runtime state.',
    nextObservation: 'Recover the archived public response or deployment receipt dated to this observation.',
  },
  {
    "id": "SFI-HIST-20260508-INITIAL-CODE",
    "occurredAt": "2026-05-08T06:05:08Z",
    "title": "The initial terminal code record",
    "summary": "The initial System Friction Terminal commit is a precise technical milestone, separate from the formation of the institute or the conceptual origin of its research.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/ed3d86b4b07d1f4973154cc65fc5d692b93512bd",
    "sourceLabel": "Commit ed3d86b4",
    "eventTimePrecision": "INSTANT",
    "limitations": "A commit date does not establish the date of conceptual origin, legal formation, publication or operational use.",
    "nextObservation": "Find an independently dated institutional formation record if formation history is to be asserted.",
    "outcome": "TECHNICAL_RECORD_ESTABLISHED",
    "whatChanged": "The software archive gained an initial commit.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Commit ed3d86b4",
        "url": "https://github.com/Aptymok/system-friction/commit/ed3d86b4b07d1f4973154cc65fc5d692b93512bd",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "ed3d86b4b07d1f4973154cc65fc5d692b93512bd",
        "sourceRecordAt": "2026-05-08T06:05:08Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:19.987Z",
    "documentaryRecordAt": "2026-05-08T06:05:08Z"
  },
  {
    "id": "SFI-HIST-20260906-PUBLIC-MCP",
    "occurredAt": "2026-09-06T13:28:07Z",
    "title": "Public read-only machine access",
    "summary": "A public read-only MCP adapter foundation was merged. This distinguishes machine-readable access and exposure from governed authority, adoption, or independent validation.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/7a5796ef58466f589e0cd28254e54cab2264ca0d",
    "sourceLabel": "Commit 7a5796ef",
    "eventTimePrecision": "INSTANT",
    "limitations": "Merge is not evidence of live deployment, external use or recognition.",
    "nextObservation": "Measure verified external retrieval and preserve response provenance.",
    "outcome": "ARCHITECTURE_RECORDED",
    "whatChanged": "Read-only machine discovery was implemented as a bounded software surface.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Commit 7a5796ef",
        "url": "https://github.com/Aptymok/system-friction/commit/7a5796ef58466f589e0cd28254e54cab2264ca0d",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "7a5796ef58466f589e0cd28254e54cab2264ca0d",
        "sourceRecordAt": "2026-09-06T13:28:07Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:19.643Z",
    "documentaryRecordAt": "2026-09-06T13:28:07Z"
  },
  {
    "id": "SFI-HIST-20261011-MIHM-FOUNDATION",
    "occurredAt": "2026-10-11T22:14:22Z",
    "title": "MIHM foundation and method-scoped admission",
    "summary": "A separate MIHM foundation research program and temporal child coherence gate were recorded; native Method Lab missing-versus-zero tests and a Reality Passport preview followed at 00:44:29 UTC on October 12.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/b779c42033f64c5c4d21d8ba0bcdda710b3a2d1d",
    "sourceLabel": "Commit b779c420",
    "eventTimePrecision": "INSTANT",
    "limitations": "The program and test contract do not establish universal homeostasis or physical validity.",
    "nextObservation": "Obtain independent source-level calibration and prospective targets.",
    "outcome": "RESEARCH_PROTOCOL_IMPLEMENTED",
    "whatChanged": "Method research became separately gated; unobserved quantities must not be converted to zero.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Commit b779c420",
        "url": "https://github.com/Aptymok/system-friction/commit/b779c42033f64c5c4d21d8ba0bcdda710b3a2d1d",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "b779c42033f64c5c4d21d8ba0bcdda710b3a2d1d",
        "sourceRecordAt": "2026-10-11T22:14:22Z"
      },
      {
        "label": "Commit 6d0cd4c6",
        "url": "https://github.com/Aptymok/system-friction/commit/6d0cd4c649afd016c6cc67851c9bcc7c4ea781dd",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "6d0cd4c649afd016c6cc67851c9bcc7c4ea781dd",
        "sourceRecordAt": "2026-10-12T00:44:29Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:19.654Z",
    "documentaryRecordAt": "2026-10-11T22:14:22Z"
  },
  {
    "id": "SFI-HIST-20261025-MANHATTAN-ARCHIVE",
    "occurredAt": "2026-10-25T13:11:07.6377411Z",
    "title": "A dated public-source Manhattan archive",
    "summary": "A source-hosted workflow recorded a complete 365-day aggregate panel (October 1, 2025–September 30, 2026): NYC311, FDNY, and nested MTA CBD/CRZ traffic, comprising 1,460 count values. The capture date and event dates remain distinct.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_action",
    "sourceUrl": "https://github.com/Aptymok/system-friction/actions/runs/40196382569",
    "sourceLabel": "Original collection run / job 121177998893",
    "eventTimePrecision": "INSTANT",
    "limitations": "Provider response bytes and original publication vintages at each event date were not independently verified. No physical service loss or causal mechanism is established; MTA zones are nested.",
    "nextObservation": "Reacquire authoritative versions and independent functional outcomes; retain all revisions.",
    "outcome": "DOCUMENTARY_ARCHIVE_AVAILABLE",
    "whatChanged": "The panel established exact dated documentary support and three source families, not four independent sources.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Original collection run / job 121177998893",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/40196382569",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "40196382569",
        "sourceRecordAt": "2026-10-25T13:11:07.6377411Z"
      },
      {
        "label": "Frozen aggregate archive",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "f1181e8807cf0b42acb57280dc0a9f0649a64fcc"
      },
      {
        "label": "NWS January storm, external event context",
        "url": "https://www.weather.gov/okx/20260125_26",
        "kind": "OFFICIAL_PUBLIC_CONTEXT"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:19.717Z",
    "documentaryRecordAt": "2026-10-25T13:11:07.6377411Z"
  },
  {
    "id": "SFI-HIST-20261028-MIHM-NEGATIVE",
    "occurredAt": "2026-10-28",
    "title": "A stronger comparator wins",
    "summary": "The recorded lagged MIHM-inspired candidate did not outperform the strongest reference on any of three previously exposed Manhattan targets. Mean absolute errors (candidate versus best comparator) were 185.94 versus 146.45 for NYC311, 39.63 versus 37.04 for FDNY, and 21,687.00 versus 21,075.25 for CBD vehicle entries. Lower is better; the CBD comparator is a matched-feature placebo.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/7170f3a019721eb7c184d23b6b7a86c5bea0e17c",
    "sourceLabel": "Commit 7170f3a0",
    "eventTimePrecision": "DAY",
    "limitations": "The stored result supplies a date-only recording label. The 92-day test period was retrospectively exposed and original T0 source availability was unverified; no prospective forecasts were issued. This does not refute canonical MIHM. The result is dated only to a day; its cited commit was recorded later at 2026-10-30T06:48:30Z.",
    "nextObservation": "Re-run a preregistered candidate on genuinely unseen, time-available observations against frozen stronger baselines.",
    "outcome": "NEGATIVE_RETAINED",
    "whatChanged": "The more elaborate candidate failed the comparison; its negative result remained part of the evidence.",
    "relatedMilestones": [
      "SFI-HIST-20261025-MANHATTAN-ARCHIVE"
    ],
    "evidence": [
      {
        "label": "Commit 7170f3a0",
        "url": "https://github.com/Aptymok/system-friction/commit/7170f3a019721eb7c184d23b6b7a86c5bea0e17c",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "7170f3a019721eb7c184d23b6b7a86c5bea0e17c",
        "sourceRecordAt": "2026-10-30T06:48:30Z"
      },
      {
        "label": "October 28 retrospective result",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/evidence/MIHM-MANHATTAN-G2B-LAG2-RETROSPECTIVE-2026-10-28.json",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "aa48163f5dd233c0d2f393b535fca9b048f56865"
      }
    ],
    "resultEpistemicClass": "DERIVED",
    "verifiedAt": "2026-12-26T00:36:19.658Z",
    "documentaryRecordAt": "2026-10-30T06:48:30Z"
  },
  {
    "id": "SFI-HIST-20261030-MIHM-GATES",
    "occurredAt": "2026-10-30T06:25:56Z",
    "title": "Calibration, provenance and physical-outcome limits",
    "summary": "The P0–P4 research pathway distinguished historical variation calibration, source metrology, lagged model contrasts, proxy recovery diagnostics and future prospective validation. The independent operational outcome and historic release-vintage conditions remained unmet.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/ebcefaaaeeca84c095e9be2cf8387fb2df17722f",
    "sourceLabel": "Commit ebcefaaa",
    "eventTimePrecision": "INSTANT",
    "limitations": "Calibration of a historical proxy is not metrological validation of a physical quantity; the full P4 outcome is not claimed.",
    "nextObservation": "Obtain pre-outcome availability and a directly measured functional reference under frozen criteria.",
    "outcome": "PROSPECTIVE_VALIDATION_NOT_ESTABLISHED",
    "whatChanged": "Source availability, observation identity, uncertainty and operational recovery became separate admissions.",
    "relatedMilestones": [
      "SFI-HIST-20261028-MIHM-NEGATIVE"
    ],
    "evidence": [
      {
        "label": "Commit ebcefaaa",
        "url": "https://github.com/Aptymok/system-friction/commit/ebcefaaaeeca84c095e9be2cf8387fb2df17722f",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "ebcefaaaeeca84c095e9be2cf8387fb2df17722f",
        "sourceRecordAt": "2026-10-30T06:25:56Z"
      },
      {
        "label": "Commit 3937c96e",
        "url": "https://github.com/Aptymok/system-friction/commit/3937c96e58d04c5f3577615cbe07cfd58f508e45",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "3937c96e58d04c5f3577615cbe07cfd58f508e45",
        "sourceRecordAt": "2026-10-30T06:07:15Z"
      },
      {
        "label": "Commit f77f8f74",
        "url": "https://github.com/Aptymok/system-friction/commit/f77f8f74dd9dc2f3de2cb571a2505c77adb247f5",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "f77f8f74dd9dc2f3de2cb571a2505c77adb247f5",
        "sourceRecordAt": "2026-10-30T07:23:03Z"
      },
      {
        "label": "P3 documentary receipt",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/evidence/MIHM-FOUNDATION-P3-VIABILITY-RECOVERY-2026-10-30.json",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "0526130006a3c5be01b117088409e63c15a3050d"
      },
      {
        "label": "P4 prospective protocol",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/research/SFI-MIHM-FOUNDATION-P4-PROSPECTIVE-2026-10-30.md",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "7991f576e84a7181da80cbaba8a1b90459330679"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.398Z",
    "documentaryRecordAt": "2026-10-30T06:25:56Z"
  },
  {
    "id": "SFI-HIST-20261117-REALITY-CHAIN-PAPER",
    "occurredAt": "2026-11-17T01:10:03Z",
    "title": "Reality Chain working paper registered publicly",
    "summary": "The public repository registers the author-approved working paper Institutional Reality as a Correctible Evidence Chain. Its author-supplied DOI is 10.5281/zenodo.24298387. The public record explicitly says independent DOI metadata verification, peer review and empirical RETURN were not observed.",
    "epistemicClass": "OBSERVED",
    "sourceType": "live_site",
    "sourceUrl": "https://www.systemfriction.org/repository",
    "sourceLabel": "Public repository record SFI-RC-2026-METHOD-001",
    "eventTimePrecision": "INSTANT",
    "limitations": "The registered publication label is separate from the registry timestamp and from event, knowledge, authority, execution or RETURN clocks. Direct DOI/Zenodo/DataCite access failed during this review; do not infer nonexistence or verified deposit identity.",
    "nextObservation": "Independently resolve DOI and deposited-file hash, obtain external comparison and peer review.",
    "outcome": "WORKING_PAPER_NOT_PEER_REVIEWED",
    "whatChanged": "The methodological paper acquired a public registry identity, not a validation claim.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Public repository record SFI-RC-2026-METHOD-001",
        "url": "https://www.systemfriction.org/repository",
        "kind": "LIVE_PUBLIC_RECORD",
        "integrityRef": "registry:SFI-RC-2026-METHOD-001",
        "sourceRecordAt": "2026-11-17T01:10:03Z"
      },
      {
        "label": "Commit 5eed04e6",
        "url": "https://github.com/Aptymok/system-friction/commit/5eed04e6ea33c9382ed5d8922bbdb50b7279a8de",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "5eed04e6ea33c9382ed5d8922bbdb50b7279a8de",
        "sourceRecordAt": "2026-11-17T01:12:12Z"
      },
      {
        "label": "Author-supplied DOI (independent resolver unreadable)",
        "url": "https://doi.org/10.5281/zenodo.24298387",
        "kind": "DECLARED_EXTERNAL_IDENTIFIER",
        "integrityRef": "10.5281/zenodo.24298387"
      }
    ],
    "resultEpistemicClass": "DECLARED",
    "verifiedAt": "2026-12-26T00:36:20.487Z",
    "documentaryRecordAt": "2026-11-17T01:10:03Z"
  },
  {
    "id": "SFI-HIST-20261220-PERSISTED-RETURN",
    "occurredAt": "2026-12-20T08:37:00Z",
    "title": "RETURN and closure bind to persisted lineage",
    "summary": "The universal-cycle implementation was revised to require a persisted lifecycle opening, tenant/object identity and linked evidence before RETURN or closure can be recorded.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/1aaf81ea75f0151574390e8ce21beaff1a54f0bc",
    "sourceLabel": "Commit 1aaf81ea",
    "eventTimePrecision": "INSTANT",
    "limitations": "Code and tests do not establish that every historical cycle closed appropriately or that a real external consequence occurred.",
    "nextObservation": "Replay actual historic cases with evidence, independent outcomes and audit readback.",
    "outcome": "REVIEW_BOUNDARY_IMPLEMENTED",
    "whatChanged": "Closing a lifecycle became a separate, evidence-bound state transition rather than a claim based on an isolated output.",
    "relatedMilestones": [
      "SFI-HIST-20261117-REALITY-CHAIN-PAPER"
    ],
    "evidence": [
      {
        "label": "Commit 1aaf81ea",
        "url": "https://github.com/Aptymok/system-friction/commit/1aaf81ea75f0151574390e8ce21beaff1a54f0bc",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "1aaf81ea75f0151574390e8ce21beaff1a54f0bc",
        "sourceRecordAt": "2026-12-20T08:37:00Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.332Z",
    "documentaryRecordAt": "2026-12-20T08:37:00Z"
  },
  {
    "id": "SFI-HIST-20261225-RECONSTRUCTION-GOVERNANCE",
    "occurredAt": "2026-12-25T12:52:55Z",
    "title": "Governed reconstruction and source verification",
    "summary": "Reality Chain, Passport and Reconstruction Horizon were integrated into existing case owners. The recorded engineering contract separates signed authority, exact evidence references, intervention, RETURN and documentary certification; historical rows are not retroactively signed.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/5cc49209beeb33c64595cfa87b9f4165133deb46",
    "sourceLabel": "Commit 5cc49209",
    "eventTimePrecision": "INSTANT",
    "limitations": "Source digest verification is not evidence of independent custody or truth. No public chronology attests all actual actor signatures, complete context, or production readback.",
    "nextObservation": "Observe a real authorized signed case and distinct independently verified source and RETURN under its approved timeframe.",
    "outcome": "IMPLEMENTATION_AND_REVIEW_RECORD_ONLY",
    "whatChanged": "The existing case workflow gained bounded evidence and time reconstruction with distinct authority and context binding.",
    "relatedMilestones": [
      "SFI-HIST-20261220-PERSISTED-RETURN"
    ],
    "evidence": [
      {
        "label": "Commit 5cc49209",
        "url": "https://github.com/Aptymok/system-friction/commit/5cc49209beeb33c64595cfa87b9f4165133deb46",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "5cc49209beeb33c64595cfa87b9f4165133deb46",
        "sourceRecordAt": "2026-12-25T12:52:55Z"
      },
      {
        "label": "Reconstruction engineering contract",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/docs/engineering/reality-reconstruction-release.md",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "3bca58200e0cea90940939cc81338af0db4b4f3f"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.573Z",
    "documentaryRecordAt": "2026-12-25T12:52:55Z"
  },
  {
    "id": "SFI-HIST-20261225-PTE-CANDIDATE",
    "occurredAt": "2026-12-25T20:57:50Z",
    "title": "Path-dependence candidate and negative accounting contrast",
    "summary": "Method Lab added the SFT PTE G1 candidate and formal abstention requirements. Its public methodological note records an exploratory six-pair build comparison: the incremental final build was faster (mean CPU 0.606 seconds versus 2.343 seconds), but its recorded total path, including precursor activity, used more CPU (4.561 versus 2.343 seconds).",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/60c52255208f9cae598849774e4120829081e5d6",
    "sourceLabel": "Commit 60c52255",
    "eventTimePrecision": "INSTANT",
    "limitations": "The note describes a private receipt, not independently retrievable raw timing data. Cache is confounded; matched present-state controls and external preregistration remain unmet. No causal residual, universal theory or quantum advantage is established.",
    "nextObservation": "Freeze independent matched endpoints, measure the full pathway and state confounders, and execute unseen controlled outcomes.",
    "outcome": "EXPLORATORY_CONTRAST_NOT_PROMOTED",
    "whatChanged": "The evaluation exposed the difference between a final-step efficiency claim and total observed pathway cost.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Commit 60c52255",
        "url": "https://github.com/Aptymok/system-friction/commit/60c52255208f9cae598849774e4120829081e5d6",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "60c52255208f9cae598849774e4120829081e5d6",
        "sourceRecordAt": "2026-12-25T20:57:50Z"
      },
      {
        "label": "Public PTE protocol and aggregate limitations",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/lab/formal-return/PTE.md",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "abab77ed58073f47096474b282914c251fac2594"
      },
      {
        "label": "Formal candidate CI run",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/51846455905",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "51846455905"
      }
    ],
    "resultEpistemicClass": "DERIVED",
    "verifiedAt": "2026-12-26T00:36:20.305Z",
    "documentaryRecordAt": "2026-12-25T20:57:50Z"
  },
  {
    "id": "SFI-HIST-20261225-WORLD-SOURCE-REPAIR",
    "occurredAt": "2026-12-25T22:58:44Z",
    "title": "World observation retires invalid proxy paths",
    "summary": "World source admission was narrowed to corroborated native-source context, adding two climate products and withholding unvalidated derived pressure scores. Unavailable measurements were retained as unavailable rather than silently represented by inferred numerical pressure.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/47bf21c2318b7d7e0bc7c7302d3e427b5e91b8ab",
    "sourceLabel": "Commit 47bf21c2",
    "eventTimePrecision": "INSTANT",
    "limitations": "Source-native measurements are not independent validation of systemic friction or derived pressure. Exact live runtime deployment and empirical score calibration are not established by this commit.",
    "nextObservation": "Verify each source acquisition, metrology, actual target linkage and future deployed readback under authorized governance.",
    "outcome": "UNCALIBRATED_PRESSURE_WITHHELD",
    "whatChanged": "Invalid legacy proxies were retired, and unavailable World inference was gated fail-closed.",
    "relatedMilestones": [],
    "evidence": [
      {
        "label": "Commit 47bf21c2",
        "url": "https://github.com/Aptymok/system-friction/commit/47bf21c2318b7d7e0bc7c7302d3e427b5e91b8ab",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "47bf21c2318b7d7e0bc7c7302d3e427b5e91b8ab",
        "sourceRecordAt": "2026-12-25T22:58:44Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.934Z",
    "documentaryRecordAt": "2026-12-25T22:58:44Z"
  },
  {
    "id": "SFI-HIST-20261225-GROUNDING",
    "occurredAt": "2026-12-25T23:26:45Z",
    "title": "Reality Grounding admission and retrospective calibration",
    "summary": "Method Lab added a five-level cumulative empirical grounding dossier and a robust historical signal screening control. Construction evidence, independent references, uncertainty, predictive outcomes and causal interventions are evaluated separately.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/1c774d5d3dc0ce64b01060067e88b4f091dd1bd2",
    "sourceLabel": "Commit 1c774d5d",
    "eventTimePrecision": "INSTANT",
    "limitations": "Historical screening is exploratory, not a calibrated false-alarm probability or independent scientific certification.",
    "nextObservation": "Obtain independently calibrated references for every instrument and preserve held-out negatives.",
    "outcome": "REVIEW_GATE_IMPLEMENTED",
    "whatChanged": "A numerical result cannot attest its own metrological validity; missing reference evidence prevents readiness for independent review.",
    "relatedMilestones": [
      "SFI-HIST-20261030-MIHM-GATES"
    ],
    "evidence": [
      {
        "label": "Commit 1c774d5d",
        "url": "https://github.com/Aptymok/system-friction/commit/1c774d5d3dc0ce64b01060067e88b4f091dd1bd2",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "1c774d5d3dc0ce64b01060067e88b4f091dd1bd2",
        "sourceRecordAt": "2026-12-25T23:26:45Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:21.077Z",
    "documentaryRecordAt": "2026-12-25T23:26:45Z"
  },
  {
    "id": "SFI-HIST-20261225-S21-FORMAL",
    "occurredAt": "2026-12-25T23:41:48.7340023Z",
    "title": "Archive identity and bounded formal obligations",
    "summary": "The S21 archival content-equivalence control and Reality Grounding predicates entered the formal verification lane. The exact-commit source-hosted workflow completed 6,297 runtime arithmetic and predicate parity cases and checked 25 listed Lean obligations.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_action",
    "sourceUrl": "https://github.com/Aptymok/system-friction/actions/runs/51865578932",
    "sourceLabel": "S21 and Grounding formal workflow",
    "eventTimePrecision": "INSTANT",
    "limitations": "Formal QA does not establish true historical origin, judge behavior, physical correspondence, causal effect, or full implementation correctness. The exact observational H9–H10 trial remains unestablished.",
    "nextObservation": "Preregister blinded provenance discrimination and adversarial custody tests; verify independent source authentication.",
    "outcome": "SCOPED_FORMAL_CHECK_PASSED",
    "whatChanged": "The code distinguishes original/copy content, provenance custody and truth. Identical paired contents cannot imply origin authentication.",
    "relatedMilestones": [
      "SFI-HIST-20261025-MANHATTAN-ARCHIVE",
      "SFI-HIST-20261225-GROUNDING"
    ],
    "evidence": [
      {
        "label": "S21 and Grounding formal workflow",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/51865578932",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "51865578932",
        "sourceRecordAt": "2026-12-25T23:41:48.7340023Z"
      },
      {
        "label": "Commit e3c492ef",
        "url": "https://github.com/Aptymok/system-friction/commit/e3c492efcd20aff56e205f620860824db67ebe70",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "e3c492efcd20aff56e205f620860824db67ebe70",
        "sourceRecordAt": "2026-12-25T23:39:54Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.973Z",
    "documentaryRecordAt": "2026-12-25T23:41:48.7340023Z"
  },
  {
    "id": "SFI-HIST-20261225-METHODLAB-RECONSTRUCTION",
    "occurredAt": "2026-12-25T23:53:47Z",
    "title": "Method Lab reconstructs registered research context",
    "summary": "Existing Reality Chain, Passport and Reconstruction Horizon components were connected to Method Lab read projections and a bounded documentary episode-replay tool. The registered question, evidence references, instrument, contrast and temporal gaps can be exposed without inventing actor authority or missing evidence.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_commit",
    "sourceUrl": "https://github.com/Aptymok/system-friction/commit/02794dab658c1684c9314890508684512be66d48",
    "sourceLabel": "Commit 02794dab",
    "eventTimePrecision": "INSTANT",
    "limitations": "Projection is not live persistence, independent source custody, complete institutional chronology or the exact moment reconstructibility was lost.",
    "nextObservation": "Bind authorized persisted records, external source hashes, actual operational outcomes and independent context receipts.",
    "outcome": "BOUNDED_READ_MODEL_IMPLEMENTED",
    "whatChanged": "Research context became a traceable projection rather than an autonomous certification.",
    "relatedMilestones": [
      "SFI-HIST-20261225-RECONSTRUCTION-GOVERNANCE",
      "SFI-HIST-20261225-S21-FORMAL"
    ],
    "evidence": [
      {
        "label": "Commit 02794dab",
        "url": "https://github.com/Aptymok/system-friction/commit/02794dab658c1684c9314890508684512be66d48",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "02794dab658c1684c9314890508684512be66d48",
        "sourceRecordAt": "2026-12-25T23:53:47Z"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:21.076Z",
    "documentaryRecordAt": "2026-12-25T23:53:47Z"
  },
  {
    "id": "SFI-HIST-20261226-IDENTIFIABILITY",
    "occurredAt": "2026-12-26T00:22:06.1263807Z",
    "title": "Identifiability and archive-learning contrasts",
    "summary": "The instrument-admission design now requires an estimand, observation map, assumptions, rival explanations and discriminating criteria. Native retrospective tools preserve holiday and vintage sensitivity, real-versus-placebo learning decisions and adjacent-versus-nonadjacent reconstruction utility. The exact formal workflow checked 27 listed obligations and 6,301 runtime parity cases.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_action",
    "sourceUrl": "https://github.com/Aptymok/system-friction/actions/runs/51869965146",
    "sourceLabel": "Exact final formal workflow",
    "eventTimePrecision": "INSTANT",
    "limitations": "Passing bounded predicates proves neither structural identifiability of a real system nor source validity. No independently preregistered observer or cognitive H13 experiment is claimed; private exploratory numerical receipts are not asserted as publicly auditable evidence.",
    "nextObservation": "Execute independently timestamped and evaluated trials with calibrated outcome references and true observer separation.",
    "outcome": "SCOPED_FORMAL_CHECK_PASSED",
    "whatChanged": "Empirical claim readiness now requires both Grounding and identifiable design; negative or indeterminate diagnostics stay visible. H11/H12 exploratory methods and the H13 not-executed boundary are preserved.",
    "relatedMilestones": [
      "SFI-HIST-20261225-S21-FORMAL",
      "SFI-HIST-20261225-METHODLAB-RECONSTRUCTION"
    ],
    "evidence": [
      {
        "label": "Exact final formal workflow",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/51869965146",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "51869965146",
        "sourceRecordAt": "2026-12-26T00:22:06.1263807Z"
      },
      {
        "label": "Commit 3c7b3d54",
        "url": "https://github.com/Aptymok/system-friction/commit/3c7b3d5478f100389d3b23190b1f83c402498927",
        "kind": "IMMUTABLE_GITHUB_COMMIT",
        "integrityRef": "3c7b3d5478f100389d3b23190b1f83c402498927",
        "sourceRecordAt": "2026-12-26T00:19:37Z"
      },
      {
        "label": "Public contract and replay protocol",
        "url": "https://github.com/Aptymok/system-friction/blob/3c7b3d5478f100389d3b23190b1f83c402498927/lab/formal-return/README.md",
        "kind": "IMMUTABLE_REPOSITORY_BLOB_REFERENCE",
        "integrityRef": "df08dc33a69ba6f5bba610e1619c1f98d230359d"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:20.973Z",
    "documentaryRecordAt": "2026-12-26T00:22:06.1263807Z"
  },
  {
    "id": "SFI-HIST-20261226-SELF-DEVELOPMENT-ABSTENTION",
    "occurredAt": "2026-12-26T00:32:09Z",
    "title": "A bounded self-development attempt timed out",
    "summary": "The separate automated self-development job observed and archived its report but failed to generate a bounded repair candidate. The apply/verify stages and final latest-RETURN persistence were skipped. The concurrent formal verification workflow succeeded; these are distinct execution outcomes.",
    "epistemicClass": "OBSERVED",
    "sourceType": "github_action",
    "sourceUrl": "https://github.com/Aptymok/system-friction/actions/runs/51869965128",
    "sourceLabel": "Self-development workflow / job 160364550425",
    "eventTimePrecision": "INSTANT",
    "limitations": "Job state is documentary evidence of this execution attempt, not evidence of scientific failure or an observed external material RETURN. No log secrets or private artifact contents are disclosed.",
    "nextObservation": "Diagnose the time limit, rerun only within authorized bounded repair conditions, and verify actual latest RETURN separately.",
    "outcome": "FAILURE_NO_REPAIR_OR_FINAL_RETURN",
    "whatChanged": "The failed candidate-generation step was retained as a failed operation; no repair or completion is inferred.",
    "relatedMilestones": [
      "SFI-HIST-20261226-IDENTIFIABILITY"
    ],
    "evidence": [
      {
        "label": "Self-development workflow / job 160364550425",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/51869965128",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "51869965128",
        "sourceRecordAt": "2026-12-26T00:32:09Z"
      },
      {
        "label": "Separate successful formal verification workflow",
        "url": "https://github.com/Aptymok/system-friction/actions/runs/51869965146",
        "kind": "SOURCE_HOSTED_GITHUB_ACTIONS_RUN",
        "integrityRef": "51869965146"
      }
    ],
    "resultEpistemicClass": "OBSERVED",
    "verifiedAt": "2026-12-26T00:36:21.492Z",
    "documentaryRecordAt": "2026-12-26T00:32:09Z"
  },
];

export const SFI_HISTORY_BOUNDARY =
  'This is a bounded reconstruction of publicly linked documentary milestones, not a complete institutional ledger. The time of a source event does not establish the moment it became known, the institute’s conceptual origin, production deployment, or an independently verified world outcome. Missing records and verification times remain unknown.';

/** Public read-only reconstruction through the existing Passport, knowledge-time
 * and Horizon owners. No private case/graph state is read or mutated. */
export function projectSfiInstitutionHistory(milestones:readonly SfiInstitutionMilestone[]=SFI_INSTITUTION_HISTORY) {
  const validClock=(value:string|undefined):value is string=>typeof value==='string'&&/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
  const validDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  const validUrl=(value:string)=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
  const valid=milestones.filter(m=>(m.eventTimePrecision==='DAY'?validDay(m.occurredAt):validClock(m.occurredAt))&&validUrl(m.sourceUrl)).sort((a,b)=>Date.parse(a.occurredAt)-Date.parse(b.occurredAt)||a.id.localeCompare(b.id));
  const recorded=valid.filter(m=>validClock(m.verifiedAt)&&compareTemporalFact(m.occurredAt,m.verifiedAt!)==='BEFORE_OR_ON_CUTOFF');
  const verifiedIds=new Set(recorded.map(m=>m.id));
  const graphNodes:CanonicalGraphNode[]=[],graphEdges:CanonicalGraphEdge[]=[];
  const entries=valid.map(m=>{
    const recordTime=verifiedIds.has(m.id)?m.verifiedAt!:null;
    const state=m.resultEpistemicClass??'OBSERVED';
    const id='public-history:'+m.id;
    const node:CanonicalGraphNode={
      nodeId:id,label:m.title,ontologyType:'EVIDENCE',profile:'sfi',origin:'PUBLIC_HISTORY_DOCUMENTARY_PROJECTION',
      provenance:m.sourceUrl,lineage:[m.sourceUrl],
      // The graph type requires timestamps; the fallback is explicitly the
      // source event's time, not a persisted knowledge or capture timestamp.
      createdAt:recordTime??m.documentaryRecordAt??m.occurredAt,updatedAt:recordTime??m.documentaryRecordAt??m.occurredAt,
      attributes:{realityChainStage:'EVIDENCE',epistemicClass:state,statement:m.summary,eventAt:m.eventTimePrecision==='DAY'?null:m.occurredAt,eventDay:m.eventTimePrecision==='DAY'?m.occurredAt:null,
        captureTime:recordTime,knowledgeKnownAt:recordTime,verificationState:'DOCUMENTARY_REFERENCE_REPRESENTED',
        authority:'NONE',persisted:false,authorityExpanded:false,mayMintReturn:false,mayPromoteCanon:false,
        nextBestObservation:m.nextObservation??'Recover an independently inspectable source capture, lineage and relevant outcome.',
        provenanceBindingMethod:'public source reference; no independent source-custody attestation',
        uncertainty:null},
    };
    const sources=[{label:m.sourceLabel,url:m.sourceUrl,kind:m.sourceType,sourceRecordAt:m.documentaryRecordAt??m.occurredAt},
      ...(m.evidence??[]).filter(e=>e.url!==m.sourceUrl&&validUrl(e.url))];
    const sourceList=[...new Map(sources.map(e=>[e.url,e])).values()];
    const edges:CanonicalGraphEdge[]=sourceList.map((source,index)=>{
      const sourceTime=index===0?recordTime:null;
      const sourceNode:CanonicalGraphNode={nodeId:'public-history-source:'+m.id+':'+index,label:source.label,ontologyType:'CAPTURE',profile:'sfi',
        origin:'PUBLIC_HISTORY_DOCUMENTARY_PROJECTION',provenance:source.url,lineage:[source.url],createdAt:node.createdAt,updatedAt:node.updatedAt,
        attributes:{realityChainStage:'CAPTURE',epistemicClass:sourceTime?'OBSERVED':'DECLARED',captureTime:sourceTime,knowledgeKnownAt:sourceTime,
          sourceRecordAt:source.sourceRecordAt??null,verificationState:'DOCUMENTARY_REFERENCE_REPRESENTED',persisted:false,authorityExpanded:false,mayMintReturn:false,mayPromoteCanon:false}};
      graphNodes.push(sourceNode);
      return {edgeId:id+':source:'+index,sourceNodeId:sourceNode.nodeId,targetNodeId:id,relation:'EVIDENCE_SUPPORT',
        weight:1,profile:'sfi',origin:'PUBLIC_HISTORY_DOCUMENTARY_PROJECTION',provenance:source.url,lineage:[source.url],
        attributes:{sourceRootId:source.url,state:'DERIVED'},createdAt:node.createdAt,updatedAt:node.updatedAt};
    });
    graphNodes.push(node);graphEdges.push(...edges);
    return {milestone:m,passport:buildRealityPassport(node,edges),knowledgeTime:projectKnowledgeTimeContrast({
      attributes:node.attributes,epistemicState:state,captureTime:recordTime,nodeUpdatedAt:null,
      sourceVersion:null,provenance:m.sourceUrl,lineage:[m.sourceUrl],
    }),boundary:'Public documentary projection only; citation linkage is not proof of underlying truth, authority, deployment or causality.'};
  });
  // Only public inspection times actually recorded are passed to the temporal
  // inventory. Earlier event dates must not be backdated as case-registration time.
  const records=recorded.flatMap(m=>[
    {kind:'SOURCE',createdAt:m.verifiedAt!,canonicalRef:{id:'source:'+m.id},payload:{sourceType:'PUBLIC_PROVIDER_CATALOG',documentaryProjection:true}},
    {kind:'EVIDENCE',createdAt:m.verifiedAt!,observedAt:m.verifiedAt!,canonicalRef:{id:m.id},sourceRefs:[{id:'source:'+m.id}],payload:{documentaryProjection:true}},
  ]);
  const horizon=projectCaseReconstructionHorizon(records,[],[],false);
  return {representation:'READ_ONLY_PUBLIC_DOCUMENTARY_RECONSTRUCTION' as const,
    milestones:valid,entries,horizon,boundary:SFI_HISTORY_BOUNDARY,
    realityChain:{nodes:graphNodes,edges:graphEdges,canonicalPersisted:false,boundary:'Source to milestone documentary relationships only; chronological order does not establish causal dependence.'},
    coverage:{milestones:valid.length,sourceInspectionTimeRecorded:recorded.length,
      sourceInspectionTimeNotRecorded:valid.length-recorded.length,invalidSourceOrEventClock:milestones.length-valid.length,
      completeInstitutionalRegistry:false,independentSourceCustodyVerified:false,materialReturnVerified:false},
    canonicalGraphPersisted:false,independentScientificCertification:false};
}
