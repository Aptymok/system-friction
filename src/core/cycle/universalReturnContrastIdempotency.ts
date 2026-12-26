/**
 * Existing empirical RETURN owner — read-only semantic comparison.
 *
 * The same RETURN cannot create an unlimited series of LLM classification
 * requests just because calibration is blocked (REQUIRES_REVIEW). A new
 * prediction, method discriminator, observed outcome or validated evidence
 * changes this fingerprint and permits one new governed attempt.
 *
 * No authority, evidence, closure or publication is derived from this hash.
 */
import { createHash } from 'node:crypto';

type RecordValue = Record<string, unknown>;

function record(value: unknown): RecordValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as RecordValue : {};
}
function canonical(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    const source = record(value);
    return Object.fromEntries(Object.keys(source).sort()
      .map(key => [key, canonical(source[key])]));
  }
  return value;
}
function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}
function semanticInputs(input: ReturnContrastInputs): ReturnContrastInputs {
  // Evidence refs represent a set. Database result ordering is not an
  // observation and must not trigger a second LLM classification.
  return {
    ...input,
    declaredReturnEvidenceRefs: [...new Set(input.declaredReturnEvidenceRefs)].sort(),
    returnEvidenceRefs: [...new Set(input.returnEvidenceRefs)].sort(),
    rejectedReturnEvidenceRefs: [...new Set(input.rejectedReturnEvidenceRefs)].sort(),
  };
}
function comparableValue(key: string, value: unknown) {
  return ['declaredReturnEvidenceRefs','returnEvidenceRefs','rejectedReturnEvidenceRefs'].includes(key)
    && Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string'))].sort()
    : value;
}

/** Predictions derived after the observed outcome are never preregistration. */
export function wasRecordedBeforeReturn(sourceSequence: unknown, returnSequence: unknown): boolean {
  const source = typeof sourceSequence === 'number' ? sourceSequence : Number(sourceSequence);
  const observedReturn = typeof returnSequence === 'number' ? returnSequence : Number(returnSequence);
  return Number.isSafeInteger(source) && source > 0
    && Number.isSafeInteger(observedReturn) && observedReturn > 0
    && source < observedReturn;
}

/**
 * A blocked empirical contrast must not spend tokens on an AI verdict.
 * This is a prerequisite diagnosis, never an empirical classification.
 */
export function empiricalContrastPrerequisite(input: ReturnContrastInputs): string | null {
  if (input.predictions.length === 0) return 'PREDICTION_MISSING';
  if (input.discriminatingObservations.length === 0) return 'DISCRIMINATING_OBSERVATION_MISSING';
  if (input.expectedSignals.length === 0 || input.contradictionSignals.length === 0
      || input.observationWindows.length === 0) return 'DISCRIMINATING_SIGNALS_MISSING';
  if (!input.evidenceValidationSucceeded) return 'RETURN_EVIDENCE_VALIDATION_DEGRADED';
  if (input.declaredReturnEvidenceRefs.length === 0) return 'RETURN_EVIDENCE_UNLINKED';
  if (input.returnEvidenceRefs.length === 0) return 'RETURN_EVIDENCE_UNVERIFIED';
  return null;
}

export const SFI_RETURN_CONTRAST_IDEMPOTENCY = 'SFI-RETURN-CONTRAST-IDEMPOTENCY-1.0' as const;

export type ReturnContrastInputs = {
  returnEventId: string;
  primaryHypothesis: unknown;
  rivalHypotheses: unknown[];
  predictions: unknown[];
  discriminatingObservations: unknown[];
  stoppingConditions: unknown[];
  expectedSignals: string[];
  contradictionSignals: string[];
  observationWindows: string[];
  observedReturn: unknown;
  declaredReturnEvidenceRefs: string[];
  returnEvidenceRefs: string[];
  rejectedReturnEvidenceRefs: string[];
  evidenceValidationWarning: string | null;
  evidenceValidationSucceeded: boolean;
  returnTraceability: 'VERIFIED_EVIDENCE_LINKED' | 'DECLARED_BUT_UNVERIFIED' | 'UNLINKED_OBSERVATION';
  independentInterval?:unknown;
  contrastMode?:'DETERMINISTIC_INTERVAL';
};

const COMPARABLE_FIELDS = [
  'primaryHypothesis',
  'rivalHypotheses',
  'predictions',
  'discriminatingObservations',
  'stoppingConditions',
  'expectedSignals',
  'contradictionSignals',
  'observationWindows',
  'observedReturn',
  'declaredReturnEvidenceRefs',
  'returnEvidenceRefs',
  'rejectedReturnEvidenceRefs',
  'evidenceValidationWarning',
  'returnTraceability',
] as const;

export function returnContrastInputFingerprint(input: ReturnContrastInputs): string {
  if (!input.returnEventId.trim()) throw new Error('RETURN_EVENT_ID_REQUIRED');
  return createHash('sha256').update(JSON.stringify(canonical({
    contract: SFI_RETURN_CONTRAST_IDEMPOTENCY,
    ...semanticInputs(input),
  }))).digest('hex');
}

