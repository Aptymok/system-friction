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
