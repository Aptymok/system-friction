import { parseExplicitUtcInstant, isIsoCalendarDate } from '../../core/validation/explicitUtcInstant';
import { WORLDSPECT_DOMAINS } from './vector-contract'
import {
  legacyWorldSpectNormalization,
  type SourceObservation,
  type WorldSpectDomain,
  type WorldSpectLayer,
} from './source-adapter-contract'

// This is the source contract for the actual scheduled adapter panel.
// Atlas candidate families remain in atlas/indicator-registry.ts. A successful
// fetch verifies availability, not construct validity or pressure calibration.
export const WORLDSPECT_SOURCE_ADMISSION_CONTRACT='SFI-WORLD-SOURCE-ADMISSION-1.0' as const;

export type WorldSpectSourceDefinition = {
  sourceId: string;
  domain: WorldSpectDomain;
  layer: WorldSpectLayer;
  metric: string;
  unit: string;
  scope: string;
  timeBasis: string;
  forbiddenInterpretation: string;
  documentation: string;
  admission: 'CONTEXT_ONLY';
  nativeKind?: 'REPORTED_ANNUAL_STOCK'|'VERSIONED_CATALOG_COUNT'|'ESTIMATED_ANNUAL_RATE'|'REPORTED_ANNUAL_PERCENTAGE'|'SURVEY_QUARTERLY_MEAN';
  attribution?: string;
  license?: string;
};

const docs = {
  pageviews:'https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/concepts/page-views.html',
  gdp:'https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG?locations=1W',
  noaa:'https://www.ncei.noaa.gov/products/land-based-station/noaa-global-temp',
  nasa:'https://data.giss.nasa.gov/gistemp/data_v4.html',
};

function source(sourceId: string, domain: WorldSpectDomain, layer: WorldSpectLayer,
  metric: string, unit: string, scope: string, timeBasis: string,
  forbiddenInterpretation: string, documentation: string): WorldSpectSourceDefinition {
  return {sourceId, domain, layer, metric, unit, scope, timeBasis, forbiddenInterpretation, documentation, admission:'CONTEXT_ONLY'};
}

