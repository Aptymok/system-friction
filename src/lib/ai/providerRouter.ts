import 'server-only';

export const SFI_OPERATION_MODEL_BROKER_CONTRACT = 'SFI-OPERATION-MODEL-BROKER-1.0' as const;
export const SFI_MODEL_INDEPENDENCE_GATE = 'SFI-MODEL-INDEPENDENCE-1.0' as const;
export const SFI_TRAJECTORY_DEADLINE_ERROR = 'SFI_TRAJECTORY_DEADLINE_REACHED' as const;

export type LlmTask =
  | 'fast_classification'
  | 'deep_report'
  | 'context_long'
  | 'draft'
  | 'moph_reading'
  | 'ifnorm'
  | 'prediction'
  | 'report'
  | 'graph_interpretation'
  | 'web_research';

export type LlmProviderId = 'openai' | 'anthropic' | 'gemini' | 'groq' | 'ollama' | 'huggingface' | 'degraded';
export type LlmPriority = 'speed' | 'balanced' | 'quality';
export type LlmReasoningClass = 'LOW' | 'MEDIUM' | 'HIGH' | 'FRONTIER';
export type LlmLatencyClass = 'INTERACTIVE' | 'NORMAL' | 'BATCH';
export type LlmCostClass = 'ECONOMY' | 'STANDARD' | 'QUALITY' | 'FRONTIER' | 'PRIVATE_LOCAL' | 'SPECIALIST';
export type ProviderFailureReason = 'rate_limit' | 'auth' | 'quota' | 'billing' | 'model_invalid' | 'transient';

export type LlmRequirements = {
  reasoning?: boolean;
  reasoningClass?: LlmReasoningClass;
  structuredOutput?: boolean;
  web?: boolean;
  multimodal?: boolean;
  computer?: boolean;
  code?: boolean;
  minContextTokens?: number;
  latencyClass?: LlmLatencyClass;
  costClass?: LlmCostClass;
  privacyClass?: string;
  providerAllowlist?: string[];
  providerDenylist?: string[];
  priority?: LlmPriority;
};

export type LlmModelCapability = {
  provider: Exclude<LlmProviderId, 'degraded'>;
  model: string;
  role: string;
  contextTokens: number | null;
  reasoning: boolean;
  reasoningClass: LlmReasoningClass;
  structuredOutput: boolean;
  web: boolean;
  multimodal: boolean;
  computer: boolean;
  code: boolean;
  latencyClass: LlmLatencyClass;
  costClass: LlmCostClass;
  privacyClasses: string[];
  priority: LlmPriority;
  configuredBy: string[];
};

export type LlmCandidateHealth = 'HEALTHY' | 'UNTESTED' | 'RETRYABLE_DEGRADED';

export type LlmOperationPlan = {
  contract: typeof SFI_OPERATION_MODEL_BROKER_CONTRACT;
  gate: typeof SFI_MODEL_INDEPENDENCE_GATE;
  task: LlmTask;
  requirements: LlmRequirements;
  preferredProvider: Exclude<LlmProviderId, 'degraded'> | null;
  state: 'ATTEMPTABLE' | 'DEGRADED';
  candidates: Array<{
    provider: Exclude<LlmProviderId, 'degraded'>;
    model: string;
    health: LlmCandidateHealth;
    role: string;
  }>;
  rejections: string[];
  boundaries: {
    modelCapability: 'MODEL_CAPABILITY_NOT_AUTHORITY';
    modelOutput: 'MODEL_OUTPUT_NOT_OBSERVATION';
    availability: 'UNAVAILABLE_NOT_AVAILABLE';
    providerPreference: 'REQUEST_NOT_AUTHORIZATION';
  };
};

export type LlmProviderStatus = {
  id: LlmProviderId;
  available: boolean;
  configured: boolean;
  credentialPresent: boolean;
  model: string;
  role: string;
  configuredBy: string[];
  state: 'UNCONFIGURED' | 'UNTESTED' | 'HEALTHY' | 'DEGRADED' | 'BLOCKED';
  canaryOk: boolean | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  lastErrorClass: ProviderFailureReason | null;
  circuitOpen: boolean;
  circuitReason: ProviderFailureReason | null;
  migratedModelFrom: string | null;
  models: Array<LlmModelCapability & {
    selected: boolean;
    canaryOk: boolean | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    lastError: string | null;
    lastErrorClass: ProviderFailureReason | null;
    circuitOpen: boolean;
  }>;
};

export type LlmProviderAttemptTelemetry = {
  provider: Exclude<LlmProviderId, 'degraded'>;
  model: string;
  usage: Record<string, unknown> | null;
  latency_ms: number;
  source: 'PROVIDER_RESPONSE' | 'PROVIDER_ATTEMPT';
  semanticDisposition: 'ACCEPTED' | 'REJECTED_EMPTY' | 'FAILED' | 'DEADLINE_REJECTED';
};

export type LlmRouterTelemetry = {
  provider: Exclude<LlmProviderId, 'degraded'> | null;
  model: string | null;
  usage: Record<string, unknown> | null;
  latency_ms: number | null;
  source: 'PROVIDER_RESPONSE' | 'PROVIDER_ATTEMPT' | 'NOT_AVAILABLE';
  attempts: LlmProviderAttemptTelemetry[];
};

export type LlmRouterResult = {
  ok: boolean;
  provider: LlmProviderId;
  model: string;
  task: LlmTask;
  result: string;
  warnings: string[];
  usage: Record<string, unknown> | null;
  latency_ms: number;
  telemetry: LlmRouterTelemetry;
  operationPlan: LlmOperationPlan;
};

export type EmbeddingResult = {
  ok: boolean;
  provider: LlmProviderId;
  model: string;
  embedding: number[] | null;
  warnings: string[];
  latency_ms: number;
};

type ProviderConfig = {
  id: Exclude<LlmProviderId, 'degraded'>;
  configured: boolean;
  apiKey?: string;
  baseUrl?: string;
  role: string;
  configuredBy: string[];
};

type ProviderCircuit = {
  blockedUntil: number;
  reason: ProviderFailureReason;
  failures: number;
};

class ProviderHttpError extends Error {
  constructor(message: string, readonly safeHttpDiagnostic: string) {
    super(message);
    this.name = 'ProviderHttpError';
  }
}

