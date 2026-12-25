import { createHash } from 'node:crypto';
import { balancedPairedContentCeiling } from './experimentContract';
import { assessMihmManhattanSourceMetrology, type MihmManhattanP1Archive } from '../methods/mihm/foundationSourceMetrology';
import { computeReducedMihm, calibrateMihmHistoricalVariationEnvelope, type ReducedMihmInput } from '../../packages/mihm-core/src';
import { evaluateReducedMihmResearchInput } from '../methods/mihm/foundationObservationCoverage';

/**
 * G1 synthetic missingness contrast. Pure and repeatable.
 * No external evidence or observed-world event is generated from these fixtures.
 */
export function evaluateMihmFoundationMissingness() {
  const base: ReducedMihmInput = {
    observedAt: '2026-10-11T00:00:00.000Z',
    campo: {
      confidence: 0.9,
      sourceState: 'observed', // Deliberate stress case: aggregate source flag cannot certify every node field.
      nodes: [
        { type: 'node-a', weight: 0.8, value: 0.8, nti: 0.2, simulated: true },
        { type: 'node-b', weight: 0.7, value: 0.6, nti: 0.4, simulated: true },
        { type: 'node-c', weight: 0.6, value: null, nti: null, simulated: true },
      ],
    },
    graph: { sourceState: 'observed', nodes: ['node-a', 'node-b', 'node-c'], edges: [{ weight: 0.5 }, { weight: 0.5 }] },
  };
  const copy = (value: ReducedMihmInput): ReducedMihmInput => structuredClone(value);
  const explicitZero = copy(base);
  explicitZero.campo.nodes[2].value = 0;
  explicitZero.campo.nodes[2].nti = 0;
  const highValue = copy(base);
  highValue.campo.nodes[2].value = 1;
  highValue.campo.nodes[2].nti = 1;
  const noNodes = copy(base);
  noNodes.campo.nodes = [];
  const nullResult = computeReducedMihm(base);
  const zeroResult = computeReducedMihm(explicitZero);
  const highResult = computeReducedMihm(highValue);
  const emptyResult = computeReducedMihm(noNodes);
  // G1 keeps the old computation unchanged, but exercises the gated research
  // candidate on exactly the same synthetic fixtures. Neither is empirical.
  const guardNull = evaluateReducedMihmResearchInput(base);
  const guardMeasuredZero = evaluateReducedMihmResearchInput(explicitZero);
  const guardEmpty = evaluateReducedMihmResearchInput(noNodes);
  const comparable = (value: typeof nullResult) => ({
    regime: value.regime, vector: value.vector, confidence: value.confidence,
    warnings: value.warnings, degradation: value.degradation, operationalCapacity: value.operationalCapacity,
  });
  const equality = JSON.stringify(comparable(nullResult)) === JSON.stringify(comparable(zeroResult));
  const coverage = base.campo.nodes.filter((node) => node.value !== null).length / base.campo.nodes.length;
  const avgWithNullAsZero = base.campo.nodes.reduce((a, n) => a + (n.value ?? 0), 0) / base.campo.nodes.length;
  const avgOnlyObserved = base.campo.nodes.filter((n) => n.value !== null).reduce((a, n) => a + (n.value as number), 0) / (base.campo.nodes.filter((n) => n.value !== null).length);
  return {
    experiment: 'SFI-MIHM-FOUNDATION-G1-MISSINGNESS',
    epistemicClass: 'SIMULATED' as const,
    validationLevel: 'SIMULATION' as const,
    source: 'CONTROLLED_SYNTHETIC_FIXTURE' as const,
    measuredSystemClaim: false as const,
    observations: {
      nullVsZeroIdentical: equality,
      nullInputsExplicitlyWarned: nullResult.warnings.some((w) => /null|missing|incomplete/i.test(w)),
      measuredCoverage: coverage,
      meanZeroImputed: avgWithNullAsZero,
      meanAvailableCase: avgOnlyObserved,
      noNodesProducesNumericContinuity: Number.isFinite(emptyResult.vector.continuity),
      controlNumericPerturbationChangesOutput: JSON.stringify(comparable(nullResult)) !== JSON.stringify(comparable(highResult)),
      guardedMissingAbstains: guardNull.decision === 'ABSTAIN' && guardNull.legacyDiagnostic === null,
      guardedSyntheticZeroAbstains: guardMeasuredZero.decision === 'ABSTAIN' && guardMeasuredZero.legacyDiagnostic === null,
      guardedEmptyAbstains: guardEmpty.decision === 'ABSTAIN' && guardEmpty.legacyDiagnostic === null,
    },
    outputs: {
      null: comparable(nullResult),
      explicitZero: comparable(zeroResult),
      highValue: comparable(highResult),
      noNodes: comparable(emptyResult),
      gatedResearchCandidate: {
        missing: { decision: guardNull.decision, reasons: guardNull.reasons, pairedCoverage: guardNull.coverage.pairedCoverage },
        measuredZeroSynthetic: { decision: guardMeasuredZero.decision, reasons: guardMeasuredZero.reasons, pairedCoverage: guardMeasuredZero.coverage.pairedCoverage },
        empty: { decision: guardEmpty.decision, reasons: guardEmpty.reasons, pairedCoverage: guardEmpty.coverage.pairedCoverage },
        sourceProvenanceVerified: false,
        canonicalPhiCalculated: false,
        realWorldInterventionAuthorized: false,
      },
    },
    interpretation: equality
      ? 'Null and explicit zero are observationally indistinguishable in this reduced computation. This does not prove that the actual system state is zero.'
      : 'Null and explicit zero generated different reduced outputs; investigate whether warning and coverage semantics are correct.',
    decision: 'ABSTAIN_FROM_EMPIRICAL_HOMEOSTASIS_CLAIM' as const,
    limitations: [
      'All node scores are controlled synthetic inputs.',
      'No real-world homeostasis, intervention, or external return was measured.',
      'The reduced continuity metric is not canonical Phi.',
      'The candidate abstention guard is research-only and all fixtures are simulated. Its presence does not change deployed kernel callers.',
      'A null/zero diagnostic alone does not establish predictive performance, cross-node gain or causal identification.',
    ],
  };
}

