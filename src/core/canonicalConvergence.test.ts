import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { readCanonicalGraphState } from './graph/canonicalGraph';
import { buildInstitutionalEntityGraph } from './entity-graph/entityGraph';
import { buildEntityContext, collectEntityTimeline, resolveEntityTrajectory } from './entity-graph/entityContext';
import { buildFrictionField } from '../methods/frictionFieldEngine';
import { buildAttractorScorecard } from '../methods/attractorManagement';
import { buildInstitutionalTomography } from '../methods/tomography';

// These tests exercise genuine unavailable-source handling, never production.
const dbKeys = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const;
const saved = dbKeys.map((key) => process.env[key]);
before(() => { for (const key of dbKeys) delete process.env[key]; });
after(() => { dbKeys.forEach((key, i) => { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i]; }); });

test('canonical graph reports unavailable operational and primary reads explicitly', async () => {
  const graph = await readCanonicalGraphState('shared');
  assert.equal(graph.sourceState, 'degraded');
  assert.equal(graph.readPlane, 'PROJECTION');
  assert.match(graph.degradedReason ?? '', /operational_projection_unavailable/);
  assert.match(graph.degradedReason ?? '', /graph_store_read_failed/);
});

test('canonical convergence services produce a shared institutional graph and context', async () => {
  const graph = await buildInstitutionalEntityGraph({ entityId: 'case-001', entityType: 'PHENOMENON', label: 'Tensión de coordinación' });
  assert.ok(Array.isArray(graph.nodes));
  assert.ok(Array.isArray(graph.edges));

  const context = await buildEntityContext(graph, 'case-001');
  assert.ok(Array.isArray(context.entitySummary));
  assert.ok(Array.isArray(context.graphSnapshot.nodes));

  const timeline = collectEntityTimeline(context);
  assert.ok(Array.isArray(timeline));

  const trajectory = resolveEntityTrajectory(context);
  assert.ok(Array.isArray(trajectory));
});

test('friction, attractor and tomography layers expose evidence-bound institutional diagnostics', async () => {
  const field = await buildFrictionField();
  assert.ok(field.topFriction === null || Number.isFinite(field.topFriction));
  assert.ok(field.nodes.every((node) => Number.isFinite(node.value)));

  const scorecard = await buildAttractorScorecard();
  assert.equal(scorecard.knowledgeVelocity, null);
  assert.equal(scorecard.authorityScore, null);
  assert.equal(scorecard.memoryGrowth, null);
  assert.equal(scorecard.predictionAccuracy, null);
  assert.equal(scorecard.attractorDistance, null);
  assert.equal(scorecard.evidenceCoverage, null);
  assert.match(scorecard.summary, /no disponible/i);

  const tomography = await buildInstitutionalTomography();
  assert.equal(typeof tomography.system, 'string');
  assert.ok(Array.isArray(tomography.sections));
});
