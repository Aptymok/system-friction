'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import type {SfiRealityChain} from '@/core/case-platform/reportAssembler';
import type {RealityChainAuditRead} from './RealityChainAuditPanel';
import {RealityChainAuditPanel} from './RealityChainAuditPanel';
import {SftVisualMark} from './SftVisualMark';

type Row=Record<string,unknown>;
type CaseRead=RealityChainAuditRead&{
 caseRecord:{id:string;subject:string;createdAt:string;updatedAt?:string;temporalWindow?:{cutoff:string}};
 realityChain:SfiRealityChain;
 readiness?:{missingSources:string[]};
 sourceReview?:{receipts?:Row[];pendingClaims?:Row[];warning?:string|null};
 requirementCoverage?:{coverage:number|null;coveredCount:number;requirementCount:number|null;threshold:number;mandatorySatisfied:boolean;readyForReview:boolean;status:string;next:string;states:Row[];draft?:{state:string;requirements:Row[]}};
};
type LabRead={ownerScope:string;cases:Row[];preregistrations:Row[];runs:Row[];warnings:string[]};
type ReadState='loading'|'unavailable'|'ready';
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const human=(v:unknown)=>typeof v==='string'&&v.trim()?v.replaceAll('_',' '):'NOT ESTABLISHED';
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(row):[];
const label=(v:unknown)=>typeof v==='string'&&v.trim()?v:'Not recorded';
const epistemic=(kind:string,role:string)=>kind==='HYPOTHESIS'?'HYPOTHESIZED':role==='OBSERVATION'||role==='OBSERVED'?'OBSERVED':role==='DERIVED'?'DERIVED':role==='SIMULATION'||role==='SIMULATED'?'SIMULATED':(role==='INFERRED'||role==='INFERENCE')?'INFERRED':role==='CONTRADICTED'||kind==='CONTRADICTION'?'CONTRADICTED':role==='RECORD'||role==='SOURCE'||role==='EVIDENCE'||role==='GOVERNANCE_DECISION'||role==='EPISTEMIC_ASSESSMENT'?'DECLARED':'UNKNOWN';

