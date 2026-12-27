/**
 * Bounded case-read projection; counts only links and source custody declarations
 * already visible to the authorized case reader. Does not admit evidence, verify
 * stored bytes, assess truth, create RETURN, or authorize intervention.
 */
type Row = Record<string, unknown>;
const row = (value: unknown): Row =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const count = (value: unknown) => Array.isArray(value) ? value.length : null;
function linkState(n: number | null, empty: 'NO_LINKED_EVIDENCE_REF' | 'NO_LINKED_RETURN_REF') {
  return n === null ? 'NOT_OBSERVED' as const : n === 0 ? empty : 'LINKED_REFS_REQUIRE_VERIFICATION' as const;
}
export function projectCaseEvidenceGap(value: unknown) {
  const input = row(value), record = row(input.caseRecord), readiness = row(input.readiness);
  const references = {source: count(record.sourceRefs), evidence: count(record.evidenceRefs), return: count(record.returnRefs)};
  const missing = Array.isArray(readiness.missingSources)
    ? readiness.missingSources.filter((v):v is string => typeof v === 'string')
    : null;
  const protocolStatus = row(input.sourceProtocolReadiness).protocolStatus;
  const protocolInvalid = protocolStatus === 'DECLARATION_INVALID' || missing?.includes('SOURCE_PROTOCOL_INVALID') === true;
  const protocolConflict = protocolStatus === 'DECLARATION_CONFLICT';
  const protocolUnavailable = protocolStatus === 'DECLARATION_MISSING' || missing?.includes('SOURCE_PROTOCOL_UNAVAILABLE') === true;
  const sourceReadiness = protocolInvalid ? 'SOURCE_PROTOCOL_INVALID'
    : protocolConflict ? 'SOURCE_PROTOCOL_CONFLICT'
    : protocolUnavailable ? 'SOURCE_PROTOCOL_UNAVAILABLE'
    : missing === null ? 'NOT_OBSERVED'
    : missing.length ? 'MISSING_REQUIRED_SOURCE_TYPES'
    : readiness.readyForAnalysis === true ? 'SOURCE_TYPES_READY_FOR_ANALYSIS'
    : 'SOURCE_READINESS_NOT_ESTABLISHED';
  const sources = Array.isArray(input.objects) ? input.objects.filter(o => row(o).kind === 'SOURCE') : null;
  const sourceCaptureDeclarations = sources === null ? null : sources.reduce(
    (a, source) => {
      const captured = row(row(source).payload).rawContentPersisted;
      if(captured===true) a.declaredPersisted++;
      else if(captured===false) a.declaredNotPersisted++;
      else a.unspecified++;
      return a;
    }, {declaredPersisted:0,declaredNotPersisted:0,unspecified:0});
  return {
    contract:'SFI-CASE-EVIDENCE-GAP-1.0',
    references,sourceCaptureDeclarations,sourceReadiness,
    missingSourceTypes:missing?.filter(v=>!['DECLARED_BY_PROTOCOL','SOURCE_PROTOCOL_UNAVAILABLE','SOURCE_PROTOCOL_INVALID'].includes(v))??null,
    evidenceState:linkState(references.evidence,'NO_LINKED_EVIDENCE_REF'),
    returnState:linkState(references.return,'NO_LINKED_RETURN_REF'),
    sourceTruthVerified:false as const,observedReturnVerified:false as const,
    materialActionAuthorized:false as const,
    boundary:'Counts and declared capture status are from this authorized case read only. Links, source-type readiness and hashes do not prove source truth, independent evidence, completed RETURN or project feasibility.',
  };
}
