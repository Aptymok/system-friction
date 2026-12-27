import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import JSZip from 'jszip';
import * as adapters from './publicAdapters';
import { projectNativeSourceTopography, qualifyPublicSourceObservation, readPublicSourceContext } from '../source-registry';
import { legacyWorldSpectNormalization } from '../source-adapter-contract';

const now=new Date('2026-12-26T05:00:00Z');
const programs=[['IT.NET.USER.ZS','GEO_DIGITAL','geo_digital_itu_internet_users_public'],['SG.GEN.PARL.ZS','INSTITUTIONAL','institutional_ipu_women_parliament_public']] as const;
function wbRow(indicator:string,date:string,value:unknown){return {indicator:{id:indicator},country:{id:'1W',value:'World'},countryiso3code:'WLD',date,value};}
function wbPayload(rows:unknown[]){return [{page:1,pages:1,total:rows.length,lastupdated:'2026-12-16'},rows];}
test('World Bank public observations require exact world indicator, completed period and bounded percentage',()=>{
  for(const [indicator] of programs){
    const old=wbRow(indicator,'2024',44),recent=wbRow(indicator,'2025',46);
    const result=adapters.extractWorldBankAnnualPercent(wbPayload([old,recent]),indicator,now);
    assert.equal(result.raw_value,46);assert.equal(result.referenceYear,'2025');assert.equal(result.sourceUpdatedAt,'2026-12-16');
    assert.equal(adapters.extractWorldBankAnnualPercent(wbPayload([old,{...recent,value:null}]),indicator,now).referenceYear,'2024');
    for(const rows of [[recent,recent],[{...recent,countryiso3code:'MEX'}],[{...recent,indicator:{id:'wrong'}}],[{...recent,value:101}],[{...recent,value:-1}],[{...recent,date:'2026'}],[{...recent,date:'2022'}],[{...recent,value:null}]]) assert.throws(()=>adapters.extractWorldBankAnnualPercent(wbPayload(rows),indicator,now));
  }
});
const base='https://www.ons.gov.uk/peoplepopulationandcommunity/wellbeing/datasets/';
const dataset='quarterlypersonalwellbeingestimatesnonseasonallyadjusted';
const href=(slug:string,file:string)=>`/file?uri=${encodeURIComponent('/peoplepopulationandcommunity/wellbeing/datasets/'+dataset+'/'+slug+'/'+file)}`;
test('ONS discovery selects the latest complete quarter by edition identity, not position or foreign links',()=>{
  const newest=href('apriltojune2026','aprtojun26nonseasonallyadjusted.xlsx');
  const older=href('januarytomarch2026','jantomar26nonseasonallyadjusted.xlsx');
  const result=adapters.discoverOnsQuarterlyWorkbook(`<a href="${older}">older</a><a href="https://other.example${newest}">untrusted</a><a href="${newest}">latest</a>`,base+dataset,now);
  assert.equal(result.referencePeriod,'2026-Q2');assert.equal(result.url,'https://www.ons.gov.uk'+newest);
  assert.throws(()=>adapters.discoverOnsQuarterlyWorkbook(`<a href="https://other.example${newest}">untrusted</a>`,base+dataset,now));
});
function col(i:number){return String.fromCharCode(65+i);}
async function book(quality:boolean,release='17 November 2026',period='Apr to June 2026 (Q2)',badValue=false){
  // Synthetic parser fixture, not an empirical observation.
  const zip=new JSZip();
  zip.file('xl/workbook.xml','<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="8 Anxiety (UK)" r:id="rId8"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId8" Target="worksheets/sheet8.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"/></Relationships>');
  const header=quality?['Time period','Mean score for anxiety out of 10 LCI','Mean score for anxiety out of 10 UCI','Sample size']:['Time period','Mean score for anxiety out of 10 (mean)','Mean score for anxiety out of 10 (data accuracy)'];
  const values=quality?[period,2.9,3.3,23150]:[period,badValue?20:3.1,'[cv1]'];
  const rows=[['Worksheet 8: Anxiety in the UK, Quarter 2 (April to June) 2011 to Quarter 2 (April to June) 2026 [note 4]'],['Source: Annual Population Survey, Office for National Statistics'],['Date published: '+release],header,values];
  const xml='<worksheet><sheetData>'+rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>typeof v==='number'?`<c r="${col(j)}${i+1}"><v>${v}</v></c>`:`<c r="${col(j)}${i+1}" t="inlineStr"><is><t>${v}</t></is></c>`).join('')}</row>`).join('')+'</sheetData></worksheet>';
  zip.file('xl/worksheets/sheet8.xml',xml);
  return await zip.generateAsync({type:'nodebuffer'});
}
test('ONS paired workbooks require same release and reference period; only direct national estimate, CI and sample',async()=>{
  const good=await book(false),quality=await book(true);
  const result=await adapters.extractOnsAnxietyWorkbooks(good,quality,'2026-Q2',now);
  assert.equal(result.raw_value,3.1);assert.deepEqual(result.nativeUncertainty,{low:2.9,high:3.3});assert.equal(result.nativeSampleSize,23150);assert.equal(result.sourcePublishedAt,'2026-11-17');assert.equal(result.referencePeriod,'2026-Q2');
  for(const [a,b,period] of [[good,await book(true,'16 November 2026'),'2026-Q2'],[good,await book(true,'17 November 2026','Jan to Mar 2026 (Q1)'),'2026-Q2'],[Buffer.from('not a workbook'),quality,'2026-Q2'],[await book(false,'17 November 2026','Apr to June 2026 (Q2)',true),quality,'2026-Q2']] as const) await assert.rejects(()=>adapters.extractOnsAnxietyWorkbooks(a,b,period,now));
});
test('new native quantities cover all three missing domains, never pressure or unsupported global affect',()=>{
  const ids=adapters.getWorldSpectPublicAdapters().map(x=>x.sourceId);
  for(const id of [...programs.map(x=>x[2]),'affective_ons_uk_anxiety_public'])assert(ids.includes(id));
  const q=qualifyPublicSourceObservation({sourceId:'affective_ons_uk_anxiety_public',domain:'AFFECTIVE',layer:'AFFECTIVE_PROXY',observedAt:now.toISOString(),accessKind:'public-api',status:'ACTIVE',meaning:{indicator:'',description:'',high_means:'',low_means:''},value:1,normalization:legacyWorldSpectNormalization(1),velocity:1,volatility:1,persistence:1,rawCount:1,sourceCount:1,trust:1,degradation:0,signal:{affect:1},raw:{raw_value:3.1,referencePeriod:'2026-Q2',sourcePublishedAt:'2026-11-17',nativeUncertainty:{low:2.9,high:3.3},nativeSampleSize:23150,responseSha256:'a'.repeat(64),qualityResponseSha256:'b'.repeat(64)}});
  const c=readPublicSourceContext({observations:[q]});assert.equal(c[0].nativeSampleSize,23150);assert.equal(c[0].responseSha256,'a'.repeat(64));assert.equal(c[0].qualityResponseSha256,'b'.repeat(64));assert.match(c[0].scope,/United Kingdom|UK/);assert.equal(q.value,null);assert.deepEqual(q.signal,{});const t=projectNativeSourceTopography(c);assert.equal(t.pressure,null);assert.equal(t.domains.find(d=>d.domain==='AFFECTIVE')?.sources[0].nativeUncertainty?.low,2.9);
});

const clockCatalog={title:'CISA Catalog of Known Exploited Vulnerabilities',catalogVersion:'2026.12.23',dateReleased:'2026-12-23T00:00:00Z',count:1,vulnerabilities:[{cveID:'CVE-2026-0001'}]};
const clockWho={IndicatorCode:'MDG_0000000020',SpatialDimType:'GLOBAL',SpatialDim:'GLOBAL',TimeDimType:'YEAR',TimeDim:2025,Dim1:null,Dim2:null,Dim3:null,NumericValue:123,Low:100,High:150,Date:'2026-11-11T15:16:03.543+01:00',TimeDimensionBegin:'2025-01-01T00:00:00+01:00',TimeDimensionEnd:'2025-12-31T00:00:00+01:00'};
test('CISA requires an explicit valid provider instant and compares sub-millisecond chronology',()=>{
  for(const dateReleased of ['2026-12-23T00:00:00','2026-02-30T00:00:00Z','2026-12-23T00:00:00-00:00','2026-12-23T00:00:00+14:01','2026-12-26T05:00:00.000001Z'])
    assert.throws(()=>adapters.extractCisaKev({...clockCatalog,dateReleased},now),/invalid_provider_timestamp/,dateReleased);
  const dateReleased='2026-12-23T17:48:01.4745Z';
  assert.equal(adapters.extractCisaKev({...clockCatalog,dateReleased},now).sourcePublishedAt,dateReleased);
});
test('WHO requires explicit reference bounds and update instant without rewriting offsets',()=>{
  for(const row of [{...clockWho,Date:'2026-11-11T15:16:03.543'},{...clockWho,TimeDimensionBegin:'2025-01-01T00:00:00'},{...clockWho,TimeDimensionEnd:'2025-12-31T24:00:00Z'},{...clockWho,Date:'2026-12-26T05:00:00.000001Z'},{...clockWho,Date:'2025-06-01T00:00:00Z'}])
    assert.throws(()=>adapters.extractWhoTbIncidence({value:[row]},now),/invalid_provider_timestamp|who_tb_reference_period_invalid/,JSON.stringify(row));
  const result=adapters.extractWhoTbIncidence({value:[clockWho]},now);
  assert.equal(result.sourceUpdatedAt,clockWho.Date);assert.equal(result.referenceStart,clockWho.TimeDimensionBegin);assert.equal(result.referenceEnd,clockWho.TimeDimensionEnd);
});
test('WDI preserves valid calendar dates but rejects impossible dates',()=>{
  const indicator='IT.NET.USER.ZS',rows=[wbRow(indicator,'2025',44)];
  assert.throws(()=>adapters.extractWorldBankAnnualPercent([{page:1,pages:1,total:1,lastupdated:'2026-02-30'},rows],indicator,now),/worldbank_vintage_invalid/);
  assert.equal(adapters.extractWorldBankAnnualPercent([{page:1,pages:1,total:1,lastupdated:'2026-12-16'},rows],indicator,now).sourceUpdatedAt,'2026-12-16');
});
function clockObservation(sourceId='tech_cisa_kev_catalog_public',observedAt='2026-12-26T05:00:00.000001Z',raw:Record<string,unknown>={}){
 return qualifyPublicSourceObservation({sourceId,domain:'TECH',layer:'DIGITAL_ACTIVITY',observedAt,accessKind:'public-api',status:'ACTIVE',meaning:{indicator:'',description:'',high_means:'',low_means:''},value:null,normalization:legacyWorldSpectNormalization(null),velocity:0,volatility:0,persistence:0,rawCount:1,sourceCount:0,trust:0,degradation:1,signal:{},raw:{raw_value:1,...(sourceId==='tech_cisa_kev_catalog_public'?{sourcePublishedAt:'2026-12-23T00:00:00Z',referencePeriod:'2026-12-23T00:00:00Z',sourceVersion:'2026.12.23'}:{}),...raw}});
}
test('public context does not project a retrieval without a valid explicit instant',()=>{
  for(const observedAt of ['2026-12-26T05:00:00','2026-12-26','2026-02-30T05:00:00Z']){
    assert.deepEqual(readPublicSourceContext({observations:[clockObservation(undefined,observedAt)]}),[],observedAt);
  }
  const good=readPublicSourceContext({observations:[clockObservation()]})[0];
  for(const retrievedAt of ['2026-12-26T05:00:00','2026-12-26','2026-02-30T05:00:00Z'])
    assert.equal(projectNativeSourceTopography([{...good,retrievedAt}]).sourceCount,0,retrievedAt);
});
test('current and legacy source metadata with invalid or future clocks is withheld',()=>{
  const valid='2026-12-25T05:00:00.000002+01:00';
  const raw={sourcePublishedAt:valid,referencePeriod:valid};
  const good=readPublicSourceContext({observations:[clockObservation(undefined,undefined,raw)]})[0];
  assert.equal(good.sourcePublishedAt,valid); assert.equal(good.referencePeriod,valid);
  for(const sourcePublishedAt of ['2026-12-25T05:00:00','2026-02-30T00:00:00Z','2026-12-26T05:00:00.000002Z']){
    assert.deepEqual(readPublicSourceContext({observations:[clockObservation(undefined,undefined,{sourcePublishedAt,referencePeriod:sourcePublishedAt})]}),[],String(sourcePublishedAt));
    assert.equal(projectNativeSourceTopography([{...good,sourcePublishedAt,referencePeriod:sourcePublishedAt}]).sourceCount,0,String(sourcePublishedAt));
  }
  for(const sourceUpdatedAt of ['2026-02-30','2026-12-25T05:00:00','2026-12-27']){
    const context=readPublicSourceContext({observations:[clockObservation('geo_digital_itu_internet_users_public',undefined,{sourceUpdatedAt})]})[0];
    assert.equal(context.sourceUpdatedAt,null,sourceUpdatedAt);
  }
  const day='2026-12-16';
  const context=readPublicSourceContext({observations:[clockObservation('geo_digital_itu_internet_users_public',undefined,{sourceUpdatedAt:day})]})[0];
  assert.equal(context.sourceUpdatedAt,day);
});
test('native topography deduplicates a source by exact microseconds rather than millisecond rounding',()=>{
  const good=readPublicSourceContext({observations:[clockObservation()]})[0];
  const old={...good,nativeValue:1,retrievedAt:'2026-12-26T05:00:00.000001Z'};
  const recent={...good,nativeValue:2,retrievedAt:'2026-12-26T06:00:00.000002+01:00'};
  for(const context of [[old,recent],[recent,old]]){
    const sources=projectNativeSourceTopography(context).domains.find(x=>x.domain==='TECH')!.sources;
    assert.equal(sources.length,1);assert.equal(sources[0].nativeValue,2);assert.equal(sources[0].retrievedAt,recent.retrievedAt);
  }
});

test('CISA versioned context must have corroborating release clocks; other calendar versions cannot advertise impossible or future dates',()=>{
 const good=readPublicSourceContext({observations:[clockObservation()]})[0];
 for(const invalid of [{sourcePublishedAt:null},{referencePeriod:null},{referencePeriod:'2026-12-23T00:00:00.000001Z'},{sourceVersion:'2026.02.30'},{sourceVersion:'2026.12.27'}]){
   assert.equal(readPublicSourceContext({observations:[clockObservation(undefined,undefined,invalid)]}).length,0);
   assert.equal(projectNativeSourceTopography([{...good,...invalid}]).sourceCount,0);
 }
 const sameInstant={sourcePublishedAt:'2026-12-23T01:00:00+01:00',referencePeriod:'2026-12-23T00:00:00Z'};
 const valid=readPublicSourceContext({observations:[clockObservation(undefined,undefined,sameInstant)]})[0];
 assert.equal(valid.sourcePublishedAt,sameInstant.sourcePublishedAt);assert.equal(valid.referencePeriod,sameInstant.referencePeriod);
 for(const sourceVersion of ['2026-02-30','2026-12-27']){
   const context=readPublicSourceContext({observations:[clockObservation('geo_digital_itu_internet_users_public',undefined,{sourceVersion})]})[0];
   assert.equal(context.sourceVersion,null);
 }
 for(const sourceVersion of ['2026-Q2@2026-02-30','2026-Q2@2026-12-27']){
   const context=readPublicSourceContext({observations:[clockObservation('affective_ons_uk_anxiety_public',undefined,{sourceVersion})]})[0];
   assert.equal(context.sourceVersion,null);
 }
 for(const catalogVersion of ['2026.02.30','2026.12.27'])
   assert.throws(()=>adapters.extractCisaKev({...clockCatalog,catalogVersion},now),/invalid_cisa_kev_catalog/);
});