function views(id:string, domain:WorldSpectDomain, page:string) {
  return source(id,domain,'ATTENTION','Page requests for '+page,'page views',
    'One English Wikipedia article; all access, user category','Daily records in declared 31-day retrieval window',
    'Not unique persons, representative public opinion, disease, behavior or pressure',docs.pageviews);
}
export const WORLDSPECT_SOURCE_REGISTRY: readonly WorldSpectSourceDefinition[] = [
  views('cultural_wikimedia_pageviews_public','CULTURAL','Culture'),
  source('economy_worldbank_public','ECONOMY','MACRO','Real GDP growth, annual','percent change',
    'World Bank WLD aggregate','Annual reference year, not retrieval time',
    'Positive or negative GDP growth alone is not economic pressure; not an intraday measurement',docs.gdp),
  views('memetic_wikimedia_pageviews_public','MEMETIC','Internet meme'),
  source('climate_nasa_gistemp_global_public','CLIMATE','PHYSICAL','Global land-ocean monthly surface temperature anomaly','°C',
    'NASA GISTEMP v4 global estimate from station and ocean observations','Latest reported reference month; baseline 1951–1980; retains revisions',
    'Not local weather, exposure, observed damages or a calibrated pressure score',docs.nasa),
  source('climate_noaa_global_monthly_public','CLIMATE','PHYSICAL','Global land-ocean monthly surface temperature departure','°C',
    'NOAA Climate at a Glance product; provider-reported baseline','Reported reference month and provider baseline, separate from retrieval time',
    'Not local weather, damage or a calibrated pressure score; shares some underlying stations/ocean data with NASA',docs.noaa),
  {...source('geopolitical_unhcr_refugee_stock_public','GEOPOLITICAL','GOVERNANCE','UNHCR-reported refugee population at year end','persons',
    'Worldwide aggregate under UNHCR mandate, including refugee-like situations; excluding UNRWA and other displacement categories',
    'Latest populated completed reference year in the two-year query window; retrieval is not the stock date',
    'Not conflict events, displacement flows, total forced displacement, geopolitical risk or pressure','https://www.unhcr.org/refugee-statistics/methodology/data-content/'),
    nativeKind:'REPORTED_ANNUAL_STOCK',attribution:'UNHCR Refugee Population Statistics Database',license:'https://www.unhcr.org/terms-and-conditions-data.html'},
  {...source('tech_cisa_kev_catalog_public','TECH','DIGITAL_ACTIVITY','CISA Known Exploited Vulnerabilities catalog entries','catalogued CVE records',
    'CISA KEV official GitHub mirror; known exploitation and catalog inclusion, not current activity',
    'Catalog version and provider release timestamp, distinct from retrieval',
    'Not exploitation incidents, affected systems, attack frequency, technological capability or pressure','https://github.com/cisagov/kev-data'),
    nativeKind:'VERSIONED_CATALOG_COUNT',attribution:'Cybersecurity and Infrastructure Security Agency (CISA)',license:'https://github.com/cisagov/kev-data/blob/develop/LICENSE'},
  {...source('bio_who_tb_incidence_public','BIO','BIO_HEALTH','WHO estimated tuberculosis incidence','estimated cases per 100,000 persons',
    'Global annual estimated new and relapse tuberculosis cases per 100,000 population, not directly observed case count',
    'Latest populated completed reference year in the two-year window; provider date and uncertainty retained',
    'Not all disease, global health condition, epidemic risk or pressure','https://data.who.int/indicators/i/13B4226/C288D13'),
    nativeKind:'ESTIMATED_ANNUAL_RATE',attribution:'World Health Organization, Global Health Observatory, MDG_0000000020',license:'https://data.who.int/about/data/terms-and-conditions'},
  {...source('geo_digital_itu_internet_users_public','GEO_DIGITAL','DIGITAL_ACTIVITY','Individuals using the Internet in the last three months','percent of population',
    'World Bank WLD aggregate of ITU Internet use indicator; use from any location or device',
    'Latest populated completed reference year in the two-year query; WDI update date, not retrieval time',
    'Not connectivity quality, access affordability, data flow, surveillance, digital sovereignty or pressure','https://databank.worldbank.org/metadataglossary/world-development-indicators/series/IT.NET.USER.ZS'),
    nativeKind:'REPORTED_ANNUAL_PERCENTAGE',attribution:'International Telecommunication Union (ITU), World Bank World Development Indicators',license:'https://creativecommons.org/licenses/by/4.0/'},
  {...source('institutional_ipu_women_parliament_public','INSTITUTIONAL','GOVERNANCE','Proportion of national single or lower parliamentary seats held by women','percent of occupied seats',
    'World Bank WLD aggregate of IPU parliamentary representation indicator; legislatures with reported data',
    'Latest populated completed reference year in the two-year query; WDI update date, not retrieval time',
    'Not quality of governance, actual participation, parliamentary power, political freedom, institutional performance or pressure','https://data.worldbank.org/indicator/SG.GEN.PARL.ZS'),
    nativeKind:'REPORTED_ANNUAL_PERCENTAGE',attribution:'Inter-Parliamentary Union (IPU), World Bank World Development Indicators',license:'https://creativecommons.org/licenses/by/4.0/'},
  {...source('affective_ons_uk_anxiety_public','AFFECTIVE','AFFECTIVE_PROXY','Self-reported anxiety yesterday: population mean','score out of 10',
    'United Kingdom residents aged 16+, ONS Annual Population Survey weighted national estimate; non-seasonally adjusted, official statistics in development',
    'Latest jointly released complete survey quarter; publication date, provider confidence bounds and sample size, separate from retrieval',
    'Not global affect, individual mental state, clinical anxiety, social-media sentiment or calibrated pressure; proxy only for the wider affective domain','https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/datasets/quarterlypersonalwellbeingestimatesnonseasonallyadjusted'),
    nativeKind:'SURVEY_QUARTERLY_MEAN',attribution:'Office for National Statistics (ONS), Annual Population Survey',license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'},
];

/** Keep the acquired context and its native units, but withhold all numerical
 * pressure/dynamics until the measurement and transform are independently
 * qualified. No historical observations are rewritten by this admission. */
export function qualifyPublicSourceObservation(observation:SourceObservation):SourceObservation {
  const definition=WORLDSPECT_SOURCE_REGISTRY.find(source=>source.sourceId===observation.sourceId);
  const raw=observation.raw && typeof observation.raw==='object' && !Array.isArray(observation.raw)
    ? observation.raw as Record<string,unknown> : {payload:observation.raw};
  const native=raw.raw_value ?? raw.total_count ?? raw.total_hits ?? raw.total_views ?? raw.hits ?? raw.total_count_registry ?? null;
  const fetched=observation.status==='ACTIVE' && !observation.error;
  return {
    ...observation,
    domain:definition?.domain ?? observation.domain,
    layer:definition?.layer ?? 'UNKNOWN',
    meaning: {
      indicator:definition?.metric ?? observation.sourceId,
      description:definition ? definition.scope+'; '+definition.timeBasis : 'Unregistered public source. No pressure interpretation admitted.',
      high_means:'More of the specified native quantity only; no calibrated pressure meaning.',
      low_means:'Less of the specified native quantity only; no calibrated pressure meaning.',
    },
    status:fetched ? 'CONTEXT_ONLY' : observation.status,
    value:null,
    normalization:{
      ...legacyWorldSpectNormalization(null),
      nativeValue:typeof native==='number' && Number.isFinite(native) ? native : null,
      nativeUnit:definition?.unit ?? null,
      status:'DECLARED',
    },
    velocity:0,volatility:0,persistence:0,trust:0,degradation:1,sourceCount:0,signal:{},
    raw:{...raw, measurementQualification:{
      ...(definition ?? {sourceId:observation.sourceId,admission:'CONTEXT_ONLY',forbiddenInterpretation:'Unknown source semantics'}),
      retrievedAt:observation.observedAt,
      pressureAdmission:'WITHHELD_PENDING_VALIDATION',
      dynamicsAdmission:'WITHHELD_PENDING_COMPARABLE_SERIES',
    }},
  };
}

/** Admission is scoped to the current uncalibrated public panel. Historic
 * snapshots remain immutable; their scores are not usable as current evidence.
 * A future validated instrument must change this admission with evidence, not
 * merely change a label in a stored payload. */
export function isWorldPressureWithheld(_sources:readonly {key?:unknown;sourceId?:unknown}[], _payload?:unknown):boolean {
  // The only installed registry admits native context; there is deliberately
  // no calibrated pressure admission. Unknown/manual sources cannot opt in.
  return _sources.length===0||_sources.some(source=>{const def=WORLDSPECT_SOURCE_REGISTRY.find(def=>def.sourceId===(source?.key??source?.sourceId));return !def||def.admission==='CONTEXT_ONLY';});
}

export function isRegisteredWorldContext(sourceId:unknown):boolean {
  return WORLDSPECT_SOURCE_REGISTRY.some(definition=>definition.sourceId===sourceId);
}
export function isRetrospectiveWorldPayload(payload:unknown):boolean {
  return !!payload&&typeof payload==='object'&&!Array.isArray(payload)&&(payload as Record<string,unknown>).retrospective_recovery===true;
}
export function isAdmittedWorldContext(observation:unknown,asOf:string=new Date().toISOString()):observation is SourceObservation {
  if(!observation||typeof observation!=='object'||Array.isArray(observation))return false;
  const obs=observation as SourceObservation;
  const definition=WORLDSPECT_SOURCE_REGISTRY.find(def=>def.sourceId===obs.sourceId);
  const retrieved=parseExplicitUtcInstant(obs.observedAt),cutoff=parseExplicitUtcInstant(asOf);
  if(!definition||!retrieved||!cutoff||retrieved.microseconds>cutoff.microseconds||!obs.normalization||typeof obs.normalization!=='object'||obs.value!==null||obs.normalization.normalizedValue!==null
    ||!['CONTEXT_ONLY','DEGRADED_BLOCKING','RATE_LIMITED','AWAITING_CREDENTIALS','EMPTY_RESULT','MISSING_DATA','STALE_DATA','DISABLED'].includes(obs.status)
    ||obs.trust!==0||obs.sourceCount!==0||obs.velocity!==0||obs.volatility!==0||obs.persistence!==0||!obs.signal||Object.keys(obs.signal).length!==0||isRetrospectiveWorldPayload(obs.raw))return false;
  if(obs.status!=='CONTEXT_ONLY')return obs.normalization.nativeValue===null;
  const raw=obs.raw&&typeof obs.raw==='object'&&!Array.isArray(obs.raw)?obs.raw as Record<string,unknown>:{};
  const q=raw.measurementQualification&&typeof raw.measurementQualification==='object'&&!Array.isArray(raw.measurementQualification)?raw.measurementQualification as Record<string,unknown>:{};
  return obs.domain===definition.domain&&obs.layer===definition.layer&&obs.normalization.nativeUnit===definition.unit&&typeof obs.normalization.nativeValue==='number'&&Number.isFinite(obs.normalization.nativeValue)
    &&obs.normalization.status==='DECLARED'&&q.sourceId===definition.sourceId&&q.domain===definition.domain&&q.unit===definition.unit&&q.admission===definition.admission&&q.pressureAdmission==='WITHHELD_PENDING_VALIDATION'&&q.dynamicsAdmission==='WITHHELD_PENDING_COMPARABLE_SERIES'&&q.retrievedAt===obs.observedAt;
}

type ExplicitInstant=NonNullable<ReturnType<typeof parseExplicitUtcInstant>>;
function nativeClock(definition:WorldSpectSourceDefinition,value:unknown,retrieved:ExplicitInstant):string|null {
  const calendarOnly=definition.nativeKind==='REPORTED_ANNUAL_PERCENTAGE'||definition.nativeKind==='SURVEY_QUARTERLY_MEAN';
  // Date-only publication metadata remains a date; no midnight or timezone
  // is invented. Only compare its calendar day with the retrieval UTC day.
  if(calendarOnly)return isIsoCalendarDate(value)&&value<=retrieved.canonical.slice(0,10)?value:null;
  const timestamp=parseExplicitUtcInstant(value);
  return typeof value==='string'&&timestamp&&timestamp.microseconds<=retrieved.microseconds?value:null;
}
function nativeVersion(definition:WorldSpectSourceDefinition,value:unknown,retrieved:ExplicitInstant):string|null {
  if(typeof value!=='string')return null;
  const day=definition.nativeKind==='VERSIONED_CATALOG_COUNT'&&/^\d{4}\.\d{2}\.\d{2}$/.test(value)?value.replaceAll('.','-')
    :definition.nativeKind==='REPORTED_ANNUAL_PERCENTAGE'?value
    :definition.nativeKind==='SURVEY_QUARTERLY_MEAN'&&/^\d{4}-Q[1-4]@\d{4}-\d{2}-\d{2}$/.test(value)?value.slice(8):null;
  return isIsoCalendarDate(day)&&day<=retrieved.canonical.slice(0,10)?value:null;
}
function hasNativeReferenceClock(definition:WorldSpectSourceDefinition,data:Record<string,unknown>,referencePeriod:unknown,retrieved:ExplicitInstant):boolean {
  if(definition.nativeKind!=='VERSIONED_CATALOG_COUNT')return true;
  // A CISA count is meaningful only for its specific catalog release.
  // Quarantine invalid legacy metadata at read time without editing its row.
  const published=parseExplicitUtcInstant(data.sourcePublishedAt),reference=parseExplicitUtcInstant(referencePeriod);
  return published!==null&&reference!==null&&published.microseconds===reference.microseconds
    &&published.microseconds<=retrieved.microseconds&&nativeVersion(definition,data.sourceVersion,retrieved)!==null;
}
function nativeMetadata(definition:WorldSpectSourceDefinition,data:Record<string,unknown>,center:unknown,retrieved:ExplicitInstant) {
  const u=data.nativeUncertainty&&typeof data.nativeUncertainty==='object'&&!Array.isArray(data.nativeUncertainty)?data.nativeUncertainty as Record<string,unknown>:{};
  const low=u.low,high=u.high;
  const uncertainty=(definition.nativeKind==='ESTIMATED_ANNUAL_RATE'||definition.nativeKind==='SURVEY_QUARTERLY_MEAN')&&typeof center==='number'&&Number.isFinite(center)
    &&typeof low==='number'&&Number.isFinite(low)&&low>=0&&typeof high==='number'&&Number.isFinite(high)&&low<=center&&center<=high
    ?{low,high,label:'Provider-reported uncertainty bounds'}:null;
  return {nativeKind:definition.nativeKind??null,attribution:definition.attribution??null,license:definition.license??null,
    sourcePublishedAt:nativeClock(definition,data.sourcePublishedAt,retrieved),
    sourceUpdatedAt:nativeClock(definition,data.sourceUpdatedAt,retrieved),
    sourceVersion:nativeVersion(definition,data.sourceVersion,retrieved),
    nativeSampleSize:definition.nativeKind==='SURVEY_QUARTERLY_MEAN'&&typeof data.nativeSampleSize==='number'&&Number.isSafeInteger(data.nativeSampleSize)&&data.nativeSampleSize>0?data.nativeSampleSize:null,
    responseSha256:typeof data.responseSha256==='string'&&/^[a-f0-9]{64}$/.test(data.responseSha256)?data.responseSha256:null,
    qualityResponseSha256:definition.nativeKind==='SURVEY_QUARTERLY_MEAN'&&typeof data.qualityResponseSha256==='string'&&/^[a-f0-9]{64}$/.test(data.qualityResponseSha256)?data.qualityResponseSha256:null,
    nativeUncertainty:uncertainty};
}

/** Public, source-specific native quantities only; do not expose arbitrary raw
 * payloads, user evidence or unverified historic heuristic values. */
export function readPublicSourceContext(payload:unknown) {
  const raw=payload && typeof payload==='object'?payload as Record<string,unknown>:{};
  return (Array.isArray(raw.observations)?raw.observations:[]).flatMap(item=>{
    if(!item||typeof item!=='object') return [];
    const observation=item as SourceObservation;
    const definition=WORLDSPECT_SOURCE_REGISTRY.find(source=>source.sourceId===observation.sourceId);
    const data=observation.raw && typeof observation.raw==='object' && !Array.isArray(observation.raw)?observation.raw as Record<string,unknown>:{};
    const retrieved=parseExplicitUtcInstant(observation.observedAt);
    if(!definition||observation.status!=='CONTEXT_ONLY'||!isAdmittedWorldContext(observation)||!retrieved) return [];
    const referencePeriod=data.referencePeriod??data.referenceYear??(data.start&&data.end?{start:data.start,end:data.end}:null);
    if(!hasNativeReferenceClock(definition,data,referencePeriod,retrieved))return [];
    return [{
      sourceId:definition.sourceId,domain:definition.domain,metric:definition.metric,scope:definition.scope,
      timeBasis:definition.timeBasis,documentation:definition.documentation,
      nativeValue:observation.normalization.nativeValue,nativeUnit:definition.unit,referencePeriod,referenceBaseline:data.referenceBaseline??null,
      retrievedAt:observation.observedAt,pressureAdmission:'WITHHELD_PENDING_VALIDATION' as const,
      ...nativeMetadata(definition,data,observation.normalization.nativeValue,retrieved),

    }];
  });
}

export type PublicNativeSourceContext = ReturnType<typeof readPublicSourceContext>[number];

/** Derived coverage topology of the native-source panel, not a pressure
 * surface. The domain schema includes unavailable categories. Distinct source
 * receipts count once; native quantities are never summed across units. */
export function projectNativeSourceTopography(context:unknown) {
  const domains=WORLDSPECT_DOMAINS;
  const observed=new Map<string,PublicNativeSourceContext>();
  for(const item of Array.isArray(context)?context:[]) {
    if(!item||typeof item!=='object')continue;
    const source=item as Partial<PublicNativeSourceContext>;
    const definition=WORLDSPECT_SOURCE_REGISTRY.find(def=>def.sourceId===source.sourceId);
    if(!definition||source.domain!==definition.domain||source.nativeUnit!==definition.unit||source.metric!==definition.metric||source.pressureAdmission!=='WITHHELD_PENDING_VALIDATION')continue;
    const retrieved=parseExplicitUtcInstant(source.retrievedAt);
    if(typeof source.retrievedAt!=='string'||!retrieved||!(typeof source.nativeValue==='number'&&Number.isFinite(source.nativeValue)))continue;
    if(!hasNativeReferenceClock(definition,source as Record<string,unknown>,source.referencePeriod,retrieved))continue;
    const previous=observed.get(definition.sourceId);
    if(previous&&parseExplicitUtcInstant(previous.retrievedAt)!.microseconds>=retrieved.microseconds)continue;
    observed.set(definition.sourceId,{sourceId:definition.sourceId,domain:definition.domain,metric:definition.metric,scope:definition.scope,timeBasis:definition.timeBasis,documentation:definition.documentation,nativeValue:source.nativeValue,nativeUnit:definition.unit,referencePeriod:source.referencePeriod??null,referenceBaseline:source.referenceBaseline??null,retrievedAt:source.retrievedAt,pressureAdmission:'WITHHELD_PENDING_VALIDATION',...nativeMetadata(definition,source as Record<string,unknown>,source.nativeValue,retrieved)});
  }
  const projected=domains.map(domain=>{
    const registeredSourceCount=WORLDSPECT_SOURCE_REGISTRY.filter(def=>def.domain===domain).length;
    const sources=[...observed.values()].filter(source=>source.domain===domain).sort((a,b)=>a.sourceId.localeCompare(b.sourceId));
    return {domain,registeredSourceCount,sourceCount:sources.length,sources,status:sources.length?'NATIVE_CONTEXT_AVAILABLE' as const:registeredSourceCount?'AWAITING_CONTEXT' as const:'NO_REGISTERED_SOURCE' as const};
  });
  return {domains:projected,sourceCount:observed.size,observedDomainCount:projected.filter(domain=>domain.sourceCount>0).length,pressure:null,epistemicClass:'DERIVED_COVERAGE_NOT_PRESSURE' as const};
}

/** Visualization kernel only. Coordinates are semantic display positions,
 * not geography; amplitude is a count of distinct source receipts. */
export function sampleNativeSourceCoverage(
  topography:ReturnType<typeof projectNativeSourceTopography>,
  positions:Partial<Record<WorldSpectDomain,readonly[number,number]>>,
  point:{x:number;y:number},aspect:number,
):number {
  if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(aspect)||aspect<=0)return 0;
  return topography.domains.reduce((sum,domain)=>{
    const position=positions[domain.domain];
    if(!domain.sourceCount||!position)return sum;
    const [x,y]=position;
    const squaredDistance=((point.x-x)*aspect)**2+(point.y-y)**2;
    return sum+domain.sourceCount*Math.exp(-squaredDistance/.012);
  },0);
}