type ModelTelemetry = {
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  lastErrorClass: ProviderFailureReason | null;
  lastLatencyMs: number | null;
};

const providerCircuits = new Map<string, ProviderCircuit>();
const modelTelemetry = new Map<string, ModelTelemetry>();
const HARD_BLOCK_MS = 15 * 60_000;
const TRANSIENT_BLOCK_MS = 30_000;
const RATE_LIMIT_BLOCK_MS = 20_000;
const PROVIDERS: Array<Exclude<LlmProviderId, 'degraded'>> = ['openai', 'anthropic', 'gemini', 'groq', 'ollama', 'huggingface'];

const REASONING_RANK: Record<LlmReasoningClass, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, FRONTIER: 3 };
const LATENCY_RANK: Record<LlmLatencyClass, number> = { INTERACTIVE: 0, NORMAL: 1, BATCH: 2 };
const COST_RANK: Record<Exclude<LlmCostClass, 'PRIVATE_LOCAL' | 'SPECIALIST'>, number> = {
  ECONOMY: 0,
  STANDARD: 1,
  QUALITY: 2,
  FRONTIER: 3,
};

function envModel(...values: Array<string | undefined>) {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0)?.trim() ?? null;
}

const RAW_ANTHROPIC_MODEL = envModel(process.env.ANTHROPIC_MODEL, process.env.CLAUDE_MODEL);
const ANTHROPIC_PRIMARY_MIGRATION = RAW_ANTHROPIC_MODEL && /^(?:claude-3(?:[-.]|$)|claude-sonnet-4-20250514$|claude-opus-4-20250514$|claude-opus-4-1-20250805$)/i.test(RAW_ANTHROPIC_MODEL)
  ? RAW_ANTHROPIC_MODEL
  : null;
const RAW_GEMINI_MODEL = envModel(process.env.GEMINI_MODEL, process.env.GOOGLE_MODEL);
const GEMINI_PRIMARY_MIGRATION = RAW_GEMINI_MODEL && /^gemini-1\.5(?:-|$)/i.test(RAW_GEMINI_MODEL)
  ? RAW_GEMINI_MODEL
  : null;

const DEFAULTS = {
  openai: envModel(process.env.OPENAI_MODEL) ?? 'gpt-4o-mini',
  anthropic: ANTHROPIC_PRIMARY_MIGRATION ? 'claude-sonnet-5' : RAW_ANTHROPIC_MODEL ?? 'claude-sonnet-5',
  gemini: GEMINI_PRIMARY_MIGRATION ? 'gemini-3.5-flash-lite' : RAW_GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  geminiFast: envModel(process.env.GEMINI_FAST_MODEL) ?? 'gemini-3.5-flash-lite',
  groqFast: envModel(process.env.GROQ_MODEL, process.env.GROQ_FAST_MODEL) ?? 'openai/gpt-oss-20b',
  groqReasoning: envModel(process.env.GROQ_REASONING_MODEL) ?? 'openai/gpt-oss-120b',
  groqWeb: envModel(process.env.GROQ_WEB_MODEL) ?? 'groq/compound',
  groqWebFast: envModel(process.env.GROQ_WEB_FAST_MODEL) ?? 'groq/compound-mini',
  ollama: envModel(process.env.OLLAMA_MODEL) ?? 'llama3.1',
  huggingface: envModel(process.env.HUGGINGFACE_TEXT_MODEL, process.env.HF_TEXT_MODEL) ?? 'deepseek-ai/DeepSeek-V4-Flash-0731:preferred',
  openaiEmbedding: envModel(process.env.OPENAI_EMBEDDING_MODEL) ?? 'text-embedding-3-small',
  huggingfaceEmbedding: envModel(process.env.HUGGINGFACE_EMBEDDING_MODEL, process.env.HF_EMBEDDING_MODEL) ?? 'sentence-transformers/all-MiniLM-L6-v2',
  ollamaEmbedding: envModel(process.env.OLLAMA_EMBEDDING_MODEL) ?? 'nomic-embed-text',
};

