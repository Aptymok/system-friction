/**
 * Case Platform: custom research declares its required SOURCE types in an
 * append-only, source-bounded case RECORD. This is source-coverage readiness,
 * NOT evidence adjudication, intervention authority, ROOT admission or RETURN.
 */
import {isIsoCalendarDate,parseExplicitUtcInstant} from '../validation/explicitUtcInstant';

export const SFI_CASE_SOURCE_PROTOCOL_CONTRACT = 'SFI-CASE-SOURCE-PROTOCOL-1.0' as const;
type ProtocolRef = {id?:string;version?:string|null;hash?:string|null};
export type CaseSourceProtocolObject = {
  kind: string;
  payload: Record<string, unknown>;
  canonicalRef?: ProtocolRef;
  sourceRefs?: readonly ProtocolRef[];
  createdAt?: string | null;
};
export type CaseSourceReadinessContext = {
  serviceProfileId?: string;
  temporalMode?: string;
  end?: string|null;
};
export type CaseSourceReadiness = {
  requiredSources: string[];
  presentSourceTypes: string[];
  missingSources: string[];
  sourceCoverage: number;
  readyForAnalysis: boolean;
  protocolStatus: 'PROFILE_DEFINED' | 'DECLARATION_MISSING' | 'DECLARATION_INVALID' | 'DECLARATION_CONFLICT' | 'DECLARED' | 'CASE_CONTRACT_DEFINED';
  sourceProtocolRef: string | null;
  boundary: 'SOURCE_TYPES_PRESENT_NOT_ACCEPTED_EVIDENCE_OR_ROOT_AUTHORITY';
};

const sentinel = 'DECLARED_BY_PROTOCOL';
const unavailable = 'SOURCE_PROTOCOL_UNAVAILABLE';
const invalid = 'SOURCE_PROTOCOL_INVALID';
const reservedTypes = new Set([sentinel,unavailable,invalid]);
const p4Hourly = 'SFI-MIHM-P4-AUXILIARY-HOURLY-CONTROL-1.0';
const p4Archived = 'SFI-MIHM-P4-FALSIFIABLE-CANDIDATE-1.0';
const nonempty = (value:unknown):value is string => typeof value==='string' && Boolean(value.trim());
const validExactRef = (ref:ProtocolRef|undefined):boolean =>
  nonempty(ref?.id) && typeof ref?.hash==='string' && /^[a-f0-9]{64}$/.test(ref.hash);
const exactRefMatch = (left:ProtocolRef|undefined,right:ProtocolRef|undefined):boolean =>
  validExactRef(left) && validExactRef(right) && left!.id===right!.id && left!.hash===right!.hash &&
  (left!.version??null)===(right!.version??null);

function validRequiredTypes(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 6) return null;
  if (!raw.every(v => typeof v === 'string' && /^[A-Z][A-Z0-9_]{2,49}$/.test(v)
    && !reservedTypes.has(v))) return null;
  const unique = [...new Set(raw as string[])];
  return unique.length === raw.length ? unique : null;
}

function correctOfficialEndpoint(value:unknown,host:string,path:string):boolean {
  if(!nonempty(value))return false;
  try {
    const url=new URL(value);
    return url.protocol==='https:' && url.hostname===host && url.pathname===path &&
      !url.username && !url.password && !url.port && !url.hash;
  } catch {return false;}
}

/**
 * Existing P4 hypothesis contracts are explicit prospective research metadata,
 * not Service/Help Desk source protocols. Derive only the source-type checklist
 * from those contracts; this does not retroactively freeze a preregistration or
 * verify an outcome. A matching RECORD still never qualifies as a SOURCE.
 */
function p4Protocol(hypothesis:CaseSourceProtocolObject,caseCutoff:string,end:string|null|undefined) {
  const p=hypothesis.payload,refs=hypothesis.sourceRefs??[];
  const cutoffClock=parseExplicitUtcInstant(caseCutoff),endClock=parseExplicitUtcInstant(end),
    targetClock=parseExplicitUtcInstant(p.targetAt),recordedClock=parseExplicitUtcInstant(hypothesis.createdAt);
  if(!validExactRef(hypothesis.canonicalRef)||!nonempty(p.hypothesis)||
    !cutoffClock||!endClock||!targetClock||!recordedClock||
    cutoffClock.microseconds>recordedClock.microseconds||recordedClock.microseconds>=targetClock.microseconds||
    targetClock.microseconds>endClock.microseconds||!refs.every(validExactRef)||
    new Set(refs.map(r=>r.id)).size!==refs.length)return null;
  let baselineType:string;
  let outcomeHost:string, outcomePath:string;
  if(p.contract===p4Hourly) {
    const start=parseExplicitUtcInstant(p.windowStart);
    if(!start||start.microseconds<=recordedClock.microseconds||start.microseconds>=targetClock.microseconds||
      refs.length!==2||!nonempty(p.sourceDayRef)||!nonempty(p.sourceWeekRef)||p.sourceDayRef===p.sourceWeekRef||
      !refs.some(r=>r.id===p.sourceDayRef)||!refs.some(r=>r.id===p.sourceWeekRef)||
      !correctOfficialEndpoint(p.referenceQuery,'earthquake.usgs.gov','/fdsnws/event/1/query'))return null;
    baselineType='OFFICIAL_PUBLIC_FEED_METADATA';
    outcomeHost='earthquake.usgs.gov';outcomePath='/fdsnws/event/1/query';
  } else if(p.contract===p4Archived) {
    const verification=parseExplicitUtcInstant(p.verificationNoEarlierThan);
    if(refs.length!==1||!nonempty(p.groundTruthQuery)||p.externalIntervention!==false||
      !isIsoCalendarDate(p.sourceSampleAsOf)||!isIsoCalendarDate(p.predictionTargetDate)||
      p.sourceSampleAsOf>=p.predictionTargetDate||!verification||verification.microseconds<targetClock.microseconds||
      verification.microseconds>endClock.microseconds||
      !correctOfficialEndpoint(p.groundTruthSource,'data.cityofnewyork.us','/resource/erm2-nwe9.json'))return null;
    baselineType='PUBLIC_ARCHIVED_DAILY_PANEL';
    outcomeHost='data.cityofnewyork.us';outcomePath='/resource/erm2-nwe9.json';
  } else return null;
  return {baselineType,requiredSources:[baselineType,'OFFICIAL_PUBLIC_DATA_API'],sourceRefs:refs,outcomeHost,outcomePath};
}