/** P0/P1 retrospective calibration is a read-only derived research result.
 * Resolve the frozen bytes against the committed P0 receipt, then reuse
 * P1 metrology and the existing MIHM kernel. No lab write or empirical RETURN.
 */
export function evaluateMihmHistoricalSignalCalibration(bytes:Buffer,archiveDigest:string) {
  const archiveSHA256=createHash('sha256').update(bytes).digest('hex');
  const common={
    archiveSHA256,epistemicClass:'DERIVED' as const,sourceVintage:'NOT_VERIFIED' as const,
    empiricalSftValidated:false as const,productionPromotionAllowed:false as const,
    independentOutcomeLabels:false as const,empiricalFalseAlarmRate:null,
  };
  const abstain=(reason:string)=>({...common,status:'ABSTAINED' as const,reason,archivedDays:0,series:[]});
  if(!/^[a-f0-9]{64}$/.test(archiveDigest)||archiveDigest!==archiveSHA256)return abstain('FROZEN_ARCHIVE_HASH_MISMATCH');
  let archive:MihmManhattanP1Archive;
  try{archive=JSON.parse(bytes.toString('utf8'));}catch{return abstain('ARCHIVE_PARSE_FAILED');}
  const metrology=assessMihmManhattanSourceMetrology(archive);
  if(metrology.status!=='DOCUMENTARY_STRUCTURE_VALID_WITH_VINTAGE_BLOCKED')return abstain(metrology.reasons.join('; '));
  const series=metrology.dimensions.map(d=>{
    const source=metrology.sources.find(s=>s.id===d.sourceId)!;
    const result=calibrateMihmHistoricalVariationEnvelope({
      boundary:d.geography,nodeRef:d.sourceId,dimensionRef:d.dimension,unit:d.unit,
      sourceResponseSha256:source.sourceResponseSha256,originalT0SourceAvailability:'NOT_VERIFIED',
      trainThrough:'2026-04-30',validationThrough:'2026-06-30',
      rows:archive.rows.map(row=>({day:row.day,value:row[d.dimension],state:'MEASURED',unit:d.unit})),
    });
    return {
      dimension:d.dimension,source:d.sourceId,unit:d.unit,meaning:d.meaning,boundary:d.geography,
      sourceUrl:source.datasetUrl,sourceResponseSHA256:source.sourceResponseSha256,
      legacyP90:result.threshold,legacyValidationExceedances:result.validationExceedances,
      screen:result.robustSequential,
    };
  });
  return {...common,status:'RETROSPECTIVE_CANDIDATES_ONLY' as const,
    reason:'Archived counts and estimates, not independently labeled system friction or loss; P0 training-only fit; previously exposed historical evaluation.',
    archivedDays:archive.rows.length,series,
  };
}

/** SFT S21/H9-H10 exploratory documentary control: compare a timestamped
 * captured workflow excerpt against the immutable aggregate archive. The
 * caller must obtain the excerpt independently; parser equality cannot
 * authenticate that origin or certify an event described in it.
 */