/**
 * A known contrast is reusable ONLY for the same immutable RETURN source.
 * New records contain a full-fingerprint: legacy records from the existing
 * 1.2 owner are compared field-for-field (no trust in classification labels).
 * Missing legacy fields, a degraded evidence read, or any changed dependency
 * forces an authorized new attempt rather than silently suppressing it.
 */
export function reusableReturnContrast(
  existingContrast: unknown,
  input: ReturnContrastInputs,
): boolean {
  const event = record(existingContrast);
  const payload = record(event.payload);
  if (event.event_name !== 'SFI_UNIVERSAL_RETURN_CONTRASTED'
      || !Array.isArray(event.lineage)
      || !event.lineage.includes(input.returnEventId)) return false;
  const fingerprint = returnContrastInputFingerprint(input);
  // A legacy textual or AI contrast may be kept for review, but can never
  // satisfy the deterministic lane. No compatibility fallback across modes.
  if(input.contrastMode==='DETERMINISTIC_INTERVAL'){
    return payload.contrastMode===input.contrastMode
      && payload.classificationSource==='DETERMINISTIC_INTERVAL'
      && payload.additionalModelCalls===0
      && payload.contrastInputFingerprint===fingerprint
      && same(payload.independentInterval,input.independentInterval);
  }
  if(payload.contrastMode==='DETERMINISTIC_INTERVAL'||payload.classificationSource==='DETERMINISTIC_INTERVAL')return false;
  if (typeof payload.contrastInputFingerprint === 'string') {
    return payload.contrastInputFingerprint === fingerprint;
  }
  // Backwards-compatible containment for historical SFI-RETURN-CONTRAST-1.2
  // records. A past failed evidence query is not proof of unchanged evidence.
  if (payload.contract !== 'SFI-RETURN-CONTRAST-1.2' || !input.evidenceValidationSucceeded) return false;
  return COMPARABLE_FIELDS.every(key =>
    Object.prototype.hasOwnProperty.call(payload, key)
      && same(comparableValue(key, payload[key]), comparableValue(key, input[key])));
}

export const SFI_INDEPENDENT_INTERVAL_RETURN='SFI-INDEPENDENT-INTERVAL-RETURN-1.0' as const;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const nonempty=(v:unknown):v is string=>typeof v==='string'&&!!v.trim();
/**
 * PostgREST serializes timestamptz with an explicit offset and up to six
 * fractional digits. Compare integer microseconds, not JS's rounded Date.
 * Reject timezone-less, impossible calendar dates, leap seconds and precision
 * beyond the database's timestamp resolution instead of guessing.
 */
export function parseExplicitUtcInstant(value:unknown):{microseconds:bigint;canonical:string}|null{
 if(typeof value!=='string')return null;
 const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
 if(!m||m[1].startsWith('0000')||m[3]==='-00:00')return null;
 const base=Date.parse(m[1]+'Z');
 if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,19)!==m[1])return null;
 const zone=m[3];let offset=0;
 if(zone!=='Z'){
  const hours=Number(zone.slice(1,3)),minutes=Number(zone.slice(4,6));
  if(hours>14||minutes>59||(hours===14&&minutes!==0))return null;
  offset=(zone[0]==='-'?-1:1)*(hours*60+minutes);
 }
 const millis=base-offset*60000,utcDate=new Date(millis).toISOString();
 if(!/^\d{4}-/.test(utcDate)||utcDate.startsWith('0000'))return null;
 const fraction=(m[2]??'').padEnd(6,'0');
 return {microseconds:BigInt(millis)*1000n+BigInt(fraction),canonical:utcDate.slice(0,19)+'.'+fraction+'Z'};
}
const utc=(v:unknown)=>parseExplicitUtcInstant(v)?.microseconds??null;

/**
 * Deterministic interval contrast for an explicitly frozen operational target.
 * Only original, separately sourced observed records can enter this narrow
 * zero-model lane. Source separation is a recorded provenance check, not
 * metrological certification or causal proof. Other data require review.
 */
