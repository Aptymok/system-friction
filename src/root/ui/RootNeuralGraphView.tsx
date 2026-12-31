'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { SfiRootWorkspace } from './SfiRootWorkspace';
import { RootCycleNotice } from './RootCycleNotice';
import type { RootCaseAttentionQueue } from '@/root/readRootLandingInstitutionalHealth';
import type { InstitutionalRunHealth } from '@/core/continuity/institutionalRunHealth';
import { RootCognitiveFieldPixi } from './RootCognitiveFieldPixi';
import { projectKnowledgeTimeContrast } from '@/core/graph/knowledgeTimeContrast';
import type { TopographyMode } from '@/core/graph/systemicTopography';
import './RootNeuralGraphView.css';
import './rootCycleNotice.css';

type GraphNode = {
  id: string;
  label: string;
  type: string;
  origin: string;
  provenance: string;
  lineage: string[];
  attributes: Record<string, unknown>;
  reality?: {
    stage: string; state: string; sourceVersion: string|null; captureTime: string|null; uncertainty: unknown|null;
    verificationState: string|null; authority: string|null; executionState: string|null;
    expectedReturn: unknown|null; observedReturn: unknown|null; applicableObligation: unknown|null;
    verificationCost: unknown|null; verificationBudget: unknown|null; nextBestObservation: string|null;
    privacyBoundary: unknown|null; trajectory: unknown|null;
  };
  realityPassport?: {
    contract: string;
    nodeId: string;
    stage: string;
    epistemicState: string;
    decision: 'CONTINUE'|'ABSTAIN'|'BLOCKED';
    reasons: string[];
    temporal: { sourceVersion:string|null; captureTime:string|null; nodeUpdatedAt:string|null };
    epistemic: { uncertainty:unknown|null };
    provenance: { declared:string; lineageCount:number; lineageRefs:string[]; supportingRelationCount:number; supportingRelationRefs:string[]; contradictionCount:number; contradictionRefs:string[];
      independence?:{state:'REPRESENTED'|'UNKNOWN';independentRootCount:number|null;rootRefs:string[];duplicateSupportCount:number|null;boundary:string};
      contentBinding?:{method:string|null;result:unknown|null;verificationPerturbation:unknown|null;boundary:string};
    };
    verification: { state:string; cost:unknown|null; budget:unknown|null; nextBestObservation:string|null; method?:string|null; verifier?:string|null; selectionReason?:string|null; costUnit?:string|null; budgetUnit?:string|null; expectedInformationGain?:unknown|null; falseAcceptBoundary?:unknown|null; falseRejectBoundary?:unknown|null; processImpact?:unknown|null; boundary?:string };
    authority: { state:string; executionState:string; authorityExpanded:boolean|null; mayMintReturn:boolean|null; mayPromoteCanon:boolean|null };
    persistence: { represented:boolean; refs:string[]; boundary:string };
    returnState: { expected:unknown|null; observed:unknown|null; status:'OBSERVED'|'PENDING'|'NOT_APPLICABLE'|'UNKNOWN' };
    constraints: { privacy:unknown|null; trajectory:unknown|null };
    boundary: string;
    methodBoundary: string;
  };
  methodSignal?: {
    relationCount: number;
    evidenceBoundRelationCount: number;
    relationTransition: boolean;
    weightChangeObserved: boolean;
    counterevidenceObserved: boolean;
    temporalStructureObserved: boolean;
    requiresTrajectory: boolean;
    requiresRivalHypothesis: boolean;
    expectationObserved: boolean;
    returnObserved: boolean;
    discriminatingObservationObserved: boolean;
    stoppingConditionObserved: boolean;
    contrastReady: boolean;
    contrastRecorded: boolean;
    learningCandidateObserved: boolean;
    learningPromoted: boolean;
    fieldReorganizationState: 'UNCHANGED' | 'CONTRAST_RECORDED' | 'LEARNING_QUARANTINED' | 'LEARNING_PROMOTED';
    observedWeightDelta: number | null;
    relationSupportRatio: number | null;
    provenanceCoverage: number | null;
    reorganizationMagnitude: number;
    projectionAuthority: 'NONE' | 'VISUAL_HEURISTIC_ONLY' | 'METHOD_LAB_REQUIRED';
  };
  methodResolution?: {
    input: {
      subject: string;
      temporalScope: string;
      evidenceModalities: string[];
      worldContextRequested?: boolean;
      requiresTrajectory?: boolean;
      requiresRivalHypothesis?: boolean;
      requiresInterventionTracking?: boolean;
    };
    resolution: {
      status: string;
      primary: { methodId: string } | null;
      confidence: number;
      requiresGovernanceReview: boolean;
    };
    subjectBasis: 'DECLARED' | 'PROPOSED' | 'UNKNOWN';
    subjectProposal: string | null;
    subjectProposalReasons: string[];
  };
  unknownResolutionPlan?: {
    status: 'NOT_REQUIRED' | 'ACTIVE' | 'CENSORED';
    target: 'SUBJECT_IDENTITY';
    temporalBasis: string[];
    knownWithoutIdentity: string[];
    missing: string[];
    discriminatingObservations: string[];
    sourceStrategy: string[];
    stoppingCondition: string;
    noCalendarTimeoutInvented: true;
  };
  fieldProtocolProposal?: {
    status: 'DECLARED' | 'PROPOSED' | 'ABSTAIN';
    protocolId: string | null;
    epistemicClass: 'DECLARED' | 'DERIVED';
    reasons: string[];
    assumptionsToCheck: string[];
  };
  scientificReading?: {
    contract: string;
    temporal: { coordinates: { basis: string; value: number|string; source: string }[]; availableResolutions: string[]; multipleClocks: boolean };
    relations: { edgeId:string; currentState:string|null; previousState:string|null; weightDelta:number|null; latency:number|null; uncertainty:number|null; onset:string|null; offset:string|null; recurrence:number|string|null; provenanceBound:boolean }[];
    emergence: { state:string; reason:string; observedAt:string|null; priorState:string|null };
    capacity: { interventionRef:string|null; perturbationMagnitude:number|null; response:string; recoveryTime:number|null; evidenceRefs:string[] } | null;
    distributedConfiguration: { state:string; memberNodeIds:string[]; relationIds:string[]; evidenceBoundRelationCount:number; reason:string };
    evidenceGeometry: { authority:string; meanObservedWeight:number|null; strongestRelationId:string|null; strongestWeight:number|null; rule:string };
    propertyDiscovery: { status:string; candidates:{property:string;sourceRef:string;value:string|number;epistemicClass:string}[]; boundary:string };
    attractor: { state:string; recurrenceObserved:boolean; recoveryObserved:boolean; stabilityEvidenceRefs:string[]; reason:string };
    methodCompetition: { state:string; candidates:{family:string;question:string;assumptionCheck:string;missing:string[];falsificationCondition:string}[]; nextObservation:string|null; boundary:string };
    nextAction: { decision:string; basis:string[]; candidateRefs:string[]; authorityRequired:boolean; reason:string };
    methodCandidates: { family:string; question:string; assumptions:string[]; failureModes:string[]; output:string; falsificationCondition:string; computationalCost:string }[];
    reversibility: { sourceObservationRefs:string[]; aggregationRefs:string[]; phenomenonRefs:string[]; reconstructable:boolean };
    boundaries:string[];
  };
  fieldHistory?: {
    epochCount: number;
    firstObservedAt: string | null;
    lastObservedAt: string | null;
    persistedHistory: boolean;
    recentEpochs: Array<{
      eventId: string;
      occurredAt: string;
      state: string | null;
      previousState: string | null;
      censoring: string;
      relationTransitions: Record<string, unknown>[];
    }>;
  } | null;
  learningState?: {
    candidateEventId: string;
    cycleId: string | null;
    classification: string | null;
    state: 'QUARANTINED' | 'ELIGIBLE_FOR_ROOT_PROMOTION' | 'PROMOTED' | 'REJECTED';
    assessmentClass: string | null;
    boundary: 'LEARNING_STATE_IS_GOVERNANCE_NOT_OBSERVATION';
  } | null;
  methodResult?: {
    methodId: string;
    methodVersion: string;
    runId: string;
    epistemicClass: 'SIMULATED' | 'DERIVED' | 'OBSERVED';
    resultHash: string;
    evidenceRefs: string[];
    expectedSignal: { description: string; measures: string[] };
    falsificationCondition: string;
    stoppingCondition: string;
    returnWindow: { opensAt: string; closesAt: string | null; required: boolean; basis?: 'CHRONOLOGY'|'PHENOMENON_CONDITION'; condition?: string | null };
    contrastStatus: 'PENDING_RETURN' | 'AVAILABLE' | 'NOT_APPLICABLE';
    nextState: 'WAIT_RETURN' | 'CONTRAST_AVAILABLE' | 'COMPLETE_WITHOUT_RETURN';
    canonicalMutation: false;
    boundary: 'METHOD_RESULT_IS_NOT_OBSERVATION_OR_CANON';
  } | null;
  fieldProjection?: {
    decision: 'ABSTAIN' | 'SIMULATED_PROJECTION';
    epistemicClass: 'SIMULATED';
    protocolId: string | null;
    assumptions: string[];
    limitations: string[];
    displacement: { x: number; y: number } | null;
    reason: string;
  };
};

type GraphEdge = {
  id: string;
  source: string;
  target: string;
  relation: string;
  weight: number;
  origin: string;
  provenance: string;
  lineage: string[];
  attributes: Record<string, unknown>;
  reality?: { material: boolean; provenance: string; relation: string; state: string };
};

type GraphPayload = {
  sourceState: 'observed' | 'degraded' | 'missing';
  degradedReason: string | null;
  readPlane: 'SUPABASE' | 'NEON' | 'PROJECTION' | 'UNAVAILABLE';
  primaryDiagnostic: string | null;
  loadedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  realityCoverage: { stage: string; observed: boolean }[];
  capacityEnvelope: { status:'OBSERVED_RANGE'|'INSUFFICIENT'; observationCount:number; minPerturbation:number|null; maxPerturbation:number|null; responses:Record<string,number>; evidenceRefs:string[]; boundary:string };
  admission: { contract: string; sourceNodes: number; sourceEdges: number; admittedNodes: number; admittedEdges: number; excludedNodes: number; excludedEdges: number; excludedNodeReasons: Record<string, number> };
};


type RootAgentRecord = {
  agentKey: string;
  name: string;
  layer: string;
  domain: string;
  capability: string;
  authority: string;
  humanApprovalRequired: boolean;
  operationalMode: boolean;
  missingCapability: boolean;
  runtimeObserved: boolean;
  runtimeStatus: string;
  runtimeLifecycleState: string;
  lastRunAt: string | null;
};

type RootAgentRegistrySummary = {
  canonicalCount: number;
  runtimeRecordCount: number;
  runtimeMatchedCount: number;
  lastRunObservedCount: number;
};

type ColorEncoding = 'EPISTEMIC' | 'CATEGORY' | 'DOMAIN' | 'AUTHORITY';

const COLOR_ENCODING_PALETTE = ['#4A7AAA','#C8A951','#B85050','#E8DDC3','#6F88A6','#9B7B54','#7E8D6B','#8B6E8E'] as const;
const CATEGORY_TONES: Record<string,string> = {
  'GOVERNANCE':'#C8A951',
  'CASES & PROJECTS':'#E8DDC3',
  'INSTITUTIONAL ATTRACTOR':'#D4AF37',
  'EXTERNAL REALITY':'#4A7AAA',
  'AUTHORITY BOUNDARY':'#B85050',
  'PROJECTIONS':'#6F88A6',
  'UNCLASSIFIED':'#7C7770',
};

const FIELD_CATEGORIES = [
  'GOVERNANCE',
  'CASES & PROJECTS',
  'INSTITUTIONAL ATTRACTOR',
  'EXTERNAL REALITY',
  'AUTHORITY BOUNDARY',
  'PROJECTIONS',
] as const;

