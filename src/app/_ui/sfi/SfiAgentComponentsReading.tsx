'use client';
import { useEffect, useState } from 'react';
import type { AgentComponentsRead } from '@/agents/runtime/agentDossierRead';
import {SignedExecutionLifecycleReading} from './SignedExecutionLifecycleReading';

export function acceptAgentComponentsRead(value:unknown,owner:string):AgentComponentsRead|null {
 if(!value||typeof value!=='object')return null;
 const r=value as AgentComponentsRead & {ok?:boolean};
 return r.ok===true&&r.owner===owner&&Array.isArray(r.agents)&&Array.isArray(r.components)?r:null;
}
const label=(value:string)=>value.replaceAll('_',' ');
const historyCoverage=(complete:boolean|null|undefined)=>complete===true?'COMPLETE AT CHECK':complete===false?'INCOMPLETE / BOUNDED':'NOT RECORDED';
const List=({values}:{values:string[]})=>values.length?<ul>{values.map((v,i)=><li key={i}>{v}</li>)}</ul>:<small>NOT RECORDED</small>;

type Answer={eventId:string;questionEventId:string;answer:string;occurredAt:string;language:'en';boundary:string};
function QuestionResponse({eventId}:{eventId:string}){
 const [question,setQuestion]=useState<string|null>(null);
 const [state,setState]=useState<'idle'|'loading'|'ready'|'unavailable'>('idle');
 const [answers,setAnswers]=useState<Answer[]>([]);
 const [answer,setAnswer]=useState('');
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState<string|null>(null);
 async function load(){
   setState('loading');
   try{
     const r=await fetch('/api/root/cognitive-runtime/questions?questionEventId='+encodeURIComponent(eventId),{cache:'no-store'});
     const json=await r.json();
     if(!r.ok||json.ok!==true||json.question?.eventId!==eventId||typeof json.question?.question!=='string'||!Array.isArray(json.answers))throw new Error('unverified');
     setQuestion(json.question.question);
     setAnswers(json.answers.filter((a:Answer)=>a.questionEventId===eventId&&a.language==='en'&&a.boundary==='DECLARED_ACTOR_RESPONSE_NOT_EVIDENCE_OR_AUTHORITY'));
     setState('ready');
   }catch{setState('unavailable')}
 }
 async function submit(){
   if(state!=='ready'||saving||!answer.trim())return;
   setSaving(true);setNotice(null);
   try{
     const r=await fetch('/api/root/cognitive-runtime/questions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({questionEventId:eventId,answer:answer.trim(),language:'en'})});
     const json=await r.json();
     if(!r.ok||json.ok!==true||typeof json.receipt?.eventId!=='string')throw new Error('not_acknowledged');
     const value=json.receipt.eventId;
     setAnswer('');setNotice('Answer receipt acknowledged: '+value);await load();
   }catch{setNotice('Answer not confirmed. Verify history before retrying.')}
   finally{setSaving(false)}
 }
 return <div className="sfiAgentQuestion">{state==='ready'?<p>{question}</p>:<small>Recorded question candidate · independent receipt/claim verification required before display.</small>}
   {state!=='ready'&&<button type="button" onClick={load} disabled={state==='loading'}>{state==='loading'?'Verifying question…':state==='unavailable'?'Question unavailable · verify again':'Verify question & read founder replies'}</button>}
   {state==='ready'&&<>
      {answers.length?answers.map(a=><p key={a.eventId}><small>{a.occurredAt} · declared founder response</small>{a.answer}</p>):<small>No verified answer recorded in this bounded history.</small>}
      <form onSubmit={e=>{e.preventDefault();void submit()}}><label>Reply in English<textarea lang="en" value={answer} maxLength={4000} onChange={e=>setAnswer(e.target.value)} required rows={3}/></label><button type="submit" disabled={saving||!answer.trim()}>{saving?'Recording…':'Record founder response'}</button></form>
      <small>Recorded as a distinct attributed declaration, not evidence, approval, canon change, or an instruction to execute.</small>
   </>}
   {notice&&<p role="status">{notice}</p>}
 </div>;
}

export function AgentComponentsContent({data}:{data:AgentComponentsRead}){
 return <>
   <header><h2>Agents &amp; Components</h2><small>Institutional register · {data.generatedAt}</small></header>
   <p>Role definitions and permissions are declared capabilities. Readiness is institutional telemetry, not consciousness, continuous activity or independent evidence.</p>
   <h3>Agents ({data.agents.length})</h3>
   <details><summary>Daily coverage · {label(data.daily?.status??'NOT_RECORDED')}</summary><dl><dt>Reported day (UTC)</dt><dd>{data.daily?.day??'NOT RECORDED'}</dd><dt>Checked at</dt><dd>{data.daily?.checkedAt??'NOT RECORDED'}</dd><dt>Roles checked / registered</dt><dd>{data.daily?.checkedRoleCount??'NOT RECORDED'} / {data.daily?.registeredRoleCount??'NOT RECORDED'}</dd><dt>Role receipts that day (internal integrity)</dt><dd>{data.daily?.executedTodayCount??'NOT RECORDED'}</dd><dt>Verified SFI-scope role receipts</dt><dd>{data.daily?.institutionalExecutedTodayCount??'NOT RECORDED'}</dd><dt>Project-unclassified role receipts</dt><dd>{data.daily?.unclassifiedExecutedTodayCount??'NOT RECORDED'}</dd><dt>Daily receipt hash</dt><dd>{data.daily?.receiptHash??'NOT RECORDED'}</dd></dl><small>Project-scoped role counts may overlap. Checked is not executed. Daily coverage concerns the recorded UTC day, not today if the record is stale. No task admission or closure follows from a check.</small></details>
   <small>{data.historyState==='AVAILABLE'? 'Verified institutional receipt window': 'Institutional receipt read unavailable'} · at most {data.historyLimit} receipts; absence does not prove non-existence.</small>
   {data.agents.map(a=><details key={a.id} className="sfiAgentItem">
     <summary><span>{a.name}</span><small>{label(a.lifecycle)} · {a.namespace==='cognitive_runtime'?'Cognitive':'Agentic'}</small></summary>
     <p>{a.purpose}</p><dl><dt>Role ID</dt><dd>{a.id}</dd><dt>Executor</dt><dd>{a.executorBound?'Bound':'Not bound'}</dd><dt>Authority</dt><dd>{a.authority}</dd><dt>Human approval</dt><dd>{a.approvalRequired?'Required':'Subject to policy'}</dd><dt>Simulation</dt><dd>{a.simulationAllowed?'Permitted by contract':'Not permitted'}</dd><dt>Latest primary execution metadata</dt><dd>{a.latestExecutionAt??'NOT OBSERVED'} · {label(a.latestExecutionRead??'NOT_RECORDED')}</dd><dt>Receipt freshness (not work acceptance)</dt><dd>{label(a.freshness??'NOT_RECORDED')}</dd></dl>
     <details><summary>Daily role assessment · {label(a.daily?.roleState??'NOT_RECORDED')}</summary>{a.daily?<><dl><dt>Checked at</dt><dd>{a.daily.checkedAt??'NOT RECORDED'}</dd><dt>Assignment readiness</dt><dd>{label(a.daily.readinessState??'NOT_RECORDED')}</dd><dt>Execution history coverage</dt><dd>{historyCoverage(a.daily.executionHistoryComplete)}</dd><dt>Queue history coverage</dt><dd>{historyCoverage(a.daily.queueHistoryComplete)}</dd><dt>Verified execution on recorded day</dt><dd>{a.daily.executedToday?'Observed':'NOT OBSERVED in bounded read'}</dd><dt>SFI-scope receipt that day</dt><dd>{a.daily.institutionalExecutedToday==null?'NOT RECORDED':a.daily.institutionalExecutedToday?'Observed':'NOT OBSERVED in bounded read'}</dd><dt>Project-unclassified receipt that day</dt><dd>{a.daily.unclassifiedExecutedToday==null?'NOT RECORDED':a.daily.unclassifiedExecutedToday?'Observed':'NOT OBSERVED in bounded read'}</dd><dt>Latest execution</dt><dd>{a.daily.lastExecutionAt??'NOT RECORDED'} · {label(a.daily.receiptState??'NOT_RECORDED')} · {a.daily.lastExecutionProject??label(a.daily.lastExecutionProjectClassification??'NOT_RECORDED')}</dd>{a.daily.attemptProjection==='SFI-ATTEMPT-OBSERVATION-1.0'?<><dt>Latest deterministic attempt</dt><dd>{label(a.daily.latestAttempt?.deterministic??'NOT_RECORDED')} · deterministic error recorded: {a.daily.latestAttempt?.deterministicErrorRecorded==null?'NOT RECORDED':a.daily.latestAttempt.deterministicErrorRecorded?'Yes':'No'}</dd><dt>Latest augmentation status</dt><dd>{label(a.daily.latestAttempt?.augmentationStatus??'UNKNOWN')} · requested: {a.daily.latestAttempt?.augmentationRequested==null?'NOT RECORDED':a.daily.latestAttempt.augmentationRequested?'Yes':'No'} · readable inference: {a.daily.latestAttempt?.readableInference==null?'NOT RECORDED':a.daily.latestAttempt.readableInference?'Yes':'No'}</dd><dt>Latest work acceptance</dt><dd>{label(a.daily.latestAcceptance??'NOT_RECORDED')}</dd><dt>Latest clean recorded attempt (not accepted work)</dt><dd>{a.daily.lastSuccessfulAttemptAt??'NOT RECORDED'}</dd><dt>Latest degraded attempt</dt><dd>{a.daily.lastDegradedExecutionAt??'NOT RECORDED'}</dd></>:<><dt>Attempt outcome</dt><dd>LEGACY PROJECTION · augmentation outcome not re-established</dd></>}<dt>Latest skipped</dt><dd>{a.daily.lastSkippedAt??'NOT RECORDED'}</dd><dt>Latest recorded failure</dt><dd>{a.daily.lastFailedExecutionAt??'NOT RECORDED'}</dd><dt>Observed authorized jobs due / active</dt><dd>{a.daily.dueJobs??'NOT RECORDED'} / {a.daily.activeJobs??'NOT RECORDED'}</dd><dt>Assignment candidate</dt><dd>{label(a.daily.assignmentStatus??'NOT_RECORDED')}</dd><dt>Prerequisite</dt><dd>{a.daily.prerequisite??'NOT RECORDED'}</dd><dt>Expected deliverable</dt><dd>{a.daily.expectedDeliverable??'NOT RECORDED'}</dd><dt>Next</dt><dd>{a.daily.next??'NOT RECORDED'}</dd></dl><small>Coverage is a check, not a claim that the role acted or that an attempt was accepted.</small></>:<small>NOT RECORDED for this role; no inferred activity.</small>}</details>
     <details><summary>Skills &amp; tools (declared)</summary><List values={a.skills}/></details>
     <details><summary>Permissions (declared)</summary><List values={a.permissions}/></details>
     <details><summary>Institutional duties</summary><List values={a.duties}/></details>
     <SignedExecutionLifecycleReading legacyReceipt={a.records.length>0}/>
     <details><summary>Existing work &amp; operational journal ({a.records.length}) · signed lifecycle not verified</summary>
       {!a.records.length&&<p>NOT RECORDED in the verified institutional window. This is not evidence that the agent has never acted.</p>}
       {a.records.map(r=><details key={r.eventId}>
         <summary>{r.occurredAt} · {label(r.eventName)}</summary>
         <dl><dt>Purpose</dt><dd>{r.purpose??'NOT RECORDED'}</dd><dt>Continuity status</dt><dd>{label(r.continuityStatus)}</dd><dt>Work acceptance</dt><dd>{label(r.acceptance)}</dd><dt>Deterministic attempt</dt><dd>{label(r.attempt?.deterministic??'NOT_RECORDED')} · deterministic error recorded: {r.attempt?.deterministicErrorRecorded==null?'NOT RECORDED':r.attempt.deterministicErrorRecorded?'Yes':'No'}</dd><dt>Augmentation status</dt><dd>{label(r.attempt?.augmentationStatus??'UNKNOWN')} · requested: {r.attempt?.augmentationRequested==null?'NOT RECORDED':r.attempt.augmentationRequested?'Yes':'No'}</dd><dt>Attempt disposition (not acceptance)</dt><dd>{label(r.attempt?.disposition??'UNKNOWN')}</dd>
         <dt>Operational journal</dt><dd>{label(r.reflectionStatus)}</dd><dt>Proposed personality revision</dt><dd>{label(r.revisionStatus)}</dd>
         <dt>Structured interpretation (not observation)</dt><dd>{r.summary??'NOT RECORDED'}</dd></dl>
         <p>Missing evidence / uncertainty:</p><List values={r.missingEvidence}/><p>Recorded limitations / alternatives:</p><List values={r.alternatives}/>
         <details><summary>Reality Chain · Passport · Horizon</summary><dl>
           <dt>Reality Chain receipt</dt><dd>{r.eventId}</dd><dt>Prior receipt</dt><dd>{r.predecessorEventId??'NOT RECORDED'}</dd>
           <dt>Passport contract</dt><dd>{r.passportVersion??'NOT RECORDED'}</dd>
           <dt>Project</dt><dd>{r.project??'UNCLASSIFIED'}</dd><dt>Integrity / evidence review</dt><dd>{label(r.integrityStatus??'NOT_OBSERVED')} · Independent review: {label(r.evidenceReviewStatus??'NOT_OBSERVED')}</dd><dt>Recorded source cutoff (not a measured horizon)</dt><dd>{r.sourceCutoff??'NOT RECORDED'}</dd>
           <dt>Reconstruction Horizon</dt><dd>NOT ESTABLISHED for this receipt</dd><dt>SHA-256 · internal event hash</dt><dd><code>{r.hash}</code></dd>
           <dt>Independent external seal / public anchor</dt><dd>NOT SEALED · no independently verified anchor in this projection</dd>
         </dl><small>Canonical event hash verified. This does not certify completeness, predecessor lineage or the work’s truth.</small></details>
       </details>)}
     </details>
     <details><summary>Questions, proposals &amp; founder response</summary>{a.records.some(r=>r.questionRecorded)?a.records.filter(r=>r.questionRecorded).map(r=><p key={r.eventId}><small>{r.occurredAt} · {r.eventId}</small></p>):<p>NOT RECORDED. No verified agent-authored question is visible in this window.</p>}{a.records.filter(r=>r.questionRecorded).map(r=><QuestionResponse key={r.eventId} eventId={r.eventId}/>)}</details>
     {!a.records.length&&<small>Reality Chain / Passport / Horizon: no verified scoped receipt · Independent seal: NOT SEALED.</small>}
   </details>)}
   <h3>Institutional components ({data.components.length})</h3>
   {data.components.map(c=><details key={c.id} className="sfiAgentItem"><summary><span>{c.label}</span><small>{label(c.state)}</small></summary><p>{c.observed?'Existing operational evidence reported by readiness reader.':'No operational observation reported by readiness reader.'} {c.blockerCount} reported blockers.</p>{c.description&&<p>{c.description}</p>}{c.latestReceipt&&<dl><dt>Latest persisted cycle</dt><dd>{c.latestReceipt.occurredAt}</dd><dt>Receipt hash</dt><dd>{c.latestReceipt.eventHash??'NOT RECORDED'} · {label(c.latestReceipt.receiptState??'NOT_RECORDED')}</dd><dt>Read source</dt><dd>{label(c.latestReceipt.source)}</dd><dt>Graph nodes / edges</dt><dd>{c.latestReceipt.nodes??'NOT RECORDED'} / {c.latestReceipt.edges??'NOT RECORDED'}</dd><dt>Historical observation request receipts</dt><dd>{c.latestReceipt.observationRequests??'NOT RECORDED'}</dd><dt>Identical requests still pending in latest cycle</dt><dd>{c.latestReceipt.identicalPendingRequests??'NOT RECORDED'}</dd><dt>Scientific method receipts</dt><dd>{c.latestReceipt.scientificMethodReceipts??'NOT RECORDED'}</dd><dt>Method Lab dispatch receipts</dt><dd>{c.latestReceipt.methodLabDispatchReceipts??'NOT RECORDED'}</dd><dt>Contrasted RETURNs in latest cycle</dt><dd>{c.latestReceipt.contrastedReturns??'NOT RECORDED'}</dd><dt>Bridge</dt><dd>{label(c.latestReceipt.bridgeState??'NOT_RECORDED')}</dd><dt>Blocker</dt><dd>{c.latestReceipt.blocker??'NOT RECORDED'}</dd><dt>Next</dt><dd>{c.latestReceipt.next??'NOT RECORDED'}</dd><dt>Voice</dt><dd>{label(c.latestReceipt.voiceCapability??'NOT_RECORDED')}</dd></dl>}<small>Component readings are readiness summaries, not agent-authored journals or signed external receipts.</small></details>)}
   <a href="/root">Open sovereign records ↗</a>
 </>;
}
export function SfiAgentComponentsReading({owner}:{owner:string}){
 const [data,setData]=useState<AgentComponentsRead|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
   const controller=new AbortController();
   setData(null);setError(false);
   fetch('/api/root/readiness?view=agent-components',{cache:'no-store',signal:controller.signal})
   .then(async r=>{if(!r.ok)throw new Error('unavailable');const value=acceptAgentComponentsRead(await r.json(),owner);if(!value)throw new Error('identity_mismatch');return value;})
   .then(value=>{if(!controller.signal.aborted)setData(value)})
   .catch(()=>{if(!controller.signal.aborted)setError(true)});
   return ()=>controller.abort();
 },[owner]);
 return <section className="sfiAgentComponentsReading" aria-label="Agents and institutional components">
   {data?.owner===owner?<AgentComponentsContent data={data}/>:<p role="status">{error?'Institutional register unavailable. Close and reopen to retry.':'Reading authorized institutional records…'}</p>}
 </section>;
}
