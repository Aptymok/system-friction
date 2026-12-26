import { createHash } from 'node:crypto';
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

async function fetchOnce(url:string,format:'json'|'csv'):Promise<{payload:unknown;sha256:string}> {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),16000);
  try {
    const response=await fetch(url,{signal:controller.signal,headers:{
      accept:format==='csv'?'text/csv,text/plain;q=0.8':'application/json', 'user-agent':'SystemFrictionInstitute-WorldSpect/2.0',
    },cache:'no-store'});
    if(!response.ok) throw new Error('http_'+response.status);
    const bytes=Buffer.from(await response.arrayBuffer());
    const text=bytes.toString('utf8');
    if(!text.trim()) throw new Error('empty_http_response');
    return {payload:format==='csv'?text:JSON.parse(text),sha256:createHash('sha256').update(bytes).digest('hex')};
  } finally { clearTimeout(timeout); }
}

async function fetchSource(url:string,format:'json'|'csv'):Promise<{payload:unknown;sha256:string}> {
  try { return await fetchOnce(url,format); }
  catch (error) {
    const message=error instanceof Error ? error.message:String(error);
    if(!/abort|fetch failed|http_429/i.test(message)) throw error;
    await new Promise(resolve=>setTimeout(resolve,900));
    return fetchOnce(url,format);
  }
}

function candidateAdapter(sourceId:string, url:()=>string, extract:(payload:unknown)=>JsonRecord,format:'json'|'csv'='json'):WorldSpectAdapter {
  const definition=WORLDSPECT_SOURCE_REGISTRY.find(d=>d.sourceId===sourceId);
  if(!definition) throw new Error('unregistered_worldspect_adapter:'+sourceId);
  return {sourceId, async observe(){
    let status:SourceAdapterStatus='ACTIVE', raw:JsonRecord={}, error:string|null=null;
    const requestUrl=url();
    try {
      const response=await fetchSource(requestUrl,format);
      raw={...extract(response.payload),responseSha256:response.sha256};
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
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(value)||!Number.isFinite(Date.parse(value))||Date.parse(value)>now.getTime()) throw new Error('invalid_provider_timestamp');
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
  if(json.title!=='CISA Catalog of Known Exploited Vulnerabilities'||typeof json.catalogVersion!=='string'||!/^\d{4}\.\d{2}\.\d{2}$/.test(json.catalogVersion)||!catalogCount||catalogCount!==rows.length
    ||rows.some(row=>typeof row.cveID!=='string'||!/^CVE-\d{4}-\d{4,19}$/.test(row.cveID))||new Set(rows.map(row=>row.cveID)).size!==catalogCount)throw new Error('invalid_cisa_kev_catalog');
  const published=providerTimestamp(json.dateReleased,now);
  if(now.getTime()-Date.parse(published)>366*86400000)throw new Error('stale_cisa_kev_catalog');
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
  if(typeof start!=='string'||typeof end!=='string'||!start.startsWith(year+'-01-01T')||!end.startsWith(year+'-12-31T')||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end)))throw new Error('who_tb_reference_period_invalid');
  return {provider:'who_global_health_observatory',indicator:'MDG_0000000020',raw_value:center,referenceYear:year,referencePeriod:year,referenceStart:start,referenceEnd:end,
    sourceUpdatedAt:providerTimestamp(latest.Date,now),nativeUncertainty:{low,high},nativeKind:'ESTIMATED_ANNUAL_RATE',returned_records:rows.length,
    unavailableReferenceYears:Array.from({length:2},(_,i)=>completeYears(now).first+i).filter(year=>!valid.some(row=>row.TimeDim===year))};
}
function whoTbIncidence() {
 return candidateAdapter('bio_who_tb_incidence_public',()=> 'https://ghoapi.azureedge.net/api/MDG_0000000020?$filter=SpatialDim%20eq%20%27GLOBAL%27&$orderby=TimeDim%20desc&$top=3',extractWhoTbIncidence);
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
  ];
}
