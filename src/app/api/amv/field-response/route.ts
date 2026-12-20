import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runLlmTask } from '@/integrations/ai/providerRouter';
import { ensureOwnedNode } from '@/integrations/server/productionBackend';
import { emitEpistemicEvent } from '@/memory/epistemicEventWriter';

type FieldContext = {
  regime: string;
  sourceState: string;
  evidenceLevel: string;
  degradation: number;
  capacity: number;
  confidence: number;
  wsi: number | null;
  nti: number | null;
  worldSpectState: 'observed' | 'degraded' | 'missing';
};

type AmvFieldResponseData = {
  responseText: string;
  responseSource: 'llm_router' | 'deterministic_fallback';
  provider: string | null;
  model: string | null;
  sourceState: 'observed' | 'degraded';
  confidence: number;
  responseLogged: boolean;
};

type BaseAmvResponseData = Omit<AmvFieldResponseData, 'responseLogged'>;

type ParsedRequest = {
  message: string;
  nodeId: string | null;
  fieldContext: FieldContext;
};

type AmvLogResult = {
  responseLogged: boolean;
  warnings: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function sanitizeText(value: string, max = 900) {
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function parseNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? clamp01(value) : 0;
}

function parseNullableNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!isRecord(value)) return value;
  return Object.keys(value).sort().reduce<Record<string, unknown>>((current, key) => {
    current[key] = canonicalize(value[key]);
    return current;
  }, {});
}

function hashPayload(payload: unknown) {
  return createHash('sha256').update(JSON.stringify(canonicalize(payload))).digest('hex').slice(0, 24);
}

function parseRequest(value: unknown): ParsedRequest | null {
  if (!isRecord(value) || typeof value.message !== 'string' || !isRecord(value.fieldContext)) return null;
  const context = value.fieldContext;
  return {
    message: sanitizeText(value.message, 500),
    nodeId: typeof value.node_id === 'string' && value.node_id.trim().length > 0
      ? value.node_id.trim()
      : typeof context.nodeId === 'string' && context.nodeId.trim().length > 0
        ? context.nodeId.trim()
        : null,
    fieldContext: {
      regime: typeof context.regime === 'string' ? sanitizeText(context.regime, 64) : 'unknown',
      sourceState: typeof context.sourceState === 'string' ? sanitizeText(context.sourceState, 64) : 'missing',
      evidenceLevel: typeof context.evidenceLevel === 'string' ? sanitizeText(context.evidenceLevel, 64) : 'none',
      degradation: parseNumber(context.degradation),
      capacity: parseNumber(context.capacity),
      confidence: parseNumber(context.confidence),
      wsi: parseNullableNumber(context.wsi),
      nti: parseNullableNumber(context.nti),
      worldSpectState: context.worldSpectState === 'observed' || context.worldSpectState === 'degraded' || context.worldSpectState === 'missing'
        ? context.worldSpectState
        : 'missing',
    },
  };
}

async function logAmvResponse(input: {
  nodeId: string | null;
  message: string;
  fieldContext: FieldContext;
  response: BaseAmvResponseData;
}): Promise<AmvLogResult> {
  if (!input.nodeId) {
    return { responseLogged: false, warnings: ['amv_response_not_logged', 'missing_node_id'] };
  }

  try {
    const ctx = await ensureOwnedNode(input.nodeId);
    if (ctx.error || !ctx.node || !ctx.user) {
      return { responseLogged: false, warnings: ['amv_response_not_logged', 'node_not_ready'] };
    }

    const payloadBase = {
      contractVersion: 'twin.mvt-02',
      message: input.message,
      responseText: input.response.responseText,
      responseSource: input.response.responseSource,
      provider: input.response.provider,
      model: input.response.model,
      fieldContext: input.fieldContext,
      confidence: input.response.confidence,
      sourceState: input.response.sourceState,
      source: 'amv.field-response.route',
      streamType: 'agent',
    };

    const payloadHash = hashPayload(payloadBase);
    const emitted = await emitEpistemicEvent({
      eventName: 'AMV_RESPONSE',
      logbookId: `ACTOR:${ctx.user.id}`,
      epistemicClass: 'derived',
      schemaVersion: '2026-09-21.actor-event.v1',
      sourceId: payloadHash,
      sourceType: 'SFI_AMV_FIELD_RESPONSE',
      actorId: ctx.user.id,
      nodeId: ctx.node.id,
      confidence: input.response.confidence,
      payload: {
        ...payloadBase,
        payloadHash,
      },
    });

    if (!emitted.ok) {
      return { responseLogged: false, warnings: ['amv_response_not_logged'] };
    }

    return { responseLogged: true, warnings: [] };
  } catch {
    return { responseLogged: false, warnings: ['amv_response_not_logged'] };
  }
}

