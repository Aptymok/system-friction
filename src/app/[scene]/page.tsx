import { notFound, redirect } from 'next/navigation';
import { SfiGovernanceWorkspace } from '@/root/ui/SfiGovernanceWorkspace';
import { RootRecordsReading } from '@/root/ui/SfiRootWorkspace';
import { RootNeuralGraphView } from '@/root/ui/RootNeuralGraphView';
import { readRootLandingInstitutionalHealth, readRootCaseAttention } from '@/root/readRootLandingInstitutionalHealth';
import { readFounderCaseAlertDelivery } from '@/root/founderCaseAlerts';
import { AccessDeniedError, requireUserProfile } from '@/root/system/access/server';
import { readCanonicalGraphState } from '@/core/graph/canonicalGraph';
import { projectCognitiveGraph } from '@/core/graph/cognitiveGraphAdmission';
import { buildRealityPassport, readRealityPassportNode, readRealityChainEdge, realityPassportCoverage } from '@/core/graph/realityChainProjection';
import { requireFounderPage } from '@/root/system/access/server';

import { readRootFieldAgentRegistry } from '@/root/telemetry/agentRegistry';
import { deriveCanonicalFieldMethodSignal, planCanonicalUnknownResolution, resolveCanonicalFieldMethodology } from '@/methods/mihm/rootCaseMethodology';
import { proposeMethodLabFieldProtocol, resolveMethodLabFieldProjection } from '@/lab/fieldProjection';
import { deriveEmpiricalCapacityEnvelope, deriveFieldScientificReading } from '@/methods/mihm/fieldScientificReading';
import { deriveDistributedPhenomena, projectDistributedPhenomenaForRoot } from '@/methods/mihm/distributedPhenomena';
import { readMethodLabFieldLearningStates, readMethodLabFieldMethodResults } from '@/lab/readModel';
import { readFieldEpochHistories } from '@/methods/mihm/scientificMethodRuntime';

export const dynamic = 'force-dynamic';

