import 'server-only';

import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readPrimaryCognitiveExecutionEvents } from '@/memory/data-plane/dataPlaneRpc';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';
import {readLatestRoleExecutionMetadata,ROLE_EXECUTION_METADATA_SELECT} from './roleExecutionMetadata';
import { SFI_COGNITIVE_RUNTIME_MODES, SFI_LAYER_QUESTIONS } from './registry';
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import { SFI_AGENT_EXECUTION_MAP } from './agentExecutionMap';
import type {
  SfiCognitiveAgentState,
  SfiCognitiveRuntimeLayer,
  SfiCognitiveRuntimeSnapshot,
  SfiCognitiveRuntimeStatus,
  SfiMemoryAccess,
} from './types';

const freshnessHours = Math.max(1, Number(process.env.SFI_AGENT_EXECUTION_FRESHNESS_HOURS ?? 24));
const freshnessMs = freshnessHours * 60 * 60 * 1000;
const RUNTIME_EVENT_SELECT = ROLE_EXECUTION_METADATA_SELECT;
const SNAPSHOT_TTL_MS = Math.max(2_000, Number(process.env.SFI_RUNTIME_SNAPSHOT_TTL_MS ?? 15_000));

let snapshotCache: { expiresAt: number; value: SfiCognitiveRuntimeSnapshot } | null = null;
let snapshotInFlight: Promise<SfiCognitiveRuntimeSnapshot> | null = null;

function contractEventName(value: unknown) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const eventName = (value as Record<string, unknown>).eventName;
    return typeof eventName === 'string' ? eventName : 'UNNAMED_EVENT_CONTRACT';
  }
  return 'UNNAMED_EVENT_CONTRACT';
}

function sourceId(row: Record<string, unknown>) {
  const source = row.source;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const id = (source as Record<string, unknown>).sourceId;
  return typeof id === 'string' ? id : null;
}

function occurredAt(row: Record<string, unknown>) {
  const value = row.occurred_at ?? row.occurredAt ?? row.created_at;
  if (typeof value !== 'string') return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function isFresh(value: string | null, cutoff:string) {
  if (!value) return false;
  const at=parseExplicitUtcInstant(value),limit=parseExplicitUtcInstant(cutoff);
  if(!at||!limit||!Number.isFinite(freshnessMs))return false;
  const age=limit.microseconds-at.microseconds;return age>=0n&&age<=BigInt(Math.floor(freshnessMs*1000));
}

async function readRuntimeEvents(asOf:string) {
  const db = createServiceSupabaseClient();
  const [recentResult,primaryExecution,latestByRole] = await Promise.all([
    db.from('epistemic_events').select(RUNTIME_EVENT_SELECT)
      .lte('occurred_at',asOf).lte('created_at',asOf)
      .order('sequence',{ascending:false}).limit(80),
    // This bounded global slice supplies the event graph only. Never derive
    // individual role freshness or passport timestamps from its truncation.
    readPrimaryCognitiveExecutionEvents()
      .then((rows)=>({ok:true as const,rows}))
      .catch(()=>({ok:false as const,rows:[] as Array<Record<string,unknown>>})),
    // createServiceSupabaseClient is direct authoritative Supabase today.
    readLatestRoleExecutionMetadata(db,SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>a.id),asOf),
  ]);
  const routedRecent=(recentResult.data??[]) as Array<Record<string,unknown>>;
  const uniqueEvents=new Map<string,Record<string,unknown>>();
  const cutoff=parseExplicitUtcInstant(asOf)!.microseconds;
  for(const item of [...primaryExecution.rows,...routedRecent]){
    const id=typeof item.event_id==='string'?item.event_id:'',at=parseExplicitUtcInstant(item.occurred_at),created=parseExplicitUtcInstant(item.created_at);
    if(id&&at&&created&&at.microseconds<=created.microseconds&&created.microseconds<=cutoff&&!uniqueEvents.has(id))uniqueEvents.set(id,item);
  }
  const recentRows=[...uniqueEvents.values()].sort((a,b)=>(occurredAt(b)??'').localeCompare(occurredAt(a)??'')).slice(0,80);
  const roleReadsDegraded=Object.values(latestByRole).some(r=>r.status==='UNVERIFIED'||r.status==='READ_UNAVAILABLE');
  const warnings=[
    recentResult.error?'PRIMARY_RECENT_EVENTS_UNAVAILABLE':null,
    !primaryExecution.ok?'PRIMARY_RECENT_EXECUTION_SLICE_UNAVAILABLE':null,
    roleReadsDegraded?'PRIMARY_ROLE_METADATA_INCOMPLETE':null,
  ].filter((v):v is string=>Boolean(v));
  return {recentRows,latestByRole,roleReadsDegraded,primaryExecutionObserved:primaryExecution.ok,routedRecentObserved:!recentResult.error,warnings};
}