export function evaluateMihmArchiveEquivalence(bytes:Buffer,archiveDigest:string,providerLogExcerpt:Buffer){
  const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
  const base={contract:'SFI-S21-ARCHIVE-CONTENT-EQUIVALENCE-0.1' as const,
    archiveSHA256:digest(bytes),providerLogExcerptSHA256:digest(providerLogExcerpt),
    sourceOriginAuthenticated:false as const,sourceRawResponsesPreserved:false as const,
    judgesExecuted:false as const,adversarialTeamExecuted:false as const,
    K4Evaluated:false as const,H9H10Confirmed:false as const,
    promotionAllowed:false as const};
  const blocked=(reason:string)=>({...base,status:'ABSTAINED' as const,reason,
    matchedCells:0,changedCells:null,contentOnlyAccuracyCeiling:null,sourceMetadataMatches:[]});
  if(!/^[a-f0-9]{64}$/.test(archiveDigest)||base.archiveSHA256!==archiveDigest)return blocked('FROZEN_ARCHIVE_HASH_MISMATCH');
  if(providerLogExcerpt.length<1||providerLogExcerpt.length>1_000_000)return blocked('LOG_EXCERPT_SIZE_INVALID');
  let archive:MihmManhattanP1Archive,source:Record<string,unknown>;
  let firstTimestamp:string|null=null,lastTimestamp:string|null=null;
  try{
    archive=JSON.parse(bytes.toString('utf8'));
    const lines=providerLogExcerpt.toString('utf8').replace(/\n$/,'').split('\n');
    const payload=lines.map(line=>{
      const match=line.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) (.*)$/);
      if(!match||!Number.isFinite(Date.parse(match[1]))||lastTimestamp&&Date.parse(match[1])<Date.parse(lastTimestamp))
        throw Error('LOG_TIMESTAMP_INVALID');
      firstTimestamp??=match[1];lastTimestamp=match[1];
      return match[2];
    }).join('\n');
    source=JSON.parse(payload);
  }catch{return blocked('SOURCE_EXCERPT_PARSE_OR_CHRONOLOGY_INVALID');}
  const m=assessMihmManhattanSourceMetrology(archive);
  if(m.status!=='DOCUMENTARY_STRUCTURE_VALID_WITH_VINTAGE_BLOCKED')return blocked('ARCHIVE_METROLOGY_NOT_ADMITTED');
  if(!source||source.contract!=='MIHM-MANHATTAN-365D-RETROSPECTIVE-SOURCE-0.1'||
    source.status!=='COMPLETE_OBSERVED_PANEL'||!Array.isArray(source.failures)||source.failures.length!==0||
    !Array.isArray(source.panel)||source.panel.length!==archive.rows.length||!Array.isArray(source.sourceReads)||
    source.sourceReads.length!==archive.sourceReads.length)return blocked('SOURCE_COHORT_NOT_COMPARABLE');
  const sourceMetadataMatches=archive.sourceReads.map(a=>{
    const candidates=(source.sourceReads as Array<Record<string,unknown>>).filter(s=>s?.source===a.source);
    const s=candidates[0];
    return {source:a.source,unique:candidates.length===1,hashMatches:s?.sourceResponseSha256===a.sourceResponseSha256,
      queryMatches:s?.queryUrl===a.queryUrl,bytesMatch:s?.bytes===a.bytes};
  });
  if(sourceMetadataMatches.some(s=>!s.unique||!s.queryMatches))return blocked('SOURCE_QUERY_OR_IDENTITY_MISMATCH');
  const keys=['service311','fdnyCount','cbdEntries','crzEntries'] as const;
  const differences=keys.map(k=>({dimension:k,changedCells:0}));
  for(let i=0;i<archive.rows.length;i++){
    const row=(source.panel as Array<Record<string,unknown>>)[i],expected=archive.rows[i];
    if(!row||row.day!==expected.day||keys.some(k=>!Number.isSafeInteger(row[k])||Number(row[k])<0))return blocked('SOURCE_ROWS_OR_DATE_SUPPORT_INVALID');
    for(const dim of differences)if(row[dim.dimension]!==expected[dim.dimension])dim.changedCells++;
  }
  const total=archive.rows.length*keys.length,changedCells=differences.reduce((sum,d)=>sum+d.changedCells,0),matchedCells=total-changedCells;
  // Equal class priors, paired observations consisting ONLY of
  // (date, dimension, value). Matched tuples must tie. Unique tuples could
  // be memorized on this exposed corpus. This is not observed accuracy.
  const normalized=(rows:Array<Record<string,unknown>>)=>Buffer.from(JSON.stringify(rows.map(r=>[r.day,...keys.map(k=>r[k])])),'utf8');
  return {...base,status:changedCells===0?'NORMALIZED_CONTENT_MATCH' as const:'NORMALIZED_CONTENT_DIVERGES' as const,
    reason:'Mathematical equivalence control on exposed aggregate records; no authenticated historical origin or judge performance.',
    firstLogTimestamp:firstTimestamp,lastLogTimestamp:lastTimestamp,days:archive.rows.length,matchedCells,changedCells,differences,
    contentOnlyAccuracyCeiling:balancedPairedContentCeiling(total,changedCells),
    hashOfNormalizedArchive:digest(normalized(archive.rows)),hashOfNormalizedSourceExcerpt:digest(normalized(source.panel)),
    sourceMetadataMatches,
  };
}