function deterministicFallback(message: string, context: FieldContext): BaseAmvResponseData {
  const world = context.worldSpectState === 'observed'
    ? 'WorldSpect medido disponible'
    : context.worldSpectState === 'degraded'
      ? 'WorldSpect degradado, no usar como verdad completa'
      : 'WorldSpect faltante';
  const action = context.degradation > 0.55
    ? 'reduce alcance y registra una sola senal verificable'
    : context.capacity < 0.35
      ? 'pausa decision fuerte y pide evidencia minima'
      : 'declara la senal, observa degradacion y evita inferir mas de lo medido';

  return {
    responseText: `AMV operativo: ${world}. Lectura actual: regimen ${context.regime}, confianza ${Math.round(context.confidence * 100)}%. Siguiente accion: ${action}. Entrada recibida: "${sanitizeText(message, 120)}".`,
    responseSource: 'deterministic_fallback',
    provider: null,
    model: null,
    sourceState: context.worldSpectState === 'observed' ? 'observed' : 'degraded',
    confidence: context.worldSpectState === 'observed' ? 0.62 : 0.42,
  };
}

function sanitizeModelOutput(value: unknown) {
  const text = typeof value === 'string' ? sanitizeText(value, 700) : '';
  if (!text) return '';
  return text
    .replace(/\byo pienso\b/gi, 'la lectura indica')
    .replace(/\byo siento\b/gi, 'la senal sugiere')
    .replace(/\bsoy consciente\b/gi, 'operacion no subjetiva')
    .slice(0, 700);
}

async function callRoutedModel(message: string, context: FieldContext): Promise<BaseAmvResponseData | null> {
  const prompt = [
    'Eres AMV operativo dentro del Observatorio SFI.',
    'Responde breve, clinico y operacional.',
    'No digas que eres consciente. No digas que piensas. No finjas dato vivo.',
    'Si WorldSpect esta degradado, dilo claramente.',
    `Contexto: regimen=${context.regime}; sourceState=${context.sourceState}; evidenceLevel=${context.evidenceLevel}; degradation=${context.degradation}; capacity=${context.capacity}; confidence=${context.confidence}; wsi=${context.wsi ?? 'missing'}; nti=${context.nti ?? 'missing'}; worldSpectState=${context.worldSpectState}.`,
    `Mensaje del operador: ${message}`,
  ].join('\n');
  const routed = await runLlmTask({
    task: 'draft',
    system: 'You are the bounded AMV response adapter. Use only supplied SFI field context. No external facts or subjective claims.',
    prompt,
    fallbackResult: '',
    requirements: { priority: 'speed' },
    maxTokens: 160,
    maxProviderAttempts: 4,
  });
  if (!routed.ok) return null;
  const responseText = sanitizeModelOutput(routed.result);
  if (!responseText) return null;
  return {
    responseText,
    responseSource: 'llm_router',
    provider: routed.provider,
    model: routed.model,
    sourceState: context.worldSpectState === 'observed' ? 'observed' : 'degraded',
    confidence: context.worldSpectState === 'observed' ? 0.78 : 0.58,
  };
}

function buildResponse(data: BaseAmvResponseData, logResult: AmvLogResult) {
  return NextResponse.json({
    ok: true,
    data: {
      ...data,
      responseLogged: logResult.responseLogged,
    } satisfies AmvFieldResponseData,
    warnings: logResult.warnings.length ? logResult.warnings : undefined,
  });
}

export async function POST(req: NextRequest) {
  const parsed = parseRequest(await req.json().catch(() => null));
  if (!parsed || !parsed.message) {
    return NextResponse.json({ ok: false, error: 'invalid_amv_field_request' }, { status: 400 });
  }

  try {
    const routed = await callRoutedModel(parsed.message, parsed.fieldContext);
    if (routed) {
      const logResult = await logAmvResponse({ nodeId: parsed.nodeId, message: parsed.message, fieldContext: parsed.fieldContext, response: routed });
      return buildResponse(routed, logResult);
    }
  } catch {
    // Deterministic fallback is intentionally below the canonical router.
  }

  const data = deterministicFallback(parsed.message, parsed.fieldContext);
  const logResult = await logAmvResponse({ nodeId: parsed.nodeId, message: parsed.message, fieldContext: parsed.fieldContext, response: data });
  return buildResponse(data, logResult);
}
