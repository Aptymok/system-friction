import { createHash } from 'node:crypto';
import { parseExplicitUtcInstant, isIsoCalendarDate } from '../../../core/validation/explicitUtcInstant';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { legacyWorldSpectNormalization, type SourceAdapterStatus, type WorldSpectAdapter } from '../source-adapter-contract';
import { WORLDSPECT_SOURCE_REGISTRY, qualifyPublicSourceObservation } from '../source-registry';

type JsonRecord = Record<string, unknown>;
const record = (value:unknown):JsonRecord => value && typeof value==='object' && !Array.isArray(value) ? value as JsonRecord : {};
const array = (value:unknown):unknown[] => Array.isArray(value) ? value : [];
function validNumber(value:unknown) {
  return typeof value==='number' && Number.isFinite(value) ? value : null;
}
function count(value:unknown) {
  const n=validNumber(value);
  if(n===null||!Number.isInteger(n)||n<0) throw new Error('invalid_native_count');
  return n;
}

async function fetchOnce(url:string,format:'json'|'csv'|'html'|'xlsx'):Promise<{payload:unknown;sha256:string}> {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),16000);
  try {
    const response=await fetch(url,{signal:controller.signal,headers:{
      accept:format==='csv'?'text/csv,text/plain;q=0.8':format==='html'?'text/html':format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/json', 'user-agent':'SystemFrictionInstitute-WorldSpect/2.0',
    },cache:'no-store'});
    if(!response.ok) throw new Error('http_'+response.status);
    const bytes=Buffer.from(await response.arrayBuffer());
    const text=bytes.toString('utf8');
    if(!bytes.length||(!text.trim()&&format!=='xlsx')) throw new Error('empty_http_response');
    if((format==='xlsx'||format==='html')&&bytes.length>2_000_000)throw new Error('ons_response_too_large');
    return {payload:format==='xlsx'?bytes:format==='json'?JSON.parse(text):text,sha256:createHash('sha256').update(bytes).digest('hex')};
  } finally { clearTimeout(timeout); }
}

async function fetchSource(url:string,format:'json'|'csv'|'html'|'xlsx'):Promise<{payload:unknown;sha256:string}> {
  try { return await fetchOnce(url,format); }
  catch (error) {
    const message=error instanceof Error ? error.message:String(error);
    if(!/abort|fetch failed|http_429/i.test(message)) throw error;
    await new Promise(resolve=>setTimeout(resolve,900));
    return fetchOnce(url,format);
  }
}

