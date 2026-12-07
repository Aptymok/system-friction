import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const calibration = read('src/lib/world-observatory/hypothesisCalibration.ts');
const adjudication = read('src/lib/world-observatory/historicalHypothesisAdjudication.ts');
const route = read('src/app/api/cron/world-observatory/route.ts');
const workflow = read('.github/workflows/worldspect-cron.yml');
const providerRouter = read('src/lib/ai/providerRouter.ts');

assert.ok(calibration.includes("from('world_friction_readings')"), 'historical assessment must read persisted friction measurements');
assert.ok(calibration.includes("value !== null && value !== undefined && value !== ''"), 'missing metric values must never be coerced to zero');
assert.ok(calibration.includes('legacy-frozen-signal-adjudication+domain-friction-audit-v2'), 'corrected evaluator version must be distinguishable from the earlier incomplete pass');
assert.ok(calibration.includes('snapshotTime <= evaluatedAt + 120_000'), 'prior blocked snapshots must tolerate the evaluator start-time offset while remaining bounded');
assert.ok(calibration.includes('filterLegacyDomainObservations'), 'historical evidence must be scoped to declared affected systems');
assert.ok(calibration.includes('sampleLegacyEvidenceRows'), 'bounded evidence sampling must be explicit');
assert.ok(calibration.includes('WORLD_HYPOTHESIS_OUTCOME_HISTORICAL_READJUDICATED'), 'successful outcome changes must write a post-state audit event');
assert.ok(calibration.includes('sourceObservationIds: linked'), 'audit event must preserve exact linked source observation IDs');
assert.ok(calibration.includes('frictionReadingIds: linkedFrictionReadingIds'), 'audit event must preserve exact linked friction reading IDs');
assert.ok(calibration.includes('batchId: input.batchId ?? null'), 'audit lineage must carry the triggering batch id');
assert.ok(calibration.includes('learningEventIds: []'), 'legacy readjudication must return an explicit empty Learning Event list');
assert.ok(adjudication.includes('unresolvedContradictions'), 'positive legacy classifications must rule out frozen contradiction signals with evidence');
assert.ok(route.includes('body.batchId'), 'manual readjudication route must accept batch lineage');
assert.ok(route.includes('auditEventIds.length === hypothesisIds.length'), 'manual route must require one audit event per completed target');
assert.ok(route.includes('learningEventIds.length === 0'), 'manual legacy route must not create Learning Events');
assert.ok(workflow.includes('batch_id'), 'trigger file must carry batch lineage');
assert.ok(workflow.includes('TARGETS_JSON="$payload"'), 'audit verification must receive the exact target list from the request payload');
assert.ok(workflow.includes('const ids = Array.isArray(targets.hypothesisIds)'), 'audit verification must compare against the parsed target list');
assert.ok(workflow.includes('JSON.stringify({ hypothesisIds: ids, batchId })'), 'workflow must pass batch lineage to the route');
assert.ok(workflow.includes('auditEventIds.length !== ids.length'), 'workflow must verify one audit event per target');
assert.ok(workflow.includes('learningEventIds.length !== 0'), 'workflow must reject retrospective Learning Events');
const jsonObjectModes = providerRouter.match(/input\.structuredOutput\s*\?\s*\{\s*response_format:\s*\{\s*type:\s*'json_object'/g) ?? [];
assert.equal(jsonObjectModes.length, 2, 'OpenAI and Groq must activate JSON mode for structuredOutput tasks');
assert.ok(providerRouter.includes("responseMimeType: 'application/json'"), 'Gemini must activate JSON MIME mode for structuredOutput tasks');

assert.ok(workflow.includes('const notVisible = []'), 'bounded public World visibility must track targets outside its top-N feed');
assert.ok(workflow.includes('notVisible.push(id)'), 'targets outside the public feed must be recorded as not observed, not treated as persistence failures');
assert.ok(workflow.includes("NOT_OBSERVED_WITHIN_BOUNDED_PUBLIC_FEED"), 'public visibility reporting must distinguish bounded non-visibility from failed persistence');
assert.ok(!workflow.includes("console.error('PUBLIC_WORLD_TARGET_MISSING'"), 'bounded public feed must not fail solely because an older target is outside its top-N window');

console.log(JSON.stringify({
  ok: true,
  contract: 'SFI-WORLD-HISTORICAL-READJUDICATION-AUDIT-1.0',
  domainScopedObservations: true,
  frictionReadingsIncluded: true,
  sourceObservationIdsLinked: true,
  postStateAuditPerTarget: true,
  batchIdPropagated: true,
  legacyLearningEvents: 0,
  structuredOutputProviders: ['openai', 'gemini', 'groq'],
}, null, 2));