export default async function ScenePage({ params, searchParams }:{ params:Promise<{scene:string}>;searchParams:Promise<Record<string,string|string[]|undefined>> }){
  const { scene } = await params;
  // Historical top-level surfaces are now absorbed by their canonical owner.
  // APIs/data contracts remain unchanged; this only removes competing page identities.
  if (scene === 'field') redirect('/observatory');
  if (scene === 'cases') {
    const query=await searchParams;
    const target=new URLSearchParams();
    for(const key of ['case','project'])if(typeof query[key]==='string')target.set(key,query[key] as string);
    redirect('/reality-chain'+(target.size?'?'+target.toString():''));
  }
  if (scene === 'twin') redirect('/twin/learning');
  if (['systems','archive','falsification','optionality','authority','agents','identity','models','genai'].includes(scene)) redirect('/root');
  if(scene!=='root'&&scene!=='governance') notFound();

  if(scene === 'root'){
    const founder = await requireFounderPage('/root');
    const query=await searchParams;
    if(query.view==='reports'||query.view==='activity')return <RootRecordsReading view={query.view}/>;
    const canonicalGraph = await readCanonicalGraphState('sfi', { allowContinuity: true });
    const graph = projectCognitiveGraph(canonicalGraph);
    const fieldNodeRefs = graph.nodes.map((node) => node.nodeId);
    const [methodResults, learningStates, fieldEpochHistories] = await Promise.all([
      readMethodLabFieldMethodResults(fieldNodeRefs),
      readMethodLabFieldLearningStates(fieldNodeRefs),
      readFieldEpochHistories(fieldNodeRefs),
    ]);
    const fieldHistorySummaries = new Map(
      graph.nodes.map((node) => {
        const history = fieldEpochHistories.get(node.nodeId) ?? [];
        return [node.nodeId, {
          epochCount: history.length,
          firstObservedAt: history[0]?.occurredAt ?? null,
          lastObservedAt: history.at(-1)?.occurredAt ?? null,
          recentEpochs: history.slice(-8).map((epoch) => ({
            eventId: epoch.eventId,
            occurredAt: epoch.occurredAt,
            state: typeof epoch.snapshot.state === 'string' ? epoch.snapshot.state : null,
            previousState: typeof epoch.snapshot.previousState === 'string' ? epoch.snapshot.previousState : null,
            censoring: typeof epoch.snapshot.censoring === 'string' ? epoch.snapshot.censoring : 'UNKNOWN',
            relationTransitions: Array.isArray(epoch.snapshot.relationTransitions)
              ? epoch.snapshot.relationTransitions.slice(0, 12)
              : [],
          })),
          persistedHistory: history.length > 0,
        }];
      }),
    );

    const realityNodes = new Map(graph.nodes.map((node) => [node.nodeId, readRealityPassportNode(node)]));
    const realityEdges = new Map(graph.edges.map((edge) => [edge.edgeId, readRealityChainEdge(edge)]));
    const passportCoverage = realityPassportCoverage(graph.nodes);
    const realityPassports = new Map(graph.nodes.map((node) => [node.nodeId, buildRealityPassport(node, graph.edges)]));
    const methodSignals = new Map(
      graph.nodes.map((node) => [node.nodeId, deriveCanonicalFieldMethodSignal(node, graph.edges)]),
    );
    const fieldMethodResolutions = new Map(
      graph.nodes.map((node) => {
        const signal = methodSignals.get(node.nodeId)!;
        return [node.nodeId, resolveCanonicalFieldMethodology(node, graph.edges, signal)];
      }),
    );
    const unknownResolutionPlans = new Map(
      graph.nodes.map((node) => {
        const signal = methodSignals.get(node.nodeId)!;
        const methodology = fieldMethodResolutions.get(node.nodeId)!;
        return [node.nodeId, planCanonicalUnknownResolution(node, graph.edges, methodology, signal)];
      }),
    );
    const fieldProtocolProposals = new Map(
      graph.nodes.map((node) => {
        const signal = methodSignals.get(node.nodeId)!;
        const declared = typeof node.attributes?.methodLabProtocolId === 'string'
          ? node.attributes.methodLabProtocolId
          : typeof node.attributes?.method_lab_protocol_id === 'string'
            ? node.attributes.method_lab_protocol_id
            : null;
        const declaredProtocolId = declared === 'sociotechnical_simulation' || declared === 'economic_simulation' ? declared : null;
        const methodology = fieldMethodResolutions.get(node.nodeId)!;
        return [node.nodeId, proposeMethodLabFieldProtocol({
          declaredProtocolId,
          primaryMethodId: methodology.resolution.status === 'READY' ? methodology.resolution.primary?.methodId ?? null : null,
          evidenceModalities: methodology.input.evidenceModalities,
          worldContextRequested: methodology.input.worldContextRequested,
          requiresInterventionTracking: methodology.input.requiresInterventionTracking,
          ...signal,
        })];
      }),
    );
    const fieldProjections = new Map(
      graph.nodes.map((node) => {
        const signal = methodSignals.get(node.nodeId)!;
        const proposal = fieldProtocolProposals.get(node.nodeId)!;
        return [node.nodeId, resolveMethodLabFieldProjection({ protocolId: proposal.protocolId, ...signal })];
      }),
    );

    const scientificReadings = new Map(
      graph.nodes.map((node) => [node.nodeId, deriveFieldScientificReading(node, graph.edges)]),
    );
    const capacityEnvelope = deriveEmpiricalCapacityEnvelope(graph.nodes);
    const distributedPhenomena = deriveDistributedPhenomena(graph.nodes, graph.edges);
    const distributedPhenomenonProjection = projectDistributedPhenomenaForRoot(distributedPhenomena, graph.loadedAt);

    const [{ agents, state: agentRegistryState, summary: agentRegistrySummary }, institutionalHealth, caseAttention, founderAlertDelivery] = await Promise.all([
      readRootFieldAgentRegistry(),
      readRootLandingInstitutionalHealth(),
      readRootCaseAttention(founder.user.id),
      readFounderCaseAlertDelivery(founder.user.id),
    ]);

    return (
      <main className="sfiOperatingShell sfiAuthenticatedViewport" data-root-primary-interface="CANONICAL_COGNITIVE_FIELD">
        
        <div className="sfiAuthenticatedViewportContent"><RootNeuralGraphView
          institutionalHealth={institutionalHealth}
          caseAttention={{...caseAttention,notification:founderAlertDelivery}}
          agents={agents}
          agentRegistryState={agentRegistryState}
          agentRegistrySummary={agentRegistrySummary}
          graph={{
            sourceState: graph.sourceState,
            degradedReason: graph.degradedReason,
            readPlane: graph.readPlane ?? 'UNAVAILABLE',
            primaryDiagnostic: graph.primaryDiagnostic ?? null,
            loadedAt: graph.loadedAt,
            nodes: [
              ...graph.nodes.map((node) => ({
              id: node.nodeId,
              label: node.label,
              type: node.ontologyType,
              origin: node.origin,
              provenance: node.provenance,
              lineage: node.lineage,
              attributes: node.attributes,
              reality: realityNodes.get(node.nodeId),
              realityPassport: realityPassports.get(node.nodeId),
              methodSignal: methodSignals.get(node.nodeId),
              methodResolution: fieldMethodResolutions.get(node.nodeId),
              unknownResolutionPlan: unknownResolutionPlans.get(node.nodeId),
              fieldProtocolProposal: fieldProtocolProposals.get(node.nodeId),
              fieldProjection: fieldProjections.get(node.nodeId),
              scientificReading: scientificReadings.get(node.nodeId),
              methodResult: methodResults.get(node.nodeId) ?? null,
              learningState: learningStates.get(node.nodeId) ?? null,
              fieldHistory: fieldHistorySummaries.get(node.nodeId) ?? null,
            })),
              ...distributedPhenomenonProjection.nodes.map((node) => ({
                id: node.nodeId,
                label: node.label,
                type: node.ontologyType,
                origin: node.origin,
                provenance: node.provenance,
                lineage: node.lineage,
                attributes: node.attributes,
              })),
            ],
            edges: [
              ...graph.edges.map((edge) => ({
              id: edge.edgeId,
              source: edge.sourceNodeId,
              target: edge.targetNodeId,
              relation: edge.relation,
              weight: edge.weight,
              origin: edge.origin,
              provenance: edge.provenance,
              lineage: edge.lineage,
              attributes: edge.attributes,
              reality: realityEdges.get(edge.edgeId),
            })),
              ...distributedPhenomenonProjection.edges.map((edge) => ({
                id: edge.edgeId,
                source: edge.sourceNodeId,
                target: edge.targetNodeId,
                relation: edge.relation,
                weight: edge.weight,
                origin: edge.origin,
                provenance: edge.provenance,
                lineage: edge.lineage,
                attributes: edge.attributes,
              })),
            ],
            realityCoverage: passportCoverage,
            capacityEnvelope,
            admission: graph.admission,
          }}
        /></div>
      </main>
    );
  }

  // Governed capabilities are the original agent/decision owner, not a second dashboard.
  try { await requireUserProfile(); }
  catch(error) {
    if(error instanceof AccessDeniedError && error.status===401) redirect('/login?next=%2Fgovernance');
    if(error instanceof AccessDeniedError && error.status===503) redirect('/auth-unavailable?next=%2Fgovernance');
    redirect('/unauthorized');
  }
  return <SfiGovernanceWorkspace enabled/>;
}