function providerConfigs(): ProviderConfig[] {
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY ?? process.env.CLAUDE_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const hfKey = process.env.HUGGINGFACE_API_KEY ?? process.env.HF_TOKEN ?? process.env.HF_API_TOKEN;
  const ollamaBase = process.env.OLLAMA_BASE_URL ?? process.env.OLLAMA_URL ?? process.env.OLLAMA_HOST;

  return [
    { id: 'openai', configured: Boolean(openaiKey), apiKey: openaiKey, role: 'general hosted reasoning and embeddings', configuredBy: ['OPENAI_API_KEY', 'OPENAI_MODEL'] },
    { id: 'anthropic', configured: Boolean(anthropicKey), apiKey: anthropicKey, role: 'reasoning and long-context analysis', configuredBy: ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY', 'ANTHROPIC_MODEL'] },
    { id: 'gemini', configured: Boolean(geminiKey), apiKey: geminiKey, role: 'long-context, multimodal-capable model family and agentic analysis', configuredBy: ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FAST_MODEL'] },
    { id: 'groq', configured: Boolean(groqKey), apiKey: groqKey, role: 'fast workers, open-weight reasoning and current-web compound systems', configuredBy: ['GROQ_API_KEY', 'GROQ_MODEL', 'GROQ_REASONING_MODEL', 'GROQ_WEB_MODEL', 'GROQ_WEB_FAST_MODEL'] },
    { id: 'ollama', configured: Boolean(ollamaBase), baseUrl: ollamaBase, role: 'local/private inference', configuredBy: ['OLLAMA_BASE_URL', 'OLLAMA_URL', 'OLLAMA_HOST', 'OLLAMA_MODEL'] },
    { id: 'huggingface', configured: Boolean(hfKey), apiKey: hfKey, role: 'Hugging Face Inference Providers router for open models plus HF inference embeddings', configuredBy: ['HUGGINGFACE_API_KEY', 'HF_TOKEN', 'HUGGINGFACE_TEXT_MODEL'] },
  ];
}

export function getLlmModelCatalog(): LlmModelCapability[] {
  const hostedPrivacy = ['PUBLIC', 'INTERNAL'];
  const localPrivacy = ['PUBLIC', 'INTERNAL', 'SENSITIVE', 'PRIVATE_LOCAL'];
  return [
    { provider: 'openai', model: DEFAULTS.openai, role: 'general', contextTokens: null, reasoning: true, reasoningClass: 'MEDIUM', structuredOutput: true, web: false, multimodal: false, computer: false, code: true, latencyClass: 'NORMAL', costClass: 'STANDARD', privacyClasses: hostedPrivacy, priority: 'balanced', configuredBy: ['OPENAI_MODEL'] },
    { provider: 'anthropic', model: DEFAULTS.anthropic, role: 'quality reasoning / long context', contextTokens: 1_000_000, reasoning: true, reasoningClass: 'HIGH', structuredOutput: false, web: false, multimodal: false, computer: false, code: true, latencyClass: 'NORMAL', costClass: 'QUALITY', privacyClasses: hostedPrivacy, priority: 'quality', configuredBy: ['ANTHROPIC_MODEL', 'CLAUDE_MODEL'] },
    { provider: 'gemini', model: DEFAULTS.gemini, role: 'quality reasoning / long context', contextTokens: 1_048_576, reasoning: true, reasoningClass: 'HIGH', structuredOutput: true, web: false, multimodal: false, computer: false, code: true, latencyClass: 'NORMAL', costClass: 'QUALITY', privacyClasses: hostedPrivacy, priority: 'quality', configuredBy: ['GEMINI_MODEL', 'GOOGLE_MODEL'] },
    { provider: 'gemini', model: DEFAULTS.geminiFast, role: 'high-throughput worker', contextTokens: null, reasoning: false, reasoningClass: 'LOW', structuredOutput: true, web: false, multimodal: false, computer: false, code: false, latencyClass: 'INTERACTIVE', costClass: 'ECONOMY', privacyClasses: hostedPrivacy, priority: 'speed', configuredBy: ['GEMINI_FAST_MODEL'] },
    { provider: 'groq', model: DEFAULTS.groqFast, role: 'fast worker / classification / structured output', contextTokens: 131_072, reasoning: true, reasoningClass: 'MEDIUM', structuredOutput: true, web: false, multimodal: false, computer: false, code: true, latencyClass: 'INTERACTIVE', costClass: 'ECONOMY', privacyClasses: hostedPrivacy, priority: 'speed', configuredBy: ['GROQ_MODEL', 'GROQ_FAST_MODEL'] },
    { provider: 'groq', model: DEFAULTS.groqReasoning, role: 'open-weight high-quality reasoning', contextTokens: 131_072, reasoning: true, reasoningClass: 'HIGH', structuredOutput: true, web: false, multimodal: false, computer: false, code: true, latencyClass: 'NORMAL', costClass: 'QUALITY', privacyClasses: hostedPrivacy, priority: 'quality', configuredBy: ['GROQ_REASONING_MODEL'] },
    { provider: 'groq', model: DEFAULTS.groqWeb, role: 'current web research / multi-tool compound', contextTokens: 131_072, reasoning: true, reasoningClass: 'HIGH', structuredOutput: false, web: true, multimodal: false, computer: false, code: false, latencyClass: 'NORMAL', costClass: 'QUALITY', privacyClasses: hostedPrivacy, priority: 'quality', configuredBy: ['GROQ_WEB_MODEL'] },
    { provider: 'groq', model: DEFAULTS.groqWebFast, role: 'current web research / low-latency compound', contextTokens: 131_072, reasoning: true, reasoningClass: 'MEDIUM', structuredOutput: false, web: true, multimodal: false, computer: false, code: false, latencyClass: 'INTERACTIVE', costClass: 'ECONOMY', privacyClasses: hostedPrivacy, priority: 'speed', configuredBy: ['GROQ_WEB_FAST_MODEL'] },
    { provider: 'ollama', model: DEFAULTS.ollama, role: 'local/private model', contextTokens: null, reasoning: true, reasoningClass: 'MEDIUM', structuredOutput: true, web: false, multimodal: false, computer: false, code: true, latencyClass: 'NORMAL', costClass: 'PRIVATE_LOCAL', privacyClasses: localPrivacy, priority: 'balanced', configuredBy: ['OLLAMA_MODEL'] },
    { provider: 'huggingface', model: DEFAULTS.huggingface, role: 'experimental open-model route via Inference Providers', contextTokens: null, reasoning: true, reasoningClass: 'MEDIUM', structuredOutput: false, web: false, multimodal: false, computer: false, code: false, latencyClass: 'BATCH', costClass: 'ECONOMY', privacyClasses: hostedPrivacy, priority: 'balanced', configuredBy: ['HUGGINGFACE_TEXT_MODEL', 'HF_TEXT_MODEL'] },
  ];
}

function routeKey(provider: LlmProviderId, model: string) {
  return `${provider}:${model}`;
}

function activeCircuit(provider: LlmProviderId, model: string) {
  const key = routeKey(provider, model);
  const circuit = providerCircuits.get(key);
  if (!circuit) return null;
  if (circuit.blockedUntil <= Date.now()) {
    providerCircuits.delete(key);
    return null;
  }
  return circuit;
}

function classifyProviderError(message: string): ProviderFailureReason {
  const lower = message.toLowerCase();
  if (/model.*not found|model.*not supported|unknown model|does not exist|retired|deprecated|\b404\b/.test(lower)) return 'model_invalid';
  if (/rate limit|too many requests|\b429\b|tpm|tokens per minute/.test(lower)) return 'rate_limit';
  if (/insufficient_quota|quota exceeded|current quota/.test(lower)) return 'quota';
  if (/credit balance|billing|purchase credits/.test(lower)) return 'billing';
  if (/invalid authentication|invalid credentials|invalid username|invalid password|unauthorized|\b401\b|\b403\b/.test(lower)) return 'auth';
  return 'transient';
}

function blockProvider(provider: LlmProviderId, model: string, message: string) {
  const reason = classifyProviderError(message);
  const key = routeKey(provider, model);
  const previous = providerCircuits.get(key);
  const duration = reason === 'rate_limit'
    ? RATE_LIMIT_BLOCK_MS
    : reason === 'transient'
      ? TRANSIENT_BLOCK_MS
      : HARD_BLOCK_MS;
  providerCircuits.set(key, { blockedUntil: Date.now() + duration, reason, failures: (previous?.failures ?? 0) + 1 });
  return reason;
}

function clearProviderCircuit(provider: LlmProviderId, model: string) {
  providerCircuits.delete(routeKey(provider, model));
}

function telemetryFor(provider: LlmProviderId, model: string): ModelTelemetry {
  return modelTelemetry.get(routeKey(provider, model)) ?? {
    lastSuccessAt: null,
    lastFailureAt: null,
    lastCheckedAt: null,
    lastError: null,
    lastErrorClass: null,
    lastLatencyMs: null,
  };
}

function markModelSuccess(provider: LlmProviderId, model: string, latencyMs: number) {
  const now = new Date().toISOString();
  modelTelemetry.set(routeKey(provider, model), {
    ...telemetryFor(provider, model),
    lastSuccessAt: now,
    lastCheckedAt: now,
    lastError: null,
    lastErrorClass: null,
    lastLatencyMs: latencyMs,
  });
  clearProviderCircuit(provider, model);
}

function markModelFailure(provider: LlmProviderId, model: string, message: string, latencyMs: number, safeHttpDiagnostic: string | null = null) {
  const now = new Date().toISOString();
  const reason = blockProvider(provider, model, message);
  modelTelemetry.set(routeKey(provider, model), {
    ...telemetryFor(provider, model),
    lastFailureAt: now,
    lastCheckedAt: now,
    lastError: safeHttpDiagnostic ? `${safeHttpDiagnostic};error=${message}`.slice(0, 320) : message.slice(0, 320),
    lastErrorClass: reason,
    lastLatencyMs: latencyMs,
  });
  return reason;
}

function costMatches(model: LlmModelCapability, required: LlmCostClass | undefined) {
  if (!required) return true;
  if (required === 'PRIVATE_LOCAL') return model.costClass === 'PRIVATE_LOCAL';
  if (required === 'SPECIALIST') return model.costClass === 'SPECIALIST';
  if (model.costClass === 'PRIVATE_LOCAL' || model.costClass === 'SPECIALIST') return false;
  return COST_RANK[model.costClass] <= COST_RANK[required];
}

function capabilityMatches(model: LlmModelCapability, requirements: LlmRequirements) {
  if (requirements.web && !model.web) return false;
  if (requirements.multimodal && !model.multimodal) return false;
  if (requirements.computer && !model.computer) return false;
  if (requirements.code && !model.code) return false;
  if (requirements.reasoning && !model.reasoning) return false;
  if (requirements.reasoningClass && REASONING_RANK[model.reasoningClass] < REASONING_RANK[requirements.reasoningClass]) return false;
  if (requirements.structuredOutput && !model.structuredOutput) return false;
  if (requirements.minContextTokens && (model.contextTokens === null || model.contextTokens < requirements.minContextTokens)) return false;
  if (requirements.latencyClass && LATENCY_RANK[model.latencyClass] > LATENCY_RANK[requirements.latencyClass]) return false;
  if (!costMatches(model, requirements.costClass)) return false;
  if (requirements.privacyClass && !model.privacyClasses.includes(requirements.privacyClass)) return false;
  return true;
}

function requirementsForTask(task: LlmTask, explicit: LlmRequirements = {}): LlmRequirements {
  const base: LlmRequirements = task === 'web_research'
    ? { web: true, reasoning: true, priority: 'quality' }
    : task === 'fast_classification'
      ? { structuredOutput: true, priority: 'speed' }
      : task === 'draft'
        ? { priority: 'speed' }
        : task === 'context_long'
          ? { reasoning: true, minContextTokens: 100_000, priority: 'quality' }
          : ['deep_report', 'graph_interpretation', 'prediction', 'ifnorm', 'moph_reading'].includes(task)
            ? { reasoning: true, priority: 'quality' }
            : { reasoning: true, priority: 'balanced' };
  return { ...base, ...explicit };
}

function providerAllowed(provider: Exclude<LlmProviderId, 'degraded'>, requirements: LlmRequirements) {
  // Founder-controlled spending boundary: no paid fallback to other vendors.
  if (process.env.SFI_LLM_PROVIDER_POLICY === 'gemini_only' && provider !== 'gemini') return false;
  const allowlist = requirements.providerAllowlist;
  const denylist = requirements.providerDenylist ?? [];
  if (Array.isArray(allowlist) && !allowlist.includes(provider)) return false;
  if (denylist.includes(provider)) return false;
  return true;
}

function providerOrder(task: LlmTask, requirements: LlmRequirements): Array<Exclude<LlmProviderId, 'degraded'>> {
  const raw: Array<Exclude<LlmProviderId, 'degraded'>> = requirements.web || task === 'web_research'
    ? ['groq', 'gemini', 'openai', 'anthropic', 'huggingface', 'ollama']
    : task === 'fast_classification'
      ? ['groq', 'gemini', 'openai', 'ollama', 'anthropic', 'huggingface']
      : task === 'context_long'
        ? ['gemini', 'anthropic', 'groq', 'openai', 'huggingface', 'ollama']
        : task === 'draft'
          ? ['groq', 'gemini', 'openai', 'anthropic', 'ollama', 'huggingface']
          : task === 'moph_reading'
            ? ['groq', 'gemini', 'openai', 'anthropic', 'huggingface', 'ollama']
            : task === 'graph_interpretation'
              ? ['groq', 'gemini', 'anthropic', 'openai', 'huggingface', 'ollama']
              : ['groq', 'gemini', 'anthropic', 'openai', 'huggingface', 'ollama'];
  return raw.filter((provider) => providerAllowed(provider, requirements));
}

function modelsForProvider(provider: Exclude<LlmProviderId, 'degraded'>, requirements: LlmRequirements) {
  const priority = requirements.priority ?? 'balanced';
  const catalog = getLlmModelCatalog().filter((item) => item.provider === provider && capabilityMatches(item, requirements));
  return catalog.sort((a, b) => {
    const priorityRank = (item: LlmModelCapability) => item.priority === priority ? 0 : item.priority === 'balanced' ? 1 : 2;
    const latencyRank = (item: LlmModelCapability) => requirements.latencyClass && item.latencyClass === requirements.latencyClass ? 0 : 1;
    const costRank = (item: LlmModelCapability) => requirements.costClass && item.costClass === requirements.costClass ? 0 : 1;
    return priorityRank(a) - priorityRank(b) || latencyRank(a) - latencyRank(b) || costRank(a) - costRank(b);
  });
}

function candidateHealth(provider: Exclude<LlmProviderId, 'degraded'>, model: string): LlmCandidateHealth {
  const telemetry = telemetryFor(provider, model);
  if (telemetry.lastSuccessAt && (!telemetry.lastFailureAt || telemetry.lastSuccessAt >= telemetry.lastFailureAt)) return 'HEALTHY';
  if (telemetry.lastFailureAt) return 'RETRYABLE_DEGRADED';
  return 'UNTESTED';
}

export function getLlmOperationPlan(input: {
  task: LlmTask;
  requirements?: LlmRequirements;
  preferredProvider?: LlmProviderId;
}): LlmOperationPlan {
  const requirements = requirementsForTask(input.task, input.requirements);
  const configs = providerConfigs();
  const rejections: string[] = [];
  const baseOrder = providerOrder(input.task, requirements);
  const preferred = input.preferredProvider && input.preferredProvider !== 'degraded'
    ? input.preferredProvider
    : null;
  if (preferred && !providerAllowed(preferred, requirements)) {
    rejections.push(`preferred_provider_not_permitted:${preferred}`);
  }
  const order = preferred && providerAllowed(preferred, requirements)
    ? [preferred, ...baseOrder.filter((provider) => provider !== preferred)]
    : baseOrder;
  const candidates: LlmOperationPlan['candidates'] = [];

  for (const provider of order) {
    const config = configs.find((item) => item.id === provider);
    if (!config?.configured) {
      rejections.push(`${provider}:unconfigured`);
      continue;
    }
    const models = modelsForProvider(provider, requirements);
    if (!models.length) {
      rejections.push(`${provider}:no_model_matches_operation_requirements`);
      continue;
    }
    for (const model of models) {
      const circuit = activeCircuit(provider, model.model);
      if (circuit) {
        rejections.push(`${provider}:${model.model}:circuit_open:${circuit.reason}`);
        continue;
      }
      candidates.push({
        provider,
        model: model.model,
        health: candidateHealth(provider, model.model),
        role: model.role,
      });
    }
  }

  return {
    contract: SFI_OPERATION_MODEL_BROKER_CONTRACT,
    gate: SFI_MODEL_INDEPENDENCE_GATE,
    task: input.task,
    requirements,
    preferredProvider: preferred,
    state: candidates.length ? 'ATTEMPTABLE' : 'DEGRADED',
    candidates,
    rejections,
    boundaries: {
      modelCapability: 'MODEL_CAPABILITY_NOT_AUTHORITY',
      modelOutput: 'MODEL_OUTPUT_NOT_OBSERVATION',
      availability: 'UNAVAILABLE_NOT_AVAILABLE',
      providerPreference: 'REQUEST_NOT_AUTHORIZATION',
    },
  };
}

export function getLlmProviderStatus(): LlmProviderStatus[] {
  const configs = providerConfigs();
  const catalog = getLlmModelCatalog();
  return configs.map((config) => {
    const models = catalog.filter((item) => item.provider === config.id);
    const primary = models[0];
    const primaryTelemetry = primary ? telemetryFor(config.id, primary.model) : null;
    const primaryCircuit = primary ? activeCircuit(config.id, primary.model) : null;
    const anySuccess = models.map((item) => telemetryFor(config.id, item.model)).find((item) => Boolean(item.lastSuccessAt)) ?? null;
    const latestFailure = models
      .map((item) => telemetryFor(item.provider, item.model))
      .filter((item) => item.lastFailureAt)
      .sort((a, b) => String(b.lastFailureAt).localeCompare(String(a.lastFailureAt)))[0] ?? null;
    const anyCircuit = models.map((item) => activeCircuit(config.id, item.model)).find(Boolean) ?? null;
    const lastSuccessAt = anySuccess?.lastSuccessAt ?? null;
    const lastFailureAt = latestFailure?.lastFailureAt ?? null;
    const canaryOk = lastSuccessAt
      ? (!lastFailureAt || lastSuccessAt >= lastFailureAt)
      : lastFailureAt ? false : null;
    const state: LlmProviderStatus['state'] = !config.configured
      ? 'UNCONFIGURED'
      : anyCircuit && !lastSuccessAt
        ? 'BLOCKED'
        : canaryOk === true
          ? anyCircuit ? 'DEGRADED' : 'HEALTHY'
          : canaryOk === false
            ? 'DEGRADED'
            : 'UNTESTED';
    return {
      id: config.id,
      available: config.configured && !primaryCircuit,
      configured: config.configured,
      credentialPresent: config.configured,
      model: primary?.model ?? 'unconfigured',
      role: config.role,
      configuredBy: config.configuredBy,
      state,
      canaryOk,
      lastSuccessAt,
      lastFailureAt,
      lastCheckedAt: [primaryTelemetry?.lastCheckedAt, latestFailure?.lastCheckedAt, anySuccess?.lastCheckedAt].filter(Boolean).sort().reverse()[0] ?? null,
      lastError: latestFailure?.lastError ?? null,
      lastErrorClass: latestFailure?.lastErrorClass ?? null,
      circuitOpen: Boolean(anyCircuit),
      circuitReason: anyCircuit?.reason ?? null,
      migratedModelFrom: config.id === 'gemini'
        ? GEMINI_PRIMARY_MIGRATION
        : config.id === 'anthropic'
          ? ANTHROPIC_PRIMARY_MIGRATION
          : null,
      models: models.map((item, index) => {
        const telemetry = telemetryFor(config.id, item.model);
        const circuit = activeCircuit(config.id, item.model);
        const modelCanary = telemetry.lastSuccessAt
          ? (!telemetry.lastFailureAt || telemetry.lastSuccessAt >= telemetry.lastFailureAt)
          : telemetry.lastFailureAt ? false : null;
        return {
          ...item,
          selected: index === 0,
          canaryOk: modelCanary,
          lastSuccessAt: telemetry.lastSuccessAt,
          lastFailureAt: telemetry.lastFailureAt,
          lastError: telemetry.lastError,
          lastErrorClass: telemetry.lastErrorClass,
          circuitOpen: Boolean(circuit),
        };
      }),
    };
  });
}

export function boundedProviderTimeoutMs(providerTimeoutMs: number, deadlineAtMs?: number, nowMs = Date.now()) {
  if (!Number.isFinite(providerTimeoutMs) || providerTimeoutMs <= 0) throw new Error('PROVIDER_TIMEOUT_INVALID');
  if (deadlineAtMs === undefined) return Math.max(1, Math.trunc(providerTimeoutMs));
  if (!Number.isFinite(deadlineAtMs)) throw new Error('TRAJECTORY_DEADLINE_INVALID');
  const remainingMs = Math.trunc(deadlineAtMs - nowMs);
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.min(Math.trunc(providerTimeoutMs), remainingMs));
}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 20_000, deadlineAtMs?: number) {
  const boundedTimeout = boundedProviderTimeoutMs(timeoutMs, deadlineAtMs);
  if (boundedTimeout <= 0) throw new Error(SFI_TRAJECTORY_DEADLINE_ERROR);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new Error(deadlineAtMs !== undefined && Date.now() >= deadlineAtMs ? SFI_TRAJECTORY_DEADLINE_ERROR : 'PROVIDER_TIMEOUT')),
    boundedTimeout,
  );
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const message = json && typeof json === 'object' && 'error' in json
        ? JSON.stringify((json as { error: unknown }).error).slice(0, 320)
        : `http_${response.status}`;
      // Preserve only bounded, allowlisted rate-limit metadata. Never record
      // arbitrary headers, credentials, request bodies, or provider responses.
      const safeHttpFields = [`http_status=${response.status}`];
      const headers = [
        ['retry-after', 'retry_after'],
        ['x-ratelimit-remaining-requests', 'remaining_requests'],
        ['x-ratelimit-remaining-tokens', 'remaining_tokens'],
        ['x-ratelimit-reset-requests', 'reset_requests'],
        ['x-ratelimit-reset-tokens', 'reset_tokens'],
      ] as const;
      for (const [header, field] of headers) {
        const value = response.headers.get(header)?.trim();
        if (value && /^[0-9][0-9A-Za-z.:+-]{0,47}$/.test(value)) {
          safeHttpFields.push(`${field}=${value}`);
        }
      }
      // Keep the original error message for existing circuit classification.
      // Metadata is observational only: no retry, cost or routing change.
      throw new ProviderHttpError(message, safeHttpFields.join(';'));
    }
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