// Presentation-only grouping of admitted types, not a new canonical node ontology.
// Do not classify a node from aesthetic position, graph degree or unsupported inference.
function fieldCategory(node: GraphNode): string {
  const kind=node.type.toLowerCase();
  if (/authoriz|permission|scope|boundary|restriction|gate|block/.test(kind)) return 'AUTHORITY BOUNDARY';
  if (/hypothes|projection|predict|scenario|simulat|forecast/.test(kind)) return 'PROJECTIONS';
  if (/attractor|objective|capability|convergence|regime/.test(kind)) return 'INSTITUTIONAL ATTRACTOR';
  if (/case|project|investigation|intervention/.test(kind)) return 'CASES & PROJECTS';
  if (/govern|policy|mandate|decision|approval/.test(kind)) return 'GOVERNANCE';
  if (/world|external|source|actor|organization|institution|phenomen|event/.test(kind)) return 'EXTERNAL REALITY';
  return 'UNCLASSIFIED';
}

function representedText(value: unknown, fallback='NOT REPRESENTED'): string {
  if(typeof value==='string') return value.trim() || fallback;
  if(typeof value==='number'||typeof value==='boolean') return String(value);
  return fallback;
}

function representedValue(value: unknown, fallback='NOT REPRESENTED'): string {
  const primitive=representedText(value,'');
  if(primitive) return primitive;
  if(value && typeof value==='object'){
    try{
      const serialized=JSON.stringify(value);
      return serialized && serialized!=='{}' ? serialized : fallback;
    }catch{return fallback;}
  }
  return fallback;
}

type Position = { x: number; y: number };

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function stablePaletteTone(value:string) {
  return COLOR_ENCODING_PALETTE[hash(value) % COLOR_ENCODING_PALETTE.length];
}

function authorityTone(value:string) {
  const state=value.toUpperCase();
  if (/DENY|BLOCK|RESTRICT|REJECT|REVOK|EXPIRED|MISSING/.test(state)) return '#B85050';
  if (/AUTHOR|ALLOW|ACTIVE|GRANTED|APPROVED|ROOT/.test(state)) return '#C8A951';
  if (/PENDING|REVIEW|REQUEST|PROPOSED/.test(state)) return '#E8DDC3';
  return '#7C7770';
}

function nodeTone(node: GraphNode) {
  const epistemic = String(node.reality?.state ?? node.attributes.epistemicClass ?? node.attributes.state ?? 'UNKNOWN').toUpperCase();
  const type = node.type.toLowerCase();
  if (/FAIL|BREACH|REJECT|CONTRADICT|DEGRADED|FALSIF/.test(epistemic)) return '#B85050';
  if (type.includes('return') || type.includes('outcome')) return '#D4AF37';
  if (type.includes('learning')) return '#E8DDC3';
  if (type.includes('hypothesis')) return '#4A7AAA';
  if (type.includes('evidence') || /OBSERVED/.test(epistemic)) return '#4A7AAA';
  if (type.includes('case')) return '#E8DDC3';
  if (type.includes('twin') || type.includes('method')) return '#E8DDC3';
  if (/DECLARED/.test(epistemic)) return '#C8A951';
  if (/HYPOTHESIZED|SIMULATED/.test(epistemic)) return '#4A7AAA';
  return '#E8DDC3';
}

function nodeColorKey(node:GraphNode, encoding:ColorEncoding) {
  if(encoding==='CATEGORY') return fieldCategory(node);
  if(encoding==='DOMAIN') return node.origin || 'UNKNOWN';
  if(encoding==='AUTHORITY') return String(node.realityPassport?.authority.state ?? node.reality?.authority ?? 'UNKNOWN').toUpperCase();
  const epistemic = String(node.reality?.state ?? node.attributes.epistemicClass ?? node.attributes.state ?? 'UNKNOWN').toUpperCase();
  const type = node.type.toLowerCase();
  if (/FAIL|BREACH|REJECT|CONTRADICT|DEGRADED|FALSIF/.test(epistemic)) return 'CONTRADICTION / FAILURE';
  if (type.includes('return') || type.includes('outcome') || /DECLARED/.test(epistemic)) return 'RETURN / DECLARED';
  if (type.includes('hypothesis') || type.includes('evidence') || /OBSERVED|HYPOTHESIZED|SIMULATED/.test(epistemic)) return 'EVIDENCE / MODEL STATE';
  return 'STRUCTURAL / CONTEXT';
}

function nodeColorTone(node:GraphNode, encoding:ColorEncoding) {
  if(encoding==='EPISTEMIC') return nodeTone(node);
  if(encoding==='CATEGORY') return CATEGORY_TONES[fieldCategory(node)] ?? '#7C7770';
  if(encoding==='DOMAIN') return stablePaletteTone(node.origin || 'UNKNOWN');
  return authorityTone(String(node.realityPassport?.authority.state ?? node.reality?.authority ?? 'UNKNOWN'));
}

function nodeColorMeaning(node:GraphNode, encoding:ColorEncoding) {
  if(encoding==='EPISTEMIC') return nodeToneMeaning(node);
  if(encoding==='CATEGORY') return `${fieldCategory(node)} · presentation grouping derived from admitted node type; not an epistemic state.`;
  if(encoding==='DOMAIN') return `${node.origin || 'UNKNOWN'} · deterministic origin/domain grouping; color has no confidence or authority meaning.`;
  const state=String(node.realityPassport?.authority.state ?? node.reality?.authority ?? 'UNKNOWN').toUpperCase();
  return `${state} · represented authority state only; color does not grant authority.`;
}

function colorLegendEntries(encoding:ColorEncoding, nodes:GraphNode[]) {
  if(encoding==='EPISTEMIC') return [
    {key:'EVIDENCE / MODEL STATE',tone:'#4A7AAA',meaning:'evidence / observed or model-state emphasis'},
    {key:'RETURN / DECLARED',tone:'#D4AF37',meaning:'RETURN / outcome / declared emphasis'},
    {key:'CONTRADICTION / FAILURE',tone:'#B85050',meaning:'contradiction / degraded / failed / falsified'},
    {key:'STRUCTURAL / CONTEXT',tone:'#E8DDC3',meaning:'structural / context / other admitted object'},
  ];
  const keys=[...new Set(nodes.map(node=>nodeColorKey(node,encoding)))].sort();
  return keys.map(key=>({
    key,
    tone: encoding==='CATEGORY' ? (CATEGORY_TONES[key] ?? '#7C7770') : encoding==='DOMAIN' ? stablePaletteTone(key) : authorityTone(key),
    meaning: encoding==='CATEGORY'
      ? 'presentation grouping derived from admitted node type'
      : encoding==='DOMAIN'
        ? 'represented origin/domain; palette is deterministic and non-epistemic'
        : 'represented authority state; color does not confer authority',
  }));
}

function nodeShape(node: GraphNode): 'circle'|'rounded'|'diamond'|'hex'|'triangle'|'ring'|'pill' {
  const type=node.type.toLowerCase();
  if(type.includes('hypothesis')) return 'diamond';
  if(type.includes('evidence')) return 'circle';
  if(type.includes('return')||type.includes('outcome')) return 'ring';
  if(type.includes('learning')) return 'hex';
  if(type.includes('case_object')||type.includes('case-object')) return 'rounded';
  if(type==='case'||type.includes('case')) return 'pill';
  if(type.includes('twin')||type.includes('method')) return 'triangle';
  return 'rounded';
}

function nodeToneMeaning(node: GraphNode) {
  const epistemic = String(node.reality?.state ?? node.attributes.epistemicClass ?? node.attributes.state ?? 'UNKNOWN').toUpperCase();
  const type = node.type.toLowerCase();
  if (/FAIL|BREACH|REJECT|CONTRADICT|DEGRADED|FALSIF/.test(epistemic)) return 'RED · contradiction, failure, degradation or falsification emphasis';
  if (type.includes('return') || type.includes('outcome') || /DECLARED/.test(epistemic)) return 'GOLD · RETURN, outcome or declared-state emphasis';
  if (type.includes('hypothesis') || type.includes('evidence') || /OBSERVED|HYPOTHESIZED|SIMULATED/.test(epistemic)) return 'BLUE · evidence/observed or model-state emphasis; shape and passport disambiguate';
  return 'IVORY · structural/context object without a stronger epistemic emphasis';
}

function nodeShapeMeaning(node: GraphNode) {
  const shape=nodeShape(node);
  if(shape==='circle') return 'EVIDENCE';
  if(shape==='diamond') return 'HYPOTHESIS';
  if(shape==='ring') return 'RETURN / OUTCOME';
  if(shape==='hex') return 'LEARNING';
  if(shape==='pill') return 'CASE';
  if(shape==='triangle') return 'TWIN / METHOD';
  if(shape==='rounded') return node.type.toLowerCase().includes('case_object') ? 'CASE OBJECT' : 'OTHER ADMITTED OBJECT';
  return 'OTHER ADMITTED OBJECT';
}

function readingMeaning(reading: string) {
  if(reading==='TRAJECTORY') return 'Temporal ordering from represented sequence/cycle/recurrence/phase/chronology. Unknown time remains visually neutral.';
  if(reading==='HIERARCHY') return 'Type-layer grouping only. This is not an authority hierarchy unless authority is explicitly represented in the object.';
  if(reading==='RETURN_CONTRAST') return 'Objects are anchored around RETURN → contrast → learning → memory → canon signals when represented.';
  if(reading==='REALITY_CHAIN') return 'Objects are positioned by Reality Passport stage from world/capture through RETURN, contrast and learning.';
  if(reading==='RETROLONGITUDINAL') return 'Temporal reading reversed for reconstruction; it does not rewrite what was known at the earlier cut-off.';
  if(reading==='PROJECTION') return 'Temporal field with modeled/expected states visually displaced; projection remains non-observational.';
  if(reading==='FRICTION_REGIME') return 'Visual separation by represented missing/failure/contradiction/degradation signals.';
  return 'Relational field grouped by admitted object type. Observed relation weight may tighten local geometry; deterministic spread has no epistemic meaning.';
}

function relationHasRepresentedSupport(edge: GraphEdge) {
  const provenance=String(edge.provenance||'').trim();
  const epistemic=String(edge.attributes?.epistemicClass??'').toUpperCase();
  const evidenceRefs=edge.attributes?.evidenceRefs;
  return Boolean(provenance) && (
    epistemic==='OBSERVED' ||
    epistemic==='DERIVED' ||
    (Array.isArray(evidenceRefs)&&evidenceRefs.length>0) ||
    edge.reality?.material===true
  );
}
function qualifiedRelationCount(node: GraphNode, edges: GraphEdge[]) {
  return edges.filter(edge=>(edge.source===node.id||edge.target===node.id)&&relationHasRepresentedSupport(edge)).length;
}

type TemporalReading = {
  coordinate: number | null;
  basis: 'SEQUENCE' | 'CYCLE' | 'RECURRENCE' | 'PHASE' | 'STATE_OCCUPANCY' | 'CHRONOLOGY' | 'UNKNOWN';
  label: string;
};

