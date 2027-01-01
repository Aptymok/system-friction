import { NextResponse } from 'next/server';
import { SFI_ROOT_DECISION_BOUNDARY } from '@/root/governance/rootDecisionBoundary';
import { authorizeExternalRequest, externalActor, externalAuthError } from '@/integrations/auth/externalAuth';
import { buildSfiCognitiveBootstrap } from '@/agents/runtime/cognitiveBootstrap';
import { SFI_CASE_EXECUTION_POLICY } from '@/core/case-platform/caseExecutionPolicy';
import { SFI_HUMAN_INTERACTION_POLICY } from '@/core/cycle/humanInteractionPolicy';
import { SFI_ANALYSIS_LEARNING_POLICY } from '@/memory/amv/analysisLearningPolicy';
import { SFI_EXTERNAL_COGNITIVE_PEER_CONTRACT, SFI_EXTERNAL_COGNITIVE_PEER_POLICY } from '@/agents/runtime/externalCognitivePeer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
  const auth = authorizeExternalRequest(req, 'observe');
  const credential = auth.credential;
  if (!credential) return NextResponse.json(externalAuthError(auth, 'observe'), { status: 401 });
  const url = new URL(req.url);
  const caseId = url.searchParams.get('caseId')?.trim() || null;
  try {
    const bootstrap = await buildSfiCognitiveBootstrap({
      actorId: externalActor(credential),
      subjectId: credential.subjectId ?? null,
      tenantId: credential.tenantId ?? 'sfi',
      role: credential.role ?? 'agent',
      scopes: credential.scopes ?? [],
      caseId,
    });
    const ownerStudioContext = credential.authMethod === 'oauth' && credential.subjectId
      ? {
          contract: 'SFI-STUDIO-OWNER-CONTEXT-1.0',
          method: 'POST',
          path: '/api/external/v1/studio',
          body: { operation: 'context' },
          requiredScope: 'studio:read',
          availability: (credential.scopes ?? []).includes('studio:read') ? 'AUTHORIZED' : 'REQUIRES_SCOPE',
          instruction: 'Use this surface when persisted owner Studio/KXTXR lineage or owner-attributed AMV memory is relevant. Returned metadata is context/provenance, not a new observation or proof of binary materialization.',
        }
      : null;
    return NextResponse.json({
      ...bootstrap,
      interactionPolicy: SFI_HUMAN_INTERACTION_POLICY,
      analysisLearningPolicy: SFI_ANALYSIS_LEARNING_POLICY,
      decisionBoundary: SFI_ROOT_DECISION_BOUNDARY,
      caseExecutionPolicy: SFI_CASE_EXECUTION_POLICY,
      modelInteroperability: {
        canonicalOpenApi: '/openapi.json',
        gptActionsOpenApi: '/openapi.json',
        separateActionsProjection: false,
        authenticatedMcpOpenApiExposure: 'OUT_OF_BAND_MCP',
        ownerStudioContext,
        returnRequirement:{
          contract:'SFI-RETURN-REQUIREMENT-1.0',
          operationId:'processSfiSignal',
          field:'returnPolicy',
          applicability:'Explicit objective-dependent declaration; any methodological class can have required or optional later RETURN.',
          requiredObservation:['target','source','expectedSignals','contradictionSignals','opensAt','closesAt','stoppingRule'],
          instruction:'Declare purpose and whether future observation is required before opening a new research cycle. Never infer the obligation solely from the method label. SFI agents establish the plan under existing authority; do not ask for routine approvals. A required RETURN cannot be downgraded at closure. Absence remains absent; no fabricated response.',
        },
        projectDeliverables: {
          contract:'SFI-PROJECT-DELIVERABLE-1.0', negotiationOperationId:'getSfiExecutionContract', intentMode:'PROJECT_WORK_INTENT',feedbackMode:'PROJECT_DELIVERABLE_RETURN',revisionField:'priorIntentEventId',deliveryParentField:'workIntentEventId', writeOperationId:'persistSfiStructuredResult',readOperationId:'readSfiProjectDeliverables',
          path:'/api/external/v1/result',writeScope:'lab:write',readScope:'observe',intakeMode:'PROJECT_DELIVERABLE',
          required:['projectId','object.objectKey','objective','result.delivery.outputRef','result.delivery.sha256','result.delivery.verifiedAt','result.delivery.verificationMethod','result.delivery.verificationRef'],
          requiresCycle:false,returnApplicability:'Declared by user/authorized proposal; completion independent of later observation.',verificationBasis:'AUTHENTICATED_OPERATOR_ATTESTATION',
          instruction:'Classify work by its purpose. Verified completed documents and other deliverables do not need research cycles or later responses. Record any later evaluation separately.',
        },
        externalCognitivePeer: {
          contract: SFI_EXTERNAL_COGNITIVE_PEER_CONTRACT,
          contextOperationId: 'getSfiExternalCognitivePeerContext',
          submitOperationId: 'submitSfiExternalCognitivePeerResponse',
          path: '/api/external/v1/cognitive-peer',
          contextScope: SFI_EXTERNAL_COGNITIVE_PEER_POLICY.contextScope,
          submitScope: SFI_EXTERNAL_COGNITIVE_PEER_POLICY.submitScope,
          persistedEpistemicClass: SFI_EXTERNAL_COGNITIVE_PEER_POLICY.persistedEpistemicClass,
          authorityExpanded: false,
          mayMintReturn: false,
          mayPromoteCanon: false,
        },
        modelCapabilityImpliesAuthority: false,
      },
      useInstruction: `${bootstrap.useInstruction} Human-facing interaction must follow interactionPolicy: explain meaning, authority, options, consequences and next event before implementation detail. Use getSfiExecutionContract with a project and proposed workIntent from the conversation. It returns missing items and next actions; record PROJECT_WORK_INTENT and later link PROJECT_DELIVERABLE. For completed operational work, use modelInteroperability.projectDeliverables rather than opening a research cycle. Do not require RETURN to finish a deliverable. For empirical claims/interventions that require an observed outcome, preserve their original gates. For case work, follow caseExecutionPolicy and decisionBoundary. Do not ask the human for initial approval, evidence-source approval, routine execution approval, report approval or case-closure approval. Continue operational work autonomously while it remains inside already granted authority. Ask only for genuinely missing factual input that cannot be acquired safely, and describe it as missing information rather than permission. Interrupt ROOT only when the next step is explicitly classified as an institutional/canonical decision, a material capability implementation/change, a learning promotion, or a reserved external/irreversible operation. Working sources may be used and classified without ROOT acceptance but never become verified claims or canon merely by use. Apply analysisLearningPolicy when choosing what evidence to request and when interpreting process/data contradictions. Explicit owner requests to learn/remember/apply a personal interaction rule may use the governed PERSON_CT learn_declared_pattern operation. When ownerStudioContext is available and owner Studio/KXTXR lineage is relevant, read that governed context before concluding that owner data is absent. When sustained external reasoning is needed, use modelInteroperability.externalCognitivePeer: hydrate the governed peer context, reason externally, then submit only structured inference; RETURN, truth, governance, execution authority, learning promotion and canon remain owned by their existing SFI surfaces.`,
    }, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-SFI-Cognitive-Bootstrap': bootstrap.contract,
        'X-SFI-Capsule-Hash': bootstrap.capsuleHash,
        'X-SFI-Human-Interaction': SFI_HUMAN_INTERACTION_POLICY.contract,
        'X-SFI-Analysis-Learning': SFI_ANALYSIS_LEARNING_POLICY.contract,
        'X-SFI-Case-Execution': SFI_CASE_EXECUTION_POLICY.contract,
        'X-SFI-Decision-Boundary': SFI_ROOT_DECISION_BOUNDARY.contract,
        'X-SFI-External-Cognitive-Peer': SFI_EXTERNAL_COGNITIVE_PEER_CONTRACT,
      },
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: 'sfi_cognitive_bootstrap_failed',
      details: error instanceof Error ? error.message : String(error),
      instruction: 'Do not silently substitute an unversioned persona prompt. Read /llms-full.txt and retry the governed bootstrap surface when available.',
    }, { status: 503 });
  }
}
