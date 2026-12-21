import 'server-only';

import { createHash } from 'node:crypto';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { collectWorldBankCountry,resolveWorldBankCountry,WORLD_COLLECTOR_VERSION } from './worldCycle';

export const INEGI_NATIONAL_FIELD_VERSION = 'SFI-INEGI-NATIONAL-2026.12.1';

export type InegiIndicatorSpec = {
  key: string;
  indicatorId: string;
  label: string;
  geography: string;
  source: 'BISE' | 'BIE';
  affectedSystems: string[];
  actors: string[];
  scenarioIds: string[];
};

export const INEGI_NATIONAL_SCENARIOS = [
  {
    id: 'MEX-LABOR-01',
    label: 'Trabajo, informalidad y transición ocupacional',
    question: '¿Qué configuraciones laborales persisten, se desplazan o divergen entre entidades y cohortes?',
    lanes: ['API_INDICATORS', 'ENOE_MICRODATA'],
  },
  {
    id: 'MEX-HOUSEHOLD-01',
    label: 'Presión sobre hogares',
    question: '¿Dónde divergen ingreso, gasto, precios y capacidad material de los hogares?',
    lanes: ['API_INDICATORS', 'ENIGH_MICRODATA', 'INPC'],
  },
  {
    id: 'MEX-PRODUCTIVE-01',
    label: 'Estructura productiva territorial',
    question: '¿Cómo cambia la densidad, composición y concentración de unidades económicas por territorio?',
    lanes: ['DENUE_API', 'CENSOS_ECONOMICOS'],
  },
  {
    id: 'MEX-SECURITY-01',
    label: 'Seguridad, victimización y confianza institucional',
    question: '¿Dónde divergen incidencia, percepción, denuncia y confianza en instituciones?',
    lanes: ['ENVIPE_MICRODATA', 'ENSU', 'GOVERNMENT_STATISTICS'],
  },
  {
    id: 'MEX-TERRITORY-01',
    label: 'Territorio, demografía y acceso',
    question: '¿Qué cambios demográficos y territoriales alteran acceso, concentración y dependencia regional?',
    lanes: ['API_INDICATORS', 'CENSUS', 'GEOSTATISTICAL_DATA', 'DENUE_API'],
  },
  {
    id: 'MEX-WELLBEING-01',
    label: 'Bienestar observado y condiciones materiales',
    question: '¿Dónde convergen o se contradicen bienestar reportado y condiciones económicas observables?',
    lanes: ['ENBIARE', 'ENIGH_MICRODATA', 'API_INDICATORS'],
  },
] as const;

const DEFAULT_INDICATORS: InegiIndicatorSpec[] = [
  {
    key: 'population_total',
    indicatorId: '1002000001',
    label: 'Población total',
    geography: '00',
    source: 'BISE',
    affectedSystems: ['population', 'territory', 'public_services'],
    actors: ['households', 'government'],
    scenarioIds: ['MEX-TERRITORY-01'],
  },
];

const STATE_CODES = Array.from({ length: 32 }, (_, index) => String(index + 1).padStart(2, '0'));
const INDICATORS_DOC_URL = 'https://www.inegi.org.mx/servicios/api_indicadores.html';
const DENUE_DOC_URL = 'https://www.inegi.org.mx/servicios/api_denue.html';

type Row = Record<string, unknown>;

type NationalObservation = {
  sourceId: string;
  sourceFamily: string;
  publisher: string;
  observationKind: string;
  externalId: string;
  title: string;
  summary: string | null;
  observedAt: string | null;
  releasedAt: string | null;
  countryCodes: string[];
  actors: string[];
  affectedSystems: string[];
  payload: Row;
  sourceUrl: string;
  confidence: number;
};

