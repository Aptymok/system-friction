import 'server-only';

import { runLlmTask } from '@/integrations/ai/providerRouter';
import { clamp01 } from '@/methods/math';
import { recordAuditEvent } from '@/root/system/audit/server';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { WORLD_METHODOLOGY_VERSION } from './worldCycle';
import {
  classifyHypothesisTestContract,
  parseCriterionResults,
  parseHypothesisTestContract,
  type HypothesisCriterionResult,
} from './hypothesisTestContract';
import {
  buildLegacyFrozenSignals,
  classifyLegacyFrozenSignals,
  filterLegacyCriterionEvidence,
  filterLegacyDomainObservations,
  sampleLegacyEvidenceRows,
} from './historicalHypothesisAdjudication';

type Row = Record<string, unknown>;

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function strings(value: unknown, max = 100): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim()))].slice(0, max)
    : [];
}

function text(value: unknown, max = 6000): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function metricSummary(rows: Row[], key: string) {
  const values = rows
    .map((item) => item[key])
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(Number)
    .filter(Number.isFinite);
  return {
    count: values.length,
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    mean: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
  };
}

function parseAssessment(value: string) {
  try {
    const clean = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = row(JSON.parse(clean));
    const rawConfidence = Number(parsed.confidenceAfter);
    return {
      criterionResults: parseCriterionResults(parsed.criterionResults),
      retainedAssumptions: strings(parsed.retainedAssumptions, 40),
      rejectedAssumptions: strings(parsed.rejectedAssumptions, 40),
      missingVariables: strings(parsed.missingVariables, 40),
      mechanismAssessment: text(parsed.mechanismAssessment, 5000),
      confidenceAfter: Number.isFinite(rawConfidence) ? clamp01(rawConfidence > 1 ? rawConfidence / 100 : rawConfidence) : null,
    };
  } catch {
    return null;
  }
}

function relevantEvidenceIds(results: HypothesisCriterionResult[], available: Set<string>) {
  return [...new Set(results.flatMap((result) => result.evidenceIds).filter((id) => available.has(id)))];
}