export function evaluateIndependentIntervalReturn(input:{
 prediction:unknown;preregisteredAt:string;preregisteredSequence:number;returnAt:string;returnSequence:number;
 tenantId:string;cycleId:string;baselineEvents:unknown[];returnEvents:unknown[];
}){
 const p=record(input.prediction),t0=utc(input.preregisteredAt),t1=utc(input.returnAt),from=utc(p.windowStart),until=utc(p.windowEnd);
 const abstain=(reason:string)=>({contract:SFI_INDEPENDENT_INTERVAL_RETURN,classification:'INCONCLUSIVE' as const,reason,receipt:null});
 if(p.contract!==SFI_INDEPENDENT_INTERVAL_RETURN||!nonempty(p.quantity)||!nonempty(p.unit)||!nonempty(p.scope)||!finite(p.expectedLow)||!finite(p.expectedHigh)||p.expectedLow>p.expectedHigh||
 !Array.isArray(p.baselineRefs)||!p.baselineRefs.length||p.baselineRefs.length>20||p.baselineRefs.some(x=>!nonempty(x))||new Set(p.baselineRefs).size!==p.baselineRefs.length||
 t0===null||t1===null||from===null||until===null||from<=t0||until<from||t1<from||!wasRecordedBeforeReturn(input.preregisteredSequence,input.returnSequence))return abstain('FROZEN_INTERVAL_DESIGN_MISSING_OR_INVALID');
 const qualify=(value:unknown,baseline:boolean)=>{
  const e=record(value),q=record(e.payload),m=record(q.measurement),s=record(e.source),event=utc(e.occurred_at),recorded=utc(e.created_at),observed=utc(m.observedAt);
  if(e.epistemic_class!=='observed'||!nonempty(e.event_id)||!nonempty(e.hash_self)||!/^[a-f0-9]{64}$/.test(e.hash_self)||!nonempty(s.sourceId)||!nonempty(s.sourceType)||
    !Array.isArray(e.lineage)||e.lineage.length!==0||q.tenantId!==input.tenantId||q.cycleId!==input.cycleId||
    m.quantity!==p.quantity||m.unit!==p.unit||m.scope!==p.scope||q.synthetic===true||q.test===true||q.fixture===true||['SIMULATED','TEST_SYNTHETIC','FAILED_EXPERIMENT'].includes(String(q.classification))||!finite(m.value)||!finite(m.uncertainty)||m.uncertainty<0||
    event===null||recorded===null||observed===null||observed>event||event>recorded||
    !Number.isSafeInteger(e.sequence)||(!baseline&&!(Number(e.sequence)>input.preregisteredSequence&&Number(e.sequence)<input.returnSequence))||
    (baseline&&!(Number(e.sequence)<input.preregisteredSequence&&recorded<=t0))||
    (!baseline&&!(observed>=from&&observed<=until&&recorded<=t1))||
    !finite(m.value-m.uncertainty)||!finite(m.value+m.uncertainty))return null;
  return {eventId:e.event_id,hash:e.hash_self,sourceId:s.sourceId,sourceType:s.sourceType,observedAt:parseExplicitUtcInstant(m.observedAt)!.canonical,value:m.value,uncertainty:m.uncertainty};
 };
 const baseline=input.baselineEvents.map(v=>qualify(v,true)),returns=input.returnEvents.map(v=>qualify(v,false));
 if(baseline.length!==p.baselineRefs.length||baseline.some(x=>!x)||!returns.length||returns.some(x=>!x)||returns.length>50)return abstain('OBSERVED_RECORD_OR_SCOPE_NOT_VERIFIED');
 const b=baseline.filter((x):x is NonNullable<typeof x>=>x!==null).sort((a,b)=>a.eventId.localeCompare(b.eventId)),r=returns.filter((x):x is NonNullable<typeof x>=>x!==null).sort((a,b)=>a.eventId.localeCompare(b.eventId));
 if(!p.baselineRefs.every(x=>b.some(y=>y.eventId===x))||new Set(r.map(x=>x.eventId)).size!==r.length||new Set(r.map(x=>x.hash)).size!==r.length||r.some(x=>b.some(y=>y.eventId===x.eventId||y.hash===x.hash||y.sourceId===x.sourceId)))return abstain('REUSED_OR_SHARED_SOURCE_IDENTITY');
 const decisions=r.map(x=>x.value-x.uncertainty>=Number(p.expectedLow)&&x.value+x.uncertainty<=Number(p.expectedHigh)?'CONFIRMED':x.value+x.uncertainty<Number(p.expectedLow)||x.value-x.uncertainty>Number(p.expectedHigh)?'CONTRADICTED':'INCONCLUSIVE');
 if(decisions.includes('INCONCLUSIVE')||new Set(decisions).size!==1)return abstain('UNCERTAINTY_OR_MIXED_RETURN');
 const classification=decisions[0] as 'CONFIRMED'|'CONTRADICTED';
 return {contract:SFI_INDEPENDENT_INTERVAL_RETURN,classification,reason:'OBSERVED_INTERVAL_'+classification,receipt:{quantity:p.quantity,unit:p.unit,scope:p.scope,expectedLow:p.expectedLow,expectedHigh:p.expectedHigh,windowStart:parseExplicitUtcInstant(p.windowStart)!.canonical,windowEnd:parseExplicitUtcInstant(p.windowEnd)!.canonical,baseline:b,observations:r,sourceBoundary:'DISTINCT_REGISTERED_ORIGINAL_SOURCE_IDENTITIES_NOT_METROLOGICAL_PROOF',canonicalMutation:false}};
}


/** UUID with deterministic semantic identity, scoped to the existing ledger. */
export function returnAdaptiveEventId(kind:string,tenantId:string,cycleId:string,revision:string){
 const h=createHash('sha256').update(JSON.stringify([SFI_INDEPENDENT_INTERVAL_RETURN,kind,tenantId,cycleId,revision])).digest('hex');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
}

export const independentIntervalReceiptsMatch=(left:unknown,right:unknown)=>same(left,right);
