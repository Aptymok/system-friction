import type { WorldSpectLensDomain } from '@/world/spect/vector-contract';
import type { ScoreFrictionAuditResult, ScoreFrictionGenerativeOption, ScoreFrictionObject, ScoreFrictionObjectMetrics, ScoreFrictionWorldContrast } from './object-friction-contract';
import { readWorldSpectContextAtCutoff } from '@/world/spect/snapshotStore';
import type { ScoreFrictionGenerationRequest } from './types';

function clamp01(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function num(value: unknown, fallback = 0) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function textLength(value: string | null) {
  return value ? value.length : 0;
}

export function deriveObjectMetrics(object: ScoreFrictionObject, vectors: Record<string, unknown>): ScoreFrictionObjectMetrics {
  const semantic = (vectors.semantic_vector && typeof vectors.semantic_vector === 'object') ? vectors.semantic_vector as Record<string, unknown> : {};
  const memetic = (vectors.memetic_vector && typeof vectors.memetic_vector === 'object') ? vectors.memetic_vector as Record<string, unknown> : {};
  const platform = (vectors.platform_vector && typeof vectors.platform_vector === 'object') ? vectors.platform_vector as Record<string, unknown> : {};
  const cultural = (vectors.mihm_cultural_vector && typeof vectors.mihm_cultural_vector === 'object') ? vectors.mihm_cultural_vector as Record<string, unknown> : {};
  const lengthDensity = clamp01(textLength(object.semanticText) / 12000);

  return {
    density: clamp01(num(semantic.semantic_density, lengthDensity)),
    semanticPressure: clamp01(num(cultural.NTI_C, num(semantic.pressure, lengthDensity))),
    affectiveLoad: clamp01(num(cultural.IHG_C, num(semantic.affect, 0.5))),
    novelty: clamp01(num(memetic.novelty, num(cultural.VFE, 0.5))),
    recurrence: clamp01(num(memetic.recurrence, num(platform.source_coverage, 0.35))),
    evidenceWeight: clamp01(num(platform.reliability_score, 0.5)),
  };
}

export function buildGenerationOptions(requested: ScoreFrictionGenerationRequest): ScoreFrictionGenerativeOption[] {
  const options: Array<Exclude<ScoreFrictionGenerationRequest, false>> = ['strategy', 'image_prompt', 'video_prompt', 'copy', 'storyboard', 'campaign'];
  return options.map((kind) => ({
    kind,
    label: kind.replace(/_/g, ' '),
    enabled: requested === kind,
    requiresExplicitRequest: true,
    reason: requested === kind ? 'Solicitado explicitamente por el usuario.' : 'Disponible despues de auditoria; no se ejecuta automaticamente.',
  }));
}

export async function scoreObjectAgainstWorld(input: {
  object: ScoreFrictionObject;
  vectors: Record<string, unknown>;
  selectedDomain: WorldSpectLensDomain;
  generationRequested: ScoreFrictionGenerationRequest;
}): Promise<ScoreFrictionAuditResult> {
  // A selected domain is not a case ID or an observed lens. The existing
  // registry admits native context only, so contrast and options must abstain.
  const context=await readWorldSpectContextAtCutoff(new Date().toISOString());
  const warnings=['worldspect_pressure_admission_withheld',`native_context:${context.status}`];
  const lens={selectedDomain:input.selectedDomain,supportLevel:'unsupported' as const,sourceCoverage:0,selectedVector:null,worldWsi:null,worldNti:null,warnings};
  const objectMetrics=deriveObjectMetrics(input.object,input.vectors);
  const worldContrast:ScoreFrictionWorldContrast={selectedDomain:input.selectedDomain,frictionScore:null,alignment:null,dissonance:null,saturationRisk:null,emergencePotential:null,confidence:null,summary:'Insufficient admitted world pressure for contrast.',warnings};
  return {object:input.object,objectMetrics,lens,worldContrast,generationRequested:input.generationRequested,generationOptions:buildGenerationOptions(input.generationRequested).map(option=>({...option,enabled:false,reason:'World pressure contrast is not admitted.'}))};
}