export async function runWorldCalibrationCycle(input: {
  hypothesisIds?: string[];
  allowHistoricalReevaluation?: boolean;
  batchId?: string | null;
} = {}) {
  const db = createServiceSupabaseClient();
  const now = new Date().toISOString();
  const ids = [...new Set((input.hypothesisIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 20);
  const allowedStatuses = input.allowHistoricalReevaluation
    ? ['OPEN', 'AWAITING_OUTCOME', 'INCONCLUSIVE']
    : ['OPEN', 'AWAITING_OUTCOME'];
  let hypothesisQuery = db.from('world_hypotheses').select('*');
  if (ids.length && input.allowHistoricalReevaluation) {
    hypothesisQuery = hypothesisQuery.in('id', ids);
  } else {
    hypothesisQuery = hypothesisQuery.in('status', allowedStatuses).lte('validation_ends_at', now);
    if (ids.length) hypothesisQuery = hypothesisQuery.in('id', ids);
  }

  const { data: hypothesisRows, error } = await hypothesisQuery.limit(100);
  if (error) return {
    ok: false,
    calibrated: 0,
    reopened: 0,
    attempted: 0,
    targeted: ids,
    matchedIds: [],
    calibratedIds: [],
    warnings: [`hypothesis_read:${error.message}`],
    error: error.message,
    generatedAt: now,
  };

  const hypotheses = hypothesisRows ?? [];
  const matchedIds = hypotheses.map((hypothesis) => String(hypothesis.id));
  if (ids.length && input.allowHistoricalReevaluation) {
    const matched = new Set(matchedIds);
    const missingIds = ids.filter((id) => !matched.has(id));
    const supersedableLegacyIds = new Set<string>();
    if (input.allowHistoricalReevaluation) {
      const [outcomesResult, snapshotsResult] = await Promise.all([
        db.from('world_hypothesis_outcomes')
          .select('hypothesis_id,classification,evaluator_version,evaluated_at')
          .in('hypothesis_id', ids),
        db.from('sfi_audit_events')
          .select('target_id,before_state,created_at')
          .eq('action', 'WORLD_HYPOTHESIS_OUTCOME_PRE_READJUDICATION_SNAPSHOT')
          .in('target_id', ids)
          .order('created_at', { ascending: false }),
      ]);
      if (outcomesResult.error || snapshotsResult.error) {
        const reason = outcomesResult.error?.message ?? snapshotsResult.error?.message ?? 'readjudication_lineage_unavailable';
        return {
          ok: false,
          calibrated: 0,
          reopened: 0,
          attempted: 0,
          targeted: ids,
          matchedIds,
          calibratedIds: [],
          warnings: ['historical_readjudication_lineage_read:' + reason],
          generatedAt: now,
          rule: 'Historical re-readjudication fails closed unless prior outcome and audit lineage can be inspected.',
        };
      }
      const legacyV1Evaluator = WORLD_METHODOLOGY_VERSION + '+legacy-frozen-signal-adjudication';
      const outcomeById = new Map<string, Row>();
      for (const item of (outcomesResult.data ?? []) as Row[]) {
        outcomeById.set(String(item.hypothesis_id ?? ''), item);
      }
      for (const snapshot of (snapshotsResult.data ?? []) as Row[]) {
        const targetId = String(snapshot.target_id ?? '');
        const outcome = outcomeById.get(targetId);
        if (!outcome || String(outcome.evaluator_version ?? '') !== legacyV1Evaluator) continue;
        const before = row(snapshot.before_state);
        const priorOutcome = row(before.outcome);
        const snapshotTime = Date.parse(String(snapshot.created_at ?? ''));
        const evaluatedAt = Date.parse(String(outcome.evaluated_at ?? ''));
        if (
          priorOutcome.classification === 'BLOCKED_ASSESSMENT_ENGINE'
          && Number.isFinite(snapshotTime)
          && Number.isFinite(evaluatedAt)
          && snapshotTime <= evaluatedAt + 120_000
        ) {
          supersedableLegacyIds.add(targetId);
        }
      }
    }
    const supersedableStatuses = ['VALIDATED', 'PARTIALLY_VALIDATED', 'CONTRADICTED'];
    const ineligibleStatusIds = hypotheses
      .filter((hypothesis) => {
        const status = String(hypothesis.status ?? '');
        const id = String(hypothesis.id);
        return !allowedStatuses.includes(status)
          && !(input.allowHistoricalReevaluation && supersedableStatuses.includes(status) && supersedableLegacyIds.has(id));
      })
      .map((hypothesis) => String(hypothesis.id));
    const futureWindowIds = hypotheses
      .filter((hypothesis) => {
        const validationEnd = Date.parse(String(hypothesis.validation_ends_at ?? ''));
        return !Number.isFinite(validationEnd) || validationEnd > Date.parse(now);
      })
      .map((hypothesis) => String(hypothesis.id));
    const testContractIds = hypotheses
      .filter((hypothesis) => {
        const predictedTrajectory = row(hypothesis.predicted_trajectory);
        return Boolean(parseHypothesisTestContract(predictedTrajectory.testContract));
      })
      .map((hypothesis) => String(hypothesis.id));

    const targetWarnings = [
      ...missingIds.map((id) => `historical_readjudication_target_missing:${id}`),
      ...ineligibleStatusIds.map((id) => `historical_readjudication_status_not_allowed:${id}`),
      ...futureWindowIds.map((id) => `historical_readjudication_window_not_closed:${id}`),
      ...testContractIds.map((id) => `historical_readjudication_test_contract_not_allowed:${id}`),
    ];
    if (targetWarnings.length) {
      return {
        ok: false,
        calibrated: 0,
        reopened: 0,
        attempted: 0,
        targeted: ids,
        matchedIds,
        calibratedIds: [],
        warnings: targetWarnings,
        generatedAt: now,
        rule: 'Historical manual readjudication is legacy-only and fail-closed: every requested target must exist, have a closed validation window and have no preregistered test contract. Previously adjudicated VALIDATED/PARTIALLY_VALIDATED/CONTRADICTED targets are eligible only when their legacy evaluator version and prior BLOCKED_ASSESSMENT_ENGINE snapshot are verified.',
      };
    }
  }

  let calibrated = 0;
  let reopened = 0;
  let attempted = 0;
  const calibratedIds: string[] = [];
  const auditEventIds: string[] = [];
  const warnings: string[] = [];

  for (const hypothesis of hypotheses) {
    const predictedTrajectory = row(hypothesis.predicted_trajectory);
    const hypothesisSystems = strings(predictedTrajectory.affectedSystems, 100);
    const testContract = parseHypothesisTestContract(predictedTrajectory.testContract);
    const priorConfidence = clamp01(Number(hypothesis.current_confidence ?? hypothesis.initial_confidence ?? 0.5));

    if (input.allowHistoricalReevaluation && !hypothesisSystems.length) {
      warnings.push('legacy_domain_scope_missing:' + String(hypothesis.id));
      continue;
    }

    let laterQuery = db.from('world_source_observations')
      .select('id,source_id,source_family,publisher,title,summary,affected_systems,actors,observed_at,released_at,fetched_at,confidence,source_url,payload')
      .gt('fetched_at', hypothesis.cutoff_at)
      .gte('fetched_at', hypothesis.validation_starts_at)
      .lte('fetched_at', hypothesis.validation_ends_at);
    if (input.allowHistoricalReevaluation) {
      laterQuery = laterQuery.overlaps('affected_systems', hypothesisSystems);
    }
    const { data: later, error: laterError } = await laterQuery
      .order('fetched_at', { ascending: true })
      .limit(400);
    if (laterError) {
      warnings.push(`return_observation_read:${laterError.message}`);
      continue;
    }

    const evidenceRows = (later ?? []) as Row[];
    const availableEvidenceIds = new Set(evidenceRows.map((item) => String(item.id ?? '')).filter(Boolean));

    if (!testContract) {
      attempted += 1;
      const legacyDomainRows = input.allowHistoricalReevaluation
        ? filterLegacyDomainObservations(evidenceRows, hypothesisSystems)
        : evidenceRows;
      if (input.allowHistoricalReevaluation && !legacyDomainRows.length) {
        warnings.push('legacy_domain_observations_missing:' + String(hypothesis.id));
        continue;
      }
      const promptEvidenceRows = input.allowHistoricalReevaluation
        ? sampleLegacyEvidenceRows(legacyDomainRows, 80)
        : legacyDomainRows;
      const promptEvidenceIds = new Set(promptEvidenceRows.map((item) => String(item.id ?? '')).filter(Boolean));
      const assessmentEvidenceIds = input.allowHistoricalReevaluation ? promptEvidenceIds : availableEvidenceIds;

      let frictionRows: Row[] = [];
      if (input.allowHistoricalReevaluation && legacyDomainRows.length) {
        const domainObservationIds = legacyDomainRows.map((item) => String(item.id ?? '')).filter(Boolean);
        const { data: frictionData, error: frictionError } = await db.from('world_friction_readings')
          .select('id,observation_id,methodology_version,systemic_friction,interaction_density,friction_gradient,systemic_coherence,created_at')
          .in('observation_id', domainObservationIds)
          .order('created_at', { ascending: false })
          .limit(400);
        if (frictionError) {
          warnings.push('legacy_friction_reading_read:' + String(hypothesis.id) + ':' + frictionError.message);
          continue;
        }
        const latestByObservation = new Map<string, Row>();
        for (const reading of (frictionData ?? []) as Row[]) {
          const observationId = String(reading.observation_id ?? '');
          if (observationId && !latestByObservation.has(observationId)) latestByObservation.set(observationId, reading);
        }
        frictionRows = [...latestByObservation.values()];
      }
      const promptFrictionRows = frictionRows.filter((reading) =>
        promptEvidenceIds.has(String(reading.observation_id ?? '')),
      );
      const frictionMetricSummary = {
        systemicFriction: metricSummary(frictionRows, 'systemic_friction'),
        interactionDensity: metricSummary(frictionRows, 'interaction_density'),
        frictionGradient: metricSummary(frictionRows, 'friction_gradient'),
        systemicCoherence: metricSummary(frictionRows, 'systemic_coherence'),
      };

      let priorOutcome: Row | null = null;
      if (input.allowHistoricalReevaluation) {
        const { data: priorOutcomeData, error: priorOutcomeError } = await db
          .from('world_hypothesis_outcomes')
          .select('*')
          .eq('hypothesis_id', hypothesis.id)
          .maybeSingle();
        if (priorOutcomeError) {
          warnings.push('legacy_prior_outcome_read:' + String(hypothesis.id) + ':' + priorOutcomeError.message);
          continue;
        }
        priorOutcome = priorOutcomeData ? row(priorOutcomeData) : null;
        if (priorOutcome) {
          try {
            await recordAuditEvent({
              actorId: null,
              action: 'WORLD_HYPOTHESIS_OUTCOME_PRE_READJUDICATION_SNAPSHOT',
              targetType: 'world_hypothesis',
              targetId: String(hypothesis.id),
              before: {
                hypothesisStatus: hypothesis.status,
                outcome: priorOutcome,
              },
              after: {
                intendedStatus: 'AWAITING_OUTCOME',
                intendedOperation: 'HISTORICAL_READJUDICATION',
              },
              context: {
                batchId: input.batchId ?? null,
                source: 'world_hypothesis_outcomes',
                reason: 'HISTORICAL_READJUDICATION',
                epistemicClass: 'RECORD',
                lineageRule: 'Preserve the prior hypothesis/outcome projection before any historical readjudication mutation.',
              },
            });
          } catch (auditError) {
            warnings.push('legacy_prior_outcome_audit:' + String(hypothesis.id) + ':' + (auditError instanceof Error ? auditError.message : String(auditError)));
            continue;
          }
        }
      }

      const restorePriorClosedStatus = async () => {
        const priorClassification = String(priorOutcome?.classification ?? '');
        if (!input.allowHistoricalReevaluation || priorClassification !== 'INCONCLUSIVE') return;
        const { error: restoreError } = await db.from('world_hypotheses')
          .update({ status: 'INCONCLUSIVE' })
          .eq('id', hypothesis.id)
          .eq('status', 'AWAITING_OUTCOME');
        if (restoreError) warnings.push('legacy_restore_prior_status:' + String(hypothesis.id) + ':' + restoreError.message);
      };
      const restorePriorOutcomeState = async () => {
        if (!input.allowHistoricalReevaluation) return;
        if (priorOutcome) {
          const { error: restoreOutcomeError } = await db.from('world_hypothesis_outcomes')
            .upsert(priorOutcome, { onConflict: 'hypothesis_id' });
          if (restoreOutcomeError) warnings.push('legacy_restore_prior_outcome:' + String(hypothesis.id) + ':' + restoreOutcomeError.message);
        } else {
          const { error: deleteOutcomeError } = await db.from('world_hypothesis_outcomes')
            .delete()
            .eq('hypothesis_id', hypothesis.id);
          if (deleteOutcomeError) warnings.push('legacy_delete_partial_outcome:' + String(hypothesis.id) + ':' + deleteOutcomeError.message);
        }
        const { error: restoreStatusError } = await db.from('world_hypotheses')
          .update({ status: hypothesis.status, current_confidence: priorConfidence })
          .eq('id', hypothesis.id);
        if (restoreStatusError) warnings.push('legacy_restore_prior_hypothesis:' + String(hypothesis.id) + ':' + restoreStatusError.message);
      };

      const frozenSignals = buildLegacyFrozenSignals({
        expectedSignals: hypothesis.expected_signals,
        contradictionSignals: hypothesis.contradiction_signals,
      });

      const llm = await runLlmTask({
        task: 'deep_report',
        system: [
          'You are the governed legacy RETURN-assessment engine for the System Friction Institute World Observatory.',
          'The hypothesis text, expected signals, contradiction signals and validation window were frozen before RETURN. Never add, broaden or rewrite them.',
          'Assess only those frozen signals against domain-matched observations acquired inside the original validation window. Use only supplied material.',
          'A later observation may satisfy a literal frozen signal. This is a legitimate RETURN comparison, not retrospective hypothesis editing.',
          'Do not infer causality, mechanism, motive, actor influence or hidden linkage from temporal coincidence. Mark such claims NOT_DETERMINABLE unless directly supported by supplied evidence.',
          'Use frictionReadings as measured values only when their observationId maps to a supplied laterObservation. Never infer missing metric values.',
          'Friction reading ids are contextual only. evidenceIds must contain source observation ids, never friction reading ids.',
          'For absence claims, SATISFIED requires supplied evidence that directly covers the relevant domain across the original window. Mere lack of a matching row is NOT_DETERMINABLE.',
          'If only one source family is supplied, do not generalize absence beyond that family unless the frozen criterion is explicitly scoped to it.',
          'Every SATISFIED verdict must link at least one supplied source observation id. Otherwise use NOT_DETERMINABLE.',
          'To support VALIDATED or PARTIALLY_VALIDATED, every frozen contradiction signal must be NOT_SATISFIED with at least one supplied source observation id; otherwise use NOT_DETERMINABLE.',
          'You DO NOT choose the final hypothesis classification. Deterministic code owns VALIDATED/PARTIALLY_VALIDATED/CONTRADICTED/INCONCLUSIVE.',
          'Return ONLY JSON: {"criterionResults":[{"criterionId":string,"verdict":"SATISFIED|NOT_SATISFIED|NOT_DETERMINABLE","evidenceIds":string[],"reason":string}],"retainedAssumptions":[],"rejectedAssumptions":[],"missingVariables":string[],"mechanismAssessment":string|null,"confidenceAfter":null}.',
        ].join('\n'),
        prompt: JSON.stringify({
          hypothesis: {
            id: hypothesis.id,
            statement: hypothesis.statement,
            affectedSystems: hypothesisSystems,
            cutoffAt: hypothesis.cutoff_at,
            validationStartsAt: hypothesis.validation_starts_at,
            validationEndsAt: hypothesis.validation_ends_at,
            priorConfidence,
            frozenExpectedSignals: frozenSignals.expected,
            frozenContradictionSignals: frozenSignals.contradiction,
          },
          evidenceScope: {
            retrievedDomainObservationCount: legacyDomainRows.length,
            suppliedObservationCount: promptEvidenceRows.length,
            retrievedFrictionReadingCount: frictionRows.length,
            suppliedFrictionReadingCount: promptFrictionRows.length,
            samplingMethod: input.allowHistoricalReevaluation ? 'evenly_spaced_across_fetched_at_order' : 'all_returned_rows',
            retrievalLimit: 400,
          },
          laterObservations: promptEvidenceRows.map((item) => ({
            id: item.id,
            sourceId: item.source_id,
            sourceFamily: item.source_family,
            publisher: item.publisher,
            title: text(item.title, 120),
            summary: text(item.summary, 180),
            affectedSystems: strings(item.affected_systems, 20),
            actors: strings(item.actors, 12),
            observedAt: item.observed_at,
            fetchedAt: item.fetched_at,
            sourceConfidence: item.confidence,
          })),
          frictionMetricSummary,
          frictionReadings: promptFrictionRows.map((item) => ({
            id: item.id,
            observationId: item.observation_id,
            methodologyVersion: item.methodology_version,
            systemicFriction: item.systemic_friction,
            interactionDensity: item.interaction_density,
            frictionGradient: item.friction_gradient,
            systemicCoherence: item.systemic_coherence,
            createdAt: item.created_at,
          })),
          epistemicBoundary: 'This is legacy frozen-signal adjudication. Frozen T0 claims cannot be changed. All source observations are matched to declared affected systems and lie inside the original post-T0 validation window. Friction readings are observed measurements linked by observationId. The assessment uses a bounded, evenly spaced sample plus retrieved metric summaries; evidenceIds may cite only supplied source observation ids. Signal verdicts are DERIVED/INFERRED. Causal claims remain unproven without direct evidence. Legacy adjudication does not create a Learning Event or a retrospective testContract.',
        }).slice(0, 50000),
        fallbackResult: '{"criterionResults":[],"retainedAssumptions":[],"rejectedAssumptions":[],"missingVariables":["governed_model_unavailable"],"mechanismAssessment":null,"confidenceAfter":null}',
        requirements: { reasoning: true, structuredOutput: true, priority: 'quality' },
        maxTokens: 2600,
      });

      if (!llm.ok) {
        await restorePriorClosedStatus();
        warnings.push('legacy_assessment_unavailable:' + String(hypothesis.id) + ':' + (llm.warnings.join('|') || 'no_provider'));
        continue;
      }
      const assessment = parseAssessment(llm.result);
      if (!assessment) {
        await restorePriorClosedStatus();
        warnings.push('legacy_assessment_invalid:' + String(hypothesis.id));
        continue;
      }
      const expectedCriterionIds = [
        ...frozenSignals.expected.map((item) => item.id),
        ...frozenSignals.contradiction.map((item) => item.id),
      ];
      const returnedCriterionIds = new Set(assessment.criterionResults.map((item) => item.criterionId));
      if (expectedCriterionIds.some((id) => !returnedCriterionIds.has(id))) {
        await restorePriorClosedStatus();
        warnings.push('legacy_assessment_incomplete:' + String(hypothesis.id));
        continue;
      }

      if (input.allowHistoricalReevaluation && hypothesis.status !== 'AWAITING_OUTCOME') {
        const { error: reopenError } = await db.from('world_hypotheses')
          .update({ status: 'AWAITING_OUTCOME' })
          .eq('id', hypothesis.id);
        if (reopenError) {
          warnings.push('legacy_reopen_write:' + String(hypothesis.id) + ':' + reopenError.message);
          continue;
        }
        reopened += 1;
      }

      const criterionResults = filterLegacyCriterionEvidence(
        assessment.criterionResults,
        assessmentEvidenceIds,
      );
      const linked = relevantEvidenceIds(criterionResults, assessmentEvidenceIds);
      const classificationResult = classifyLegacyFrozenSignals({
        expected: frozenSignals.expected,
        contradiction: frozenSignals.contradiction,
        criterionResults,
      });
      const classification = classificationResult.classification;
      const directionalAccuracy = classification === 'VALIDATED' ? 1 : classification === 'PARTIALLY_VALIDATED' ? 0.6 : classification === 'CONTRADICTED' ? 0 : null;
      const sourceCoverage = promptEvidenceRows.length ? linked.length / promptEvidenceRows.length : 0;
      const evaluatorVersion = WORLD_METHODOLOGY_VERSION + '+legacy-frozen-signal-adjudication+domain-friction-audit-v2';
      const observedOutcome = [
        'LEGACY_FROZEN_SIGNAL_ADJUDICATION: ' + classificationResult.reason,
        'Domain scope: ' + legacyDomainRows.length + ' retrieved observations; ' + promptEvidenceRows.length + ' supplied; ' + frictionRows.length + ' linked friction readings retrieved.',
        assessment?.mechanismAssessment ? 'Mechanism boundary: ' + assessment.mechanismAssessment : null,
      ].filter(Boolean).join(' ');

      const { data: outcomeRow, error: outcomeError } = await db.from('world_hypothesis_outcomes').upsert({
        hypothesis_id: hypothesis.id,
        classification,
        observed_outcome: observedOutcome,
        directional_accuracy: directionalAccuracy,
        temporal_accuracy: promptEvidenceRows.length ? 1 : null,
        actor_accuracy: null,
        mechanism_accuracy: null,
        source_coverage: sourceCoverage,
        evidence_ids: linked,
        evaluator_version: evaluatorVersion,
        evaluated_at: now,
      }, { onConflict: 'hypothesis_id' }).select('id').single();
      if (outcomeError || !outcomeRow) {
        await restorePriorClosedStatus();
        warnings.push('legacy_outcome_write:' + String(hypothesis.id) + ':' + (outcomeError?.message ?? 'outcome_row_missing'));
        continue;
      }

      // Legacy adjudication never writes world_learning_events. It can preserve an
      // observed RETURN classification without granting retrospective learning authority.
      const { error: statusError } = await db.from('world_hypotheses').update({
        status: classification,
        current_confidence: priorConfidence,
      }).eq('id', hypothesis.id);
      if (statusError) {
        await restorePriorOutcomeState();
        warnings.push('legacy_status_write:' + String(hypothesis.id) + ':' + statusError.message);
        continue;
      }

      if (input.allowHistoricalReevaluation) {
        const linkedSet = new Set(linked);
        const linkedFrictionReadingIds = frictionRows
          .filter((reading) => linkedSet.has(String(reading.observation_id ?? '')))
          .map((reading) => String(reading.id ?? ''))
          .filter(Boolean);
        try {
          const audit = await recordAuditEvent({
            actorId: null,
            action: 'WORLD_HYPOTHESIS_OUTCOME_HISTORICAL_READJUDICATED',
            targetType: 'world_hypothesis',
            targetId: String(hypothesis.id),
            before: {
              hypothesisStatus: hypothesis.status,
              outcome: priorOutcome,
            },
            after: {
              hypothesisStatus: classification,
              outcome: {
                id: outcomeRow.id,
                classification,
                observedOutcome,
                evidenceIds: linked,
                evaluatorVersion,
                evaluatedAt: now,
                sourceCoverage,
                temporalAccuracy: promptEvidenceRows.length ? 1 : null,
                directionalAccuracy,
              },
            },
            context: {
              batchId: input.batchId ?? null,
              reason: 'HISTORICAL_READJUDICATION',
              epistemicClass: 'DERIVED',
              sourceObservationIds: linked,
              frictionReadingIds: linkedFrictionReadingIds,
              affectedSystems: hypothesisSystems,
              retrievedDomainObservationCount: legacyDomainRows.length,
              suppliedObservationCount: promptEvidenceRows.length,
              retrievedFrictionReadingCount: frictionRows.length,
              suppliedFrictionReadingCount: promptFrictionRows.length,
              evaluatorVersion,
              learningEventCreated: false,
              learningEventPolicy: 'Legacy frozen-signal adjudication cannot create world_learning_events or retroactively mint a testContract.',
              originalWindow: {
                cutoffAt: hypothesis.cutoff_at,
                validationStartsAt: hypothesis.validation_starts_at,
                validationEndsAt: hypothesis.validation_ends_at,
              },
            },
          });
          auditEventIds.push(audit.id);
        } catch (auditError) {
          await restorePriorOutcomeState();
          warnings.push('legacy_post_readjudication_audit:' + String(hypothesis.id) + ':' + (auditError instanceof Error ? auditError.message : String(auditError)));
          continue;
        }
      }

      calibrated += 1;
      calibratedIds.push(String(hypothesis.id));
      continue;
    }
    const llm = await runLlmTask({
      task: 'deep_report',
      system: [
        'You are the governed criterion-assessment engine for the System Friction Institute World Observatory.',
        'Assess each preregistered criterion against observations acquired inside its validation window. Use only supplied material.',
        'You DO NOT choose the final hypothesis classification. Deterministic code owns VALIDATED/PARTIALLY_VALIDATED/CONTRADICTED/INCONCLUSIVE.',
        'For every expected and contradiction criterion return SATISFIED, NOT_SATISFIED, or NOT_DETERMINABLE and link only supplied evidence ids.',
        'Source reports are not automatically facts. Respect metric/operator/threshold, minimumObservations, sourceFamilies and source dependence.',
        'If evidence cannot measure a threshold or discriminate the criterion, use NOT_DETERMINABLE rather than narrative approximation.',
        'Return ONLY JSON: {"criterionResults":[{"criterionId":string,"verdict":"SATISFIED|NOT_SATISFIED|NOT_DETERMINABLE","evidenceIds":string[],"reason":string}],"retainedAssumptions":string[],"rejectedAssumptions":string[],"missingVariables":string[],"mechanismAssessment":string|null,"confidenceAfter":number|null}.',
      ].join('\n'),
      prompt: JSON.stringify({
        hypothesis: {
          id: hypothesis.id,
          statement: hypothesis.statement,
          graphSnapshot: hypothesis.graph_snapshot,
          predictedTrajectory,
          testContract,
          cutoffAt: hypothesis.cutoff_at,
          validationStartsAt: hypothesis.validation_starts_at,
          validationEndsAt: hypothesis.validation_ends_at,
          priorConfidence,
        },
        laterObservations: evidenceRows.map((item) => ({
          id: item.id,
          sourceId: item.source_id,
          sourceFamily: item.source_family,
          publisher: item.publisher,
          title: item.title,
          summary: item.summary,
          affectedSystems: item.affected_systems,
          actors: item.actors,
          observedAt: item.observed_at,
          fetchedAt: item.fetched_at,
          sourceConfidence: item.confidence,
          sourceUrl: item.source_url,
          payload: item.payload,
        })),
        epistemicBoundary: 'laterObservations are persisted source records. Criterion assessment is DERIVED/INFERRED. Final classification is deterministic code, not model authority.',
      }).slice(0, 50000),
      fallbackResult: '{"criterionResults":[],"retainedAssumptions":[],"rejectedAssumptions":[],"missingVariables":["governed_model_unavailable"],"mechanismAssessment":null,"confidenceAfter":null}',
      requirements: { reasoning: true, structuredOutput: true, priority: 'quality' },
      maxTokens: 2600,
    });

    const assessment = llm.ok ? parseAssessment(llm.result) : null;
    const criterionResults = assessment?.criterionResults ?? [];
    const linked = relevantEvidenceIds(criterionResults, availableEvidenceIds);
    const linkedSet = new Set(linked);
    const linkedSourceFamilies = new Set(
      evidenceRows
        .filter((item) => linkedSet.has(String(item.id ?? '')))
        .map((item) => String(item.source_family ?? ''))
        .filter(Boolean),
    ).size;
    const classificationResult = classifyHypothesisTestContract({
      contract: testContract,
      criterionResults,
      linkedEvidenceCount: linked.length,
      linkedSourceFamilies,
      // Only DB-fetched observations in the original post-T0 validation window
      // may support an individual model-assessed criterion. Counts alone are
      // insufficient; enforce per-criterion sampling and source lineage.
      admissibleObservations:evidenceRows.map(item=>({
        id:String(item.id??''),
        sourceFamily:typeof item.source_family==='string'?item.source_family:null,
      })),
    });
    const classification = classificationResult.classification;
    const after = assessment?.confidenceAfter ?? priorConfidence;
    const directionalAccuracy = classification === 'VALIDATED' ? 1 : classification === 'PARTIALLY_VALIDATED' ? 0.6 : classification === 'CONTRADICTED' ? 0 : null;
    const sourceCoverage = evidenceRows.length ? linked.length / evidenceRows.length : 0;
    const observedOutcome = [
      classificationResult.reason,
      assessment?.mechanismAssessment ? `Mechanism: ${assessment.mechanismAssessment}` : null,
    ].filter(Boolean).join(' ');

    const { data: outcome, error: outcomeError } = await db.from('world_hypothesis_outcomes').upsert({
      hypothesis_id: hypothesis.id,
      classification,
      observed_outcome: observedOutcome,
      directional_accuracy: directionalAccuracy,
      temporal_accuracy: evidenceRows.length ? 1 : null,
      actor_accuracy: null,
      mechanism_accuracy: classificationResult.decisive ? after : null,
      source_coverage: sourceCoverage,
      evidence_ids: linked,
      evaluator_version: `${WORLD_METHODOLOGY_VERSION}+strict-test-contract`,
      evaluated_at: now,
    }, { onConflict: 'hypothesis_id' }).select('id').single();
    if (outcomeError || !outcome) {
      warnings.push(`outcome_write:${outcomeError?.message ?? 'unknown'}`);
      continue;
    }

    // Only decisive falsifiable outcomes teach the hypothesis learner. Partial/inconclusive
    // outcomes remain visible outcomes but cannot silently mutate institutional learning.
    if ((classification === 'VALIDATED' || classification === 'CONTRADICTED') && linked.length > 0) {
      await db.from('world_learning_events').insert({
        hypothesis_id: hypothesis.id,
        outcome_id: outcome.id,
        retained_assumptions: assessment?.retainedAssumptions ?? [],
        rejected_assumptions: assessment?.rejectedAssumptions ?? [],
        missing_variables: assessment?.missingVariables ?? [],
        graph_adjustments: [],
        confidence_before: priorConfidence,
        confidence_after: after,
      });
    }

    await db.from('world_hypotheses').update({ status: classification, current_confidence: after }).eq('id', hypothesis.id);
    calibrated += 1;
  }

  return {
    ok: warnings.length === 0,
    calibrated,
    reopened,
    attempted,
    targeted: ids,
    matchedIds,
    calibratedIds,
    warnings: [...new Set(warnings)].slice(0, 20),
    generatedAt: now,
    rule: 'Current hypotheses use preregistered deterministic test contracts. Legacy hypotheses may be adjudicated only against frozen T0 signals and original-window domain evidence; legacy adjudication never creates world_learning_events.',
    ...(input.allowHistoricalReevaluation ? { auditEventIds, learningEventIds: [] } : {}),
  };
}