export function acceptCaseRepresentation(value:unknown,caseId:string):CaseRead|null{
 const v=row(value),c=row(v.caseRecord),chain=row(v.realityChain);
 return v.ok===true&&c.id===caseId&&chain.caseId===caseId&&Array.isArray(chain.timeline)&&Array.isArray(chain.components)&&Array.isArray(chain.gaps)&&typeof chain.inputHash==='string'?v as unknown as CaseRead:null;
}
export function acceptLabRepresentation(value:unknown,owner:string,caseId:string):LabRead|null{
 const v=row(value),principal=row(v.principal),projection=row(v.projection);
 if(principal.subjectId!==owner||principal.ownerScoped!==true||projection.ownerScope!==owner||
 !Array.isArray(projection.cases)||!Array.isArray(projection.preregistrations)||!Array.isArray(projection.runs)||!Array.isArray(projection.warnings))return null;
 return {ownerScope:owner,cases:rows(projection.cases).filter(c=>c.id===caseId),preregistrations:rows(projection.preregistrations).filter(c=>c.caseId===caseId),runs:rows(projection.runs).filter(c=>c.caseId===caseId),warnings:projection.warnings.filter((v):v is string=>typeof v==='string')};
}
function RecordedMark({state}:{state:string}){return <SftVisualMark status={state}/>}
export function RegistrationTimeStrip({timeline,cutoff}:{timeline:SfiRealityChain['timeline'];cutoff?:string}){
 const dates=timeline.flatMap(r=>{const t=Date.parse(r.recordedAt??'');return Number.isFinite(t)?[t]:[]});
 if(!dates.length)return null;
 const counts=new Map<number,number>();for(const t of dates)counts.set(t,(counts.get(t)??0)+1);
 const unique=[...counts.entries()].sort((a,b)=>a[0]-b[0]);
 const cut=Date.parse(cutoff??''),first=unique[0][0],last=unique.at(-1)![0];
 const lo=Number.isFinite(cut)?Math.min(first,cut):first,hi=Number.isFinite(cut)?Math.max(last,cut):last,x=(t:number)=>lo===hi?150:10+280*(t-lo)/(hi-lo);
 return <figure className="sfiCaseTimeStrip"><svg role="img" aria-label="Timestamp distribution of currently visible registered records, not a measured world trajectory" viewBox="0 0 300 64">
  <path d="M10 30 H290" stroke="#bfa15a" strokeWidth="1" fill="none"/>
  {unique.map(([t,count])=><g key={t}><circle cx={x(t)} cy="30" r="3" fill="#e8ddc3"><title>{new Date(t).toISOString()+' · '+count+' registered records'}</title></circle></g>)}
  {Number.isFinite(cut)&&<g><path d={'M'+x(cut)+' 7 V43'} stroke="#b8703a" strokeDasharray="3 2"/><title>{'Case cutoff '+cutoff}</title></g>}
  <text x="10" y="57" textAnchor="start" fill="#bfb4a0" fontSize="9">{new Date(lo).toISOString().slice(0,10)}</text>{hi!==lo&&<text x="290" y="57" textAnchor="end" fill="#bfb4a0" fontSize="9">{new Date(hi).toISOString().slice(0,10)}</text>}
 </svg><figcaption>{dates.length} dated records · {unique.length} distinct registration instants{Number.isFinite(cut)?' · dashed cutoff':''}. Horizontal position is elapsed UTC time only; coincident records share a dot.</figcaption></figure>;
}
export function CaseRepresentationContent({read,lab,labState,observerFocus,hypothesesVisible,evidenceVisible}:{read:CaseRead;lab:LabRead|null;labState:ReadState;observerFocus:string;hypothesesVisible:boolean;evidenceVisible:boolean}){
 const chain=read.realityChain,timeline=[...chain.timeline].sort((a,b)=>String(a.recordedAt??'').localeCompare(String(b.recordedAt??''))||a.ref.id.localeCompare(b.ref.id));
 const hypotheses=timeline.filter(x=>x.kind==='HYPOTHESIS');
 const visible=timeline.filter(x=>(hypothesesVisible||x.kind!=='HYPOTHESIS')&&(evidenceVisible||!['SOURCE','EVIDENCE','EPISTEMIC_ASSESSMENT'].includes(x.kind)));
 const passport=chain.components.find(c=>c.name==='Passport & Closure');
 const missing=read.readiness?.missingSources;
 const horizon=read.reconstructionHorizon;
 return <div className="sfiCaseRepresentation">
  <header><small>CASE READING · I₀ / O₀</small><strong>{read.caseRecord.subject}</strong><small>{read.caseRecord.id} · registered {read.caseRecord.createdAt}</small><p>O₀ · {observerFocus}. This reading does not change the world, case geometry or evidence.</p></header>
  <section><h3>Inscription · reconstruction</h3><div className="sfiCaseReadGrid">
   <div><small>Reality Chain</small><strong>{chain.components.filter(c=>c.state==='REPRESENTED').length}/{chain.components.length}</strong><span>components represented</span></div>
   <div><small>Reality Passport</small><strong>{human(passport?.state)}</strong><span>not completeness certification</span></div>
   <div><small>Horizon</small><strong>{human(horizon?.status)}</strong><span>crossing {label(horizon?.horizonCrossedAt)}</span></div>
  </div><p>Input hash · <code>{chain.inputHash}</code></p><p>Case cutoff · {label(read.caseRecord.temporalWindow?.cutoff)}</p>
  {horizon&&<p>{horizon.counts.evidence} evidence records · {horizon.counts.missingReferences} unresolved references · {horizon.counts.removed} removed case copies. Custody and actor access are not inferred.</p>}
  <details><summary>Recorded Chain components ({chain.components.length})</summary><ul>{chain.components.map(c=><li key={c.name}>{c.name} · {human(c.state)}</li>)}</ul></details>
  <Link href={'/reality-chain?case='+encodeURIComponent(read.caseRecord.id)}>Inspect chain &amp; passport ↗</Link> · <a href={'/api/cases/'+encodeURIComponent(read.caseRecord.id)+'/reports?format=passport'} target="_blank" rel="noopener noreferrer">Open recorded passport ↗</a>
  {evidenceVisible&&<RealityChainAuditPanel audit={read} section="authority"/>}
  </section>
  <section><h3>History · registered chronology</h3><p>T0 {label(chain.temporal?.t0?.cutoff)} · T1 {label(chain.temporal?.t1?.cutoff)} · {human(chain.temporal?.comparison)}</p><small>Ordered by registration, not by inferred event occurrence. Continuous trajectory, displacement, friction and recovery are not measured here.</small>
  <RegistrationTimeStrip timeline={visible} cutoff={read.caseRecord.temporalWindow?.cutoff}/>{visible.length?<ol className="sfiCaseTime">{visible.slice(-20).map((e,i)=><li key={e.ref.id+':'+i}><RecordedMark state={epistemic(e.kind,e.epistemicRole)}/><small>{label(e.recordedAt)} · {human(e.kind)} / {human(e.epistemicRole)}</small><strong>{label(e.description)}</strong><small>Observed {label(e.observedAt)} · event {label(e.eventAt)} · {e.ref.id}</small></li>)}</ol>:<p>No visible dated records in this reading. No historical trajectory is established.</p>}
  <small>Showing {Math.min(20,visible.length)}/{visible.length} visible of {timeline.length} currently registered records. This is not proof of exhaustive historical retention.</small>
  </section>
  <section><h3>Possibility · recorded hypotheses</h3><small>A recorded claim is not an observed trajectory or a measured likelihood.</small>
  {!hypothesesVisible?<p>Hypothesis overlay hidden by O₀.</p>:hypotheses.length?<ul className="sfiCaseBranches">{hypotheses.slice(0,20).map((h,i)=><li key={h.ref.id+':'+i}><RecordedMark state="HYPOTHESIZED"/><strong>{label(h.description)}</strong><small>{h.ref.id} · {label(h.recordedAt)}</small></li>)}</ul>:<p>No hypothesis is represented in the case read. No alternate path is drawn.</p>}
  {hypothesesVisible&&hypotheses.length>20&&<small>20/{hypotheses.length} branches shown; consult case for all.</small>}
  </section>
  <section><h3>Calibration · contrast and limits</h3><p>{missing===undefined?'Source requirements unavailable.':missing.length?'Missing required source types: '+missing.join(' · '):'No missing required source types in the current readiness read; fitness and calibration are not thereby validated.'}</p>
  <div className="sfiCaseResult"><strong>Evidence seeking · documentary coverage</strong>
   {read.requirementCoverage?<><p>{read.requirementCoverage.coverage===null?'Not scored — expected outputs are not frozen':Math.round(read.requirementCoverage.coverage*100)+'% ('+read.requirementCoverage.coveredCount+'/'+read.requirementCoverage.requirementCount+')'}. Minimum 79%; every mandatory criterion must pass. No closure authority.</p>
   <small>{human(read.requirementCoverage.status)} · {read.requirementCoverage.readyForReview?'Review candidate only':label(read.requirementCoverage.next)}</small>
   {read.requirementCoverage.coverage===null&&read.requirementCoverage.draft?.requirements.length?<details open><summary>Proposed requirements · not frozen</summary><ul>{read.requirementCoverage.draft.requirements.map((r,i)=><li key={i}>{label(r.statement)} · {human(r.kind)} · {label(row(r.recordRef).id??r.recordRef)}</li>)}</ul><small>Requires authorized review; no historical backdating.</small></details>:null}
   {read.requirementCoverage.states.length>0&&<details><summary>Expected outputs ({read.requirementCoverage.states.length})</summary><ul>{read.requirementCoverage.states.map((r,i)=><li key={i}>{label(r.id)} · {r.mandatory===true?'mandatory · ':''}{human(r.state)}</li>)}</ul></details>}</>:<p>Requirement coverage unavailable. URL counts do not measure it.</p>}
   {!!read.sourceReview?.pendingClaims?.length&&<p>Source review claimed but not completed. No repeated egress for that claim today; no absence inferred.</p>}
   {read.sourceReview?.warning?<p>Source-review read unavailable. Absence is not established.</p>:read.sourceReview?.receipts?.length?<details open><summary>Latest source review · {human(read.sourceReview.receipts[0].state)}</summary>
   <small>{label(read.sourceReview.receipts[0].recordedAt)} · {label(read.sourceReview.receipts[0].reviewEventHash)}</small><p>{label(read.sourceReview.receipts[0].next)}</p>
   {rows(read.sourceReview.receipts[0].retrievals).map((r,i)=><div key={i}><small>{human(r.status)} · {label(r.requestedUrl)}</small><p>{label(r.reason)} · {r.sha256?label(r.sha256):'No full byte hash'}</p></div>)}
   {rows(read.sourceReview.receipts[0].skipped).map((r,i)=><p key={i}>{label(r.sourceRef)} · {human(r.reason)}</p>)}
   <small>{label(read.sourceReview.receipts[0].discoveryBoundary)}. Search failure is not proof no evidence exists.</small></details>:<p>No source review receipt has been recorded in the current case read.</p>}
  </div>
  {!!chain.gaps.length&&<details open><summary>{chain.gaps.length} reconstruction gaps</summary><ul>{chain.gaps.slice(0,20).map((g,i)=><li key={g}>{chain.gapExplanations?.[i]??human(g)}</li>)}</ul>{chain.gaps.length>20&&<small>Bounded preview; see original Chain for every gap.</small>}</details>}
  <RealityChainAuditPanel audit={read} section="trajectory"/><RealityChainAuditPanel audit={read} section="return"/>
  {labState==='loading'?<p>Reading own Method Lab records…</p>:!lab?<p>Owner-scoped Method Lab read unavailable; no experiment outcome is inferred.</p>:<>
  {lab.warnings.length>0&&<p>Method Lab read incomplete ({lab.warnings.length} warnings).</p>}
  {!lab.cases.length?<p>No owner case with the same identifier in the bounded Method Lab read. No cross-store association is assumed.</p>:<p>Matching owner case recorded · {lab.preregistrations.length} preregistrations · {lab.runs.length} runs/contrasts in this read.</p>}
  {lab.preregistrations.slice(0,5).map(plan=><div className="sfiCaseResult" key={String(plan.id)}><strong>Frozen design · {label(plan.createdAt)}</strong><small>{label(plan.definitionHash)}</small><p>{label(row(row(plan.preregistration).FALSIFICATION).condition)}</p></div>)}
  {lab.runs.slice(0,5).map(run=>{const artifacts=row(row(run.run).artifacts),result=row(artifacts.RESULT),contrast=row(artifacts.CONTRAST),grounding=row(run.realityGrounding),domain=row(grounding.domainResearch);return <div className="sfiCaseResult" key={String(run.id)}><RecordedMark state={human(result.epistemicClass)}/><strong>{human(result.epistemicClass)} · {human(contrast.status)}</strong><small>{label(run.createdAt)} · {label(run.id)}</small><p>Grounding: {human(grounding.status)} · Domain return: {human(domain.status)}</p>{Array.isArray(run.limitations)&&run.limitations.filter(x=>typeof x==='string').slice(0,5).map((x,i)=><p key={i}>{String(x)}</p>)}</div>})}
  {(lab.runs.length>5||lab.preregistrations.length>5)&&<small>Bounded preview (up to five per class).</small>}
  </>}
  <p>No ablation, load, pressure or residual plot is drawn without a matched numerical comparison and units.</p><Link href={'/method-lab?case='+encodeURIComponent(read.caseRecord.id)}>Inspect Method Lab ↗</Link>
  </section>
  <section><h3>Experience · The Felt World</h3><p>World context and the chosen O₀ do not establish individual experience. An actual independent respondent outcome and intervention/source identity are needed; no affective plot is derived from this case reading.</p></section>
 </div>;
}
export function CaseRepresentationReading({owner,caseId,observerFocus,hypothesesVisible,evidenceVisible}:{owner:string;caseId:string;observerFocus:string;hypothesesVisible:boolean;evidenceVisible:boolean}){
 const [read,setRead]=useState<CaseRead|null>(null),[readState,setReadState]=useState<ReadState>('loading'),[lab,setLab]=useState<LabRead|null>(null),[labState,setLabState]=useState<ReadState>('loading');
 useEffect(()=>{const controller=new AbortController();setRead(null);setLab(null);setReadState('loading');setLabState('loading');
  void (async()=>{try{const r=await fetch('/api/cases/'+encodeURIComponent(caseId)+'?includeRealityChain=1',{cache:'no-store',signal:controller.signal});const data=acceptCaseRepresentation(await r.json(),caseId);if(!controller.signal.aborted){if(!r.ok||!data)throw Error('not available');setRead(data);setReadState('ready')}}
  catch{if(!controller.signal.aborted)setReadState('unavailable')}})();
  void (async()=>{try{const r=await fetch('/api/interface/method-lab?caseId='+encodeURIComponent(caseId),{cache:'no-store',signal:controller.signal});const data=acceptLabRepresentation(await r.json(),owner,caseId);if(!controller.signal.aborted){if(!r.ok||!data)throw Error('not available');setLab(data);setLabState('ready')}}
  catch{if(!controller.signal.aborted)setLabState('unavailable')}})();
  return()=>controller.abort();
 },[owner,caseId]);
 return <details open className="sfiCaseRepresentationShell"><summary>Representation lenses · selected node</summary>{readState==='loading'?<p>Reading authorized case records…</p>:readState==='unavailable'||!read?<p>Case reading unavailable or unauthorized. No missing record count, trajectory or horizon is inferred.</p>:<CaseRepresentationContent read={read} lab={lab} labState={labState} observerFocus={observerFocus} hypothesesVisible={hypothesesVisible} evidenceVisible={evidenceVisible}/>}</details>;
}