function candidateAdapter(sourceId:string, url:()=>string, extract:(payload:unknown)=>JsonRecord|Promise<JsonRecord>,format:'json'|'csv'|'html'|'xlsx'='json'):WorldSpectAdapter {
  const definition=WORLDSPECT_SOURCE_REGISTRY.find(d=>d.sourceId===sourceId);
  if(!definition) throw new Error('unregistered_worldspect_adapter:'+sourceId);
  return {sourceId, async observe(){
    let status:SourceAdapterStatus='ACTIVE', raw:JsonRecord={}, error:string|null=null;
    const requestUrl=url();
    try {
      const response=await fetchSource(requestUrl,format);
      raw={responseSha256:response.sha256,...await extract(response.payload)};
    } catch (failure) {
      error=failure instanceof Error ? failure.message:String(failure);
      status=error==='http_429'?'RATE_LIMITED':'DEGRADED_BLOCKING';
    }
    const observedAt=new Date().toISOString();
    // ACTIVE here means successful native retrieval only; the public return
    // is ALWAYS qualified to CONTEXT_ONLY (never a pressure reading).
    return qualifyPublicSourceObservation({
      sourceId,domain:definition.domain,layer:definition.layer,
      meaning:{indicator:definition.metric,description:definition.scope,high_means:'More native quantity.',low_means:'Less native quantity.'},
      normalization:legacyWorldSpectNormalization(null),observedAt,accessKind:'public-api',status,
      value:null,velocity:0,volatility:0,persistence:0,rawCount:typeof raw.returned_records==='number'?raw.returned_records:0,
      sourceCount:0,trust:0,degradation:1,signal:{},raw:{...raw,requestUrl},error,
    });
  }};
}
function daysAgoCompact(days:number) {
  return new Date(Date.now()-days*86400000).toISOString().slice(0,10).replaceAll('-','');
}
function pageviews(id:string,page:string) {
  return candidateAdapter(id,()=>`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(page.replace(/ /g,'_'))}/daily/${daysAgoCompact(34)}/${daysAgoCompact(4)}`,payload=>{
    const items=array(record(payload).items).map(record);
    if(!items.length) throw new Error('missing_pageview_series');
    const daily=items.map(item=>{
      if(typeof item.timestamp!=='string'||!/^\d{10}$/.test(item.timestamp)) throw new Error('invalid_pageview_timestamp');
      return {timestamp:item.timestamp,views:count(item.views)};
    });
    if(new Set(daily.map(item=>item.timestamp)).size!==daily.length) throw new Error('duplicate_pageview_timestamp');
    daily.sort((a,b)=>a.timestamp.localeCompare(b.timestamp));
    return {provider:'wikimedia_pageviews',page,total_views:daily.reduce((sum,item)=>sum+item.views,0),
      days:daily.length,start:daily[0].timestamp,end:daily[daily.length-1].timestamp,returned_records:daily.length,daily};
  });
}
function economy() {
  return candidateAdapter('economy_worldbank_public',()=> 'https://api.worldbank.org/v2/country/WLD/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=8',payload=>{
    const rows=array(array(payload)[1]).map(record);
    const latest=rows.filter(row=>validNumber(row.value)!==null&&typeof row.date==='string'&&/^\d{4}$/.test(row.date)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
    if(!latest) throw new Error('missing_worldbank_annual_growth');
    return {provider:'worldbank',indicator:'NY.GDP.MKTP.KD.ZG',latest,raw_value:latest.value,referenceYear:latest.date,returned_records:rows.length};
  });
}
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] as const;
function nasaClimate() {
  return candidateAdapter('climate_nasa_gistemp_global_public',
    ()=> 'https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv',payload=>{
      if(typeof payload!=='string') throw new Error('invalid_gistemp_csv');
      const lines=payload.trim().split(/\r?\n/);
      const headerIndex=lines.findIndex(line=>line.startsWith('Year,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec,'));
      if(headerIndex<0) throw new Error('gistemp_header_missing');
      const series=lines.slice(headerIndex+1).flatMap(line=>{
        const cells=line.split(',');
        if(!/^\d{4}$/.test(cells[0]??'')) return [];
        const year=Number(cells[0]);
        return MONTHS.flatMap((month,i)=>{
          const token=cells[i+1]?.trim();
          if(!token||!/^[-+]?\d+(?:\.\d+)?$/.test(token)) return [];
          const value=Number(token);
          return [{period:`${year}-${String(i+1).padStart(2,'0')}`,value}];
        });
      }).sort((a,b)=>a.period.localeCompare(b.period));
      const latest=series.at(-1);
      if(!latest) throw new Error('gistemp_monthly_anomaly_missing');
      return {provider:'nasa_giss_gistemp_v4',raw_value:latest.value,referencePeriod:latest.period,
        referenceBaseline:'1951-1980',returned_records:series.length,history:series.slice(-480)};
    },'csv');
}
function noaaClimate() {
  // Monthly product: query the previous UTC month. Early-month changes may
  // not yet be released; retain the actual reference period, never today.
  return candidateAdapter('climate_noaa_global_monthly_public',()=>{
    const now=new Date(),last=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));
    return `https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance/global/time-series/globe/land_ocean/1/${last.getUTCMonth()+1}/1991-${last.getUTCFullYear()}/data.json`;
  },payload=>{
    const json=record(payload), meta=record(json.description), data=record(json.data);
    if(typeof meta.base_period!=='string'||meta.units!=='Degrees Celsius') throw new Error('noaa_anomaly_metadata_missing');
    const month=MONTHS.findIndex(m=>String(meta.title).includes(
      new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2000,MONTHS.indexOf(m),1)))))+1;
    if(month===0) throw new Error('noaa_reference_month_unresolved');
    const series=Object.entries(data).flatMap(([year,row])=>{
      const value=validNumber(record(row).departure);
      return /^\d{4}$/.test(year)&&value!==null?[{period:`${year}-${String(month).padStart(2,'0')}`,value}]:[];
    }).sort((a,b)=>a.period.localeCompare(b.period));
    const latest=series.at(-1);
    if(!latest) throw new Error('noaa_monthly_anomaly_missing');
    return {provider:'noaa_climate_at_a_glance',raw_value:latest.value,referencePeriod:latest.period,
      referenceBaseline:meta.base_period,returned_records:series.length,history:series};
  });
}