function record(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(record).filter((row) => Object.keys(row).length > 0) : [];
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replaceAll(',', ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function hash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function parseInegiDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const parsed = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12));
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }
  const parsed = new Date(raw);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function referencePeriodEnd(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const year = raw.match(/^(\d{4})$/);
  if (year) return new Date(Date.UTC(Number(year[1]), 11, 31, 23, 59, 59, 999)).toISOString();

  const month = raw.match(/^(\d{4})[-/]([01]?\d)$/);
  if (month) return new Date(Date.UTC(Number(month[1]), Number(month[2]), 0, 23, 59, 59, 999)).toISOString();

  const quarter = raw.match(/^(\d{4})[-/ ]?(?:Q|T|TRIM(?:ESTRE)?)[ -]?([1-4])$/i);
  if (quarter) return new Date(Date.UTC(Number(quarter[1]), Number(quarter[2]) * 3, 0, 23, 59, 59, 999)).toISOString();

  return null;
}

function configuredIndicatorSpecs(): InegiIndicatorSpec[] {
  const raw = process.env.INEGI_INDICATOR_MANIFEST_JSON;
  if (!raw) return DEFAULT_INDICATORS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_INDICATORS;
    const custom = parsed.flatMap((item): InegiIndicatorSpec[] => {
      const row = record(item);
      const indicatorId = text(row.indicatorId);
      const key = text(row.key);
      const label = text(row.label);
      if (!indicatorId || !key || !label) return [];
      return [{
        key,
        indicatorId,
        label,
        geography: text(row.geography) ?? '00',
        source: row.source === 'BIE' ? 'BIE' : 'BISE',
        affectedSystems: Array.isArray(row.affectedSystems) ? row.affectedSystems.map(String) : [],
        actors: Array.isArray(row.actors) ? row.actors.map(String) : [],
        scenarioIds: Array.isArray(row.scenarioIds) ? row.scenarioIds.map(String) : [],
      }];
    });
    return custom.length ? custom : DEFAULT_INDICATORS;
  } catch {
    return DEFAULT_INDICATORS;
  }
}

function indicatorsToken() {
  return process.env.INEGI_INDICATORS_TOKEN ?? process.env.INEGI_API_TOKEN ?? null;
}

function denueToken() {
  return process.env.INEGI_DENUE_TOKEN ?? process.env.INEGI_API_TOKEN ?? null;
}

async function fetchJson(url: string, timeoutMs = 20_000): Promise<unknown> {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { 'user-agent': 'SystemFrictionInstitute/INEGI-National-Field' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`INEGI_HTTP_${response.status}`);
  return response.json();
}

function indicatorUrl(spec: InegiIndicatorSpec, token: string) {
  return `https://www.inegi.org.mx/app/api/indicadores/desarrolladores/jsonxml/INDICATOR/${encodeURIComponent(spec.indicatorId)}/es/${encodeURIComponent(spec.geography)}/false/${spec.source}/2.0/${encodeURIComponent(token)}?type=json`;
}

