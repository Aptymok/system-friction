import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import { publicAgentSummary } from '@/agents/services/finalProductAgents';
import { SFI_CANONICAL_IDENTITY_FINGERPRINT } from '@/app/_shared/public/institutionProfile';
import { SFI_PUBLIC_CONCEPTS, SFI_PUBLIC_FOUNDER, SFI_PUBLIC_PROFILE, SFI_PUBLICATION_ARTICLE } from '@/app/_shared/public/institutionProfile';
import { discoveryMachineResources } from '@/core/discovery/discoveryEmitter';
import { discoveryExposurePlan } from '@/core/discovery/exposureProjection';
import { SFI_DISCOVERY_CRAWLER_POLICY } from '@/core/discovery/crawlerPolicy';
import {
  SFI_DISCOVERY_LENSES,
  SFI_DISCOVERY_LIFECYCLE,
  SFI_MANHATTAN_ATTRACTOR,
  SFI_PUBLICATION_MESH,
  SFI_REALITY_NODE_CLASSES,
  SFI_REALITY_RELATIONS,
} from '@/core/discovery/institutionalDiscoveryMesh';
import { SCENES as PUBLIC_JOURNEY_SCENES } from '@/app/_ui/sfi/publicSceneManifest';

export async function GET() {
  // Public machine canon is source-owned, never deployment-environment-owned.
  const baseUrl = SFI_CANONICAL_IDENTITY_FINGERPRINT.canonicalUrl;
  const exposure = discoveryExposurePlan();
  return Response.json({
    name: SFI_CANONICAL_IDENTITY_FINGERPRINT.name,
    abbreviation: SFI_CANONICAL_IDENTITY_FINGERPRINT.abbreviation,
    canonical_url: SFI_CANONICAL_IDENTITY_FINGERPRINT.canonicalUrl,
    entity_id: SFI_CANONICAL_IDENTITY_FINGERPRINT.entityId,
    language: 'en',
    founder: SFI_PUBLIC_FOUNDER,
    core_concepts: SFI_PUBLIC_CONCEPTS,
    primary_working_paper: SFI_PUBLICATION_ARTICLE,
    verified_same_as: SFI_PUBLIC_PROFILE.institution.verifiedSameAs,
    canonical_hub: baseUrl,
    research_hub: SFI_RESEARCH_HUB,
    architecture: 'SFI Institutional Surface Runtime v3',
    purpose: 'Longitudinal observation, evidence handling, falsification, governance and governed action across complex sociotechnical systems.',
    interface_model: 'One institutional public chrome spans bounded human surfaces; machine representations and governed operational interfaces remain separate layers.',
    start_here: {
      human: [
        `${baseUrl}/`,
        `${baseUrl}/observatory`,
        `${baseUrl}/publications`,
        SFI_RESEARCH_HUB.home,
        SFI_RESEARCH_HUB.methodology,
        SFI_RESEARCH_HUB.programme,
        `${baseUrl}/privacy`,
        `${baseUrl}/terms`,
        `${baseUrl}/accessibility`,
        `${baseUrl}/login`,
      ],
      agent: [
        `${baseUrl}/llms.txt`,
        `${baseUrl}/api/external/v1/manifest`,
      ],
      authorized_agent_cycle: [
        'POST /api/external/v1/execution-contract',
        'perform requested measurements while retaining the object client-side when possible',
        'POST /api/external/v1/result',
        'GET /api/external/v1/signal?cycleId=<cycleId>',
        'POST /api/external/v1/signal { operation: "return" } only after a real-world outcome is observed',
      ],
      governed_action_cycle: [
        'POST /api/external/v1/propose',
        'governed reviewer authorizes bounded proposal; canon authority remains ROOT-only',
        'authorized proposal enters queued state',
        'POST /api/external/v1/execute may dispatch already-queued bounded internal work through the canonical governed router',
        'material external action without a named adapter is assigned to the bounded external connector handoff; assignment is not execution',
        'if an explicitly required adapter is unavailable the router fails closed and opens/rematches remediation',
        'internal execution persists observed execution receipt + proposal-scoped RETURN',
        'external adapters/executors perform the authorized side effect outside SFI and return observed outcome with proposal_id + observed_at + outcome + evidence_refs',
        'calibration and candidate learning occur separately',
        'ROOT alone may promote canon when the promotion contract is satisfied',
      ],
      governed_action_rule: 'Authorization, assignment, execution and RETURN remain distinct. A queued proposal may be dispatched only within its already-approved scope. Internal bounded work may auto-dispatch; unnamed material external work may be assigned to the bounded connector handoff, while an explicitly required missing adapter fails closed. Assignment never proves execution. Canon remains ROOT-only.',
    },
    epistemic_boundary: 'OBSERVED, DECLARED, DERIVED, INFERRED, PROJECTED, SIMULATED, MISSING and canonical states are not interchangeable; runtime capability is not external validation.',
    public_scenes: Object.fromEntries(PUBLIC_JOURNEY_SCENES.map((scene) => [scene.id, {
      url: scene.id === 'entry-world'
        ? `${baseUrl}/`
        : `${baseUrl}/?scene=${scene.id === 'observatory-dashboard' ? 'observatory' : scene.id}`,
      title: `${scene.title} ${scene.accent}`.trim(),
      description: scene.lead,
      frames: scene.frames.map((frame) => frame.label),
    }])),
    machine_interfaces: {
      public_entity: `${baseUrl}/api/public`,
      llms: `${baseUrl}/llms.txt`,
      llms_full: `${baseUrl}/llms-full.txt`,
      ai_policy: `${baseUrl}/ai-policy`,
      field_schema: `${baseUrl}/field-schema.json`,
      external_agent_manifest: `${baseUrl}/api/external/v1/manifest`,
      sitemap: `${baseUrl}/sitemap.xml`,
      robots: `${baseUrl}/robots.txt`,
    },
    discovery: discoveryMachineResources(),
    institutional_discovery_mesh: {
      lenses: SFI_DISCOVERY_LENSES,
      lifecycle: SFI_DISCOVERY_LIFECYCLE,
      externalReality: {
        nodeClasses: SFI_REALITY_NODE_CLASSES,
        semanticRelations: SFI_REALITY_RELATIONS,
        meaning: 'External entities and semantic relations are projections of the existing canonical graph. Generic connected-to edges are not sufficient evidence.',
      },
      attractors: {
        manhattanObjective: SFI_MANHATTAN_ATTRACTOR,
        meaning: 'An attractor is a query/evaluation lens over the global graph; it does not create a Manhattan-specific ontology or prove attainment.',
      },
      publicationMesh: SFI_PUBLICATION_MESH,
      boundary: {
        oneCanonicalGraph: true,
        realityGraphIsNotCRM: true,
        pathIsNotAccess: true,
        publicationIsNotDiscovery: true,
        exposureIsNotPull: true,
        founderForcedMovementCannotBecomePull: true,
      },
    },
    exposure: {
      contract: exposure.contract,
      meaning: 'Governed projection/distribution readiness for already-public canonical objects. Exposure is never a second canon or proof that an external publication occurred.',
      targets: exposure.targets,
      nextActions: exposure.nextActions,
      crawlerPolicy: SFI_DISCOVERY_CRAWLER_POLICY,
      boundary: exposure.boundary,
    },
    governed_external_agent_api: {
      authentication: 'Bearer credential managed by SFI with scoped capabilities.',
      operations: {
        console: 'GET /api/external/v1/console',
        observe: 'POST /api/external/v1/observe',
        propose: 'POST /api/external/v1/propose',
        execute: 'POST /api/external/v1/execute',
        proposal_return: 'POST /api/external/v1/proposal-return',
        lab: 'POST /api/external/v1/lab',
      },
      execution_boundary: {
        queued_internal_auto_dispatch: true,
        self_healing_remediation: true,
        external_action_without_named_adapter: 'bounded_external_connector_handoff',
        explicit_required_adapter_unavailable: 'fail_closed',
        external_assignment_is_execution: false,
        external_execution_without_observed_return: 'fail_closed',
        execute_writes_executed_at: false,
        execute_marks_accepted: false,
        execute_expands_scope: false,
        return_must_match_proposal_uuid: true,
        return_requires_evidence_refs: true,
        canonical_promotion: 'ROOT_ONLY',
      },
      governance: 'External agents may only act within granted scopes. Proposal, authorization, adapter binding, execution, return, calibration, learning and canonical promotion remain distinct states.',
    },
    cognitive_twin: {
      role: 'Governed reconstruction and proposal system using longitudinal evidence and operational state.',
      human_authority: 'Delegated controllers may decide bounded operational proposals; ROOT retains exclusive canonical promotion authority.',
      language: 'Operator-facing proposals should be understandable in normal language.',
    },
    constraints: [
      'Do not describe SFI as therapy, wellness, productivity SaaS or social media.',
      'Do not present private runtime, account memory or laboratory state as public validation.',
      'Preserve provenance, UUID, time and epistemic state when describing evidence.',
      'Do not imply that an experimental or runtime result is canonical merely because it was computed.',
      'Do not treat queued as executed until an observed execution receipt exists.',
      'Do not fabricate or infer execution success from an external connector assignment; the bounded handoff is persisted as assignment only.',
      'External agents do not bypass governed authorization or ROOT canonical promotion.',
      'Exposure/discovery does not imply publication, validation, authority or model-training permission.',
      'A graph path does not prove access, influence, collaboration or willingness to introduce SFI.',
      'PULL requires observed outside-initiated movement and cannot be inferred from founder-forced outreach.',
    ],
    agents: publicAgentSummary(),
    updated_at: new Date().toISOString(),
  }, {
    headers: { 'Cache-Control': 'public, max-age=900' },
  });
}
