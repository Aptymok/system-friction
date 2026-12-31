import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {deriveSftFieldReadings,SftRepresentationIndex,SFT_FIELD_OPERATIONS,type SftInstrumentInput,type SftRepresentationIndexProps} from './SftRepresentationIndex';
import {projectNativeSourceTopography,WORLDSPECT_SOURCE_REGISTRY} from '@/world/spect/source-registry';
import type {WorldTemporalScreen} from '@/world/spect/vector-contract';

// Fixtures exercise admission and UI states; they are not empirical measurements.
const empty: SftInstrumentInput={nativeField:projectNativeSourceTopography([]),currentVectors:[],temporalScreen:null,caseReading:null,focusDomain:null,pressureWithheld:true};
const render=(overrides:Partial<SftRepresentationIndexProps>={})=>renderToStaticMarkup(createElement(SftRepresentationIndex,{...empty,signedIn:false,institutionalAccess:false,caseId:null,worldSurface:{href:'/world-vector',label:'World observations'},caution:'Field readings distinguish direct source observations, computed quantities and hypotheses.',onInspectDomain:()=>{},...overrides}));
const def=WORLDSPECT_SOURCE_REGISTRY.find(x=>x.sourceId==='economy_worldbank_public')!;
const native=projectNativeSourceTopography([{sourceId:def.sourceId,domain:def.domain,metric:def.metric,nativeUnit:def.unit,nativeValue:2.5,referencePeriod:'2025',retrievedAt:'2026-12-31T13:59:05.457Z',pressureAdmission:'WITHHELD_PENDING_VALIDATION'}]);
const scope={id:'case-1',label:'Test case',status:'OPEN',relations:[{id:'relation-1',label:'Observed reference',kind:'world-context' as const,basis:'RECORDED_WORLD_SOURCE' as const}]};

test('Home instrument is organized by operational questions, never manuscript pages',()=>{
 const html=render();
 assert.deepEqual(SFT_FIELD_OPERATIONS.map(x=>x.id),['observe','history','relations','load','alternatives','contrast']);
 assert.match(html,/SFT field instrument/);assert.match(html,/RECOMMENDED OPERATION/);
 assert.match(html,/Awaiting the first qualified observation/);
 assert.match(html,/Acquire a source measurement/);
 assert.doesNotMatch(html,/48 manuscript|p\.0[1-9]|representation index|SFT-0\.3|Select representation/);
 assert.doesNotMatch(html,/<canvas|<img|<svg/); // no invented diagram when measurements are absent
 assert.doesNotMatch(html,/href="\/(?:reality-chain|method-lab|studio|timeline)/);
});
test('native source reading shows actual supplied value, unit and date but no pressure or causal estimate',()=>{
 assert.equal(native.sourceCount,1);
 const input={...empty,nativeField:native};
 assert.equal(deriveSftFieldReadings(input).recommended,'observe');
 const html=render({nativeField:native});
 assert.match(html,/1 source observations/);assert.match(html,/2\.5/);assert.match(html,/percent change/);
 assert.match(html,/Reference: 2025/);assert.match(html,/SOURCE OBSERVATIONS/);assert.match(html,/Field contours encode distinct source coverage/);assert.match(html,/Method &amp; evidence/);assert.match(html,/Pressure uses a separate calibrated model/);
 assert.equal(deriveSftFieldReadings(input).readings.find(x=>x.id==='load')?.state,'INPUT_REQUIRED');
 const other=deriveSftFieldReadings({...input,focusDomain:'BIO'});
 assert.equal(other.readings[0].state,'INPUT_REQUIRED');
});
test('a comparable temporal deviation changes the recommended operation, a missing screen does not imply no change',()=>{
 const screen:WorldTemporalScreen={status:'SIGNAL_CANDIDATES',snapshotId:'fixture',observedAt:'2026-12-31T00:00:00Z',inspectedSnapshots:4,comparableDomains:['ECONOMY'],insufficientDomains:[],signals:[{domain:'ECONOMY',direction:'RISING',state:'DEVIATION',value:.6,baseline:.4,delta:.2,threshold:.1,sampleCount:4,sourceIds:['fixture'],windowStart:'2026-12-27T00:00:00Z',observedAt:'2026-12-31T00:00:00Z',snapshotIds:['fixture']}],configurations:[],criterion:'fixture'};
 assert.equal(deriveSftFieldReadings({...empty,temporalScreen:screen}).recommended,'history');
 const html=render({temporalScreen:screen});
 assert.match(html,/DERIVED CANDIDATE/);assert.match(html,/Comparable baseline/);assert.match(html,/\+0\.2/);
 assert.equal(deriveSftFieldReadings(empty).readings.find(x=>x.id==='history')?.state,'INPUT_REQUIRED');
});
test('selected case is scoped to the verified owner row, never leaked anonymously or on mismatched case',()=>{
 const hidden=render({caseId:'case-1',caseReading:scope});assert.doesNotMatch(hidden,/Test case|Observed reference|case-1/);
 const mismatch=render({signedIn:true,caseId:'other',caseReading:scope});assert.doesNotMatch(mismatch,/Test case|Observed reference|case-1/);
 const allowed=render({signedIn:true,caseId:'case-1',caseReading:scope});
 assert.match(allowed,/Test case/);assert.match(allowed,/1 typed relation records/);assert.match(allowed,/RECORDED WORLD SOURCE/);assert.match(allowed,/href="\/reality-chain\?case=case-1"/);
 assert.equal(deriveSftFieldReadings({...empty,caseReading:scope}).recommended,'relations');
 const conditional={...scope,relations:[{id:'h',label:'Recorded candidate path',kind:'hypothesis' as const}]};
 const alternative=render({signedIn:true,caseId:'case-1',caseReading:conditional});assert.match(alternative,/Recorded candidate path/);assert.match(alternative,/Conditional paths express hypotheses over possible outcomes/);
 assert.equal(deriveSftFieldReadings({...empty,caseReading:conditional}).recommended,'alternatives');
});
test('when a case lacks links, recommend contrast and preserve research access',()=>{
 const props={signedIn:true,caseId:'case-1',caseReading:{...scope,relations:[]}};
 const publicView=render(props);assert.match(publicView,/Research programme/);assert.match(publicView,/href="https:\/\/research.systemfriction.org\/program\/"/);assert.doesNotMatch(publicView,/href="\/method-lab"/);
 const institution=render({...props,institutionalAccess:true});assert.match(institution,/href="\/method-lab"/);assert.doesNotMatch(institution,/\/method-lab\?case=/);
});
test('Home uses actual admitted world field and matching owner case, with a native domain focus action',()=>{
 const source=readFileSync(new URL('./SfiGenerativeDay.tsx',import.meta.url),'utf8');
 assert.equal(source.match(/<SftRepresentationIndex /g)?.length,1);
 assert.match(source,/nativeField=\{nativeTopography\} currentVectors=\{availability==='active'\?active:\[\]\} temporalScreen=\{matchedScreen\}/);
 assert.match(source,/visibleIndex\?\.tasks\.some\(t=>t\.id===caseCandidate\)/);
 assert.match(source,/onInspectDomain=\{domain=>\{setSignalOpen\(false\);setProbePoint\(null\);setProbe\(null\);select\(domain\)/);
 const css=readFileSync(new URL('./SfiGenerativeDay.css',import.meta.url),'utf8');
 assert.match(css,/\.sfiSftIndexPanel\{box-sizing:border-box;position:absolute/);
 assert.match(css,/max-height:calc\(100dvh - 170px\)/);
});