async function collectIndicator(spec: InegiIndicatorSpec, token: string): Promise<NationalObservation[]> {
  const payload = record(await fetchJson(indicatorUrl(spec, token)));
  const series = rows(payload.Series)[0] ?? {};
  const observations = rows(series.OBSERVATIONS);
  const releasedAt = parseInegiDate(series.LASTUPDATE);

  return observations.flatMap((observation) => {
    const period = text(observation.TIME_PERIOD);
    const value = numberValue(observation.OBS_VALUE);
    if (!period || value === null) return [];
    const geo = text(observation.COBER_GEO) ?? spec.geography;
    const raw = {
      indicatorId: spec.indicatorId,
      indicatorKey: spec.key,
      referencePeriod: period,
      value,
      unit: series.UNIT ?? null,
      frequency: series.FREQ ?? null,
      topic: series.TOPIC ?? null,
      source: series.SOURCE ?? spec.source,
      observationStatus: observation.OBS_STATUS ?? null,
      observationException: observation.OBS_EXCEPTION ?? null,
      observationSource: observation.OBS_SOURCE ?? null,
      observationNote: observation.OBS_NOTE ?? null,
      geography: geo,
      scenarioIds: spec.scenarioIds,
      knowledgeBoundary: {
        referenceAt: referencePeriodEnd(period),
        releasedAt,
        ingestionDoesNotBackdateKnowledge: true,
      },
    };
    return [{
      sourceId: 'inegi-indicators',
      sourceFamily: 'official_statistics',
      publisher: 'INEGI',
      observationKind: 'statistical_series_point',
      externalId: `indicator:${spec.indicatorId}:${geo}:${period}`,
      title: `${spec.label} · ${geo} · ${period}`,
      summary: `${spec.label}: ${value}${text(series.UNIT) ? ` ${text(series.UNIT)}` : ''}`,
      observedAt: referencePeriodEnd(period),
      releasedAt,
      countryCodes: ['MX'],
      actors: spec.actors,
      affectedSystems: spec.affectedSystems,
      payload: raw,
      sourceUrl: INDICATORS_DOC_URL,
      confidence: 0.98,
    } satisfies NationalObservation];
  });
}

function denueValue(row: Row, patterns: RegExp[], fallbackIndex: number): unknown {
  for (const [key, value] of Object.entries(row)) {
    if (patterns.some((pattern) => pattern.test(key))) return value;
  }
  return Object.values(row)[fallbackIndex];
}

async function collectDenueStateCounts(token: string): Promise<NationalObservation[]> {
  const areas = STATE_CODES.join(',');
  const url = `https://www.inegi.org.mx/app/api/denue/v1/consulta/Cuantificar/0/${areas}/0/${encodeURIComponent(token)}`;
  const fetchedAt = new Date().toISOString();
  const responseRows = rows(await fetchJson(url));

  return responseRows.flatMap((row) => {
    const activity = text(denueValue(row, [/actividad/i, /^ae$/i, /id.*act/i], 0)) ?? '0';
    const area = text(denueValue(row, [/area/i, /^ag$/i, /geo/i], 1));
    const total = numberValue(denueValue(row, [/total/i, /establec/i], 2));
    if (!area || total === null) return [];
    const payload = {
      activity,
      geographicArea: area,
      establishmentCount: total,
      stratum: '0',
      raw: row,
      scenarioIds: ['MEX-PRODUCTIVE-01', 'MEX-TERRITORY-01'],
      knowledgeBoundary: {
        currentSnapshot: true,
        releasedAt: fetchedAt,
        ingestionDoesNotBackdateKnowledge: true,
      },
    };
    return [{
      sourceId: 'inegi-denue',
      sourceFamily: 'official_economic_directory',
      publisher: 'INEGI',
      observationKind: 'establishment_count_snapshot',
      externalId: `denue:count:${activity}:${area}:stratum:0`,
      title: `DENUE · establecimientos · ${area}`,
      summary: `${total} establecimientos observados en el corte DENUE consultado`,
      observedAt: fetchedAt,
      releasedAt: fetchedAt,
      countryCodes: ['MX'],
      actors: ['businesses', 'workers', 'local_government'],
      affectedSystems: ['economic_structure', 'employment', 'territory', 'business_ecology'],
      payload,
      sourceUrl: DENUE_DOC_URL,
      confidence: 0.98,
    } satisfies NationalObservation];
  });
}


