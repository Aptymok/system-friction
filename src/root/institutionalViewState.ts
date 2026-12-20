import { calculateCField } from '@/core/formulas/canonicalFormulas';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { buildAttractorScorecard, type AttractorScorecard } from '../methods/attractorManagement';
import { buildEntityContext } from '../core/entity-graph/entityContext';
import { buildInstitutionalEntityGraph } from '../core/entity-graph/entityGraph';
import { buildFrictionField } from '../methods/frictionFieldEngine';
import { buildInstitutionalTomography } from '../methods/tomography';
import { readInstitutionalPhiState, type InstitutionalPhiStatus } from '@/methods/mihm/institutionalPhiState';

export type InstitutionalViewState = {
  metrics: {
    phiSfi: number | null; fS: number | null; regime: 'HOMEOSTATICO' | 'CRITICO' | 'ENTROPICO' | null; cField: number | null; psiMoph: null;
    status: InstitutionalPhiStatus; warnings: string[]; graphNodeCount: number; graphEdgeCount: number; evidenceCount: number; predictionCount: number; memoryCount: number;
  };
  friction: { topFriction: number | null; summary: string; nodes: Array<{ id: string; label: string; value: number }> };
  attractor: AttractorScorecard;
  tomography: { system: string; field: string; frictions: string[]; sections: string[] };
  graph: { nodes: Array<{ id: string; label: string; ontologyType: string }>; edges: Array<{ id: string; source: string; target: string; relation: string }> };
  entityContext: { entityId: string; entitySummary: string[]; timeline: Array<{ step: string; value: string }> };
  ledger: Array<{ kind: 'evidence' | 'prediction' | 'memory'; title: string; summary: string; identity: string; createdAt: string }>;
};

function asRecord(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}
function stableText(value: unknown, fallback: string): string { return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback; }
function formatTimestamp(value: unknown): string { return typeof value === 'string' && value.trim() ? value : 'sin fecha disponible'; }
function decimal(value: unknown) { const n = numberOrNull(value); return n === null ? '—' : n.toFixed(2); }

export async function readInstitutionalViewState(input?: { entityId?: string; entityType?: string; label?: string }): Promise<InstitutionalViewState> {
  const entityId = input?.entityId?.trim() || 'institutional_observatory';
  const entityLabel = input?.label?.trim() || entityId;
  const [institutionalPhi, friction, attractor, tomography, graph] = await Promise.all([
    readInstitutionalPhiState(), buildFrictionField(), buildAttractorScorecard(), buildInstitutionalTomography(),
    buildInstitutionalEntityGraph({ entityId, entityType: input?.entityType || 'PHENOMENON', label: entityLabel }),
  ]);
  const entityContext = await buildEntityContext(graph, entityId);
  const metrics = institutionalPhi.metrics;
  const cField = metrics ? calculateCField(metrics.ihg, metrics.ldi, metrics.nti) : null;

  const service = createServiceSupabaseClient();
  const [{ data: evidenceRows }, { data: predictionRows }, { data: memoryRows }] = await Promise.all([
    service.from('sfi_evidence_ledger').select('id, case_id, evidence_kind, public_summary, trust_score, observed_at').order('observed_at', { ascending: false }).limit(8),
    service.from('sfi_prediction_entries').select('id, case_id, hypothesis_id, fenotipo_estimado, probabilidad_estimativa, created_at').order('created_at', { ascending: false }).limit(8),
    service.from('sfi_amv_memory').select('id, session_id, input_summary, created_at').order('created_at', { ascending: false }).limit(8),
  ]);

  const ledger = [
    ...(Array.isArray(evidenceRows) ? evidenceRows.map((row) => {
      const summary = asRecord(row.public_summary);
      return { kind: 'evidence' as const, title: stableText(summary.phenomenon ?? row.evidence_kind, 'Evidencia institucional'), summary: `Evidencia ${stableText(row.evidence_kind, 'sin tipo')} · confianza ${decimal(row.trust_score)}`, identity: stableText(row.id, 'evidence'), createdAt: formatTimestamp(row.observed_at) };
    }) : []),
    ...(Array.isArray(predictionRows) ? predictionRows.map((row) => ({ kind: 'prediction' as const, title: stableText(row.fenotipo_estimado ?? row.hypothesis_id, 'Predicción institucional'), summary: `Probabilidad ${decimal(row.probabilidad_estimativa)} · ${stableText(row.hypothesis_id, 'sin hipótesis')}`, identity: stableText(row.id, 'prediction'), createdAt: formatTimestamp(row.created_at) })) : []),
    ...(Array.isArray(memoryRows) ? memoryRows.map((row) => ({ kind: 'memory' as const, title: stableText(row.input_summary ?? row.session_id, 'Memoria institucional'), summary: `Memoria persistida · ${stableText(row.session_id, 'sin sesión')}`, identity: stableText(row.id, 'memory'), createdAt: formatTimestamp(row.created_at) })) : []),
  ].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 10);

  return {
    metrics: {
      phiSfi: metrics?.phi ?? null, fS: metrics?.fs ?? null, regime: metrics?.regime ?? null, cField, psiMoph: null,
      status: institutionalPhi.status, warnings: institutionalPhi.warnings, graphNodeCount: graph.nodes.length, graphEdgeCount: graph.edges.length,
      evidenceCount: Array.isArray(evidenceRows) ? evidenceRows.length : 0, predictionCount: Array.isArray(predictionRows) ? predictionRows.length : 0, memoryCount: Array.isArray(memoryRows) ? memoryRows.length : 0,
    },
    friction,
    attractor,
    tomography,
    graph: { nodes: graph.nodes.map((node) => ({ id: node.id, label: node.label, ontologyType: node.ontologyType })), edges: graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, relation: edge.relation })) },
    entityContext: { entityId, entitySummary: entityContext.entitySummary, timeline: entityContext.timeline },
    ledger,
  };
}