export function computeCaseSourceReadiness(
  profileRequirements: readonly string[],
  caseObjects: readonly CaseSourceProtocolObject[],
  caseCutoff: string,
  context:CaseSourceReadinessContext={},
): CaseSourceReadiness {
  const sources=caseObjects.filter(o=>o.kind==='SOURCE');
  const presentSourceTypes = [...new Set(sources
    .map(o => o.payload.sourceType)
    .filter((v): v is string => nonempty(v) && !reservedTypes.has(v))
  )].sort();

  let requiredSources = [...profileRequirements];
  let protocolStatus: CaseSourceReadiness['protocolStatus'] = 'PROFILE_DEFINED';
  let sourceProtocolRef: string | null = null;
  let p4:ReturnType<typeof p4Protocol>=null;
  // A generic Service checklist is a fit for service operations, but not for
  // the recorded prospective P4 cases. An unrecognized prospective case
  // requires a real case protocol rather than an unrelated ticket checklist.
  const prospectiveService=context.serviceProfileId==='SERVICE_OBSERVABILITY' &&
    context.temporalMode==='PROSPECTIVE';
  if (!requiredSources.length) {
    protocolStatus='DECLARATION_MISSING';requiredSources=[unavailable];
  } else if (requiredSources.includes(sentinel)||prospectiveService) {
    const records = caseObjects.filter(o =>
      o.kind === 'RECORD' && o.payload.contract === SFI_CASE_SOURCE_PROTOCOL_CONTRACT
    );
    const hypotheses=prospectiveService?caseObjects.filter(o=>o.kind==='HYPOTHESIS'&&
      (o.payload.contract===p4Hourly||o.payload.contract===p4Archived)):[];
    if(records.length>1||hypotheses.length>1) {
      protocolStatus='DECLARATION_CONFLICT';
      requiredSources=[unavailable];
    } else {
      const selected=records[0],candidate=hypotheses[0];
      const types=selected?validRequiredTypes(selected.payload.requiredSourceTypes):null;
      p4=candidate?p4Protocol(candidate,caseCutoff,context.end):null;
      if((selected&&(!types||selected.payload.caseCutoff!==caseCutoff||
        selected.payload.observationMode!=='READ_ONLY'||!nonempty(selected.payload.question)||
        !nonempty(selected.canonicalRef?.id)))||(candidate&&!p4)) {
        protocolStatus='DECLARATION_INVALID';requiredSources=[invalid];
      } else if(types&&p4&&(types.length!==p4.requiredSources.length||types.some(t=>!p4!.requiredSources.includes(t)))) {
        protocolStatus='DECLARATION_CONFLICT';requiredSources=[unavailable];
      } else if(selected&&types) {
        protocolStatus='DECLARED';
        requiredSources=prospectiveService?types:[...new Set([...requiredSources.filter(s=>s!==sentinel),...types])];
        sourceProtocolRef=selected.canonicalRef?.id??null;
      } else if(candidate&&p4) {
        protocolStatus='CASE_CONTRACT_DEFINED';
        requiredSources=p4.requiredSources;
        sourceProtocolRef=candidate.canonicalRef?.id??null;
      } else {
        protocolStatus='DECLARATION_MISSING';requiredSources=[unavailable];
      }
    }
  }
  const protocolBlocked=protocolStatus==='DECLARATION_MISSING'||protocolStatus==='DECLARATION_INVALID'||
    protocolStatus==='DECLARATION_CONFLICT';
  // Baseline type coverage must include the exact source refs that the P4
  // hypothesis actually names, not arbitrary unrelated sources of that type.
  const p4BaselineMissing=p4&&!p4.sourceRefs.every(ref=>
    sources.filter(source=>source.payload.sourceType===p4!.baselineType&&exactRefMatch(source.canonicalRef,ref)).length===1);
  // Match the declared official outcome endpoint as well as its type.
  // This is source identity screening, not proof a target-window outcome was retrieved.
  const p4OutcomeMissing=p4&&!sources.some(source=>source.payload.sourceType==='OFFICIAL_PUBLIC_DATA_API'&&
    correctOfficialEndpoint(source.payload.externalRef,p4!.outcomeHost,p4!.outcomePath));
  const missingSources=protocolBlocked?[...requiredSources]:requiredSources.filter(s=>
    !presentSourceTypes.includes(s)||(p4BaselineMissing&&s===p4?.baselineType)||
    (p4OutcomeMissing&&s==='OFFICIAL_PUBLIC_DATA_API'));
  return {
    requiredSources,presentSourceTypes,missingSources,
    sourceCoverage:!protocolBlocked&&requiredSources.length
      ?(requiredSources.length-missingSources.length)/requiredSources.length:0,
    readyForAnalysis:!protocolBlocked&&missingSources.length===0,
    protocolStatus,sourceProtocolRef,
    boundary:'SOURCE_TYPES_PRESENT_NOT_ACCEPTED_EVIDENCE_OR_ROOT_AUTHORITY',
  };
}
