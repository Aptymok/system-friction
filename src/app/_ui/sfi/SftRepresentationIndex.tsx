'use client';

import {useRef,useState} from 'react';
import Link from 'next/link';
import {SFI_RESEARCH_HUB} from '@/app/_shared/public/researchHubLinks';
import type {projectNativeSourceTopography,PublicNativeSourceContext} from '@/world/spect/source-registry';
import type {WorldSpectDomain,WorldTemporalScreen,WorldSpectVector} from '@/world/spect/vector-contract';

type NativeField=ReturnType<typeof projectNativeSourceTopography>;
type RecordedRelation={id:string;label:string;kind:'case-reference'|'world-context'|'hypothesis';basis?:'DECLARED_SCOPE'|'RECORDED_WORLD_SOURCE'};
export type SftCaseReading={id:string;label:string;status:string;relations:readonly RecordedRelation[]};
type LensId='observe'|'history'|'relations'|'load'|'alternatives'|'contrast';
type ReadingState='OBSERVED_CONTEXT'|'DERIVED_SCREEN'|'RECORDED_RELATIONS'|'HYPOTHESES_RECORDED'|'INPUT_REQUIRED';
export const SFT_FIELD_OPERATIONS:readonly {id:LensId;label:string;question:string;required:string}[]=[
 {id:'observe',label:'Observe',question:'What can actually be observed in this field?',required:'Qualified source, native quantity, scope and reference clock.'},
 {id:'history',label:'History & change',question:'Is a change distinguishable from the comparable past?',required:'Comparable temporal series, same quantity, source identity and observation window.'},
 {id:'relations',label:'Relations',question:'Which relations are documented, and where are links missing?',required:'Matched entities and typed source relations; a relation is not a measured transfer.'},
 {id:'load',label:'Cost & redistribution',question:'Where is friction carried, transferred or recovered?',required:'Matched source and recipient, independent path cost, shared unit, capacity, before/after outcome.'},
 {id:'alternatives',label:'Conditional paths',question:'What could happen under a different action or boundary?',required:'Declared alternatives, constraints, horizon, calibrated response and independent outcome.'},
 {id:'contrast',label:'Test & return',question:'What would establish or contradict the proposed interpretation?',required:'Hypothesis and rival, matched comparator, frozen test, independent return and uncertainty.'},
];
export type SftInstrumentInput={nativeField:NativeField;currentVectors:readonly WorldSpectVector[];temporalScreen:WorldTemporalScreen|null;caseReading:SftCaseReading|null;focusDomain:WorldSpectDomain|null;pressureWithheld:boolean};
type Reading={id:LensId;state:ReadingState;finding:string;next:string;basis:string};

const domainLabel=(domain:string)=>(({GEO_DIGITAL:'Geo-digital',GEOPOLITICAL:'Geopolitics',BIO:'Biology',MEMETIC:'Memetics',TECH:'Technology',AFFECTIVE:'Affective',INSTITUTIONAL:'Institutions',ECONOMY:'Economy',CLIMATE:'Climate',CULTURAL:'Culture'} as Record<string,string>)[domain]??domain);
const format=(value:number|null)=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:6}):'Unavailable';
const period=(value:unknown)=>typeof value==='string'||typeof value==='number'?String(value):value&&typeof value==='object'&&'start' in value&&'end' in value?String(value.start)+' – '+String(value.end):'Not supplied';
function focusedSources(input:SftInstrumentInput){
 const domains=input.focusDomain?input.nativeField.domains.filter(d=>d.domain===input.focusDomain):input.nativeField.domains;
 return domains.flatMap(d=>d.sources);
}
function scopedSignals(input:SftInstrumentInput){return input.temporalScreen?.signals.filter(s=>!input.focusDomain||s.domain===input.focusDomain)??[];}
/** Operational selection uses the actual admitted reading and scope; no source count
 * is a pressure estimate, no semantic adjacency proves causality, and missing
 * comparisons remain missing. A recommendation is a next observation, not a result. */