// Official ENOE quarterly national bulletins have a common state table. Keep
// the acquisition lane inside this collector and the existing world ledger.
export const ENOE_GEOGRAPHIES = [
  'Estados Unidos Mexicanos','Aguascalientes','Baja California','Baja California Sur','Campeche',
  'Coahuila de Zaragoza','Colima','Chiapas','Chihuahua','Ciudad de México','Durango','Guanajuato',
  'Guerrero','Hidalgo','Jalisco','México','Michoacán de Ocampo','Morelos','Nayarit','Nuevo León',
  'Oaxaca','Puebla','Querétaro','Quintana Roo','San Luis Potosí','Sinaloa','Sonora','Tabasco',
  'Tamaulipas','Tlaxcala','Veracruz de Ignacio de la Llave','Yucatán','Zacatecas',
] as const;
const ENOE_RATES = [
  {key:'participation_rate',label:'Participación económica',column:0,unit:'percent_of_population_age_15_plus'},
  {key:'unemployment_rate',label:'Desocupación',column:1,unit:'percent_of_labor_force'},
  {key:'underemployment_rate',label:'Subocupación',column:5,unit:'percent_of_employed_population'},
  {key:'labor_informality_rate',label:'Informalidad laboral',column:7,unit:'percent_of_employed_population'},
] as const;
const ES_MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const ES_QUARTERS=['primer','segundo','tercer','cuarto'];
const ENOE_BASE='https://www.inegi.org.mx/contenidos/saladeprensa/boletines';
const ENOE_WINDOW=8;

export function enoeBulletinCandidates(now: Date) {
  // Most recent scheduled publication month, not a claim it has been released.
  const candidates: {period:string; url:string}[]=[];
  const current=now.getUTCFullYear()*12+now.getUTCMonth();
  // Release months: February, May, August, November. Allow one extra
  // candidate because a bulletin may not yet exist in the current month.
  const latestReleaseMonth=current-positiveModulo(current-1,3);
  for(let i=0;i<=ENOE_WINDOW;i++){
    const latest=latestReleaseMonth-i*3;
    const year=Math.floor(latest/12), month=positiveModulo(latest,12)+1;
    const quarter=month===2?4:(month-2)/3;
    const referenceYear=month===2?year-1:year;
    candidates.push({period:`${referenceYear}-Q${quarter}`,url:`${ENOE_BASE}/${year}/enoe/enoe${year}_${String(month).padStart(2,'0')}.pdf`});
  }
  return candidates;
}
function positiveModulo(m:number,n:number){return ((m%n)+n)%n;}