function numericAttribute(node: GraphNode, keys: readonly string[]) {
  for (const key of keys) {
    const value = node.attributes[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

function stringAttribute(node: GraphNode, keys: readonly string[]) {
  for (const key of keys) {
    const value = node.attributes[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function temporalReading(node: GraphNode): TemporalReading {
  const sequence = numericAttribute(node, ['sequence','sequenceIndex','transitionIndex','eventIndex','order']);
  if (sequence !== null) return { coordinate: sequence, basis: 'SEQUENCE', label: `SEQUENCE · ${sequence}` };

  const cycle = numericAttribute(node, ['cycle','cycleIndex','cycleNumber']);
  if (cycle !== null) return { coordinate: cycle, basis: 'CYCLE', label: `CYCLE · ${cycle}` };

  const recurrence = numericAttribute(node, ['recurrence','recurrenceIndex','recurrenceCount']);
  if (recurrence !== null) return { coordinate: recurrence, basis: 'RECURRENCE', label: `RECURRENCE · ${recurrence}` };

  const occupancy = numericAttribute(node, ['timeInState','sojourn','sojournDuration','stateDuration']);
  if (occupancy !== null) return { coordinate: occupancy, basis: 'STATE_OCCUPANCY', label: `STATE OCCUPANCY · ${occupancy}` };

  const phase = stringAttribute(node, ['phase','temporalPhase','cyclePhase','statePhase']);
  if (phase) return { coordinate: null, basis: 'PHASE', label: `PHASE · ${phase}` };

  const candidates = [node.reality?.captureTime, node.attributes.observedAt, node.attributes.observed_at, node.attributes.occurredAt, node.attributes.occurred_at, node.attributes.effectiveAt, node.attributes.effective_at, node.attributes.releasedAt, node.attributes.released_at, node.attributes.validFrom, node.attributes.valid_from, node.fieldHistory?.lastObservedAt];
  for (const value of candidates) {
    if (typeof value === 'string') {
      const ms = Date.parse(value);
      if (!Number.isNaN(ms)) return { coordinate: ms, basis: 'CHRONOLOGY', label: date(value) };
    }
  }
  return { coordinate: null, basis: 'UNKNOWN', label: 'UNKNOWN' };
}

function temporalValue(node: GraphNode) {
  return temporalReading(node).coordinate;
}

function regimeSignal(node: GraphNode) {
  const text = semanticText(node);
  if (/bifurcat|threshold|regime change|attractor|ejector/.test(text)) return 'REGIME CANDIDATE';
  if (/contradict|counterevidence|breach|degraded|fail/.test(text)) return 'FRICTION / DIVERGENCE';
  return 'PERSISTING / UNCLASSIFIED';
}

function short(value: string, max = 34) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

const READING_LABELS = {
  CURRENT_STATE:'Current connections', HIERARCHY:'By record type', TRAJECTORY:'Change over time',
  RETROLONGITUDINAL:'Reconstruct the past', PROJECTION:'Explore modeled futures',
  FRICTION_REGIME:'Tensions and missing evidence', REALITY_CHAIN:'Follow the Reality Chain',
  RETURN_CONTRAST:'Compare outcomes and learning',
} as const;

// Translate interface codes, never the stored source record itself.
function displayLabel(value:string){
  const key=value.trim().toUpperCase().replaceAll(' ','_');
  const labels:Record<string,string>={
    OBSERVED:'Observed', DECLARED:'Declared', DERIVED:'Derived', INFERRED:'Inferred',
    HYPOTHESIZED:'Hypothesis', SIMULATED:'Simulated', UNKNOWN:'Unknown',
    NOT_OBSERVED:'Not observed', NOT_REPRESENTED:'Not recorded', BLOCKED:'Blocked',
    NOT_APPLICABLE:'Not applicable', PENDING:'Pending',
    AUTHORITY_BOUNDARY:'Limits of authority', PROJECTIONS:'Projections',
    INSTITUTIONAL_ATTRACTOR:'Institutional goals and patterns', 'CASES_&_PROJECTS':'Cases and projects',
    GOVERNANCE:'Governance', EXTERNAL_REALITY:'External events and sources', UNCLASSIFIED:'Not classified',
  };
  return labels[key] ?? (/^[A-Z0-9_ /&-]+$/.test(value) ? value.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()) : value);
}

function humanize(value:string){
  return value
    .replaceAll('_',' ')
    .replace(/\b\w/g,(char)=>char.toUpperCase());
}

function knowledgeDate(value: string | null) {
  if (!value) return 'NOT RECORDED';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return 'INVALID DATE';
  return parsed.toLocaleString('en-GB',{
    day:'2-digit',month:'short',year:'numeric',
    hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'UTC',
  }) + ' UTC';
}

function date(value: string | null) {
  if (!value) return 'MISSING';
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf())
    ? value
    : parsed.toLocaleString('en-US', { timeZone: 'America/Mexico_City', hour12: false });
}

function semanticText(node: GraphNode) {
  return [node.type, node.label, node.origin, node.provenance, ...node.lineage, ...Object.entries(node.attributes).flatMap(([key, value]) => [key, typeof value === 'string' ? value : ''])]
    .join(' ')
    .toLowerCase();
}

const REALITY_PASSPORT_STAGES = ['world','capture','evidence','friction','transformation','hypothesis','inference','claim','verification','authority','action','return','contrast','learning','unclassified'] as const;
type RealityPassportStage = (typeof REALITY_PASSPORT_STAGES)[number];

function realityPassportStage(node: GraphNode): RealityPassportStage {
  const explicit = node.reality?.stage?.toLowerCase();
  if (explicit && REALITY_PASSPORT_STAGES.includes(explicit as RealityPassportStage)) return explicit as RealityPassportStage;
  const text = semanticText(node);
  return REALITY_PASSPORT_STAGES.slice(0, -1).find((stage) => text.includes(stage)) ?? 'unclassified';
}

function reorganizationOffset(node: GraphNode, reading: string): Position {
  if (reading !== 'CURRENT_STATE' && reading !== 'RETURN_CONTRAST') return { x: 0, y: 0 };
  const state = node.methodSignal?.fieldReorganizationState ?? 'UNCHANGED';
  if (state === 'UNCHANGED') return { x: 0, y: 0 };

  // This is a reversible reading transform only. Canonical node coordinates/history
  // are not persisted or overwritten by learning projection.
  const supportRatio = node.methodSignal?.relationSupportRatio;
  const direction = supportRatio === null || supportRatio === undefined || supportRatio === 0.5
    ? (hash(`reorganization:${node.id}:${state}`) % 2 === 0 ? 1 : -1)
    : supportRatio > 0.5 ? 1 : -1;
  const magnitude = node.methodSignal?.reorganizationMagnitude ?? 0;
  const projectionAuthority = node.methodSignal?.projectionAuthority ?? 'NONE';
  const labProjection = node.fieldProjection;
  if (projectionAuthority === 'METHOD_LAB_REQUIRED') {
    if (labProjection?.decision !== 'SIMULATED_PROJECTION' || !labProjection.displacement) return { x: 0, y: 0 };
    const stateScale = state === 'LEARNING_PROMOTED' ? 54 : state === 'LEARNING_QUARANTINED' ? 30 : 18;
    return { x: labProjection.displacement.x * stateScale, y: labProjection.displacement.y * stateScale * 0.45 };
  }
  if (magnitude <= 0) return { x: 0, y: 0 };
  const stateScale = state === 'LEARNING_PROMOTED' ? 54 : state === 'LEARNING_QUARANTINED' ? 30 : 18;
  const displacement = stateScale * magnitude;
  return { x: displacement * direction, y: state === 'LEARNING_PROMOTED' ? -24 * magnitude : 14 * magnitude };
}

function applyReorganizationReading(node: GraphNode, position: Position, reading: string, width: number, height: number): Position {
  const offset = reorganizationOffset(node, reading);
  return {
    x: Math.max(38, Math.min(width - 38, position.x + offset.x)),
    y: Math.max(38, Math.min(height - 38, position.y + offset.y)),
  };
}

function buildPositions(nodes: GraphNode[], reading: 'CURRENT_STATE'|'HIERARCHY'|'TRAJECTORY'|'RETROLONGITUDINAL'|'PROJECTION'|'FRICTION_REGIME'|'REALITY_CHAIN'|'RETURN_CONTRAST') {
  const width = 1180;
  const height = 700;
  const positions = new Map<string, Position>();
  const types = [...new Set(nodes.map((node) => node.type))].sort();

  if (reading === 'REALITY_CHAIN') {
    const stages = REALITY_PASSPORT_STAGES;
    const buckets = new Map(stages.map((stage) => [stage, [] as GraphNode[]]));
    for (const node of nodes) buckets.get(realityPassportStage(node))?.push(node);
    stages.forEach((stage, stageIndex) => {
      const bucket = buckets.get(stage) ?? [];
      const x = 70 + (stageIndex * (width - 140)) / Math.max(1, stages.length - 1);
      bucket.forEach((node, index) => {
        const spread = Math.max(1, bucket.length - 1);
        const y = bucket.length === 1 ? height / 2 : 90 + (index * (height - 180)) / spread;
        positions.set(node.id, { x, y });
      });
    });
    return { positions, types, width, height };
  }

  if (reading === 'RETURN_CONTRAST') {
    const anchors: Record<string, number> = { return: 180, contrast: 360, learning: 560, memory: 790, canon: 980 };
    nodes.forEach((node, index) => {
      const text = semanticText(node);
      const reorganization = node.methodSignal?.fieldReorganizationState ?? 'UNCHANGED';
      const governedAnchor = reorganization === 'LEARNING_PROMOTED'
        ? 'memory'
        : reorganization === 'LEARNING_QUARANTINED'
          ? 'learning'
          : reorganization === 'CONTRAST_RECORDED'
            ? 'contrast'
            : null;
      const key = governedAnchor ?? Object.keys(anchors).find((candidate) => text.includes(candidate));
      const x = key ? anchors[key] : 540;
      const seed = hash(node.id);
      const base = { x, y: 70 + ((seed + index * 31) % 560) };
      positions.set(node.id, applyReorganizationReading(node, base, reading, width, height));
    });
    return { positions, types, width, height };
  }

  if (reading === 'FRICTION_REGIME') {
    nodes.forEach((node, index) => {
      const text = semanticText(node);
      const friction = ['unknown','missing','fail','breach','contradict','counterevidence','degraded','blocked'].filter((term) => text.includes(term)).length;
      const seed = hash(node.id);
      positions.set(node.id, {
        x: 100 + Math.min(4, friction) * 240,
        y: 70 + ((seed + index * 17) % 560),
      });
    });
    return { positions, types, width, height };
  }

  if (reading === 'TRAJECTORY' || reading === 'RETROLONGITUDINAL' || reading === 'PROJECTION') {
    const timed = nodes.map((node) => ({ node, time: temporalValue(node) })).sort((a,b) => (a.time ?? 0) - (b.time ?? 0));
    const known = timed.filter((item) => item.time !== null);
    const min = known[0]?.time ?? 0;
    const max = known[known.length - 1]?.time ?? min + 1;
    timed.forEach(({node,time}, index) => {
      const ratio = time === null ? .5 : (time-min)/Math.max(1,max-min);
      const forward = reading === 'RETROLONGITUDINAL' ? 1-ratio : ratio;
      const projected = reading === 'PROJECTION' && /HYPOTHESIZED|SIMULATED|EXPECTED/.test(String(node.reality?.state ?? node.attributes.epistemicClass ?? '').toUpperCase());
      positions.set(node.id, { x: 90 + forward*(width-180), y: 90 + ((hash(node.id)+index*29)%500) + (projected ? 40 : 0) });
    });
    return { positions, types, width, height };
  }

  if (reading === 'HIERARCHY') {
    const typeIndex = new Map(types.map((type,index)=>[type,index]));
    nodes.forEach((node,index)=>{
      const level=typeIndex.get(node.type) ?? 0;
      positions.set(node.id,{x:100+(level%5)*245,y:80+(Math.floor(level/5)*170)+((hash(node.id)+index*19)%120)});
    });
    return { positions, types, width, height };
  }

  const typeIndex = new Map(types.map((type, index) => [type, index]));
  for (const node of nodes) {
    const group = typeIndex.get(node.type) ?? 0;
    const groupAngle = (Math.PI * 2 * group) / Math.max(1, types.length) - Math.PI / 2;
    const centerX = width / 2 + Math.cos(groupAngle) * 330;
    const centerY = height / 2 + Math.sin(groupAngle) * 210;
    const seed = hash(node.id);
    const localAngle = ((seed % 360) / 180) * Math.PI;
    const observedMeanWeight = node.scientificReading?.evidenceGeometry.authority === 'OBSERVED_RELATION_MEASURE'
      ? node.scientificReading.evidenceGeometry.meanObservedWeight
      : null;
    // Evidence-bound geometry: when canonical relation weights exist, stronger observed
    // coupling reduces local radius. Hash remains only a collision-spreading fallback
    // when no admissible relational measure exists; it carries no epistemic meaning.
    const localRadius = observedMeanWeight === null || observedMeanWeight === undefined
      ? 24 + ((seed >>> 8) % 112)
      : 24 + (1 - Math.max(0, Math.min(1, observedMeanWeight))) * 112;
    const base = {
      x: Math.max(38, Math.min(width - 38, centerX + Math.cos(localAngle) * localRadius)),
      y: Math.max(38, Math.min(height - 38, centerY + Math.sin(localAngle) * localRadius * 0.72)),
    };
    positions.set(node.id, applyReorganizationReading(node, base, reading, width, height));
  }
  return { positions, types, width, height };
}

type NarrativePart = {heading:string;text:string;refs:string[]};
type PassportReading = {
  eventId:string;recordedAt:string;analyzedAt:string;subject:string;
  narrative:{sections:NarrativePart[];nextObservation:NarrativePart};
  sources:{ref:string;label:string;record?:unknown}[];totalLinked:number;
};
function PassportNarrativeReader({kind,reference,active=true,onObserve}:{kind:'node'|'event';reference:string;active?:boolean;onObserve?:(part:NarrativePart,reading:PassportReading)=>void}){
  const [reading,setReading]=useState<PassportReading|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(true);
  const [openedSource,setOpenedSource]=useState<string|null>(null);
  useEffect(()=>{
    if(!active)return;
    let cancelled=false;
    setLoading(true);
    fetch('/api/root/agentic/neural-graph',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'passport_read',kind,ref:reference}),cache:'no-store'})
      .then(async response=>{const data=await response.json();if(cancelled)return;if(!response.ok||!data.ok)throw Error('read');setReading(data.reading??null);})
      .catch(()=>{if(!cancelled)setNotice('The saved analysis could not be retrieved. You can try again.');})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[active,kind,reference]);
  const analyze=async()=>{
    if(busy)return;
    setBusy(true);setNotice('');
    try{
      const response=await fetch('/api/root/agentic/neural-graph',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'passport_analyze',kind,ref:reference}),cache:'no-store'});
      const data=await response.json();
      if(!response.ok||!data.ok||!data.reading)throw Error(data.error??'unavailable');
      setReading(data.reading);
    }catch(error){
      const reason=error instanceof Error?error.message:'';
      setNotice(reason==='passport_model_unavailable'?'The analysis service did not respond. The original record remains available.':reason==='passport_analysis_unbound'||reason==='passport_analysis_invalid'?'The proposed analysis could not be tied to its source records. Nothing was saved. Try again.':'The new analysis could not be confirmed. The original records have not been changed.');
    }finally{setBusy(false);}
  };
  const parts=reading?.narrative?.sections??[];
  const sourceLabels=new Map((reading?.sources??[]).map(source=>[source.ref,source.label]));
  const sourceRecord=reading?.sources?.find(source=>source.ref===openedSource);
  const renderPart=(part:NarrativePart,index:number)=><article key={index} className="rootPassportNarrativePart">
    <h3>{part.heading}</h3><p>{part.text}</p>
    <div className="rootPassportNarrativeSources">{part.refs.map(ref=><button type="button" key={ref} onClick={()=>setOpenedSource(openedSource===ref?null:ref)} aria-expanded={openedSource===ref}>{sourceLabels.get(ref)??'Source record'}</button>)}</div>
    {part.refs.includes(openedSource??'')&&<details open className="rootTechnicalDisclosure"><summary>{sourceRecord?.label??'Source record'}</summary><p><small>{openedSource}</small></p>{sourceRecord?.record!=null&&<pre className="rootPassportSourceExcerpt">{JSON.stringify(sourceRecord.record,null,2)}</pre>}</details>}
  </article>;
  return <section className="rootPassportQuestion rootPassportNarrative" aria-label="Individual record analysis">
    <h3>Understand this record</h3>
    {loading&&<p role="status">Looking for the saved analysis…</p>}
    {!loading&&!reading&&!notice&&<p>Read the source material below, or investigate this specific record to understand what happened, why it matters and what could verify the explanation.</p>}
    {reading&&<>
      <p className="rootPassportNarrativeDate">Analysis recorded {date(reading.recordedAt)}. Based on {reading.sources?.length??0} source records in a bounded reading.</p>
      {parts.map(renderPart)}
      {reading.narrative?.nextObservation&&<div className="rootPassportNextObservation"><h4>What to observe next</h4>{renderPart(reading.narrative.nextObservation,parts.length)}{onObserve&&<button type="button" className="rootPassportAnalyzeButton" onClick={()=>onObserve(reading.narrative.nextObservation,reading)}>Prepare observation mission</button>}</div>}
      <details className="rootTechnicalDisclosure"><summary>Analysis provenance</summary><p>Saved analysis: {reading.eventId}</p><p>This is a retrospective interpretation of the cited material, not a newly measured result.</p></details>
    </>}
    <button className="rootPassportAnalyzeButton" type="button" disabled={busy||loading} onClick={()=>void analyze()}>{busy?'Investigating this record…':reading?'Review current source records':'Investigate this record'}</button>
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
function recordedMaterial(node:GraphNode){
  const keys=['statement','observedOutcome','observedReturn','objective','subject','summary','description','scope','question','purpose','hypothesis','inference','interpretation','result','outcome','measurement','measurements','value','unit','sourceName','sourceUrl','observedAt','temporalWindow','validationStartsAt','validationEndsAt','retainedAssumptions','rejectedAssumptions','missingVariables','limitations'];
  const entries=keys.flatMap(key=>{
    const raw=node.attributes[key];
    if(raw===undefined||raw===null||raw==='')return [];
    const value=typeof raw==='string'?raw:JSON.stringify(raw);
    if(!value||value==='[]'||value==='{}')return [];
    return [{key,value:value.slice(0,2400)}];
  });
  return entries;
}
type ReconstructionField = {value:unknown;classification:string;sourceRefs:string[];rationale:string};
type ReconstructionItem = {originalEventId:string;reconstructionEventId:string;status:string;narrative?:PassportReading;assessment?:{fields:Record<string,ReconstructionField>}};
function HistoricalReconstructionControl({onObserve}:{onObserve?:(part:NarrativePart,reading:PassportReading)=>void}){
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [items,setItems]=useState<ReconstructionItem[]>([]);
  const [cursor,setCursor]=useState(0);
  const [cutoff,setCutoff]=useState<number|undefined>(undefined);
  const [recorded,setRecorded]=useState(0);
  const [readEvent,setReadEvent]=useState<string|null>(null);
  const [complete,setComplete]=useState(false);
  const run=async(persist:boolean)=>{
    if(busy)return;
    setBusy(true);setNotice('');
    try{
      let next=persist?cursor:0;
      let through=persist?cutoff:undefined;
      // Explicit bounded run, not a recurring scheduler; preview performs no writes.
      for(let batch=0;batch<(persist?5:1);batch++){
        const response=await fetch('/api/sfi/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'reconstruct_history',afterSequence:next,throughSequence:through,limit:5,persist,investigate:persist}),cache:'no-store'});
        const data=await response.json();
        if(Array.isArray(data.results)){
          if(persist){
            setItems(prior=>[...new Map([...prior,...data.results].map((item:ReconstructionItem)=>[item.originalEventId,item])).values()].slice(-50));
            const confirmed=data.results.filter((item:ReconstructionItem)=>!!item.narrative).length;setRecorded(value=>value+confirmed);
          }else setItems(data.results);
        }
        if(persist&&typeof data.nextAfterSequence==='number'){next=data.nextAfterSequence;setCursor(next);}
        if(persist&&typeof data.throughSequence==='number'){through=data.throughSequence;setCutoff(through);}
        if(!response.ok||data.ok!==true)throw new Error('The individual analysis could not be confirmed. The reconstructed record is retained; continue to retry that event.');
        if(!persist)break;
        if(data.complete===true){setComplete(true);break;}
      }
      setNotice(persist?'Reconstruction and individual narrative were saved and checked. Open each event to read what SFI recovered.':'Preview only. No records were written.');
    }catch(error){setNotice(error instanceof Error?error.message:'Reconstruction unavailable');}
    finally{setBusy(false);}
  };
  return <details className="rootPassportMissions">
    <summary>Historical reconstruction</summary>
    <section className="rootPassportQuestion">
      <p>Recover the history of each event from its original record and related material. Investigate each event independently to understand its significance and what to verify next.</p>
      <button type="button" disabled={busy} onClick={()=>void run(false)}>Preview first five events</button>
      <button type="button" disabled={busy||complete} onClick={()=>void run(true)}>{busy?'Working…':cursor>0?'Continue with next five events':'Reconstruct and investigate next five'}</button>
      <p role="status">{recorded} events individually reconstructed and analyzed in this session.{complete?' Historical cutoff reached.':' Each run investigates up to five events.'} {notice}</p>
      {items.map(item=><article key={item.reconstructionEventId} className="rootPassportHistoricalItem">
        <button type="button" onClick={()=>setReadEvent(readEvent===item.originalEventId?null:item.originalEventId)} aria-expanded={readEvent===item.originalEventId}>{representedText(item.assessment?.fields.eventName?.value,'Historical event')}</button>
        {readEvent===item.originalEventId&&<PassportNarrativeReader key={item.originalEventId} kind="event" reference={item.originalEventId} onObserve={onObserve}/>}
        <details className="rootTechnicalDisclosure"><summary>Original and reconstructed fields</summary>
        <dl>{Object.entries(item.assessment?.fields??{}).map(([name,field])=><div key={name}><dt>{displayLabel(name)} · {displayLabel(field.classification)}</dt><dd>{representedText(field.value,'Unknown')} — {field.rationale}</dd></div>)}</dl>
        <p>Original event: {item.originalEventId}</p>
      </details></article>)}
    </section>
  </details>;
}

export function RootNeuralGraphView({
  graph,
  institutionalHealth,
  caseAttention,
  agents=[],
  agentRegistryState='UNAVAILABLE',
  agentRegistrySummary={canonicalCount:agents.length,runtimeRecordCount:0,runtimeMatchedCount:0,lastRunObservedCount:0},
}: {
  graph: GraphPayload;
  institutionalHealth?: InstitutionalRunHealth;
  caseAttention?: RootCaseAttentionQueue;
  agents?: RootAgentRecord[];
  agentRegistryState?: string;
  agentRegistrySummary?: RootAgentRegistrySummary;
}) {
  const searchParams=useSearchParams();
  const shellRef=useRef<HTMLElement>(null);
  const missionsRef=useRef<HTMLDetailsElement>(null);
  const [missionsOpen,setMissionsOpen]=useState(false);
  const [observationDraft,setObservationDraft]=useState<{target:string;purpose:string;missionId?:string}|null>(null);
  const passportRef=useRef<HTMLElement>(null);
  const graphRef=useRef<HTMLElement>(null);
  // ROOT is a fixed viewport with independent readers; no horizontal navigation.
  const [passportOpen,setPassportOpen]=useState(false);
  const openPassport=()=>setPassportOpen(true);
  const closePassport=()=>{
    setPassportOpen(false);
    graphRef.current?.focus();
  };
  const openMissions=()=>{
    if(missionsRef.current)missionsRef.current.open=true;
    setMissionsOpen(true);
    setPassportOpen(true);
  };
  const requestedMission=searchParams.get('mission');
  useEffect(()=>{
    if(!requestedMission||! /^(PROJECT|CASE):[0-9a-f-]{36}$/i.test(requestedMission))return;
    setObservationDraft({target:requestedMission,purpose:'',missionId:'SFI-C06:meta_orchestrator'});
    setPassportOpen(true);setMissionsOpen(true);
    if(missionsRef.current)missionsRef.current.open=true;
  },[requestedMission]);
  useEffect(()=>{
    if(passportOpen){
      passportRef.current?.scrollTo({top:0,behavior:'auto'});
      passportRef.current?.focus();
    }
  },[passportOpen]);
  const requestedReading=searchParams.get('reading');
  const allowedReadings=['CURRENT_STATE','HIERARCHY','TRAJECTORY','RETROLONGITUDINAL','PROJECTION','FRICTION_REGIME','REALITY_CHAIN','RETURN_CONTRAST'] as const;
  const initialReading=(allowedReadings as readonly string[]).includes(requestedReading||'') ? requestedReading as typeof allowedReadings[number] : 'CURRENT_STATE';
  const [query, setQuery] = useState('');
  const [atlasPage, setAtlasPage] = useState(0);
  const [activeType, setActiveType] = useState('ALL');
  const [activeStage, setActiveStage] = useState<'ALL'|RealityPassportStage>('ALL');
  const [colorEncoding,setColorEncoding]=useState<ColorEncoding>('EPISTEMIC');
  const [topographyMode,setTopographyMode]=useState<TopographyMode>('OBJECT_DENSITY');
  const [knowledgeCutoffSelection,setKnowledgeCutoffSelection]=useState<{nodeId:string;cutoff:string}|null>(null);
  const [activeCategory,setActiveCategory]=useState('ALL');
  const [authorityFilter,setAuthorityFilter]=useState('ALL');
  const [evidenceFilter,setEvidenceFilter]=useState('ALL');
  const [relationFilter,setRelationFilter]=useState('ALL');
  const [returnFilter,setReturnFilter]=useState('ALL');
  const [domainFilter,setDomainFilter]=useState('ALL');
  // A case deep link may select only a genuinely admitted canonical graph node.
  // Do not synthesize a graph object for an otherwise valid Case Platform record.
  const requestedNode=searchParams.get('node');
  const [selectedId, setSelectedId] = useState<string | null>(()=>{
    return requestedNode&&graph.nodes.some(node=>node.id===requestedNode)?requestedNode:null;
  });
  const [reading, setReading] = useState<'CURRENT_STATE'|'HIERARCHY'|'TRAJECTORY'|'RETROLONGITUDINAL'|'PROJECTION'|'FRICTION_REGIME'|'REALITY_CHAIN'|'RETURN_CONTRAST'>(initialReading);
  useEffect(()=>{setReading(initialReading);},[initialReading]);
  useEffect(()=>{
    if(requestedNode){setSelectedId(graph.nodes.some(node=>node.id===requestedNode)?requestedNode:null);setPassportOpen(true);}
    if(searchParams.get('decision'))setPassportOpen(true);
  },[requestedNode,graph.nodes,searchParams]);
  const [temporalResolution, setTemporalResolution] = useState('ALL');
  const [focusId,setFocusId]=useState<string|null>(null);

  const degree = useMemo(() => {
    const values = new Map<string, number>();
    for (const edge of graph.edges) {
      values.set(edge.source, (values.get(edge.source) ?? 0) + 1);
      values.set(edge.target, (values.get(edge.target) ?? 0) + 1);
    }
    return values;
  }, [graph.edges]);

  const allTypes = useMemo(
    () => [...new Set(graph.nodes.map((node) => node.type))].sort(),
    [graph.nodes],
  );

  const stageCounts=useMemo(()=>{
    const counts=new Map<RealityPassportStage,number>();
    graph.nodes.forEach(node=>{
      const stage=realityPassportStage(node);
      counts.set(stage,(counts.get(stage)??0)+1);
    });
    return counts;
  },[graph.nodes]);

  const domains=useMemo(()=>[...new Set(graph.nodes.map(node=>node.origin).filter(Boolean))].sort(),[graph.nodes]);

  const focusIds=useMemo(()=>{
    if(!focusId) return null;
    const ids=new Set<string>([focusId]);
    let frontier=new Set<string>([focusId]);
    for(let depth=0;depth<2;depth+=1){
      const next=new Set<string>();
      for(const edge of graph.edges){
        if(frontier.has(edge.source)){ids.add(edge.target);next.add(edge.target);}
        if(frontier.has(edge.target)){ids.add(edge.source);next.add(edge.source);}
      }
      frontier=next;
    }
    return ids;
  },[focusId,graph.edges]);

  const visibleNodes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return graph.nodes.filter((node) => {
      if (focusIds && !focusIds.has(node.id)) return false;
      if (activeType !== 'ALL' && node.type !== activeType) return false;
      if (activeStage !== 'ALL' && realityPassportStage(node) !== activeStage) return false;
      if (activeCategory !== 'ALL' && fieldCategory(node) !== activeCategory) return false;
      if (domainFilter !== 'ALL' && node.origin !== domainFilter) return false;
      if (authorityFilter !== 'ALL' && (node.realityPassport?.authority.state ?? 'UNKNOWN') !== authorityFilter) return false;
      if (evidenceFilter === 'WITH_REFERENCES' && !node.lineage.length && !node.realityPassport?.provenance.supportingRelationCount) return false;
      if (evidenceFilter === 'WITHOUT_REFERENCES' && (node.lineage.length > 0 || (node.realityPassport?.provenance.supportingRelationCount ?? 0) > 0)) return false;
      const connected=(degree.get(node.id) ?? 0)>0;
      if (relationFilter==='CONNECTED' && !connected) return false;
      if (relationFilter==='ISOLATED' && connected) return false;
      if (returnFilter!=='ALL' && (node.realityPassport?.returnState.status ?? 'UNKNOWN')!==returnFilter) return false;
      if (temporalResolution !== 'ALL' && !node.scientificReading?.temporal.availableResolutions.includes(temporalResolution)) return false;
      if (!needle) return true;
      return [node.label, node.type, node.origin, node.provenance, ...node.lineage]
        .some((value) => value.toLowerCase().includes(needle));
    });
  }, [activeStage, activeType, activeCategory, authorityFilter, evidenceFilter, relationFilter, returnFilter, domainFilter, degree, graph.nodes, query, temporalResolution,focusIds]);

  const encodingLegend = useMemo(()=>colorLegendEntries(colorEncoding,visibleNodes),[colorEncoding,visibleNodes]);
  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((node) => node.id)), [visibleNodes]);
  const visibleEdges = useMemo(
    () => graph.edges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)),
    [graph.edges, visibleNodeIds],
  );

  // A finite window into matching records, not a claim of completeness.
  const atlasPageSize = 32;
  const atlasOrdered = useMemo(() => {
    const buckets = new Map<string, GraphNode[]>();
    for (const node of visibleNodes) {
      const bucket = buckets.get(node.type) ?? [];
      bucket.push(node);
      buckets.set(node.type, bucket);
    }
    const groups = [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([, group]) => group.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id)));
    const result: GraphNode[] = [];
    let index = 0;
    while (result.length < visibleNodes.length) {
      for (const group of groups) if (group[index]) result.push(group[index]);
      index++;
    }
    return result;
  }, [visibleNodes]);
  useEffect(() => { setAtlasPage(0); }, [visibleNodes]);
  const atlasPages = Math.max(1, Math.ceil(atlasOrdered.length / atlasPageSize));
  const activeAtlasPage = Math.min(atlasPage, atlasPages - 1);
  const atlasNodes = useMemo(() => atlasOrdered.slice(activeAtlasPage * atlasPageSize, (activeAtlasPage + 1) * atlasPageSize), [atlasOrdered, activeAtlasPage]);
  const atlasIds = useMemo(() => new Set(atlasNodes.map(node => node.id)), [atlasNodes]);
  const atlasEdges = useMemo(() => visibleEdges.filter(edge => atlasIds.has(edge.source) && atlasIds.has(edge.target)).slice(0, 128), [visibleEdges, atlasIds]);
  const qualifyingCounts = useMemo(() => {
    const result = new Map<string, number>();
    for (const edge of graph.edges) {
      if (!relationHasRepresentedSupport(edge)) continue;
      result.set(edge.source, (result.get(edge.source) ?? 0) + 1);
      if (edge.target !== edge.source) result.set(edge.target, (result.get(edge.target) ?? 0) + 1);
    }
    return result;
  }, [graph.edges]);
  const topology = useMemo(() => buildPositions(atlasNodes, reading), [atlasNodes, reading]);
  const nodeById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);

  const selected = selectedId ? nodeById.get(selectedId) ?? null : null;
  const knowledgeContrast=selected?projectKnowledgeTimeContrast({
    attributes:selected.attributes,
    epistemicState:selected.realityPassport?.epistemicState ?? selected.reality?.state ?? 'UNKNOWN',
    captureTime:selected.realityPassport?.temporal.captureTime ?? selected.reality?.captureTime ?? null,
    nodeUpdatedAt:selected.realityPassport?.temporal.nodeUpdatedAt ?? null,
    sourceVersion:selected.realityPassport?.temporal.sourceVersion ?? null,
    provenance:selected.provenance,
    lineage:selected.lineage,
    fieldHistory:selected.fieldHistory,
    selectedCutoff:knowledgeCutoffSelection?.nodeId===selected.id ? knowledgeCutoffSelection.cutoff : null,
  }):null;
  const prepareObservation=(part:NarrativePart,analysis:PassportReading,node?:GraphNode)=>{
    const caseId=node?.type==='case'?node.attributes.sourceId:node?.attributes.caseId;
    const projectId=node?.type==='project'?node.attributes.sourceId:node?.attributes.projectId;
    const target=typeof caseId==='string'&&caseId?'CASE:'+caseId:typeof projectId==='string'&&projectId?'PROJECT:'+projectId:'';
    setObservationDraft({target,purpose:('Investigate '+(node?.label??analysis.subject)+'. '+part.text+' Obtain dated primary or independent source records that can discriminate the proposed explanation. Record what was actually retrieved, the source and observation time, and conflicting findings; do not treat the existing analysis as an observed result. Analysis reference: '+analysis.eventId+'. Source records: '+part.refs.join(', ')).slice(0,4000)});
    openMissions();
    requestAnimationFrame(()=>missionsRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
  };
  const selectedEdges = useMemo(
    () => selected
      ? graph.edges.filter((edge) => edge.source === selected.id || edge.target === selected.id)
      : [],
    [graph.edges, selected],
  );

  const labelled = useMemo(() => {
    const candidates = [...atlasNodes]
      .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0))
      .slice(0, 18)
      .map((node) => node.id);
    if (selectedId && !candidates.includes(selectedId)) candidates.push(selectedId);
    return new Set(candidates);
  }, [degree, selectedId, atlasNodes]);

  const continuity = graph.readPlane === 'NEON';
  const graphObserved = graph.sourceState === 'observed';
  const typeCount = allTypes.length;

  const fieldNodes=useMemo(()=>atlasNodes.map((node)=>{const p=topology.positions.get(node.id)??{x:topology.width/2,y:topology.height/2};const qualified=qualifyingCounts.get(node.id)??0;const evidence=Number(node.methodSignal?.evidenceBoundRelationCount??0);return {id:node.id,label:node.label,type:node.type,tone:nodeColorTone(node,colorEncoding),shape:nodeShape(node),x:p.x,y:p.y,radius:selectedId===node.id?10:5.2+Math.min(4.6,qualified*.32+evidence*.24),selected:selectedId===node.id,showLabel:labelled.has(node.id)};}),[atlasNodes,topology,qualifyingCounts,colorEncoding,selectedId,labelled]);
  const fieldEdges=useMemo(()=>atlasEdges.map((edge)=>({id:edge.id,source:edge.source,target:edge.target,weight:edge.weight,selected:selectedId===edge.source||selectedId===edge.target,supportQualified:relationHasRepresentedSupport(edge)})),[atlasEdges,selectedId]);
  const qualifiedVisibleRelationCount=fieldEdges.filter(edge=>edge.supportQualified).length;
  const topographyInputCount=topographyMode==='QUALIFIED_RELATION_DENSITY'?qualifiedVisibleRelationCount:fieldNodes.length;
  const topographyStatus=graph.sourceState==='missing'?'Source unavailable':topographyMode==='OFF'?'Relief hidden':topographyInputCount===0?'No matching relationships to draw':'Relief shows concentrations in this view';
  const selectFieldRecord=useCallback((id:string)=>{const index=atlasOrdered.findIndex(node=>node.id===id);if(index>=0)setAtlasPage(Math.floor(index/atlasPageSize));setSelectedId(id);setPassportOpen(true);},[atlasOrdered]);


  return (
    <main className="neuralGraphShell rootFieldMode rootReferenceCockpit rootEditorialField" ref={shellRef} data-root-layout="FIELD-AND-READING" data-root-reader={passportOpen?'OPEN':'CLOSED'} data-root-visual="SFI-ROOT-PANORAMIC-FIELD-2.0" data-color-encoding={colorEncoding} data-neural-graph-contract="SFI-ROOT-NEURAL-GRAPH-1.1">
      <div className="rootHorizontalRail" aria-label="Institutional field and Reality Passport">
        <aside className="rootReferenceSidebar" aria-label="Field explorer">
          <div className="rootReferenceSidebarTitle"><strong>Explore</strong><span>FIELD EXPLORER</span></div>
          <details className="rootOperationalChambers">
            <summary>Institutional workspaces</summary>
            <nav className="rootOperationalChambersLinks" aria-label="Institutional workspaces">
              <button type="button" onClick={()=>setReading('REALITY_CHAIN')}>Reconstruct a decision</button>
              <button type="button" onClick={()=>{setReading('CURRENT_STATE');openPassport();}}>Reality Passport</button>
              <Link href="/root/discovery">Discovery</Link>
              <Link href="/root?view=reports">Reports and prospects</Link>
              <Link href="/root?view=activity">Institutional activity</Link>
              <Link href="/cases/new">Start a case</Link>
              <Link href="/root/evidence-review">Review evidence</Link>
              <Link href="/studio">Studio</Link>
              <Link href="/method-lab">Method Lab</Link>
              <Link href="/root/access">Manage access</Link>
            </nav>
          </details>
          <div className="rootReferenceSource" data-state={graph.sourceState}>
            <i/><span>{graph.sourceState==='observed'?'Recorded field available':graph.sourceState==='degraded'?'Limited source data':'Source unavailable'}<small>{atlasNodes.length} displayed · {visibleNodes.length} matching</small></span>
          </div>
          <label className="rootReferenceSearchLabel" htmlFor="root-reference-search">Search records</label>
          <input className="rootReferenceSearch" id="root-reference-search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cases, people, evidence…" />
          <div className="rootReferenceSidebarKicker">Browse by subject</div>
          <div className="rootReferenceFilters" role="group" aria-label="Cognitive groups">
            <button type="button" aria-pressed={activeCategory==='ALL'} onClick={()=>setActiveCategory('ALL')}><span>All records</span><b>{graph.nodes.length}</b></button>
            {FIELD_CATEGORIES.map(category=><button key={category} type="button" aria-pressed={activeCategory===category} onClick={()=>setActiveCategory(activeCategory===category?'ALL':category)}><span>{displayLabel(category)}</span><b>{graph.nodes.filter(node=>fieldCategory(node)===category).length}</b></button>)}
            {graph.nodes.some(node=>fieldCategory(node)==='UNCLASSIFIED')?<button type="button" aria-pressed={activeCategory==='UNCLASSIFIED'} onClick={()=>setActiveCategory(activeCategory==='UNCLASSIFIED'?'ALL':'UNCLASSIFIED')}><span>Not classified</span><b>{graph.nodes.filter(node=>fieldCategory(node)==='UNCLASSIFIED').length}</b></button>:null}
          </div>
          <details className="rootOperationalChambers">
            <summary>Open a record by name</summary>
            <div className="rootOperationalChambersLinks">
              {visibleNodes.slice(0,30).map(node=><button type="button" key={node.id} onClick={()=>selectFieldRecord(node.id)}>{node.label}</button>)}
              {!visibleNodes.length?<p>No records match.</p>:null}
              {visibleNodes.length>30?<small>Showing 30 of {visibleNodes.length}. Search to narrow the list.</small>:null}
            </div>
          </details>
          <details className="rootTechnicalDisclosure rootAdvancedFilters"><summary>More filters</summary>
          <label className="rootExplorerLabel">REALITY STAGE
            <select aria-label="Reality stage" value={activeStage} onChange={event=>setActiveStage(event.target.value as 'ALL'|RealityPassportStage)}>
              <option value="ALL">ALL STAGES ({graph.nodes.length})</option>
              {REALITY_PASSPORT_STAGES.map(stage=><option key={stage} value={stage}>{stage.toUpperCase()} ({stageCounts.get(stage)??0})</option>)}
            </select>
          </label>
          <label className="rootExplorerLabel">COLOR ENCODING
            <select value={colorEncoding} onChange={event=>setColorEncoding(event.target.value as ColorEncoding)}>
              <option value="EPISTEMIC">EPISTEMIC / OBJECT ROLE</option>
              <option value="CATEGORY">COGNITIVE CATEGORY</option>
              <option value="DOMAIN">ORIGIN / DOMAIN</option>
              <option value="AUTHORITY">AUTHORITY STATE</option>
            </select>
          </label>
          <p className="rootReferenceSidebarNote">COLOR IS A REVERSIBLE READING AID. CHANGING ENCODING DOES NOT CHANGE THE CANONICAL OBJECT, ITS EVIDENCE, AUTHORITY, OR RELATIONS.</p>
          <label className="rootExplorerLabel">DOMAIN
            <select value={domainFilter} onChange={event=>setDomainFilter(event.target.value)}><option value="ALL">ALL DOMAINS</option>{domains.map(domain=><option key={domain} value={domain}>{domain}</option>)}</select>
          </label>
          <label className="rootExplorerLabel">Temporal resolution
            <select value={temporalResolution} onChange={event=>setTemporalResolution(event.target.value)}>
              {['ALL','SYSTEM_HISTORY','REGIME','PHENOMENON','CYCLE','TRANSITION','EVENT','OBSERVATION'].map(level=><option key={level} value={level}>{level.replaceAll('_',' ')}</option>)}
            </select>
          </label>
          <label className="rootExplorerLabel">AUTHORITY
            <select value={authorityFilter} onChange={event=>setAuthorityFilter(event.target.value)}><option value="ALL">ALL STATES</option>{[...new Set(graph.nodes.map(node=>node.realityPassport?.authority.state ?? 'UNKNOWN'))].sort().map(state=><option key={state} value={state}>{state}</option>)}</select>
          </label>
          <label className="rootExplorerLabel">EVIDENCE STATE
            <select value={evidenceFilter} onChange={event=>setEvidenceFilter(event.target.value)}><option value="ALL">ALL EVIDENCE STATES</option><option value="WITH_REFERENCES">WITH REFERENCES</option><option value="WITHOUT_REFERENCES">NO REFERENCES REPRESENTED</option></select>
          </label>
          <label className="rootExplorerLabel">NODE TYPE
            <select value={activeType} onChange={event=>setActiveType(event.target.value)}><option value="ALL">ALL TYPES</option>{allTypes.map(type=><option key={type} value={type}>{humanize(type)}</option>)}</select>
          </label>
          <label className="rootExplorerLabel">RELATIONS
            <select value={relationFilter} onChange={event=>setRelationFilter(event.target.value)}><option value="ALL">ALL RELATIONS</option><option value="CONNECTED">CONNECTED</option><option value="ISOLATED">ISOLATED</option></select>
          </label>
          <label className="rootExplorerLabel">RETURN STATE
            <select value={returnFilter} onChange={event=>setReturnFilter(event.target.value)}><option value="ALL">ALL RETURN STATES</option>{['OBSERVED','PENDING','NOT_APPLICABLE','UNKNOWN'].map(state=><option key={state} value={state}>{state.replaceAll('_',' ')}</option>)}</select>
          </label>
          <p className="rootReferenceSidebarNote">SOURCE INDEPENDENCE: NOT ESTABLISHED UNLESS PROVENANCE IDENTIFIES DISTINCT ORIGINAL SOURCES. Reference count is not independence.</p>
          </details>
          <button className="rootExplorerReset" type="button" onClick={()=>{setQuery('');setActiveType('ALL');setActiveStage('ALL');setActiveCategory('ALL');setAuthorityFilter('ALL');setEvidenceFilter('ALL');setRelationFilter('ALL');setReturnFilter('ALL');setDomainFilter('ALL');setTemporalResolution('ALL');setColorEncoding('EPISTEMIC');setTopographyMode('OBJECT_DENSITY');setFocusId(null);setSelectedId(null);}}>Reset filters</button>
        </aside>

        <section className="rootFieldStage rootHorizontalGraph" ref={graphRef} tabIndex={-1} aria-label="Canonical cognitive graph">
          <div className="rootEditorialHeading">
            <div><h1>Institutional relationships.</h1><p>Select a record to see its connections, evidence, decisions and results.</p></div>
            <div className="rootFieldQuickAccess" aria-label="Record reading and institutional work">
            <button type="button" className="rootOpenPassport" onClick={openPassport} aria-label="Open Reality Passport">Reality Passport <span aria-hidden="true">→</span></button>
            <button type="button" className="rootOpenMissions" onClick={openMissions}
              aria-label="Open agent missions">Agent missions <span aria-hidden="true">→</span></button>
            </div>
          </div>
          {institutionalHealth && <RootCycleNotice health={institutionalHealth} caseAttention={caseAttention}/>}
          <div className="rootFieldViewControls">
          <details className="rootSemanticLegend">
            <summary>How to read the field</summary>
            {/* FIELD LEGEND: documented color and shape semantics. */}
            <p>FIELD STATUS · {graph.sourceState.toUpperCase()} · {graph.readPlane} · {visibleNodes.length} OBJECTS · {visibleEdges.length} RELATIONS · {date(graph.loadedAt)}</p>
            <p className="rootSemanticLegendReading">{readingMeaning(reading)}</p>
            <p><strong>COLOR ENCODING · {colorEncoding}</strong> · Reversible presentation only. It does not alter epistemic state, authority, persistence or graph relations.</p>
            <div className="rootSemanticLegendGrid">
              {encodingLegend.map(entry=><span className="rootEncodingLegendEntry" key={entry.key}><i className="rootLegendSwatch" style={{background:entry.tone}}/><b>{entry.key}</b><em>{entry.meaning}</em></span>)}
            </div>
            <div className="rootSemanticShapeLegend" aria-label="Node shape meanings">
              <span>● EVIDENCE</span><span>◆ HYPOTHESIS</span><span>◎ RETURN</span><span>⬡ LEARNING</span><span>▰ CASE</span><span>▲ TWIN / METHOD</span>
            </div>
            <p><strong>SELECTION</strong> · Every visible node is selectable. Hover enlarges its glyph; selection adds a persistent halo and brightens connected relations.</p>
            <p><strong>LINES</strong> · Thin line = admitted graph relation. Brighter = touches selected object. Gold = represented provenance qualification; blue = other admitted relation. Thickness uses represented edge weight. Curvature is layout only, not causal strength or direction; geometric distance is not confidence.</p>
            <p><strong>TOPOGRAPHY</strong> · Contours are a smoothed density of the current admitted layout: one unit per visible object or one per provenance-qualified relation, spread along its endpoint chord. Eight levels are relative to this view's own peak; they are not comparable as absolute measurements across filters or perspectives. Relief does not measure physical space, systemic friction, resilience, causal influence or independent evidence. No input means no contours.</p>
          </details>
          <div className="rootReferenceModes" aria-label="Field perspective">
            <label className="rootReadingSelect">View as
              <select value={reading} onChange={event=>setReading(event.target.value as typeof reading)}>
                {allowedReadings.map(mode=><option value={mode} key={mode}>{READING_LABELS[mode]}</option>)}
              </select>
            </label>
            <label className="rootReadingSelect">Relief
              <select value={topographyMode} onChange={event=>setTopographyMode(event.target.value as TopographyMode)}>
                <option value="OBJECT_DENSITY">Object density</option>
                <option value="QUALIFIED_RELATION_DENSITY">Provenance-qualified relations</option>
                <option value="OFF">No relief</option>
              </select>
            </label>
            {selectedId?<button type="button" onClick={()=>setFocusId(focusId===selectedId?null:selectedId)}>{focusId===selectedId?'Show all connections':'Follow this record'}</button>:null}
          </div>
          </div>
          <div className="rootFieldCanvas" data-topography-mode={topographyMode}>
          <RootCognitiveFieldPixi nodes={fieldNodes} edges={fieldEdges} width={topology.width} height={topology.height} onSelect={selectFieldRecord} topographyMode={graph.sourceState==='missing'?'OFF':topographyMode} />
          <div className="rootAtlasScale" aria-live="polite">
            <span>Systemic Atlas</span>
            <span>{topographyStatus}</span>
            <span>Contours describe the displayed records, not causal strength.</span>
          </div>
          {!visibleNodes.length ? <div className="rootFieldEmpty">{graph.sourceState==='missing'?'The source is unavailable. No records can be displayed.':'No records match these filters.'}</div> : null}
          </div>
          <div className="rootFieldHumanSummary" aria-live="polite">
            <span className="rootFieldSelected">{selected?selected.label:'Choose a record to open its story.'}</span>
            <div className="rootAtlasPaging">
              <span>{atlasNodes.length} shown · {visibleNodes.length} matching records. Only a subset of connections is drawn.</span>
              <button type="button" disabled={activeAtlasPage===0} onClick={()=>setAtlasPage(activeAtlasPage-1)}>Previous</button>
              <span>Page {activeAtlasPage+1} / {atlasPages}</span>
              <button type="button" disabled={activeAtlasPage+1>=atlasPages} onClick={()=>setAtlasPage(activeAtlasPage+1)}>Next</button>
            </div>
          </div>
          <details className="rootFieldMetrics rootTechnicalDisclosure">
          <summary>Technical view details</summary>
          <div className="rootFieldLiveDeck" aria-label="Live ROOT field summaries">
            <section>
              <header><span>FIELD SUMMARY</span><b>CURRENT VIEW</b></header>
              <dl>
                <div><dt>DISPLAYED OBJECTS</dt><dd>{atlasNodes.length}</dd></div>
                <div><dt>DISPLAYED RELATIONS</dt><dd>{atlasEdges.length}</dd></div>
                <div><dt>READING</dt><dd>{reading.replaceAll('_',' ')}</dd></div>
                <div><dt>COLOR BY</dt><dd>{colorEncoding}</dd></div>
                <div><dt>EVIDENCE-LINKED</dt><dd>{visibleNodes.filter(node=>node.lineage.length>0 || (node.realityPassport?.provenance.supportingRelationCount ?? 0)>0).length}</dd></div>
              </dl>
              <p>SCOPE · current filtered field, not the whole institutional database.</p>
            </section>
            <section>
              <header><span>SELECTED OBJECT TRACE</span><b>{selected?selectedEdges.length:'—'}</b></header>
              {selected ? <>
                <dl>
                  <div><dt>OBJECT</dt><dd>{short(selected.label,28)}</dd></div>
                  <div><dt>PROVENANCE</dt><dd>{selected.provenance?'REPRESENTED':'NOT REPRESENTED'}</dd></div>
                  <div><dt>RETURN</dt><dd>{selected.realityPassport?.returnState.status ?? 'UNKNOWN'}</dd></div>
                </dl>
                <div className="rootFieldDeckRelations">{selectedEdges.slice(0,2).map(edge=>{const other=edge.source===selected.id?nodeById.get(edge.target):nodeById.get(edge.source);return <button type="button" key={edge.id} onClick={()=>other&&setSelectedId(other.id)}><span>{humanize(edge.relation)}</span><strong>{other?.label ?? 'UNRESOLVED NODE'}</strong></button>})}</div>
              </> : <p>Select a visible node. Selection exposes its persisted trace; it does not manufacture a relation.</p>}
            </section>
            <section>
              <header><span>RUNTIME REGISTRY</span><b>{agentRegistryState}</b></header>
              <dl>
                <div><dt>CANONICAL AGENTS</dt><dd>{agentRegistrySummary.canonicalCount}</dd></div>
                <div><dt>RUNTIME RECORDS</dt><dd>{agentRegistrySummary.runtimeRecordCount}</dd></div>
                <div><dt>CANONICAL MATCHED</dt><dd>{agentRegistrySummary.runtimeMatchedCount}</dd></div>
                <div><dt>LAST RUN OBSERVED</dt><dd>{agentRegistrySummary.lastRunObservedCount}</dd></div>
              </dl>
              <p>SCOPE · cognitive agent registry. Subsystems and execution traces are not counted as agents.</p>
            </section>
          </div>
          </details>
        </section>

        {passportOpen&&<button type="button" className="rootPassportScrim" aria-label="Close Reality Passport and return to the field" onClick={closePassport}/>}
        <section className="rootGovernanceConsole" ref={passportRef} hidden={!passportOpen} role="dialog" aria-modal={passportOpen} tabIndex={-1}
          onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();closePassport();}}}
          aria-label="Reality Passport and governed work">
          <header className="rootGovernanceHead">
            <span>Institutional record</span>
            <h1>Reality Passport</h1>
            <button type="button" className="rootBackToGraph" onClick={closePassport}>← Back to the field</button>
            <p>Explore the record, its sources and the changes they document.</p>
          </header>
          <details className="rootPassportMissions" ref={missionsRef}
            onToggle={event=>setMissionsOpen(event.currentTarget.open)}
            data-root-field-missions="SFI-C07-VISIBLE-IN-ACTUAL-ROOT-1.0">
            <summary>Agent missions, actions and receipts</summary>
            {missionsOpen&&<SfiRootWorkspace enabled missionOnly observationDraft={observationDraft}/>}
          </details>
          <HistoricalReconstructionControl onObserve={(part,analysis)=>prepareObservation(part,analysis)}/>
          <div className="rootGovernanceSingleReading">
            {selected ? (
              <>
                <header className="rootPassportIdentity">
                  <span>{displayLabel(fieldCategory(selected))}</span>
                  <h2>{selected.label}</h2>
                  <details className="rootTechnicalDisclosure">
                    <summary>Record identifiers and source</summary>
                  <dl>
                    <div><dt>OBJECT ID</dt><dd>{selected.id}</dd></div>
                    <div><dt>TYPE</dt><dd>{selected.type}</dd></div>
                    <div><dt>ORIGIN</dt><dd>{selected.origin || 'UNKNOWN'}</dd></div>
                    <div><dt>SOURCE</dt><dd>{selected.provenance || 'NOT REPRESENTED'}</dd></div>
                    <div><dt>LAST OBSERVED</dt><dd>{selected.realityPassport?.temporal.captureTime ?? selected.fieldHistory?.lastObservedAt ?? 'NOT OBSERVED'}</dd></div>
                    <div><dt>EPISTEMIC STATE</dt><dd>{selected.reality?.state ?? representedText(selected.attributes.epistemicClass,'UNKNOWN')}</dd></div>
                  </dl>
                  </details>
                </header>
                <PassportNarrativeReader key={selected.id} kind="node" reference={selected.id} active={passportOpen} onObserve={(part,analysis)=>prepareObservation(part,analysis,selected)}/>
                <details className="rootTechnicalDisclosure rootPassportTechnical">
                  <summary>Technical evidence, method and temporal analysis</summary>
                <section className="rootPassportQuestion rootPassportDecoding" aria-label="Visual decoding for selected object">
                  <h3>VISUAL DECODING</h3>
                  <dl className="rootPassportCompactGrid">
                    <div><dt>COLOR</dt><dd>{colorEncoding} · {nodeColorMeaning(selected,colorEncoding)}</dd></div>
                    <div><dt>SHAPE</dt><dd>{nodeShape(selected).toUpperCase()} · {nodeShapeMeaning(selected)}</dd></div>
                    <div><dt>FIELD ORGANIZATION</dt><dd>{readingMeaning(reading)}</dd></div>
                    <div><dt>SELECTABLE</dt><dd>YES · all currently visible admitted nodes are selectable.</dd></div>
                  </dl>
                </section>
                <section className="rootPassportQuestion rootPassportSnapshot" aria-label="Reality Passport snapshot">
                  <h3>REALITY PASSPORT · OPERATIONAL SNAPSHOT</h3>
                  <dl className="rootPassportCompactGrid">
                    <div><dt>DECISION</dt><dd>{selected.realityPassport?.decision ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>VERIFICATION</dt><dd>{selected.realityPassport?.verification.state ?? selected.reality?.verificationState ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>VERIFICATION COST</dt><dd>{representedValue(selected.realityPassport?.verification.cost ?? selected.reality?.verificationCost)}</dd></div>
                    <div><dt>VERIFICATION BUDGET</dt><dd>{representedValue(selected.realityPassport?.verification.budget ?? selected.reality?.verificationBudget)}</dd></div>
                    <div><dt>NEXT BEST OBSERVATION</dt><dd>{selected.realityPassport?.verification.nextBestObservation ?? selected.reality?.nextBestObservation ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>SUPPORTING RELATIONS</dt><dd>{selected.realityPassport?.provenance.supportingRelationCount ?? qualifiedRelationCount(selected,graph.edges)}</dd></div>
                    <div><dt>REPRESENTED SOURCE ROOTS</dt><dd>{selected.realityPassport?.provenance.independence?.state==='REPRESENTED' ? selected.realityPassport.provenance.independence.independentRootCount : 'UNKNOWN'}</dd></div>
                    <div><dt>REPEATED SOURCE SUPPORT</dt><dd>{selected.realityPassport?.provenance.independence?.state==='REPRESENTED' ? selected.realityPassport.provenance.independence.duplicateSupportCount : 'UNKNOWN'}</dd></div>
                    <div><dt>VERIFICATION METHOD</dt><dd>{selected.realityPassport?.verification.method ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>VERIFIER</dt><dd>{selected.realityPassport?.verification.verifier ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>PROVENANCE BINDING</dt><dd>{selected.realityPassport?.provenance.contentBinding?.method ?? 'NOT REPRESENTED'}</dd></div>
                    <div><dt>CONTRADICTIONS</dt><dd>{selected.realityPassport?.provenance.contradictionCount ?? 0}</dd></div>
                    <div><dt>AUTHORITY</dt><dd>{selected.realityPassport?.authority.state ?? selected.reality?.authority ?? 'UNKNOWN'}</dd></div>
                    <div><dt>EXECUTION</dt><dd>{selected.realityPassport?.authority.executionState ?? selected.reality?.executionState ?? 'NOT OBSERVED'}</dd></div>
                    <div><dt>RETURN</dt><dd>{selected.realityPassport?.returnState.status ?? 'UNKNOWN'}</dd></div>
                  </dl>
                  <p>World → evidence → claim → verification → authority → execution → RETURN remain separate states. A complete-looking object is not automatically verified or authorized.</p>
                </section>
                <section className="rootOperationalSnapshot" aria-label="Observed-to-RETURN cross-instrument boundary">
                  <header className="rootOperationalSnapshotTitle">
                    <strong>REALITY TO RETURN · SELECTED OBJECT</strong>
                    <p>These are readings of one recorded object. Method Lab, Repository, Cognitive Twin and World are not declared connected by this panel without a shared persisted cycle receipt.</p>
                  </header>
                  <article data-plane="OBSERVATION">
                    <span>OBSERVATION / EPISTEMIC STATE</span>
                    <strong>{selected.reality?.state ?? representedText(selected.attributes.epistemicClass,'UNKNOWN')}</strong>
                    <p>{selected.realityPassport?.stage ? `Reality stage: ${humanize(selected.realityPassport.stage)}` : 'REALITY STAGE NOT REPRESENTED'}</p>
                  </article>
                  <article data-plane="PROVENANCE">
                    <span>EVIDENCE / PROVENANCE</span>
                    <strong>{selected.realityPassport?.provenance.independence?.state==='REPRESENTED' ? `${selected.realityPassport.provenance.independence.independentRootCount} represented roots` : 'SOURCE INDEPENDENCE UNKNOWN'}</strong>
                    <p>{selected.realityPassport?.provenance.supportingRelationCount ?? 0} supporting relations. Repeated source references are not independent confirmations.</p>
                  </article>
                  <article data-plane="VERIFICATION">
                    <span>METHOD / VERIFICATION</span>
                    <strong>{selected.realityPassport?.verification.state ?? 'UNKNOWN'}</strong>
                    <p>Method: {selected.realityPassport?.verification.method ?? 'NOT REPRESENTED'}. Method Lab execution is not inferred from verification state.</p>
                  </article>
                  <article data-plane="AUTHORITY">
                    <span>GOVERNED AUTHORITY</span>
                    <strong>{selected.realityPassport?.authority.state ?? selected.reality?.authority ?? 'UNKNOWN'}</strong>
                    <p>Decision: {selected.realityPassport?.decision ?? 'UNKNOWN'}. Recorded approval does not extend execution authority.</p>
                  </article>
                  <article data-plane="EXECUTION">
                    <span>EXECUTION</span>
                    <strong>{selected.realityPassport?.authority.executionState ?? selected.reality?.executionState ?? 'NOT OBSERVED'}</strong>
                    <p>Internal execution does not establish an external-world effect.</p>
                  </article>
                  <article data-plane="RETURN">
                    <span>EMPIRICAL RETURN / REENTRY</span>
                    <strong>{selected.realityPassport?.returnState.status ?? 'UNKNOWN'}</strong>
                    <p>{selected.realityPassport?.verification.nextBestObservation ?? 'NEXT INDEPENDENT OBSERVATION NOT REPRESENTED'}</p>
                  </article>
                </section>
                <section className="rootPassportQuestion rootPassportScientific" aria-label="Scientific temporal and dynamical reading">
                  <h3>SCIENTIFIC TEMPORAL READING</h3>
                  <p>Temporal resolution is derived from observed sequence, cycle, recurrence, phase or chronology as available, not inferred from database creation time.</p>
                  <div className="rootPassportScientificProperties">
                    <span>TIME<strong>{temporalReading(selected).label}</strong></span>
                    <span>SCIENTIFIC RESOLUTIONS<strong>{selected.scientificReading?.temporal.availableResolutions.join(' / ') || 'NOT REPRESENTED'}</strong></span>
                    <span>LOCAL DYNAMICAL ATTRACTOR<strong>{selected.scientificReading?.attractor.state ?? 'NOT OBSERVED'}</strong></span>
                    <span>ATTRACTOR RECURRENCE<strong>{selected.scientificReading?.attractor.recurrenceObserved===true?'OBSERVED':'NOT OBSERVED'}</strong></span>
                    <span>ATTRACTOR RECOVERY<strong>{selected.scientificReading?.attractor.recoveryObserved===true?'OBSERVED':'NOT OBSERVED'}</strong></span>
                  </div>
                  <p>{selected.scientificReading?.attractor.reason ?? 'No bounded dynamical attractor reading was supplied.'}</p>
                  <h4>PROPERTY DISCOVERY · {selected.scientificReading?.propertyDiscovery.status ?? 'NOT OBSERVED'}</h4>
                  {selected.scientificReading?.propertyDiscovery.candidates.length ?
                    <ul className="rootPassportScientificCandidates">{selected.scientificReading.propertyDiscovery.candidates.slice(0,6).map((candidate,index)=>
                      <li key={candidate.sourceRef+':'+index}><strong>{candidate.property}</strong><span>{String(candidate.value)}</span><small>{candidate.epistemicClass} · {candidate.sourceRef}</small></li>
                    )}</ul> :
                    <p>NO PROPERTY CANDIDATES OBSERVED IN THIS BOUNDED READING.</p>}
                  <p>Property and attractor observations do not confer authority or canonical truth. {selected.scientificReading?.propertyDiscovery.boundary ?? ''}</p>
                </section>

                <section className="rootPassportQuestion rootPassportKnowledgeTime" data-knowledge-contract="KNEW_THEN_KNOWN_NOW">
                  <h3>KNEW THEN / KNOWN NOW</h3>
                  <p>Compare epistemic records at two dated cut-offs. The date an event happened, the date its state was recorded, and the date the database row changed are different.</p>
                  {knowledgeContrast ? <>
                    {knowledgeContrast.history.length>=2 && knowledgeContrast.then.provenance==='PERSISTED_EPOCH' ?
                      <label className="rootKnowledgeCutoffLabel" htmlFor="root-knowledge-cutoff">
                        HISTORICAL KNOWLEDGE CUT-OFF
                        <select id="root-knowledge-cutoff"
                          value={knowledgeContrast.selectedCutoff ?? ''}
                          onChange={event=>setKnowledgeCutoffSelection({nodeId:selected.id,cutoff:event.target.value})}>
                          {knowledgeContrast.history.slice(0,-1).map(epoch=><option key={epoch.eventId} value={epoch.occurredAt}>{knowledgeDate(epoch.occurredAt)} · {epoch.state ?? 'UNKNOWN'}</option>)}
                        </select>
                      </label> : null}
                    <div className="rootPassportKnowledgeGrid">
                      <article className="rootPassportKnowledgeMoment" data-time-role="THEN">
                        <h4>KNEW THEN</h4>
                        <dl>
                          <div><dt>KNOWLEDGE RECORDED</dt><dd><time dateTime={knowledgeContrast.then.knownAt ?? undefined}>{knowledgeDate(knowledgeContrast.then.knownAt)}</time></dd></div>
                          <div><dt>WORLD EVENT / EFFECTIVE</dt><dd>{knowledgeDate(knowledgeContrast.then.eventAt)}</dd></div>
                          <div><dt>OBSERVED / CAPTURED</dt><dd>{knowledgeDate(knowledgeContrast.then.observedAt)}</dd></div>
                          <div><dt>{knowledgeContrast.then.stateMeaning==='EPISTEMIC'?'EPISTEMIC STATE':'RECORDED OBJECT STATE'}</dt><dd>{knowledgeContrast.then.state}</dd></div>
                          <div><dt>SOURCE RECORD</dt><dd>{knowledgeContrast.then.sourceRef ?? 'NOT REPRESENTED'}</dd></div>
                        </dl>
                        <p>{knowledgeContrast.then.statement ?? (knowledgeContrast.then.provenance==='PERSISTED_EPOCH'
                          ? 'A prior STATE is documented, but its historical claim text is NOT RECORDED.'
                          : 'No recoverable earlier knowledge statement is represented.')}</p>
                        <small>{knowledgeContrast.then.boundary}</small>
                      </article>
                      <article className="rootPassportKnowledgeMoment" data-time-role="NOW">
                        <h4>KNOWN NOW</h4>
                        <dl>
                          <div><dt>KNOWLEDGE RECORDED</dt><dd><time dateTime={knowledgeContrast.now.knownAt ?? undefined}>{knowledgeDate(knowledgeContrast.now.knownAt)}</time></dd></div>
                          <div><dt>WORLD EVENT / EFFECTIVE</dt><dd>{knowledgeDate(knowledgeContrast.now.eventAt)}</dd></div>
                          <div><dt>OBSERVED / CAPTURED</dt><dd>{knowledgeDate(knowledgeContrast.now.observedAt)}</dd></div>
                          <div><dt>RECORD LAST UPDATED</dt><dd>{knowledgeDate(knowledgeContrast.now.recordUpdatedAt)}</dd></div>
                          <div><dt>{knowledgeContrast.now.stateMeaning==='EPISTEMIC'?'EPISTEMIC STATE':'RECORDED OBJECT STATE'}</dt><dd>{knowledgeContrast.now.state}</dd></div>
                          <div><dt>SOURCE RECORD</dt><dd>{knowledgeContrast.now.sourceRef ?? 'NOT REPRESENTED'}</dd></div>
                        </dl>
                        <p>{knowledgeContrast.now.statement ?? 'No present knowledge statement is represented beyond the classified epistemic state.'}</p>
                        <small>{knowledgeContrast.now.boundary}</small>
                      </article>
                    </div>
                    <div className="rootPassportKnowledgeDelta">
                      <strong>TEMPORAL CONTRAST · {knowledgeContrast.comparison.replaceAll('_',' ')}</strong>
                      <p>{knowledgeContrast.comparison==='INSUFFICIENT_TEMPORAL_EVIDENCE'
                        ? 'The available record cannot establish a dated comparison. Unknown historical content remains unknown.'
                        : knowledgeContrast.comparison==='CHANGED'
                          ? 'The recorded epistemic STATE changed between the knowledge dates. This does not by itself prove the world changed.'
                          : 'No change of recorded epistemic STATE is demonstrated. Supporting evidence may still differ.'}</p>
                      <p>PERSISTED EPOCHS: {selected.fieldHistory?.epochCount ?? 'NOT OBSERVED'} · DATED EPOCHS IN THIS READING: {knowledgeContrast.history.length}.
                        {knowledgeContrast.historySampleBounded?' BOUNDED SAMPLE: earlier records are not fully loaded.':''}</p>
                      <p>READ AT: {knowledgeDate(graph.loadedAt)} · Later observations add a new layer; they never rewrite what was known at an earlier cut-off.</p>
                    </div>
                  </> : <p>TEMPORAL CONTRAST NOT AVAILABLE.</p>}
                </section>

                </details>
                <section className="rootPassportQuestion">
                  <h3>Material in the record</h3>
                  {recordedMaterial(selected).length
                    ? <dl className="rootPassportMaterial">{recordedMaterial(selected).map(item=><div key={item.key}><dt>{displayLabel(item.key)}</dt><dd>{item.value}</dd></div>)}</dl>
                    : <p>{selected.label} is the recorded title. Its connected records and source references are available below; investigate them before drawing conclusions.</p>}
                  {selected.fieldHistory?.recentEpochs?.length?<details className="rootTechnicalDisclosure"><summary>Dated records</summary><ol className="rootPassportHistory">{selected.fieldHistory.recentEpochs.slice(-5).reverse().map(epoch=><li key={epoch.eventId}><time>{date(epoch.occurredAt)}</time><span>{humanize(epoch.previousState??'Unknown')} → {humanize(epoch.state??'Unknown')}</span></li>)}</ol></details>:null}
                </section>
                <section className="rootPassportQuestion">
                  <h3>Connected records · {selectedEdges.length}</h3>
                  <div className="rootPassportRelations">
                    {selectedEdges.length?selectedEdges.slice(0,30).map(edge=>{const outgoing=edge.source===selected.id;const other=nodeById.get(outgoing?edge.target:edge.source);return <button type="button" key={edge.id} onClick={()=>setSelectedId(other?.id??null)}><span>{outgoing?'→':'←'} {humanize(edge.relation)}</span><strong>{other?.label ?? (outgoing?edge.target:edge.source)}</strong><small>{edge.provenance?'Source available in technical details':'Source not recorded'}</small></button>}):<p>NO ADMITTED RELATIONS</p>}
                  </div>
                </section>
                <details className="rootTechnicalDisclosure"><summary>Connection source records</summary>
                  <ul>{selectedEdges.map(edge=><li key={edge.id}>{humanize(edge.relation)} · {edge.provenance || 'Source not recorded'}</li>)}</ul>
                </details>
                <section className="rootPassportQuestion">
                  <h3>Continue the work</h3>
                  <p className="rootReferenceActionLinks"><a href="/reality-chain">Explore case evidence</a> · <a href="/method-lab">Run a controlled comparison</a></p>
                </section>
              </>
            ) : <div className="rootPassportWaiting">{requestedNode?<><h2>This case is not in the admitted graph</h2><p>This reference does not identify an admitted canonical node. No Reality Passport is fabricated.</p><p><a href={'/reality-chain?case='+encodeURIComponent(requestedNode)}>Inspect the authorized Case Platform record in Reality Chain ↗</a></p></>:<><h2>Select a record in the field</h2><p>The Reality Passport will appear here. Structural orientation does not manufacture observations or relations.</p></>}<p>{graph.nodes.length} admitted nodes · {graph.edges.length} admitted edges.</p></div>}
            <details className="rootPassportQuestion rootPassportAgents rootTechnicalDisclosure">
              <summary>Agent registry and execution records</summary>
              <p>Registry projection: {agentRegistryState}. Canonical registration, runtime telemetry and observed execution are deliberately separate.</p>
              <dl className="rootPassportCompactGrid rootAgentRegistrySummary">
                <div><dt>CANONICAL REGISTERED</dt><dd>{agentRegistrySummary.canonicalCount}</dd></div>
                <div><dt>RUNTIME RECORDS</dt><dd>{agentRegistrySummary.runtimeRecordCount}</dd></div>
                <div><dt>CANONICAL MATCHED</dt><dd>{agentRegistrySummary.runtimeMatchedCount}</dd></div>
                <div><dt>LAST RUN OBSERVED</dt><dd>{agentRegistrySummary.lastRunObservedCount}</dd></div>
              </dl>
              {agents.length?<div className="rootPassportAgentList">{agents.map(agent=><article key={agent.agentKey}>
                <strong>{agent.name}</strong>
                <span>{agent.layer.toUpperCase()} · {agent.domain.toUpperCase()} · AUTHORITY {agent.authority.toUpperCase()}</span>
                <p>{agent.capability}</p>
                <small>
                  RUNTIME {agent.runtimeObserved ? agent.runtimeStatus+' / '+agent.runtimeLifecycleState : 'NOT OBSERVED'}
                  {' · '}LAST RUN: {agent.lastRunAt ?? 'NOT OBSERVED'}
                  {agent.humanApprovalRequired?' · HUMAN APPROVAL REQUIRED':''}
                  {agent.missingCapability?' · MISSING CAPABILITY':''}
                </small>
              </article>)}</div>:<p>CANONICAL COGNITIVE REGISTRY IS EMPTY.</p>}
              <p>Object-specific agent assignment is shown only when a persisted binding exists; ROOT does not infer assignment from visual proximity or semantic similarity.</p>
            </details>
            <details className="rootPassportGovernance" open={Boolean(searchParams.get('decision'))}>
              <summary>Review decisions requiring authority</summary>
              <SfiRootWorkspace enabled decisionOnly/>
            </details>
          </div>
        </section>
      </div>
    </main>
  );
}