async function callProvider(config: ProviderConfig, model: string, input: {
  task: LlmTask;
  system: string;
  prompt: string;
  maxTokens: number;
  structuredOutput: boolean;
  deadlineAtMs?: number;
}): Promise<{ result: string; usage: Record<string, unknown> | null }> {
  if (config.id === 'openai') {
    const json = await fetchJson('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: input.system }, { role: 'user', content: input.prompt }],
        temperature: 0.2,
        max_tokens: input.maxTokens,
        ...(input.structuredOutput ? { response_format: { type: 'json_object' } } : {}),
      }),
    }, 20_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const choices = Array.isArray(record.choices) ? record.choices as Array<Record<string, unknown>> : [];
    const message = choices[0]?.message as Record<string, unknown> | undefined;
    return { result: typeof message?.content === 'string' ? message.content : '', usage: record.usage as Record<string, unknown> | null ?? null };
  }

  if (config.id === 'anthropic') {
    const json = await fetchJson('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': String(config.apiKey), 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        max_tokens: input.maxTokens,
        system: input.system,
        messages: [{ role: 'user', content: input.prompt }],
      }),
    }, 20_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const content = Array.isArray(record.content) ? record.content as Array<Record<string, unknown>> : [];
    return { result: content.map((item) => typeof item.text === 'string' ? item.text : '').join('\n').trim(), usage: record.usage as Record<string, unknown> | null ?? null };
  }

  if (config.id === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(String(config.apiKey))}`;
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: input.maxTokens,
      ...(input.structuredOutput ? { responseMimeType: 'application/json' } : {}),
    };
    const json = await fetchJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.system }] },
        contents: [{ role: 'user', parts: [{ text: input.prompt }] }],
        generationConfig,
      }),
    }, 35_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const candidates = Array.isArray(record.candidates) ? record.candidates as Array<Record<string, unknown>> : [];
    const content = candidates[0]?.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts as Array<Record<string, unknown>> : [];
    return { result: parts.map((item) => typeof item.text === 'string' ? item.text : '').join('\n').trim(), usage: record.usageMetadata as Record<string, unknown> | null ?? null };
  }

  if (config.id === 'groq') {
    const isGptOss = model.startsWith('openai/gpt-oss-');
    const isCompound = model.startsWith('groq/compound');
    const json = await fetchJson('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: input.system }, { role: 'user', content: input.prompt }],
        ...(!isCompound ? { temperature: 0.2 } : {}),
        max_completion_tokens: Math.min(input.maxTokens, isCompound ? 8192 : 65_536),
        ...(input.structuredOutput ? { response_format: { type: 'json_object' } } : {}),
        ...(isGptOss ? { include_reasoning: false, reasoning_effort: input.task === 'fast_classification' ? 'low' : 'medium' } : {}),
      }),
    }, isCompound ? 30_000 : 15_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const choices = Array.isArray(record.choices) ? record.choices as Array<Record<string, unknown>> : [];
    const message = choices[0]?.message as Record<string, unknown> | undefined;
    return { result: typeof message?.content === 'string' ? message.content : '', usage: record.usage as Record<string, unknown> | null ?? null };
  }

  if (config.id === 'ollama') {
    const base = String(config.baseUrl).replace(/\/$/, '');
    const json = await fetchJson(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        // Ollama native /api/chat supports JSON mode; the existing SFI schema validator remains authoritative.
        ...(input.structuredOutput ? { format: 'json' } : {}),
        messages: [{ role: 'system', content: input.system }, { role: 'user', content: input.prompt }],
      }),
    }, 18_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const message = record.message as Record<string, unknown> | undefined;
    return { result: typeof message?.content === 'string' ? message.content : '', usage: { eval_count: record.eval_count, prompt_eval_count: record.prompt_eval_count } };
  }

  if (config.id === 'huggingface') {
    const json = await fetchJson('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: input.system }, { role: 'user', content: input.prompt }],
        temperature: 0.2,
        max_tokens: input.maxTokens,
        stream: false,
      }),
    }, 25_000, input.deadlineAtMs);
    const record = json as Record<string, unknown>;
    const choices = Array.isArray(record.choices) ? record.choices as Array<Record<string, unknown>> : [];
    const message = choices[0]?.message as Record<string, unknown> | undefined;
    return { result: typeof message?.content === 'string' ? message.content : '', usage: record.usage as Record<string, unknown> | null ?? null };
  }

  return { result: '', usage: null };
}

function operationTelemetry(attempts: LlmProviderAttemptTelemetry[]): LlmRouterTelemetry {
  const last = attempts[attempts.length - 1];
  if (!last) {
    return {
      provider: null,
      model: null,
      usage: null,
      latency_ms: null,
      source: 'NOT_AVAILABLE',
      attempts: [],
    };
  }
  const cumulativeUsage: Record<string, unknown> | null = attempts.length === 1
    ? last.usage
    : {
        sfi_operation_provider_attempts: attempts.map((attempt) => ({
          provider: attempt.provider,
          model: attempt.model,
          usage: attempt.usage,
          latency_ms: attempt.latency_ms,
          source: attempt.source,
          semantic_disposition: attempt.semanticDisposition,
        })),
      };
  return {
    provider: last.provider,
    model: last.model,
    usage: cumulativeUsage,
    latency_ms: attempts.reduce((sum, attempt) => sum + attempt.latency_ms, 0),
    source: last.source,
    attempts: attempts.map((attempt) => ({ ...attempt, usage: attempt.usage ? { ...attempt.usage } : null })),
  };
}

export async function runLlmTask(input: {
  task: LlmTask;
  system?: string;
  prompt: string;
  fallbackResult: string;
  preferredProvider?: LlmProviderId;
  requirements?: LlmRequirements;
  maxTokens?: number;
  maxProviderAttempts?: number;
  deadlineAtMs?: number;
}): Promise<LlmRouterResult> {
  const started = Date.now();
  const configs = providerConfigs();
  const warnings: string[] = [];
  if (ANTHROPIC_PRIMARY_MIGRATION) warnings.push(`anthropic_model_migrated:${ANTHROPIC_PRIMARY_MIGRATION}->${DEFAULTS.anthropic}`);
  if (GEMINI_PRIMARY_MIGRATION) warnings.push(`gemini_model_migrated:${GEMINI_PRIMARY_MIGRATION}->${DEFAULTS.gemini}`);
  const operationPlan = getLlmOperationPlan({
    task: input.task,
    requirements: input.requirements,
    preferredProvider: input.preferredProvider,
  });
  const maxAttempts = Math.max(1, Math.min(10, input.maxProviderAttempts ?? 4));
  let attempts = 0;
  const attemptTelemetry: LlmProviderAttemptTelemetry[] = [];
  let terminalTelemetry = operationTelemetry(attemptTelemetry);

  for (const candidate of operationPlan.candidates) {
    if (attempts >= maxAttempts) break;
    if (input.deadlineAtMs !== undefined && Date.now() >= input.deadlineAtMs) {
      warnings.push('trajectory_deadline_reached');
      break;
    }
    const config = configs.find((item) => item.id === candidate.provider && item.configured);
    if (!config) {
      warnings.push(`${candidate.provider}_became_unconfigured`);
      continue;
    }
    const circuit = activeCircuit(candidate.provider, candidate.model);
    if (circuit) {
      warnings.push(`${candidate.provider}:${candidate.model}_circuit_open:${circuit.reason}`);
      continue;
    }
    attempts += 1;
    const attemptStarted = Date.now();
    try {
      const output = await callProvider(config, candidate.model, {
        task: input.task,
        system: input.system ?? 'You are an SFI operational agent. Return concise, evidence-bound analysis. Do not claim external facts unless provided in context.',
        prompt: input.prompt,
        maxTokens: input.maxTokens ?? 700,
        structuredOutput: operationPlan.requirements.structuredOutput === true,
        deadlineAtMs: input.deadlineAtMs,
      });
      const latency = Date.now() - attemptStarted;
      const deadlineReached = input.deadlineAtMs !== undefined && Date.now() >= input.deadlineAtMs;
      const semanticAccepted = Boolean(output.result.trim());
      attemptTelemetry.push({
        provider: config.id,
        model: candidate.model,
        usage: output.usage,
        latency_ms: latency,
        source: 'PROVIDER_RESPONSE',
        semanticDisposition: deadlineReached ? 'DEADLINE_REJECTED' : semanticAccepted ? 'ACCEPTED' : 'REJECTED_EMPTY',
      });
      terminalTelemetry = operationTelemetry(attemptTelemetry);
      if (deadlineReached) {
        warnings.push('trajectory_deadline_reached');
        break;
      }
      if (semanticAccepted) {
        markModelSuccess(config.id, candidate.model, latency);
        return {
          ok: true,
          provider: config.id,
          model: candidate.model,
          task: input.task,
          result: output.result.trim(),
          warnings,
          usage: output.usage,
          latency_ms: Date.now() - started,
          telemetry: terminalTelemetry,
          operationPlan,
        };
      }
      const reason = markModelFailure(config.id, candidate.model, 'empty_result', latency);
      warnings.push(`${config.id}:${candidate.model}_empty_result:${reason}`);
    } catch (error) {
      const latency = Date.now() - attemptStarted;
      const message = error instanceof Error ? error.message : 'unknown';
      const deadlineReached = (input.deadlineAtMs !== undefined && Date.now() >= input.deadlineAtMs)
        || message.includes(SFI_TRAJECTORY_DEADLINE_ERROR);
      attemptTelemetry.push({
        provider: config.id,
        model: candidate.model,
        usage: null,
        latency_ms: latency,
        source: 'PROVIDER_ATTEMPT',
        semanticDisposition: deadlineReached ? 'DEADLINE_REJECTED' : 'FAILED',
      });
      terminalTelemetry = operationTelemetry(attemptTelemetry);
      if (deadlineReached) {
        warnings.push('trajectory_deadline_reached');
        break;
      }
      const reason = markModelFailure(config.id, candidate.model, message, latency, error instanceof ProviderHttpError ? error.safeHttpDiagnostic : null);
      warnings.push(`${config.id}:${candidate.model}_failed:${reason}`);
      // The existing warnings receipt is persisted by World hypothesis retries.
      // Only bounded allowlisted HTTP metadata is exposed; no raw headers or keys.
      if (error instanceof ProviderHttpError) {
        warnings.push(`${config.id}:${candidate.model}_http_diagnostic:${error.safeHttpDiagnostic}`);
      }
    }
  }

  const degradedPlan: LlmOperationPlan = {
    ...operationPlan,
    state: 'DEGRADED',
    rejections: [
      ...operationPlan.rejections,
      ...(operationPlan.candidates.length ? ['all_attempted_or_eligible_candidates_unavailable'] : ['no_eligible_candidate']),
    ],
  };
  return {
    ok: false,
    provider: 'degraded',
    model: 'unavailable',
    task: input.task,
    result: '',
    warnings: [...(warnings.length ? warnings : operationPlan.rejections.length ? operationPlan.rejections : ['no_llm_provider_available']), 'synthetic_fallback_suppressed'],
    usage: null,
    latency_ms: Date.now() - started,
    telemetry: terminalTelemetry,
    operationPlan: degradedPlan,
  };
}

export async function probeLlmProviders(input: { provider?: Exclude<LlmProviderId, 'degraded'>; includeAllModels?: boolean } = {}) {
  const configs = providerConfigs().filter((config) => config.configured && (!input.provider || config.id === input.provider));
  const catalog = getLlmModelCatalog();
  const results: Array<{ provider: string; model: string; ok: boolean; error: string | null }> = [];
  for (const config of configs) {
    const candidates = catalog.filter((item) => item.provider === config.id);
    const models = input.includeAllModels ? candidates : candidates.slice(0, 1);
    for (const candidate of models) {
      const started = Date.now();
      try {
        const output = await callProvider(config, candidate.model, {
          task: 'fast_classification',
          system: 'SFI provider canary. Return exactly OK.',
          prompt: 'OK',
          maxTokens: 8,
          structuredOutput: false,
        });
        if (!output.result.trim()) throw new Error('empty_canary_result');
        markModelSuccess(config.id, candidate.model, Date.now() - started);
        results.push({ provider: config.id, model: candidate.model, ok: true, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        markModelFailure(config.id, candidate.model, message, Date.now() - started, error instanceof ProviderHttpError ? error.safeHttpDiagnostic : null);
        results.push({ provider: config.id, model: candidate.model, ok: false, error: message.slice(0, 240) });
      }
    }
  }
  return { ok: results.length > 0 && results.every((item) => item.ok), checkedAt: new Date().toISOString(), results, providers: getLlmProviderStatus() };
}

function normalizeEmbedding(value: unknown): number[] | null {
  if (Array.isArray(value) && value.every((item) => typeof item === 'number')) return value as number[];
  if (Array.isArray(value) && Array.isArray(value[0])) {
    const rows = value.filter((row): row is number[] => Array.isArray(row) && row.every((item) => typeof item === 'number'));
    if (!rows.length) return null;
    const width = rows[0].length;
    return Array.from({ length: width }, (_, index) => rows.reduce((sum, row) => sum + (row[index] ?? 0), 0) / rows.length);
  }
  return null;
}

export async function createEmbedding(input: string): Promise<EmbeddingResult> {
  const started = Date.now();
  const configs = providerConfigs();
  const warnings: string[] = [];
  const openai = configs.find((item) => item.id === 'openai' && item.configured);
  if (openai && !activeCircuit('openai', DEFAULTS.openaiEmbedding)) {
    const attemptStarted = Date.now();
    try {
      const json = await fetchJson('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openai.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DEFAULTS.openaiEmbedding, input }),
      }, 12_000);
      markModelSuccess('openai', DEFAULTS.openaiEmbedding, Date.now() - attemptStarted);
      const data = Array.isArray((json as Record<string, unknown>).data) ? (json as Record<string, unknown>).data as Array<Record<string, unknown>> : [];
      return { ok: true, provider: 'openai', model: DEFAULTS.openaiEmbedding, embedding: normalizeEmbedding(data[0]?.embedding), warnings, latency_ms: Date.now() - started };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown';
      const reason = markModelFailure('openai', DEFAULTS.openaiEmbedding, message, Date.now() - attemptStarted, error instanceof ProviderHttpError ? error.safeHttpDiagnostic : null);
      warnings.push(`openai_embedding_failed:${reason}`);
    }
  }

  const hf = configs.find((item) => item.id === 'huggingface' && item.configured);
  if (hf && !activeCircuit('huggingface', DEFAULTS.huggingfaceEmbedding)) {
    const attemptStarted = Date.now();
    try {
      const json = await fetchJson(`https://api-inference.huggingface.co/models/${DEFAULTS.huggingfaceEmbedding}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${hf.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs: input }),
      }, 15_000);
      markModelSuccess('huggingface', DEFAULTS.huggingfaceEmbedding, Date.now() - attemptStarted);
      return { ok: true, provider: 'huggingface', model: DEFAULTS.huggingfaceEmbedding, embedding: normalizeEmbedding(json), warnings, latency_ms: Date.now() - started };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown';
      const reason = markModelFailure('huggingface', DEFAULTS.huggingfaceEmbedding, message, Date.now() - attemptStarted, error instanceof ProviderHttpError ? error.safeHttpDiagnostic : null);
      warnings.push(`huggingface_embedding_failed:${reason}`);
    }
  }

  const ollama = configs.find((item) => item.id === 'ollama' && item.configured);
  if (ollama && !activeCircuit('ollama', DEFAULTS.ollamaEmbedding)) {
    const attemptStarted = Date.now();
    try {
      const base = String(ollama.baseUrl).replace(/\/$/, '');
      const json = await fetchJson(`${base}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DEFAULTS.ollamaEmbedding, prompt: input }),
      }, 12_000);
      markModelSuccess('ollama', DEFAULTS.ollamaEmbedding, Date.now() - attemptStarted);
      return { ok: true, provider: 'ollama', model: DEFAULTS.ollamaEmbedding, embedding: normalizeEmbedding((json as Record<string, unknown>).embedding), warnings, latency_ms: Date.now() - started };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown';
      const reason = markModelFailure('ollama', DEFAULTS.ollamaEmbedding, message, Date.now() - attemptStarted, error instanceof ProviderHttpError ? error.safeHttpDiagnostic : null);
      warnings.push(`ollama_embedding_failed:${reason}`);
    }
  }

  return { ok: false, provider: 'degraded', model: 'unavailable', embedding: null, warnings: warnings.length ? warnings : ['no_embedding_provider_available'], latency_ms: Date.now() - started };
}