function completeYears(now:Date) {return {first:now.getUTCFullYear()-2,last:now.getUTCFullYear()-1};}
function completeYear(value:unknown,now:Date) {
  const {first,last}=completeYears(now);
  return typeof value==='number'&&Number.isInteger(value)&&value>=first&&value<=last;
}
function providerTimestamp(value:unknown,now:Date) {
  const timestamp=parseExplicitUtcInstant(value);
  if(typeof value!=='string'||!timestamp||!Number.isFinite(now.getTime())||timestamp.microseconds>BigInt(now.getTime())*1000n) throw new Error('invalid_provider_timestamp');
  return value;
}
export function extractUnhcrRefugeeStock(payload:unknown,now=new Date()):JsonRecord {
  const json=record(payload),rows=array(json.items).map(record);
  if(json.page!==1||json.maxPages!==1)throw new Error('unhcr_query_not_complete');
  if(!rows.length||rows.some(row=>row.coo!=='-'||row.coa!=='-'||!completeYear(row.year,now)))throw new Error('unhcr_world_annual_scope_missing');
  if(new Set(rows.map(row=>row.year)).size!==rows.length)throw new Error('unhcr_duplicate_annual_aggregate');
  const valid=rows.filter(row=>row.refugees!==null&&row.refugees!==undefined).sort((a,b)=>Number(b.year)-Number(a.year));
  if(!valid.length)throw new Error('unhcr_refugee_stock_unavailable');
  const latest=valid[0];
  return {provider:'unhcr_refugee_population_statistics',raw_value:count(latest.refugees),referenceYear:String(latest.year),returned_records:rows.length,
    nativeKind:'REPORTED_ANNUAL_STOCK',publicationTime:'NOT_PROVIDED_BY_ENDPOINT',
    unavailableReferenceYears:Array.from({length:2},(_,i)=>completeYears(now).first+i).filter(year=>!valid.some(row=>row.year===year))};
}
function unhcrRefugeeStock() {
 return candidateAdapter('geopolitical_unhcr_refugee_stock_public',()=>{
   const {first,last}=completeYears(new Date());
   return 'https://api.unhcr.org/population/v1/population/?yearFrom='+first+'&yearTo='+last+'&limit=5';
 },extractUnhcrRefugeeStock);
}
export function extractCisaKev(payload:unknown,now=new Date()):JsonRecord {
  const json=record(payload),rows=array(json.vulnerabilities).map(record),catalogCount=count(json.count);
  if(json.title!=='CISA Catalog of Known Exploited Vulnerabilities'||typeof json.catalogVersion!=='string'||!/^\d{4}\.\d{2}\.\d{2}$/.test(json.catalogVersion)||!isIsoCalendarDate(json.catalogVersion.replaceAll('.','-'))||json.catalogVersion.replaceAll('.','-')>now.toISOString().slice(0,10)||!catalogCount||catalogCount!==rows.length
    ||rows.some(row=>typeof row.cveID!=='string'||!/^CVE-\d{4}-\d{4,19}$/.test(row.cveID))||new Set(rows.map(row=>row.cveID)).size!==catalogCount)throw new Error('invalid_cisa_kev_catalog');
  const published=providerTimestamp(json.dateReleased,now);
  if(BigInt(now.getTime())*1000n-parseExplicitUtcInstant(published)!.microseconds>366n*86400000000n)throw new Error('stale_cisa_kev_catalog');
  return {provider:'cisa_kev_catalog',raw_value:catalogCount,referencePeriod:published,sourcePublishedAt:published,sourceVersion:json.catalogVersion,
    returned_records:catalogCount,nativeKind:'VERSIONED_CATALOG_COUNT'};
}
function cisaKev() {
 return candidateAdapter('tech_cisa_kev_catalog_public',()=> 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json',extractCisaKev);
}
export function extractWhoTbIncidence(payload:unknown,now=new Date()):JsonRecord {
  const rows=array(record(payload).value).map(record).filter(row=>completeYear(row.TimeDim,now));
  if(!rows.length||rows.some(row=>row.IndicatorCode!=='MDG_0000000020'||row.SpatialDim!=='GLOBAL'||row.SpatialDimType!=='GLOBAL'||row.TimeDimType!=='YEAR'||row.Dim1!==null||row.Dim2!==null||row.Dim3!==null))
    throw new Error('who_tb_global_annual_scope_missing');
  if(new Set(rows.map(row=>row.TimeDim)).size!==rows.length)throw new Error('who_tb_duplicate_annual_aggregate');
  const valid=rows.filter(row=>row.NumericValue!==null&&row.NumericValue!==undefined).sort((a,b)=>Number(b.TimeDim)-Number(a.TimeDim));
  if(!valid.length)throw new Error('who_tb_incidence_unavailable');
  const latest=valid[0],center=validNumber(latest.NumericValue),low=validNumber(latest.Low),high=validNumber(latest.High);
  if(center===null||low===null||high===null||low<0||low>center||center>high)throw new Error('who_tb_native_uncertainty_invalid');
  const start=latest.TimeDimensionBegin,end=latest.TimeDimensionEnd,year=String(latest.TimeDim);
  const from=parseExplicitUtcInstant(start),until=parseExplicitUtcInstant(end);
  const updated=providerTimestamp(latest.Date,now);
  if(typeof start!=='string'||typeof end!=='string'||!start.startsWith(year+'-01-01T')||!end.startsWith(year+'-12-31T')||!from||!until||from.microseconds>=until.microseconds||until.microseconds>parseExplicitUtcInstant(updated)!.microseconds)throw new Error('who_tb_reference_period_invalid');
  return {provider:'who_global_health_observatory',indicator:'MDG_0000000020',raw_value:center,referenceYear:year,referencePeriod:year,referenceStart:start,referenceEnd:end,
    sourceUpdatedAt:updated,nativeUncertainty:{low,high},nativeKind:'ESTIMATED_ANNUAL_RATE',returned_records:rows.length,
    unavailableReferenceYears:Array.from({length:2},(_,i)=>completeYears(now).first+i).filter(year=>!valid.some(row=>row.TimeDim===year))};
}
function whoTbIncidence() {
 return candidateAdapter('bio_who_tb_incidence_public',()=> 'https://ghoapi.azureedge.net/api/MDG_0000000020?$filter=SpatialDim%20eq%20%27GLOBAL%27&$orderby=TimeDim%20desc&$top=3',extractWhoTbIncidence);
}
// World Bank/ITU and IPU are native annual percentages, not friction scores.
export function extractWorldBankAnnualPercent(payload:unknown,indicator:string,now=new Date()):JsonRecord {
 const parts=array(payload),meta=record(parts[0]),rows=array(parts[1]).map(record);
 if(parts.length!==2||meta.page!==1||meta.pages!==1||meta.total!==rows.length||!rows.length||rows.some(row=>row.countryiso3code!=='WLD'||record(row.country).id!=='1W'||record(row.indicator).id!==indicator||typeof row.date!=='string'||!/^\d{4}$/.test(row.date)||!completeYear(Number(row.date),now))) throw new Error('worldbank_annual_world_scope_invalid');
 if(new Set(rows.map(row=>row.date)).size!==rows.length)throw new Error('worldbank_duplicate_annual_aggregate');
 if(rows.some(row=>row.value!==null&&(validNumber(row.value)===null||Number(row.value)<0||Number(row.value)>100)))throw new Error('worldbank_native_percentage_invalid');
 const latest=rows.filter(row=>row.value!==null).sort((a,b)=>Number(b.date)-Number(a.date))[0];
 if(!latest)throw new Error('worldbank_annual_percentage_unavailable');
 const updated=meta.lastupdated;
 if(!isIsoCalendarDate(updated)||updated>now.toISOString().slice(0,10)||updated<=String(latest.date)+'-12-31')throw new Error('worldbank_vintage_invalid');
 return {provider:'worldbank_wdi',indicator,raw_value:latest.value,referenceYear:latest.date,referencePeriod:latest.date,sourceUpdatedAt:updated,sourceVersion:updated,nativeKind:'REPORTED_ANNUAL_PERCENTAGE',returned_records:rows.length};
}
function worldbankAnnualPercentage(sourceId:string,indicator:string){
 return candidateAdapter(sourceId,()=>{const {first,last}=completeYears(new Date());return `https://api.worldbank.org/v2/country/WLD/indicator/${indicator}?format=json&date=${first}:${last}`;},payload=>extractWorldBankAnnualPercent(payload,indicator));
}
const ONS_BASE='https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/datasets/';
const ONS_ESTIMATES=ONS_BASE+'quarterlypersonalwellbeingestimatesnonseasonallyadjusted';
const ONS_QUALITY=ONS_BASE+'qualityofinformationforquarterlypersonalwellbeingestimates';
const ONS_QUARTERS=['januarytomarch','apriltojune','julytoseptember','octobertodecember'] as const;
function onsQuarterComplete(year:number,q:number,now:Date){return new Date(Date.UTC(year,q*3,1)).getTime()<=now.getTime();}
/** The landing page only locates the official versioned workbook. No figures are scraped from HTML. */
export function discoverOnsQuarterlyWorkbook(payload:unknown,landingUrl:string,now=new Date()){
 if(typeof payload!=='string'||![ONS_ESTIMATES,ONS_QUALITY].includes(landingUrl))throw new Error('ons_invalid_landing');
 const datasetPath=new URL(landingUrl).pathname;
 const candidates=new Map<string,string>();
 for(const match of payload.matchAll(/href\s*=\s*["']([^"']+)["']/gi)){
  let url:URL;try{url=new URL(match[1].replaceAll('&amp;','&'),landingUrl);}catch{continue;}
  if(url.origin!=='https://www.ons.gov.uk'||url.pathname!=='/file')continue;
  const uri=url.searchParams.get('uri');if(!uri||!uri.startsWith(datasetPath+'/')||!uri.endsWith('.xlsx'))continue;
  const suffix=uri.slice(datasetPath.length+1).split('/');if(suffix.length!==2)continue;
  const slug=/^(januarytomarch|apriltojune|julytoseptember|octobertodecember)(\d{4})$/.exec(suffix[0]);if(!slug)continue;
  const q=ONS_QUARTERS.indexOf(slug[1] as typeof ONS_QUARTERS[number])+1,year=Number(slug[2]);
  if(!onsQuarterComplete(year,q,now)||year<now.getUTCFullYear()-2)continue;
  if(landingUrl===ONS_ESTIMATES&&!/nonseasonallyadjusted\.xlsx$/i.test(suffix[1]))continue;
  if(landingUrl===ONS_QUALITY&&!/qualityofinformation\.xlsx$/i.test(suffix[1]))continue;
  const period=`${year}-Q${q}`;
  if(candidates.has(period)&&candidates.get(period)!==url.toString())throw new Error('ons_ambiguous_edition');
  candidates.set(period,url.toString());
 }
 const referencePeriod=[...candidates.keys()].sort().at(-1);
 if(!referencePeriod)throw new Error('ons_recent_complete_workbook_missing');
 return {referencePeriod,url:candidates.get(referencePeriod)!};
}
const normalizeCell=(s:string)=>s.replace(/\s+/g,' ').trim();
function xmlDocument(xml:string){
 if(xml.length>2_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('ons_unsafe_workbook_xml');
 return new DOMParser({errorHandler:{warning:m=>{throw new Error('ons_workbook_xml_warning:'+m);},error:m=>{throw new Error('ons_workbook_xml_error:'+m);},fatalError:m=>{throw new Error('ons_workbook_xml_fatal:'+m);}}}).parseFromString(xml,'application/xml');
}
async function onsWorksheetRows(bytes:Buffer){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>2_000_000)throw new Error('ons_invalid_workbook_bytes');
 const zip=await JSZip.loadAsync(bytes,{checkCRC32:false});
 if(Object.keys(zip.files).length>100)throw new Error('ons_workbook_entry_limit');
 async function getXML(path:string){const file=zip.file(path);if(!file)throw new Error('ons_workbook_part_missing:'+path);return xmlDocument(await file.async('string'));}
 const workbook=await getXML('xl/workbook.xml'),relationships=await getXML('xl/_rels/workbook.xml.rels');
 const sheets=Array.from(workbook.getElementsByTagName('sheet')).filter(el=>/^\d+ Anxiety \(UK\)$/.test(el.getAttribute('name')??''));
 if(sheets.length!==1)throw new Error('ons_uk_anxiety_sheet_invalid');
 const id=sheets[0].getAttribute('r:id');
 const relations=Array.from(relationships.getElementsByTagName('Relationship')).filter(r=>r.getAttribute('Id')===id&&r.getAttribute('Type')?.endsWith('/worksheet')&&!r.getAttribute('TargetMode'));
 const target=relations[0]?.getAttribute('Target');
 if(relations.length!==1||!target||!/^worksheets\/sheet\d+\.xml$/.test(target))throw new Error('ons_worksheet_relation_invalid');
 const sheet=await getXML('xl/'+target);
 const shared=zip.file('xl/sharedStrings.xml')?Array.from((await getXML('xl/sharedStrings.xml')).getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent??'').join('')):[];
 const rowNodes=Array.from(sheet.getElementsByTagName('row'));if(rowNodes.length>1000)throw new Error('ons_workbook_row_limit');
 return rowNodes.map(row=>{
  const result:Record<string,string>={};
  for(const cell of Array.from(row.getElementsByTagName('c'))){
   const coordinate=/^([A-Z]+)\d+$/.exec(cell.getAttribute('r')??''),kind=cell.getAttribute('t'),v=cell.getElementsByTagName('v')[0]?.textContent;
   if(!coordinate)throw new Error('ons_workbook_cell_invalid');if(coordinate[1] in result)throw new Error('ons_duplicate_worksheet_cell');
   if(kind==='s'){
    if(v===undefined||v===null||!/^\d+$/.test(v)||shared[Number(v)]===undefined)throw new Error('ons_missing_shared_string');
    result[coordinate[1]]=normalizeCell(shared[Number(v)]);
   }else if(kind==='inlineStr') result[coordinate[1]]=normalizeCell(Array.from(cell.getElementsByTagName('t')).map(t=>t.textContent??'').join(''));
   else if(v!==undefined&&v!==null){if(cell.getElementsByTagName('f').length)throw new Error('ons_workbook_formula_not_admitted');result[coordinate[1]]=normalizeCell(v);}
  }
  return result;
 });
}
function onsPeriod(label:string){const m=/^(Jan to Mar|Apr to June|July to Sept|Oct to Dec) (\d{4}) \(Q([1-4])\)$/.exec(label);if(!m)return null;const q=['Jan to Mar','Apr to June','July to Sept','Oct to Dec'].indexOf(m[1])+1;return q===Number(m[3])?`${m[2]}-Q${q}`:null;}
function onsRelease(rows:Record<string,string>[],now:Date){
 if(!rows.some(row=>row.A==='Source: Annual Population Survey, Office for National Statistics')||!rows.some(row=>/^Worksheet \d+: Anxiety in the UK,/.test(row.A??'')))throw new Error('ons_native_scope_invalid');
 const dates=rows.flatMap(row=>{const m=/^Date published: (\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(row.A??'');return m?[m]:[];});
 if(dates.length!==1)throw new Error('ons_release_missing');const [,day,month,year]=dates[0];
 const monthNumber=['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(month)+1;
 if(!monthNumber)throw new Error('ons_release_month_invalid');const date=`${year}-${String(monthNumber).padStart(2,'0')}-${day.padStart(2,'0')}`;
 if(!isIsoCalendarDate(date)||date>now.toISOString().slice(0,10))throw new Error('ons_release_invalid');return date;
}
function onsFields(rows:Record<string,string>[],period:string,labels:string[]){
 const headers=rows.filter(row=>row.A==='Time period');if(headers.length!==1)throw new Error('ons_header_missing');
 const columns=labels.map(label=>{const matches=Object.entries(headers[0]).filter(([,v])=>v===label);if(matches.length!==1)throw new Error('ons_column_missing:'+label);return matches[0][0];});
 const validRows=rows.filter(row=>onsPeriod(row.A??'')===period);
 if(validRows.length!==1||rows.some(row=>{const p=onsPeriod(row.A??'');return p!==null&&p>period;}))throw new Error('ons_period_mismatch_or_duplicate');
 return columns.map(c=>validRows[0][c]);
}
function onsNumber(s:string|undefined){if(!s||!/^\d+(?:\.\d+)?$/.test(s))throw new Error('ons_native_value_invalid');return Number(s);}
export async function extractOnsAnxietyWorkbooks(estimates:Buffer,quality:Buffer,period:string,now=new Date()):Promise<JsonRecord>{
 const m=/^(\d{4})-Q([1-4])$/.exec(period);if(!m||!onsQuarterComplete(Number(m[1]),Number(m[2]),now))throw new Error('ons_reference_period_invalid');
 const [e,q]=await Promise.all([onsWorksheetRows(estimates),onsWorksheetRows(quality)]);
 const published=onsRelease(e,now),publishedQuality=onsRelease(q,now);
 if(published!==publishedQuality||published<new Date(Date.UTC(Number(m[1]),Number(m[2])*3,1)).toISOString().slice(0,10))throw new Error('ons_mismatched_release');
 const [est,cv]=onsFields(e,period,['Mean score for anxiety out of 10 (mean)','Mean score for anxiety out of 10 (data accuracy)']);
 const [lowText,highText,size]=onsFields(q,period,['Mean score for anxiety out of 10 LCI','Mean score for anxiety out of 10 UCI','Sample size']);
 const center=onsNumber(est),low=onsNumber(lowText),high=onsNumber(highText),sample=onsNumber(size);
 if(cv!=='[cv1]'||low>center||center>high||high>10||!Number.isInteger(sample)||sample<1)throw new Error('ons_estimate_quality_invalid');
 return {provider:'ons_annual_population_survey',indicator:'UK previous-day self-reported anxiety',raw_value:center,referencePeriod:period,sourcePublishedAt:published,sourceVersion:`${period}@${published}`,nativeKind:'SURVEY_QUARTERLY_MEAN',nativeUncertainty:{low,high},nativeSampleSize:sample,providerQuality:cv,returned_records:1};
}
function onsAnxiety(){
 return candidateAdapter('affective_ons_uk_anxiety_public',()=>ONS_ESTIMATES,async html=>{
  const estimates=discoverOnsQuarterlyWorkbook(html,ONS_ESTIMATES),qualityLanding=await fetchSource(ONS_QUALITY,'html'),quality=discoverOnsQuarterlyWorkbook(qualityLanding.payload,ONS_QUALITY);
  if(estimates.referencePeriod!==quality.referencePeriod)throw new Error('ons_mismatched_latest_editions');
  const [e,q]=await Promise.all([fetchSource(estimates.url,'xlsx'),fetchSource(quality.url,'xlsx')]);
  if(!Buffer.isBuffer(e.payload)||!Buffer.isBuffer(q.payload))throw new Error('ons_unexpected_workbook_payload');
  return {...await extractOnsAnxietyWorkbooks(e.payload,q.payload,estimates.referencePeriod),sourceDataUrl:estimates.url,sourceQualityUrl:quality.url,responseSha256:e.sha256,qualityResponseSha256:q.sha256};
 },'html');
}
export function getWorldSpectPublicAdapters(): WorldSpectAdapter[] {
  return [
    pageviews('cultural_wikimedia_pageviews_public','Culture'),
    economy(),
    pageviews('memetic_wikimedia_pageviews_public','Internet meme'),
    nasaClimate(),
    noaaClimate(),
    unhcrRefugeeStock(),
    cisaKev(),
    whoTbIncidence(),
    worldbankAnnualPercentage('geo_digital_itu_internet_users_public','IT.NET.USER.ZS'),
    worldbankAnnualPercentage('institutional_ipu_women_parliament_public','SG.GEN.PARL.ZS'),
    onsAnxiety(),
  ];
}