function memoryAccess(memory: string, mode: 'read' | 'write'): SfiMemoryAccess {
  return {
    memory,
    mode,
    status: 'gated',
    dependencyObservation:'DECLARED_NOT_EXERCISED',
    warning: 'Dependencia declarada por contrato; su disponibilidad se verifica al ejecutar una lectura/escritura real, no mediante sondeo preventivo.',
  };
}

function aggregateStatus(statuses: SfiCognitiveRuntimeStatus[]): SfiCognitiveRuntimeStatus {
  if (!statuses.length) return 'missing';
  if (statuses.some((status) => status === 'missing')) return statuses.some((status) => status === 'operational') ? 'degraded' : 'missing';
  if (statuses.some((status) => status === 'degraded')) return 'degraded';
  if (statuses.some((status) => status === 'operational')) return 'operational';
  return 'gated';
}

async function buildObservedSnapshot(): Promise<SfiCognitiveRuntimeSnapshot> {
  const observedAt = new Date().toISOString();
  const eventStream = await readRuntimeEvents(observedAt);
  const eventRows = eventStream.recentRows;
  const executionReadDegraded = eventStream.roleReadsDegraded;
  const eventReadDegraded = !eventStream.routedRecentObserved || !eventStream.primaryExecutionObserved || executionReadDegraded;

  const agents: SfiCognitiveAgentState[] = SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map((agent) => {
    const observed = eventStream.latestByRole[agent.id];
    const roleReadDegraded = !observed || observed.status==='READ_UNAVAILABLE'||observed.status==='UNVERIFIED';
    const latestExecution=observed?.receipt??null;
    const lastExecutedAt = latestExecution ? occurredAt(latestExecution) : null;
    const executorBound = typeof SFI_AGENT_EXECUTION_MAP[agent.id] === 'function';

    let status: SfiCognitiveRuntimeStatus;
    if (agent.missingCapability || !executorBound) status = 'missing';
    else if (roleReadDegraded) status = 'degraded';
    else if (lastExecutedAt && isFresh(lastExecutedAt,observedAt)) status = 'operational';
    else status = 'gated';

    const warnings: string[] = [
      ...(!executorBound ? ['No existe executor enlazado para este contrato.'] : []),
      ...(roleReadDegraded ? ['Lectura del último recibo primario de este agente incompleta; no se puede inferir actividad ni ausencia.'] : []),
      ...(lastExecutedAt && !isFresh(lastExecutedAt,observedAt) ? [`Última ejecución observada fuera de la ventana de ${freshnessHours} h: ${lastExecutedAt}`] : []),
      ...(!lastExecutedAt && !roleReadDegraded ? ['No se observó un recibo SFI_AGENT_EXECUTED atribuible a este agente antes del corte de lectura.'] : []),
      'Las tablas fuente no se sondean durante lecturas interactivas; una dependencia se declara por contrato y falla explícitamente cuando una operación real la necesita.',
    ];

    return {
      id: agent.id,
      name: agent.name,
      layer: agent.layer,
      domain: agent.domain,
      authorityLevel: agent.authorityLevel,
      status,
      purpose: agent.purpose,
      route: agent.route,
      listensTo: agent.listensTo.map(contractEventName),
      emits: agent.emits.map(contractEventName),
      readsMemory: agent.readsMemory.map((memory) => memoryAccess(memory, 'read')),
      writesMemory: agent.writesMemory.map((memory) => memoryAccess(memory, 'write')),
      confidenceModel: agent.confidenceModel,
      simulationAllowed: agent.simulationAllowed,
      humanApprovalRequired: agent.humanApprovalRequired,
      evidence: {
        lastExecutedAt,
        lastExecutionEventId:typeof latestExecution?.event_id==='string'?latestExecution.event_id:null,
        latestExecutionRead:observed?.status??'READ_UNAVAILABLE',
        readCutoff:observedAt,
        freshness:roleReadDegraded?'UNKNOWN':!lastExecutedAt?'NOT_OBSERVED':isFresh(lastExecutedAt,observedAt)?'FRESH':'STALE',
        sourceTables: agent.sourceTables,
        observedTables: agent.sourceTables.includes('epistemic_events') && !roleReadDegraded ? ['epistemic_events'] : [],
        missingTables: [],
        warnings,
      },
    };
  });

  const layerIds = Object.keys(SFI_LAYER_QUESTIONS) as SfiCognitiveRuntimeLayer[];
  const layers = layerIds.map((id) => {
    const layerAgents = agents.filter((agent) => agent.layer === id);
    return {
      id,
      question: SFI_LAYER_QUESTIONS[id],
      agents: layerAgents.map((agent) => agent.id),
      status: aggregateStatus(layerAgents.map((agent) => agent.status)),
      warnings: layerAgents.flatMap((agent) => agent.evidence.warnings).slice(0, 8),
    };
  });

  const modes = SFI_COGNITIVE_RUNTIME_MODES.map((mode) => {
    const observing = agents.filter((agent) => agent.layer === 'observe');
    const status = aggregateStatus(observing.map((agent) => agent.status));
    return {
      ...mode,
      status,
      readsMemory: observing.flatMap((agent) => agent.readsMemory),
      writesMemory: observing.flatMap((agent) => agent.writesMemory),
      warning: status === 'operational' ? null : 'El modo existe, pero no hay suficiente ejecución observada para declararlo plenamente operativo.',
    };
  });

  const recentEvents = eventRows.map((row) => ({
    eventId: String(row.event_id ?? row.id ?? ''),
    eventName: String(row.event_name ?? 'epistemic.event'),
    epistemicClass: String(row.epistemic_class ?? 'missing'),
    confidence: row.confidence === null || row.confidence === undefined ? null : typeof row.confidence === 'number' ? row.confidence : Number.isFinite(Number(row.confidence)) ? Number(row.confidence) : null,
    occurredAt: occurredAt(row),
    sourceId: sourceId(row),
  }));

  const operationalAgents = agents.filter((agent) => agent.status === 'operational').length;
  const degradedAgents = agents.filter((agent) => agent.status === 'degraded').length;
  const missingAgents = agents.filter((agent) => agent.status === 'missing').length;
  const gatedAgents = agents.filter((agent) => agent.status === 'gated').length;
  const runtimeStatus: SfiCognitiveRuntimeStatus = eventReadDegraded
    ? 'degraded'
    : operationalAgents
      ? (missingAgents ? 'degraded' : 'operational')
      : gatedAgents ? 'gated' : 'missing';

  return {
    generatedAt: observedAt,
    schemaVersion: '2026-09-03.observed-runtime.v3-no-probe',
    status: runtimeStatus,
    summary: `${operationalAgents}/${agents.length} agentes con ejecución observada en ${freshnessHours} h; ${gatedAgents} sin recibo reciente observado (no certifica disponibilidad); ${degradedAgents} degradados; ${missingAgents} sin executor/capacidad. ${executionReadDegraded ? 'LECTURA POR ROL INCOMPLETA: no equivale a ausencia de ejecuciones.' : 'Últimos recibos por rol consultados en Supabase primario; actividad registrada no equivale a aceptación ni autoridad.'} Salud de tablas no se infiere mediante fan-out de probes.`,
    contract: {
      registeredAgents: agents.length,
      operationalModes: modes.filter((mode) => mode.status === 'operational').length,
      executorAgents: Object.keys(SFI_AGENT_EXECUTION_MAP).filter((id) => agents.some((agent) => agent.id === id)).length,
      humanApprovalAgents: agents.filter((agent) => agent.humanApprovalRequired).length,
    },
    eventGraph: {
      source: eventStream.primaryExecutionObserved ? 'epistemic_events:PRIMARY_RECENT_METADATA' : 'epistemic_events:PRIMARY_RECENT_SLICE_INCOMPLETE',
      status: eventReadDegraded ? 'degraded' : recentEvents.length ? 'operational' : 'gated',
      recentEvents,
      warnings: eventStream.warnings.map(String),
    },
    layers,
    agents,
    modes,
    orchestrationPolicy: {
      principle: 'La ejecución cognitiva se declara por evidencia observable, no por presencia del contrato ni por probes masivos de infraestructura.',
      taskCreatedEvent: 'SFI_TASK_CREATED',
      executionRule: 'Un agente registrado y enlazado al executor permanece GATED hasta que exista una ejecución atribuible; acciones externas siguen bajo autoridad gobernada.',
      memoryRule: 'La memoria institucional debe persistir fuera del modelo y conservar procedencia. La disponibilidad se verifica cuando una operación real la consume.',
      simulationRule: 'Una simulación no modifica el estado observado ni se publica como observación.',
      calibrationRule: 'Las proyecciones deben regresar a evidencia observada antes de promover aprendizaje.',
    },
  };
}

export async function readObservedSfiCognitiveRuntime(): Promise<SfiCognitiveRuntimeSnapshot> {
  const now = Date.now();
  if (snapshotCache && snapshotCache.expiresAt > now) return snapshotCache.value;
  if (snapshotInFlight) return snapshotInFlight;

  snapshotInFlight = buildObservedSnapshot()
    .then((value) => {
      snapshotCache = { value, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
      return value;
    })
    .finally(() => { snapshotInFlight = null; });

  return snapshotInFlight;
}