export async function parseEnoeBulletin(bytes: Uint8Array, source: {period:string;url:string}, includeStates:boolean, now:Date, selectedGeography?:string):Promise<NationalObservation[]> {
  if(bytes.length>8_000_000||Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw new Error('ENOE_INVALID_PDF');
  const {PDFParse}=await import('pdf-parse');
  const parser=new PDFParse({data:bytes});
  try {
    const result=await parser.getText();
    const first=result.pages[0]?.text??'';
    const release=first.match(/(?:^|\n)(\d{1,2}) de ([a-záéíóú]+) de (\d{4})(?:\n|$)/i);
    const month=release?ES_MONTHS.indexOf(release[2].toLowerCase()):-1;
    if(!release||month<0)throw new Error('ENOE_PUBLICATION_DATE_MISSING');
    // Publication day has no time of day in the source. Conservatively use the
    // end of the Mexican local day (UTC-06), never the reference period.
    const releaseDate=new Date(Date.UTC(+release[3],month,+release[1]));
    if(releaseDate.getUTCMonth()!==month||releaseDate.getUTCDate()!==+release[1])throw new Error('ENOE_INVALID_PUBLICATION_DATE');
    const releasedAt=new Date(releaseDate.getTime()+30*3600_000-1).toISOString();
    const periodMatch=/^(\d{4})-Q([1-4])$/.exec(source.period);
    if(!periodMatch||Date.parse(releasedAt)>now.getTime())throw new Error('ENOE_INVALID_OR_NOT_YET_RELEASED');
    const observedAt=referencePeriodEnd(source.period)!;
    if(Date.parse(observedAt)>=Date.parse(releasedAt))throw new Error('ENOE_PUBLICATION_BEFORE_PERIOD_END');
    const table=result.pages.filter(page=>new RegExp(`población y tasas complementarias de ocupación y desocupación,?\\s+según entidad federativa\\s+${ES_QUARTERS[+periodMatch[2]-1]} trimestre de ${periodMatch[1]}`,'i').test(page.text));
    if(table.length!==1)throw new Error('ENOE_STATE_TABLE_MISSING_OR_AMBIGUOUS');
    const normalized=table[0].text.replace(/Veracruz de Ignacio de\s+la\s+Llave/g,'Veracruz de Ignacio de la Llave').replace(/^Total(?=\s+\d)/m,'Estados Unidos Mexicanos');
    // Before interpreting the nine rates, verify the table's headers and
    // denominators. The critical-occupation rate is deliberately NOT imported:
    // its minimum-wage base changes and requires separate harmonization.
    const compact=normalized.replace(/-\s*\n\s*/g,'').replace(/\s+/g,' ');
    const header=compact.slice(0,compact.indexOf('Estados Unidos Mexicanos'));
    if(!/participación.*desocupación.*ocupación parcial.*presión general.*trabajo asalariado.*subocupación.*condiciones críticas de ocupación.*informalidad laboral.*ocupación en el sector informal/i.test(header)||
       !/Población económicamente activa \(PEA\) como porcentaje de la población de 15 años y más/i.test(compact)||
       !/Valor relativo respecto a la PEA/i.test(compact)||!/Valor relativo respecto a la población ocupada/i.test(compact))throw new Error('ENOE_TABLE_SCHEMA_CHANGED');
    const sourceHash=createHash('sha256').update(bytes).digest('hex');
    const records:NationalObservation[]=[];
    for(const [index,label] of ENOE_GEOGRAPHIES.entries()){
      const line=normalized.split('\n').filter(l=>l.trim().startsWith(label+' ')&&/^\d/.test(l.trim().slice(label.length).trim()));
      const match=line.length===1?/(?:^|\s)((?:\d{1,3}\.\d\s+){8}\d{1,3}\.\d)\s*$/.exec(line[0]):null;
      if(!match)throw new Error(`ENOE_STATE_ROW_MISSING_OR_CHANGED:${label}`);
      const rates=match[1].trim().split(/\s+/).map(Number);
      if(rates.length!==9||rates.some(n=>!Number.isFinite(n)||n<0||n>100))throw new Error(`ENOE_INVALID_RATES:${label}`);
      const geo=String(index).padStart(2,'0');
      if(selectedGeography!==undefined?geo!==selectedGeography:index!==0&&!includeStates)continue;
      for(const rate of ENOE_RATES){
        const indicatorId=`ENOE:${rate.key}`, value=rates[rate.column];
        records.push({
          sourceId:'inegi-enoe-public',sourceFamily:'official_statistics',publisher:'INEGI',
          observationKind:'statistical_series_point',externalId:`indicator:${indicatorId}:${geo}:${source.period}`,
          title:`${rate.label} · ${label} · ${source.period}`,summary:`${value}%`,observedAt,releasedAt,countryCodes:['MX'],
          actors:['workers','households','businesses'],affectedSystems:['employment','economic_structure','territory'],
          payload:{indicatorId,indicatorKey:rate.key,geography:geo,geographyLabel:label,referencePeriod:source.period,
            value,unit:rate.unit,frequency:'QUARTERLY',sourceDocumentSha256:sourceHash,sourcePage:table[0].num,
            scenarioIds:['MEX-LABOR-01'],knowledgeBoundary:{referenceAt:observedAt,releasedAt,releasePrecision:'LOCAL_DATE',
              ingestionDoesNotBackdateKnowledge:true},sourceTrustPolicy:'EXISTING_INEGI_SOURCE_TRUST_NOT_STATISTICAL_CONFIDENCE'},
          sourceUrl:source.url,confidence:0.98,
        });
      }
    }
    return records;
  } finally {await parser.destroy();}
}

async function collectPublicEnoe(includeStates:boolean,now:Date,selectedGeography?:string){
  const observations:NationalObservation[]=[], warnings:string[]=[];
  const candidates=enoeBulletinCandidates(now);
  for(let i=0;i<candidates.length&&new Set(observations.map(o=>o.observedAt)).size<ENOE_WINDOW;i++){
    const source=candidates[i];
    try {
      const response=await fetch(source.url,{cache:'no-store',signal:AbortSignal.timeout(20_000)});
      if(!response.ok)throw new Error(`HTTP_${response.status}`);
      const length=Number(response.headers.get('content-length'));
      if(length>8_000_000)throw new Error('ENOE_DOCUMENT_TOO_LARGE');
      observations.push(...await parseEnoeBulletin(new Uint8Array(await response.arrayBuffer()),source,includeStates,now,selectedGeography));
    } catch(error){warnings.push(`enoe:${source.period}:${error instanceof Error?error.message:String(error)}`);}
  }
  return {observations,warnings};
}

async function persistObservations(observations: NationalObservation[]) {
  const db = createServiceSupabaseClient();
  let persisted = 0;
  const failures: string[] = [];

  let alreadyPresent = 0;
  const unique = new Map(observations.map(observation => [JSON.stringify([observation.sourceId,observation.externalId,hash(observation.payload)]), observation]));
  const batchRows = [...unique.values()].map(observation => ({
      source_id: observation.sourceId,
      source_family: observation.sourceFamily,
      publisher: observation.publisher,
      observation_kind: observation.observationKind,
      external_id: observation.externalId,
      title: observation.title,
      summary: observation.summary,
      observed_at: observation.observedAt,
      released_at: observation.releasedAt,
      latitude: null,
      longitude: null,
      country_codes: observation.countryCodes,
      actors: observation.actors,
      affected_systems: observation.affectedSystems,
      payload: observation.payload,
      raw_hash: hash(observation.payload),
      source_url: observation.sourceUrl,
      collector_version: observation.publisher==='World Bank'?WORLD_COLLECTOR_VERSION:INEGI_NATIONAL_FIELD_VERSION,
      confidence: observation.confidence,
    }));
  // Do not overwrite the acquisition time of an already-recorded vintage.
  for(let i=0;i<batchRows.length;i+=100){
    const batch=batchRows.slice(i,i+100);
    const result=await db.from('world_source_observations').upsert(batch,{onConflict:'source_id,external_id,raw_hash',ignoreDuplicates:true}).select('id');
    if(result.error)failures.push(`batch:${i}:${result.error.message}`);
    else if(Array.isArray(result.data)){persisted+=result.data.length;alreadyPresent+=batch.length-result.data.length;}
    else failures.push(`batch:${i}:UNCONFIRMED_PERSISTENCE`);
  }
  return { persisted, alreadyPresent, failures };
}

export function readInegiNationalFieldConfiguration() {
  const indicatorSpecs = configuredIndicatorSpecs();
  return {
    version: INEGI_NATIONAL_FIELD_VERSION,
    indicatorsConfigured: Boolean(indicatorsToken()),
    denueConfigured: Boolean(denueToken()),
    publicEnoe: {tokenRequired:false,windowQuarters:ENOE_WINDOW,geographies:33,indicators:ENOE_RATES.map(r=>r.key), activatedWhenIndicatorsTokenMissing:true},
    indicatorManifest: indicatorSpecs.map((item) => ({ ...item, token: undefined })),
    scenarios: INEGI_NATIONAL_SCENARIOS,
    microdata: {
      policy: 'BATCH_AGGREGATION_ONLY',
      rawPersonLevelEmbedding: false,
      required: ['survey weights', 'data dictionary', 'geographic grain', 'reference period', 'release/acquisition time', 'provenance'],
      plannedPrograms: ['ENOE', 'ENIGH', 'ENVIPE'],
    },
    epistemicBoundary: 'INEGI records are imported evidence. They do not become friction readings, causal claims, hypotheses or canonical Cognitive Twin memory automatically.',
  };
}

export async function ingestInegiNationalField(input?: { includeStates?: boolean; includeDenue?: boolean; publicEnoeGeography?:string;publicWorldCountry?:string }) {
  const specs = configuredIndicatorSpecs();
  const indicatorKey = indicatorsToken();
  const denueKey = denueToken();
  const warnings: string[] = [];
  const collected: NationalObservation[] = [];
  let publicEnoeCoverage: {expectedQuarters:number;observedQuarters:string[];complete:boolean}|null=null;

  if(input?.publicEnoeGeography!==undefined&&!/^(0[0-9]|[12][0-9]|3[0-2])$/.test(input.publicEnoeGeography))throw new Error('INEGI_PUBLIC_ENOE_GEOGRAPHY_INVALID');
  if(input?.publicWorldCountry!==undefined){
    const country=await resolveWorldBankCountry(input.publicWorldCountry);
    const world=await collectWorldBankCountry(country);
    collected.push(...world.observations.flatMap(o=>o.sourceUrl?[{...o,sourceUrl:o.sourceUrl}]:[]));
    warnings.push(...world.warnings);
  } else if (indicatorKey&&!input?.publicEnoeGeography) {
    const expanded = input?.includeStates
      ? specs.flatMap((spec) => spec.geography === '00'
        ? [spec, ...STATE_CODES.map((geography) => ({ ...spec, geography }))]
        : [spec])
      : specs;
    const settled = await Promise.allSettled(expanded.map((spec) => collectIndicator(spec, indicatorKey)));
    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') collected.push(...result.value);
      else warnings.push(`indicator:${expanded[index].key}:${expanded[index].geography}:${String(result.reason)}`);
    });
  } else {
    const publicEnoe=await collectPublicEnoe(input?.includeStates===true,new Date(),input?.publicEnoeGeography);
    collected.push(...publicEnoe.observations);
    const observedQuarters=[...new Set(publicEnoe.observations.map(o=>String(o.payload.referencePeriod)))].sort();
    const complete=observedQuarters.length===ENOE_WINDOW&&observedQuarters.every((p,i)=>i===0||Number(p.slice(0,4))*4+Number(p.slice(-1))===Number(observedQuarters[i-1].slice(0,4))*4+Number(observedQuarters[i-1].slice(-1))+1);
    publicEnoeCoverage={expectedQuarters:ENOE_WINDOW,observedQuarters,complete};
    warnings.push(input?.publicEnoeGeography?'INEGI_PUBLIC_ENOE_GEOGRAPHIC_SCOPE':'INEGI_API_NOT_CONFIGURED_USING_PUBLIC_ENOE',...publicEnoe.warnings);
  }

  if (input?.includeDenue&&!input.publicWorldCountry) {
    if (denueKey) {
      try {
        collected.push(...await collectDenueStateCounts(denueKey));
      } catch (error) {
        warnings.push(`denue:${error instanceof Error ? error.message : String(error)}`);
      }
    } else {
      warnings.push('INEGI_DENUE_TOKEN_MISSING');
    }
  }

  const persistence = await persistObservations(collected);
  return {
    ok: persistence.failures.length === 0 && collected.length > 0,
    collected: collected.length,
    persisted: persistence.persisted,
    alreadyPresent: persistence.alreadyPresent,
    publicEnoeCoverage,
    partialCoverage:publicEnoeCoverage!==null&&!publicEnoeCoverage.complete,
    warnings: [...warnings, ...persistence.failures],
    sources: Array.from(new Set(collected.map((item) => item.sourceId))),
    generatedAt: new Date().toISOString(),
    epistemicClass: 'IMPORTED',
    noAutomaticFrictionReading: true,
    noAutomaticHypothesisPromotion: true,
  };
}