export function deriveSftFieldReadings(input:SftInstrumentInput):{recommended:LensId;reason:string;readings:Reading[]} {
 const sources=focusedSources(input),signals=scopedSignals(input),scope=input.caseReading?'selected case':input.focusDomain?domainLabel(input.focusDomain):'current world field';
 const comparables=input.temporalScreen?.comparableDomains.filter(d=>!input.focusDomain||d===input.focusDomain)??[];
 const relations=input.caseReading?.relations.filter(r=>r.kind!=='hypothesis')??[],hypotheses=input.caseReading?.relations.filter(r=>r.kind==='hypothesis')??[];
 const current=input.currentVectors.filter(v=>!input.focusDomain||v.domain===input.focusDomain);
 const hasHistory=Boolean(input.temporalScreen&&comparables.length>0);
 const read:Reading[]=[
  {id:'observe',state:sources.length||current.length?'OBSERVED_CONTEXT':'INPUT_REQUIRED',
   finding:sources.length?format(sources.length)+' native source records in '+scope+'.':current.length?format(current.length)+' admitted domain vectors in '+scope+'.':'No qualified observation is available in this scope in the current read.',
   next:sources.length?'Inspect each source in its own unit and time basis; choose a domain on the field.':current.length?'Inspect admitted domain values and their provenance.':'Acquire a qualified native observation before interpreting the field.',
   basis:'Source coverage is distinct from pressure, magnitude and causality; equal units do not establish matched baselines or independent validation.'},
  {id:'history',state:hasHistory?'DERIVED_SCREEN':'INPUT_REQUIRED',
   finding:hasHistory?(signals.length?format(signals.length)+' temporal deviation candidates in comparable domains.':'No deviation candidate returned for the selected comparable domains.'):'Comparable admitted history was not returned for this scope.',
   next:hasHistory?'Inspect baseline, observation window and source match; investigate deviations before inferring causes.':'Acquire repeated, clock-aligned observations of the same quantity and source; do not join unrelated reference periods.',
   basis:'A recorded change is a candidate for investigation, not a forecast or a causal claim.'},
  {id:'relations',state:relations.length?'RECORDED_RELATIONS':'INPUT_REQUIRED',
   finding:input.caseReading?(relations.length?format(relations.length)+' typed relation records linked to the selected case.':'No typed relation record returned for the selected case.'):'Select an authorized case to inspect recorded relations; co-location of world domains is not a link.',
   next:relations.length?'Inspect the recorded link type and evidence in Reality Chain.':'Identify a source and target with a documented relation and its temporal boundary.',
   basis:'Only returned records can add an edge; no force, coupling magnitude or direction of material transfer is inferred.'},
  {id:'load',state:'INPUT_REQUIRED',
   finding:'An independently measured load or recovery/transfer outcome is not available in this field reading.',
   next:input.pressureWithheld?'Retain native quantities; obtain commensurate paired measurements before estimating pressure, path cost or redistribution.':'Provide independent cost and service-outcome evidence before evaluating load displacement or recovery.',
   basis:'History, endpoint, cumulative cost, capacity and output are distinct. Missing load is not zero.'},
  {id:'alternatives',state:hypotheses.length?'HYPOTHESES_RECORDED':'INPUT_REQUIRED',
   finding:hypotheses.length?format(hypotheses.length)+' recorded conditional hypotheses for the selected case; outcomes not asserted.':'No conditional hypothesis record returned in this scope.',
   next:hypotheses.length?'Contrast each recorded option against the actual state and its independent return.':'Specify distinct alternatives, a feasible boundary and measurable outcomes before projecting a trajectory.',
   basis:'Conditional paths are not events that occurred, and no probability is fabricated.'},
  {id:'contrast',state:'INPUT_REQUIRED',
   finding:'This overview does not provide a verified matched experiment or a linked independent RETURN.',
   next:input.caseReading?'Use the selected case evidence and Method Lab to retrieve its protocol, rival and independently measured outcome.':'Choose a research question or case, then specify the comparator, observation horizon and falsifier.',
   basis:'A source, executed analysis, hypothesis and accepted scientific result are different evidence classes.'},
 ];
 const recommended:LensId=input.caseReading?(relations.length?'relations':hypotheses.length?'alternatives':'contrast'):hasHistory&&signals.length?'history':'observe';
 const reason=input.caseReading?(relations.length?'A selected case has documented relations to inspect first.':hypotheses.length?'A selected case has recorded alternatives; contrast them before asserting outcomes.':'The selected case requires evidence and a contrast rather than invented field links.'):hasHistory&&signals.length?'Comparable temporal observations have returned deviation candidates.':sources.length||current.length?'Current observations support an evidence-bound field reading; projection requires additional measurements.':'Acquire observation before projecting or applying an intervention.';
 return {recommended,reason,readings:read};
}
function NativeSource({source}:{source:PublicNativeSourceContext}){
 return <li className="sfiInstrumentSource"><div><small>{domainLabel(source.domain)} · {source.scope}</small><h4>{source.metric}</h4><strong>{format(source.nativeValue)} <small>{source.nativeUnit}</small></strong></div><div><small>Reference: {period(source.referencePeriod)}</small>{source.referenceBaseline!==null&&<small>Baseline: {typeof source.referenceBaseline==='object'?JSON.stringify(source.referenceBaseline):String(source.referenceBaseline)}</small>}<small>Retrieved: {source.retrievedAt} · {source.timeBasis}</small><a href={source.documentation} target="_blank" rel="noreferrer">Source definition ↗</a></div></li>;
}
function Coverage({field,focus,onInspectDomain}:{field:NativeField;focus:WorldSpectDomain|null;onInspectDomain:(domain:WorldSpectDomain)=>void}){
 return <div className="sfiInstrumentCoverage" aria-label="Derived coverage of distinct source records, not measured pressure">{field.domains.map(d=><button type="button" key={d.domain} aria-pressed={focus===d.domain} onClick={()=>onInspectDomain(d.domain)} className="sfiInstrumentCoverageRow"><span>{domainLabel(d.domain)}</span><span className="sfiInstrumentBar" aria-hidden="true"><i style={{width:(d.registeredSourceCount?Math.min(100,100*d.sourceCount/d.registeredSourceCount):0)+'%'}}/></span><small>{d.sourceCount}/{d.registeredSourceCount} sources</small></button>)}</div>
}
function TemporalReading({input}:{input:SftInstrumentInput}){
 const signals=scopedSignals(input);
 return signals.length?<div className="sfiInstrumentSignalList">{signals.map(s=><article key={s.domain}><small>DERIVED CANDIDATE · {s.state.replaceAll('_',' ')}</small><h4>{domainLabel(s.domain)} · {s.direction.toLowerCase()}</h4><dl><div><dt>Comparable baseline</dt><dd>{format(s.baseline)}</dd></div><div><dt>Observed vector</dt><dd>{format(s.value)}</dd></div><div><dt>Difference</dt><dd>{s.delta>0?'+':''}{format(s.delta)}</dd></div></dl>{s.value>=0&&s.value<=1&&s.baseline>=0&&s.baseline<=1&&<div aria-label="Same-scale model vector and baseline; not physical load" className="sfiInstrumentPair"><span>Baseline<i style={{width:(100*s.baseline)+'%'}}/></span><span>Observed<i style={{width:(100*s.value)+'%'}}/></span></div>}<small>{s.sampleCount} comparable observations · {s.windowStart.slice(0,10)} – {s.observedAt.slice(0,10)}</small></article>)}</div>:<p>No deviation series plotted. The absence of a returned candidate does not establish absence of change.</p>;
}
function RelationReading({reading,kind}:{reading:SftCaseReading|null;kind:'relations'|'hypotheses'}){
 const records=reading?.relations.filter(r=>kind==='hypotheses'?r.kind==='hypothesis':r.kind!=='hypothesis')??[];
 if(!records.length)return <p>No {kind==='hypotheses'?'recorded alternatives':'typed links'} returned for the selected scope.</p>;
 return <ul className="sfiInstrumentRelations">{records.map(r=><li key={r.id}><span aria-hidden="true">{kind==='hypotheses'?'⋯':'↔'}</span><div><small>{r.kind.replaceAll('-',' ').toUpperCase()} {r.basis?' · '+r.basis.replaceAll('_',' '):''}</small><p>{r.label}</p></div></li>)}</ul>;
}
export type SftRepresentationIndexProps=SftInstrumentInput&{
 signedIn:boolean;institutionalAccess:boolean;/** Derived strictly from matching owner-scoped case record. */caseId:string|null;
 worldSurface:{href:'/world-vector';label:string};caution:string;onInspectDomain:(domain:WorldSpectDomain)=>void;
};
export function SftRepresentationIndex(props:SftRepresentationIndexProps){
 const {signedIn,institutionalAccess,caseId,worldSurface,onInspectDomain}=props;
 const input:SftInstrumentInput={...props,caseReading:signedIn&&caseId&&props.caseReading?.id===caseId?props.caseReading:null};
 const [choice,setChoice]=useState<LensId|'auto'>('auto');
 const container=useRef<HTMLDetailsElement>(null);
 const {recommended,reason,readings}=deriveSftFieldReadings(input);
 const active=choice==='auto'?recommended:choice;
 const lens=SFT_FIELD_OPERATIONS.find(l=>l.id===active)!;
 const reading=readings.find(r=>r.id===active)!;
 const selectedCase=input.caseReading;
 const inspectDomain=(domain:WorldSpectDomain)=>{onInspectDomain(domain);if(container.current)container.current.open=false;};
 const sources=focusedSources(input);
 const caseHref=selectedCase?'/reality-chain?case='+encodeURIComponent(selectedCase.id):'/reality-chain';
 return <details className="sfiSftIndex" ref={container}>
  <summary aria-label="SFT field instrument" data-recommended-operation={recommended}><span>SFT <span className="sfiSftIndexWide">· </span>{SFT_FIELD_OPERATIONS.find(x=>x.id===recommended)!.label}</span></summary>
  <div className="sfiSftIndexPanel sfiFieldInstrument" aria-label="SFT operational field instrument">
   <header><small>System Friction Theory · v1 · operational reading</small><h2>Read the field</h2>
    <p>Observe what is available. Separate native quantities, recorded relations, temporal contrasts and hypothetical paths.</p><small>{props.caution}</small>
    <small>{selectedCase?'Case · '+selectedCase.label+' · '+selectedCase.status:input.focusDomain?'Scope · '+domainLabel(input.focusDomain):'Scope · current world field'} · {input.pressureWithheld?'PRESSURE WITHHELD':'EVIDENCE-BOUND'}</small>
   </header>
   <div className="sfiInstrumentRecommended"><small>RECOMMENDED OPERATION</small><strong>{SFT_FIELD_OPERATIONS.find(x=>x.id===recommended)!.label}</strong><p>{reason}</p>
    {choice!=='auto'&&<button type="button" onClick={()=>setChoice('auto')}>Follow recommendation ↗</button>}</div>
   <nav className="sfiInstrumentOps" aria-label="SFT field operations">{SFT_FIELD_OPERATIONS.map(op=><button key={op.id} type="button" aria-pressed={active===op.id} onClick={()=>setChoice(op.id)}>{op.label}</button>)}</nav>
   <section className="sfiInstrumentReading" aria-live="polite" data-reading-state={reading.state}><small className="sfiInstrumentStatus">{reading.state.replaceAll('_',' ')}</small><h3>{lens.question}</h3><p>{reading.finding}</p>
    {active==='observe'&&<><Coverage field={input.nativeField} focus={input.focusDomain} onInspectDomain={inspectDomain}/><small>Source-count coverage only · select a domain to inspect it on the actual field</small>{sources.length>0?<ul className="sfiInstrumentSources">{sources.map(s=><NativeSource key={s.sourceId} source={s}/>)}</ul>:<p>No native source values returned in this scope.</p>}{input.currentVectors.length>0&&<ul className="sfiInstrumentRelations">{input.currentVectors.filter(v=>!input.focusDomain||v.domain===input.focusDomain).map(v=><li key={v.domain}><div><small>{domainLabel(v.domain)} · admitted composite</small><p>{format(v.value)} · {v.source_count} sources · {v.observed_at}</p></div></li>)}</ul>}<Link href={worldSurface.href} prefetch={false}>{worldSurface.label} ↗</Link></>}
    {active==='history'&&<><TemporalReading input={input}/><Link href={worldSurface.href} prefetch={false}>Inspect comparable observations ↗</Link></>}
    {active==='relations'&&<><RelationReading reading={selectedCase} kind="relations"/>{signedIn?<Link href={caseHref} prefetch={false}>Inspect Reality Chain ↗</Link>:<p>Sign in to select an authorized case.</p>}</>}
    {active==='alternatives'&&<><RelationReading reading={selectedCase} kind="hypotheses"/>{signedIn&&<Link href="/timeline#conditional-projection" prefetch={false}>Inspect recorded conditional trajectories ↗</Link>}</>}
    {(active==='load'||active==='contrast')&&<div className="sfiInstrumentMissing"><strong>Measurement required</strong><p>{lens.required}</p>{signedIn&&institutionalAccess?<Link href="/method-lab" prefetch={false}>Inspect Method Lab ↗</Link>:<a href={SFI_RESEARCH_HUB.programme} rel="noreferrer">Research programme ↗</a>}</div>}
    <div className="sfiInstrumentNext"><small>NEXT EVIDENCE / ACTION</small><p>{reading.next}</p><small>{reading.basis}</small></div>
   </section>
  </div>
 </details>;
}
