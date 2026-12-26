'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './RealityChainWorkbench.css';
import Link from 'next/link';
import {useAuthState} from '@/app/_ui/auth/AuthProvider';
import {useObservedWorldField} from './SfiGenerativeDay';
import {projectCaseLabel} from '@/root/caseDisplayName';
import { RealityChainCaseInspector } from './RealityChainCaseInspector';
import { RealityChainAuditPanel, type RealityChainAuditRead } from './RealityChainAuditPanel';

type Ref={id:string;hash?:string|null;version?:string|null};
type CaseObject={id:string;kind:string;epistemicRole:string;canonicalRef:Ref;sourceRefs:Ref[];recordRefs:Ref[];evidenceRefs:Ref[];payload:Record<string,unknown>;observedAt:string|null;createdAt:string};
type CaseRecord={id:string;subject:string;scope:string;status:string;projectId?:string|null;createdAt:string;updatedAt:string;tenantId:string;serviceProfileId:string;temporalWindow:{cutoff:string;timezone:string;basis:string}};
type Project={id:string;name:string;caseCount:number;tenantId:string;description:string;attractorRef?:Ref|null;trajectoryRef?:Ref|null};
type CaseEnvelope={caseRecord:CaseRecord;objects:CaseObject[];readiness?:{missingSources:string[];readyForAnalysis:boolean}};
type CaseInactivity={inactiveCycles:number;threshold:number;verifiedReviewCount:number;sourceReviewReceiptCount?:number;action:string};
type RealityReadReview={caseId:string;inactivity?:CaseInactivity;inputHash:string;closure:{certified:boolean;disposition:string;documentedInconclusive?:boolean};temporal:{t0:{cutoff:string|null};t1:{cutoff:string|null}};gaps:string[];gapExplanations:string[];nextObservation:string};
type Fragment={paragraph:number;page:number|null;pageBasis:string;text:string;start:number|null;end:number|null};
type Extraction={source:{filename:string;mime:string;size:number;sha256:string;modifiedAt:string|null};extraction:{parser:string;pageCount:number|null;fragmentCount:number;returnedFragments:number;complete:boolean;warnings:string[];fragments:Fragment[]}};
const STEPS=[
  {name:'WORLD',role:'An external condition or event — only if grounded in a record or observation.'},
  {name:'SIGNAL',role:'Information that calls for attention; not automatically corroboration or counterevidence.'},
  {name:'OBSERVATION',role:'An observation with a source, time, scope and an identifiable observer.'},
  {name:'EVIDENCE',role:'Material admitted as evidence through a governed process; source registration alone is not enough.'},
  {name:'INFERENCE',role:'Interpretation and hypotheses, including rivals, uncertainty and limits.'},
  {name:'AUTHORITY',role:'The person or institution entitled to approve a particular action, with scope and validity.'},
  {name:'EXECUTION',role:'What actually happened, who acted, when, and what was recorded as completed.'},
  {name:'RETURN',role:'Observed effects and contrast against prior expectations; an action receipt is not a measured outcome.'},
  {name:'LEARNING',role:'Governed integration of what changed after a real-world RETURN; case closure is not automatically learning.'},
] as const;
const STEP_LABELS=['World context','Signal','Recorded observation','Evidence','Explanation','Permission','Action taken','Observed outcome','What was learned'] as const;
function humanGap(value:string){
 const lower=value.toLowerCase();
 if(/cierre simultáneo|concurrent.*clos|atomic.*clos/.test(lower))return 'System issue: simultaneous closure protection is not installed. An administrator needs to fix this; it is not evidence you need to upload.';
 if(/pruebas admitidas|admitted evidence/.test(lower))return 'No material has been accepted as evidence yet. Review and submit supporting documents for admission.';
 if(/no se encontró una ejecución|no.*linked execution|execution.*not found/.test(lower))return 'There is no record showing that an action was actually carried out.';
 if(/resultado observado|observed.*outcome|observed.*return/.test(lower))return 'There is no linked observation of what happened after the action.';
 if(/informe.*conclusiones|report.*conclusion/.test(lower))return 'The report does not yet have conclusions backed by evidence and documented action.';
 if(/base inicial fechada|baseline|t0.*t1/i.test(lower))return 'No dated starting point is recorded for a before-and-after comparison.';
 if(/preguntas.*sin resolver|unresolved questions/.test(lower))return 'Some recorded questions are still unanswered.';
 return value;
}
const FULL_METHOD=['WORLD','CAPTURE','EVIDENCE','TRANSFORMATION','INFERENCE (CONDITIONAL)','VERIFICATION','AUTHORITY','ACTION','RETURN'] as const;
const TRANSVERSAL=['PROVENANCE','UNCERTAINTY','SIGNAL','COUNTEREVIDENCE','APPLICABLE OBLIGATION','ABSTAIN / ESCALATE / REJECT'] as const;
const KIND_TO_STEP:Record<string,number>={SOURCE:-1,RECORD:-1,OBSERVATION:2,EVIDENCE:3,HYPOTHESIS:4,ANALYSIS:4,EPISTEMIC_ASSESSMENT:4,UNRESOLVED_QUESTION:4,CONTRADICTION:4,GOVERNANCE_DECISION:5,RECOMMENDATION:4,INTERVENTION:6,INSTRUMENT_RUN:4,RETURN:7,TRAJECTORY:4};
function stageFor(o:CaseObject){
  if(o.kind==='SOURCE'||o.kind==='RECORD')return -1; // Capture/records are not signals, evidence or authorized executions.
  const explicit=String(o.payload.realityStage??o.payload.stage??'').toUpperCase().replaceAll(' ','_');
  const index=STEPS.findIndex(s=>s.name.replaceAll(' ','_')===explicit);
  return index>=0?index:(KIND_TO_STEP[o.kind]??-1);
}
function safeText(v:unknown,fallback='NOT REPRESENTED'){return typeof v==='string'&&v.trim()?v:typeof v==='number'?String(v):fallback;}
function date(v:unknown){if(typeof v!=='string'||!v)return 'NOT DATED';const d=new Date(v);return Number.isNaN(d.getTime())?v:d.toLocaleString('en-US',{year:'numeric',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'UTC',timeZoneName:'short'});}
function payloadDescription(o:CaseObject){
 const p=o.payload;return safeText(p.extractedText??p.statement??p.description??p.summary??p.label??p.objective??p.sourceType,'This record contains no human-readable description.');
}
function htmlSafe(value:unknown){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));}
async function requestJson(url:string,init?:RequestInit){
 const response=await fetch(url,{cache:'no-store',...init});const body=await response.json().catch(()=>null);
 if(!response.ok||!body?.ok)throw new Error(safeText(body?.details??body?.error??body?.message,'Request failed: '+response.status));
 return body;
}
function download(name:string,content:string,type:string){
 const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');
 link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function RealityChainWorkbench(){
 const {snapshot,availability,focusProject}=useObservedWorldField();
 const auth=useAuthState();
 const sovereign=auth.status==='authenticated'&&['root','system'].includes(auth.identity?.role.toLowerCase()??'');
 const requestSequence=useRef(0);
 const [cases,setCases]=useState<CaseRecord[]>([]);
 const [indexRead,setIndexRead]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [projects,setProjects]=useState<Project[]>([]);
 const [caseId,setCaseId]=useState('');
 const [caseToLink,setCaseToLink]=useState('');
 const [referenceEvidence,setReferenceEvidence]=useState<CaseObject[]>([]);
 const [evidenceToLink,setEvidenceToLink]=useState('');
 const [referenceRead,setReferenceRead]=useState<'idle'|'loading'|'ready'|'unavailable'>('idle');
 const [screen,setScreen]=useState(0);
 const [projectId,setProjectId]=useState('ALL');
 const [caseData,setCaseData]=useState<CaseEnvelope|null>(null);
 const [reports,setReports]=useState<unknown[]>([]);
 const [chainReview,setChainReview]=useState<RealityReadReview|null>(null);
 const [chainAudit,setChainAudit]=useState<RealityChainAuditRead|null>(null);
 const [activeStep,setActiveStep]=useState(0);
 const [selectedObject,setSelectedObject]=useState<string|null>(null);
 const [working,setWorking]=useState(false);
 const [message,setMessage]=useState('');
 const [closeConfirm,setCloseConfirm]=useState(false);
 const [closureMode,setClosureMode]=useState<'ADMINISTRATIVE'|'INCONCLUSIVE'|'CERTIFIED'>('ADMINISTRATIVE');
 const [closureReason,setClosureReason]=useState('');const [closedDisposition,setClosedDisposition]=useState<string|null>(null);
 const [closureGaps,setClosureGaps]=useState<string[]|null>(null);
 const [error,setError]=useState('');
 const [file,setFile]=useState<File|null>(null);
 const [externalRef,setExternalRef]=useState('');
 const [extraction,setExtraction]=useState<Extraction|null>(null);
 const [sourceRef,setSourceRef]=useState<Ref|null>(null);
 const [chosen,setChosen]=useState<number[]>([]);
 const [cutoff,setCutoff]=useState('');
 const [generatedAt,setGeneratedAt]=useState('');
 const [loading,setLoading]=useState(false);
 const refreshCases=useCallback(async()=>{
  setIndexRead('loading');
  const c=await requestJson('/api/cases').catch(e=>{setIndexRead('unavailable');throw e;});
  const nextCases:CaseRecord[]=Array.isArray(c.cases)?c.cases:[];
  const nextProjects:Project[]=Array.isArray(c.projects)?c.projects:[];
  setCases(nextCases);setProjects(nextProjects);setIndexRead('ready');
  return {cases:nextCases,projects:nextProjects};
 },[]);
 const loadCase=useCallback(async(id:string)=>{
  const sequence=++requestSequence.current;
  setChainReview(null);setChainAudit(null);setCaseData(null);setReports([]);
  if(!id){setLoading(false);return;}
  setLoading(true);
  try{
   const [detail,saved]=await Promise.all([requestJson('/api/cases/'+encodeURIComponent(id)),requestJson('/api/cases/'+encodeURIComponent(id)+'/reports')]);
   if(sequence!==requestSequence.current)return;
   if(detail.caseRecord?.id!==id)throw new Error('Case identity mismatch.');
   setCaseData(detail);setReports(Array.isArray(saved.reports)?saved.reports:[]);
  }catch(e){if(sequence===requestSequence.current)setError(String((e as Error).message));}
  finally{if(sequence===requestSequence.current)setLoading(false);}
 },[]);
 useEffect(()=>{let alive=true;refreshCases().then(index=>{
  if(!alive)return;
  const incoming=new URLSearchParams(window.location.search);
  const requested=incoming.get('case'), requestedProject=incoming.get('project');
  const selectedCase=index.cases.find(item=>item.id===requested);
  if(selectedCase){setProjectId(selectedCase.projectId??'ALL');setCaseId(selectedCase.id);}
  else if(requested)setError('The requested case is not available to this account.');
  else if(requestedProject&&index.projects.some(p=>p.id===requestedProject))setProjectId(requestedProject);
 }).catch(e=>{if(alive)setError(String(e.message??e));});return()=>{alive=false;requestSequence.current++};},[refreshCases]);
 useEffect(()=>{void loadCase(caseId);setExtraction(null);setSourceRef(null);setChosen([]);setSelectedObject(null);setFile(null);setExternalRef('');setCaseToLink('');setCutoff('');setCloseConfirm(false);setClosureGaps(null);setClosureMode('ADMINISTRATIVE');setClosureReason('');setClosedDisposition(null);},[caseId,loadCase]);
 const reviewRealityChain=async(horizonOffset=0,horizonAt?:string|null)=>{
  if(!caseData||caseData.caseRecord.id!==caseId||working)return;
  const sequence=requestSequence.current;
  setWorking(true);setError('');
  try {
   const result=await requestJson('/api/cases/'+encodeURIComponent(caseId)+'?includeRealityChain=1&horizonOffset='+horizonOffset+(horizonAt?'&horizonAt='+encodeURIComponent(horizonAt):''));
   if(sequence!==requestSequence.current)return;
   if(horizonOffset>0&&chainReview?.inputHash!==result.realityChain?.inputHash)throw new Error('Case changed since the previous inventory page. Refresh before continuing.');
   if(result.realityChain?.caseId!==caseId)throw new Error('REALITY_CHAIN_CASE_ID_MISMATCH');
   setChainReview({...result.realityChain,inactivity:result.inactivity} as RealityReadReview);
   setChainAudit({reconstructionHorizon:result.reconstructionHorizon,temporalProvenance:result.temporalProvenance,authorityEvidence:result.authorityEvidence,trajectoryContrast:result.trajectoryContrast,returnLearning:result.returnLearning} as RealityChainAuditRead);
   setMessage('Case checked. See the findings below for what is documented and what is still missing.');
  } catch(e){
   if(sequence!==requestSequence.current)return;
   setChainReview(null);setChainAudit(null);setError('Reality Chain verification unavailable: '+String((e as Error).message));
  } finally{setWorking(false);}
 };
 const verifyHorizonSource=async(objectId:string,file:File)=>{
  if(working||!caseId||!caseData||caseData.caseRecord.id!==caseId)return;
  const sequence=requestSequence.current;
  setWorking(true);setError('');
  try{
   if(file.size>2000000||file.size<1)throw new Error('Source verification accepts files of up to 2 MB.');
   const form=new FormData();form.append('objectId',objectId);form.append('file',file);
   await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/source-verification',{method:'POST',body:form});
   if(sequence!==requestSequence.current)return;
   const result=await requestJson('/api/cases/'+encodeURIComponent(caseId)+'?includeRealityChain=1');
   if(sequence!==requestSequence.current||result.realityChain?.caseId!==caseId)return;
   setChainReview({...result.realityChain,inactivity:result.inactivity} as RealityReadReview);
   setChainAudit({reconstructionHorizon:result.reconstructionHorizon,temporalProvenance:result.temporalProvenance,authorityEvidence:result.authorityEvidence,trajectoryContrast:result.trajectoryContrast,returnLearning:result.returnLearning} as RealityChainAuditRead);
   setMessage('Source verification recorded and read back.');
  }catch(e){if(sequence===requestSequence.current)setError(String((e as Error).message));}
  finally{setWorking(false);}
 };
 const verifyReceiptAnchor=async(receiptId:string,recordId:string)=>{
  if(working||!caseId||!caseData||caseData.caseRecord.id!==caseId)return;
  const sequence=requestSequence.current;
  setWorking(true);setError('');
  try{
   await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/receipt-anchor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({receiptId,recordId})});
   if(sequence!==requestSequence.current)return;
   const result=await requestJson('/api/cases/'+encodeURIComponent(caseId)+'?includeRealityChain=1');
   if(sequence!==requestSequence.current||result.realityChain?.caseId!==caseId)return;
   setChainReview({...result.realityChain,inactivity:result.inactivity} as RealityReadReview);
   setChainAudit({reconstructionHorizon:result.reconstructionHorizon,temporalProvenance:result.temporalProvenance,authorityEvidence:result.authorityEvidence,trajectoryContrast:result.trajectoryContrast,returnLearning:result.returnLearning} as RealityChainAuditRead);
   setMessage('Third-party commitment retrieved, checked and recorded.');
  }catch(e){if(sequence===requestSequence.current)setError(String((e as Error).message));}
  finally{setWorking(false);}
 };
 const closeCaseGoverned=async()=>{
  if(!caseData||caseData.caseRecord.id!==caseId||working||!closeConfirm)return;
  setWorking(true);setError('');setCloseConfirm(false);
  try {
   const response=await requestJson('/api/cases/'+encodeURIComponent(caseId),{
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({status:'CLOSED',closureMode,note:closureReason.trim()}),
   });
   await loadCase(caseId);
   await refreshCases();
   const gaps=response.closureWarning?.gapExplanations;
   setClosureGaps(Array.isArray(gaps)?gaps.filter((gap:unknown):gap is string=>typeof gap==='string'):[]);
   setClosedDisposition(response.closureWarning?.mode??null);
   setMessage('Closure recorded: '+(response.closureWarning?.mode??'mode unavailable')+'. Certification is limited to the verified documentary scope.');
  } catch(e){
   setError(String((e as Error).message));
  } finally{setWorking(false);}
 };
 const visibleCases=useMemo(()=>cases.filter(c=>projectId==='ALL'||c.projectId===projectId),[cases,projectId]);
 const objects=caseData?.caseRecord.id===caseId?caseData.objects:[];
 const ordered=useMemo(()=>[...objects].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)),[objects]);
 // This UI filters recorded rows by UTC calendar day; it does not establish actor knowledge.
 const asOfObjects=useMemo(()=>ordered.filter(o=>!cutoff||(
   Date.parse(o.createdAt)<Date.parse(cutoff+'T00:00:00Z')+86400000&&
   (!o.observedAt||Date.parse(o.observedAt)<Date.parse(cutoff+'T00:00:00Z')+86400000)
 )),[ordered,cutoff]);
 const stageObjects=asOfObjects.filter(o=>stageFor(o)===activeStep);
 const assessmentObjects=asOfObjects.filter(o=>activeStep===3?(o.kind==='SOURCE'||o.kind==='RECORD'||stageFor(o)===3):stageFor(o)===activeStep);
 const focused=asOfObjects.find(o=>o.id===selectedObject)??null;
 const sourceObjects=asOfObjects.filter(o=>o.kind==='SOURCE');
 const stageCoverage=STEPS.map((_,index)=>asOfObjects.filter(o=>stageFor(o)===index).length);
 const selectedProject=projects.find(p=>p.id===projectId);
 const selectedTask=visibleCases.find(c=>c.id===caseId);
 const projectName=selectedProject?.name??projects.find(p=>p.id===selectedTask?.projectId)?.name??null;
 const taskName=selectedTask?projectCaseLabel(selectedTask).title:null;
 useEffect(()=>{focusProject(projectName?{project:projectName,task:taskName,cutoff:cutoff||null}:null);return()=>focusProject(null)},[focusProject,projectName,taskName,cutoff]);
 const showScreen=(part:number)=>{const next=Math.max(0,Math.min(2,part));setScreen(next);setActiveStep(previous=>previous>=next*3&&previous<next*3+3?previous:next*3);setCloseConfirm(false);};
 const changeCase=(id:string)=>{if(working||id===caseId)return;requestSequence.current++;setCaseData(null);setReports([]);setCaseId(id);const entry=cases.find(c=>c.id===id);if(entry?.projectId)setProjectId(entry.projectId);setSelectedObject(null);setError('');setMessage('');};
 const extract=async()=>{
  if(!file){setError('Choose a local document first.');return;}
  setWorking(true);setError('');setMessage('');
  try{
   const body=new FormData();body.append('file',file);
   const parsed=await requestJson('/api/reality-chain/extract',{method:'POST',body});
   setExtraction(parsed);setChosen([]);setSourceRef(null);setFile(null);
   setMessage('Temporary extraction complete. The original file was not stored. Review the quoted passages and source locators before registering.');
  }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
 };
 const register=async()=>{
  if(!caseData||caseData.caseRecord.id!==caseId||!extraction)return;
  setWorking(true);setError('');
  try{
   const src=extraction.source;
   const saved=await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    sourceId:'local-sha256:'+src.sha256,sourceType:'DOCUMENT_REFERENCE',label:src.filename,externalRef:externalRef.trim()||null,contentHash:src.sha256,observedAt:new Date().toISOString(),
    metadata:{intakeMode:'TRANSIENT_EXTRACTION_NO_FILE_STORAGE',rawContentPersisted:false,sha256Basis:'SERVER_CALCULATED_DURING_TRANSIENT_EXTRACTION',hashDoesNotProveLongTermCustody:true,
      filename:src.filename,size:src.size,mime:src.mime,fileModifiedAt:src.modifiedAt,parser:extraction.extraction.parser,fragmentCount:extraction.extraction.fragmentCount,
      extractedFragmentsReturned:extraction.extraction.returnedFragments,complete:extraction.extraction.complete,warnings:extraction.extraction.warnings}
   })});
   setSourceRef(saved.source.canonicalRef);await loadCase(caseId);
   setMessage('Source reference persisted, without file bytes. Extracted passages are still separate unpromoted records.');
  }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
 };
 const savePassages=async()=>{
  if(!sourceRef||!extraction||!caseId)return;
  if(!chosen.length){setError('Select at least one passage to preserve.');return;}
  setWorking(true);setError('');
  try{
   const selected=chosen.slice(0,24);
   for(const index of selected){
    const segment=extraction.extraction.fragments[index];if(!segment)continue;
    await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/objects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
     kind:'RECORD',canonicalRef:{id:'extracted:'+extraction.source.sha256+':'+(segment.page??'unknown')+':'+segment.paragraph,version:'1.0',hash:null},
     sourceRefs:[sourceRef],recordRefs:[],
     payload:{statement:'Deterministic document extraction',extractedText:segment.text,locator:{page:segment.page,pageBasis:segment.pageBasis,paragraph:segment.paragraph,
      extractedTextStart:segment.start,extractedTextEnd:segment.end},sourceFilename:extraction.source.filename,sourceHash:extraction.source.sha256,
      parser:extraction.extraction.parser,epistemicBoundary:'SOURCE_TEXT_IS_RECORD_NOT_VERIFIED_EVIDENCE',
      fragmentTruncated:segment.end!==null&&segment.start!==null&&segment.end-segment.start>segment.text.length}
    })});
   }
   setChosen(chosen.filter(i=>!selected.includes(i)));await loadCase(caseId);
   setMessage(String(selected.length)+' extracted passages preserved as RECORD with source linkage and locators. No evidence or claims were automatically promoted.');
  }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
 };
 const persistTraceManifest=async()=>{
   if(!caseData||!caseId)return;
   if(sourceObjects.length>500){setError('Too many source references for a single bounded trace manifest. Partition the case first.');return;}
   setWorking(true);setError('');
   try{
     const snapshotAt=new Date().toISOString();
     const manifest={contract:'SFI-REALITY-CHAIN-MANIFEST-0.1',classification:'DERIVED_RECORD_NOT_AUTHORIZED_REPORT',
       title:'Traceability snapshot for '+caseData.caseRecord.subject,sourceCutoff:cutoff||null,recordedAt:snapshotAt,
       caseId,caseState:caseData.caseRecord.status,sourceHashes:sourceObjects.map(o=>({id:o.canonicalRef.id,hash:o.canonicalRef.hash??null})),
       objectRefs:asOfObjects.map(o=>({id:o.canonicalRef.id,hash:o.canonicalRef.hash??null,kind:o.kind,
         observedAt:o.observedAt,recordedAt:o.createdAt})),
       stages:STEPS.map((step,i)=>({name:step.name,count:asOfObjects.filter(o=>stageFor(o)===i).length})),
       method:FULL_METHOD,transversalControls:TRANSVERSAL,
       limitations:['Record of existing references only; not independent confirmation.','No original source files stored.','Absence of record does not prove failure or absence in the world.','No substantive claim authorized or validated.']};
     await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/objects',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({kind:'RECORD',canonicalRef:{id:'trace-manifest:'+crypto.randomUUID(),version:'0.1',hash:null},
         sourceRefs:sourceObjects.map(o=>o.canonicalRef),recordRefs:[],payload:manifest})});
     await loadCase(caseId);
     setMessage('Traceability manifest persisted as a source-linked RECORD in the existing Case Platform. Institutional certification and learning authority remain unchanged.');
   }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
 };
 const makeReport=()=>{
  if(!caseData)return;
  const document={contract:'SFI-REALITY-CHAIN-TRACEABILITY-DRAFT-0.1',classification:'DERIVED_READ_MODEL_NOT_INSTITUTIONAL_CERTIFICATION',
    generatedAt:new Date().toISOString(),sourceCutoff:cutoff||null,case:caseData.caseRecord,readiness:caseData.readiness,
    presentationStages:STEPS.map((s,i)=>({name:s.name,definition:s.role,records:asOfObjects.filter(o=>stageFor(o)===i)})),
    operationalMethod:FULL_METHOD,transversalConditions:TRANSVERSAL,
    uncategorizedObjects:asOfObjects.filter(o=>stageFor(o)<0),allRecordedObjects:asOfObjects,
    previousInstitutionalReports:reports,
    limitations:['Missing stage does not prove a control failed.','A document and its copies are not independent sources.','An extracted passage is a record, not verified evidence.',
      'No causal RETURN is inferred from execution.','Original files are not contained in this report; their source hashes and recorded excerpts are preserved.',
      'This is an account-scoped inspection draft, not an institutionally approved publication or certification.']};
  const base='SFI-REALITY-CHAIN-'+caseData.caseRecord.id.slice(0,12);
  download(base+'.json',JSON.stringify(document,null,2),'application/json');
  const cells=asOfObjects.map(o=>'<tr><td>'+htmlSafe(date(o.observedAt))+'</td><td>'+htmlSafe(date(o.createdAt))+'</td><td>'+htmlSafe(o.kind)+' / '+htmlSafe(o.epistemicRole)+'</td><td>'+htmlSafe(payloadDescription(o))+'</td><td>'+htmlSafe(o.canonicalRef.id)+'<hr>'+htmlSafe(o.sourceRefs.map(r=>r.id).join(', ')||'NO SOURCE REF')+'</td><td>'+htmlSafe(o.canonicalRef.hash??'NOT RECORDED')+'</td><td>'+htmlSafe(JSON.stringify(o.payload.locator??'NOT REPRESENTED'))+'<hr>FILE MODIFIED: '+htmlSafe(((o.payload.metadata??{}) as Record<string,unknown>).fileModifiedAt??'NOT RECORDED')+'</td></tr>').join('');
  const stageRows=STEPS.map((s,i)=>'<h2>'+String(i+1).padStart(2,'0')+' · '+htmlSafe(s.name)+'</h2><p>'+htmlSafe(s.role)+'</p><p>'+String(asOfObjects.filter(o=>stageFor(o)===i).length)+' represented objects</p>').join('');
  const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>SFI Reality Chain Report</title><style>@page{size:A4;margin:20mm}body{background:#F7F4EA;color:#0B0B0A;font:14px/1.6 Georgia,serif;max-width:920px;margin:auto;padding:32px}header,footer{border-top:2px solid #D4AF37;padding-top:15px}h1,h2{font-weight:400}h1{font-size:36px}h2{margin-top:30px;border-bottom:1px solid #D4AF37}small,th,td,.meta{font:10px/1.6 monospace}table{border-collapse:collapse;width:100%;table-layout:fixed;overflow-wrap:anywhere}td,th{border-bottom:1px solid #bdb8a9;text-align:left;padding:8px}th{color:#6B635A}.boundary{border-left:3px solid #B85050;padding:14px;background:#e8e0da}@media print{body{padding:0}}</style><header><small>SFI / SYSTEM FRICTION INSTITUTE · INTERNAL / RECONSTRUCTABLE</small><h1>REALITY CHAIN<br>TRACEABILITY REPORT</h1><p>'+htmlSafe(caseData.caseRecord.subject)+'</p><p class="meta">CASE_ID / '+htmlSafe(caseId)+' · STATE / '+htmlSafe(caseData.caseRecord.status)+' · CUT-OFF / '+htmlSafe(cutoff||'ALL RECORDED')+' · GENERATED / '+htmlSafe(document.generatedAt)+'</p></header><div class="boundary"><b>DERIVED WORKING REPORT — NOT AN AUTHORITY OR SCIENTIFIC VALIDATION</b><p>The report contains only represented source records and citations. Unknown remains unknown.</p></div><h2>FULL EXPERIMENTAL METHOD</h2><p>'+htmlSafe(FULL_METHOD.join(' → '))+'</p>'+stageRows+'<h2>DOCUMENTARY AND TEMPORAL LEDGER</h2><table><thead><tr><th>OBSERVED (UTC)</th><th>RECORDED (UTC)</th><th>KIND / ROLE</th><th>EXACT RECORD / DESCRIPTION</th><th>OBJECT AND SOURCE REF</th><th>SHA / OBJECT HASH</th><th>EXTRACTION LOCATOR</th></tr></thead><tbody>'+cells+'</tbody></table><h2>TRANSVERSAL CONTROLS</h2><p>'+htmlSafe(TRANSVERSAL.join(' · '))+'</p><footer><small>SFI · CASE_ID / '+htmlSafe(caseId)+' · SOURCE / CASE PLATFORM · AUTHORITY / NOT INFERRED · RETURN / ONLY IF RECORDED · '+htmlSafe(document.generatedAt)+'</small></footer></html>';
  download(base+'.html',html,'text/html');
  setGeneratedAt(document.generatedAt);setMessage('Download generated: complete represented case JSON and SFI V4 printable HTML. This is a working trace report, not a governed institutional certification.');
 };
 const createInstitutionalReport=async()=>{
  if(!caseData||caseData.caseRecord.id!==caseId)return;
  setWorking(true);setError('');
  try{
   await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({claims:[],deliveryFormats:['JSON'],
    limitations:['No substantive claims have been approved in this report. This governed receipt records case references only.','The full trace export is a separately downloadable derived read-model, not a certified publication.']})});
   await loadCase(caseId);setMessage('An institutional report receipt was persisted under the existing governed Case Platform; no unsupported claims were added.');
  }catch(e){setError('Institutional report gate: '+String((e as Error).message));}finally{setWorking(false);}
 };

  const linkedCaseObjects=objects.filter(o=>o.kind==='RECORD'&&o.payload?.contract==='SFI-CROSS-CASE-SOURCE-REFERENCE-1.0');
  const availableToLink=cases.filter(candidate=>candidate.id!==caseId&&candidate.tenantId===caseData?.caseRecord.tenantId);
  useEffect(()=>{
    setReferenceEvidence([]);setEvidenceToLink('');setReferenceRead('idle');
    if(!caseToLink||caseToLink===caseId)return;
    let alive=true;setReferenceRead('loading');
    requestJson('/api/cases/'+encodeURIComponent(caseToLink)).then(detail=>{
      if(!alive)return;
      if(detail.caseRecord?.id!==caseToLink||!Array.isArray(detail.objects))throw new Error('Source identity mismatch');
      setReferenceEvidence(detail.objects.filter((object:CaseObject)=>object.kind==='EVIDENCE'&&object.epistemicRole==='EVIDENCE'));
      setReferenceRead('ready');
    }).catch(()=>{if(alive)setReferenceRead('unavailable')});
    return()=>{alive=false};
 },[caseToLink,caseId]);
 const linkExistingCase=async()=>{
    if(!caseData||caseData.caseRecord.id!==caseId||!caseToLink)return;
    setWorking(true);setError('');
    try{
      await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/linked-cases',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({referencedCaseId:caseToLink,...(evidenceToLink?{referencedEvidenceId:evidenceToLink}:{})}),
      });
      await loadCase(caseId);
      setCaseToLink('');
      setMessage(evidenceToLink?'Original evidence linked by identity. It remains admitted only in its source case until reviewed here.':'Case chain recorded as an auditable source reference. Claims are not promoted to evidence.');
    }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
  };
  const uploadOriginal=async()=>{
    if(!caseData||caseData.caseRecord.id!==caseId||!file)return;
    if(file.size>25*1024*1024){setError('SOURCE_MAX_FILE_SIZE_25_MB');return;}
    setWorking(true);setError('');setMessage('');
    try{
      const signed=await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/sources/upload-ticket',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
          filename:file.name,size:file.size,contentType:file.type||'application/octet-stream',
        }),
      });
      const receipt=signed.upload;
      if(typeof receipt?.signedUrl!=='string'||!receipt.signedUrl.startsWith('https://'))throw new Error('SIGNED_UPLOAD_URL_UNAVAILABLE');
      const stored=await fetch(receipt.signedUrl,{method:'PUT',
        headers:{'Content-Type':file.type||'application/octet-stream','x-upsert':'false'},body:file});
      if(!stored.ok)throw new Error('DIRECT_STORAGE_UPLOAD_FAILED:'+stored.status);
      await requestJson('/api/cases/'+encodeURIComponent(caseId)+'/sources/finalize-upload',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
          storagePath:receipt.storagePath,filename:file.name,size:file.size,
          contentType:file.type||'application/octet-stream',sourceType:'FILE_UPLOAD',
        }),
      });
      const detail=await requestJson('/api/cases/'+encodeURIComponent(caseId));
      if(!Array.isArray(detail.objects)||!detail.objects.some((o:CaseObject)=>o.kind==='SOURCE'&&o.payload?.label===file.name)){
        throw new Error('UPLOAD_REGISTERED_BUT_SOURCE_READBACK_NOT_CONFIRMED');
      }
      setCaseData(detail);setFile(null);
      setMessage('File uploaded to the existing private SFI case bucket and source registered. SOURCE is not EVIDENCE.');
    }catch(e){setError(String((e as Error).message));}finally{setWorking(false);}
  };

 return <main className="rcOperational rcThreeMode" aria-label="Authenticated Reality Chain">
  <header className="rcOperationalHead">
    <strong>Projects and tasks</strong>
    <button type="button" aria-current={screen===0?'step':undefined} onClick={()=>showScreen(0)}>1. Understand the task</button>
    <button type="button" aria-current={screen===1?'step':undefined} onClick={()=>showScreen(1)}>2. Review documents</button>
    <button type="button" aria-current={screen===2?'step':undefined} onClick={()=>showScreen(2)}>3. Results and closure</button>
  </header>

  <div className="rcGlobalCaseBar">
    <label>Choose a project
      <select disabled={working} value={projectId} onChange={e=>{setProjectId(e.target.value);changeCase('')}}>
        <option value="ALL">All projects you can access</option>
        {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    <label>Choose a task or case
      <select disabled={working} value={caseId} onChange={e=>changeCase(e.target.value)}>
        <option value="">{indexRead==='loading'?'Reading cases…':indexRead==='unavailable'?'Case index unavailable':'Choose a task to see its records'}</option>
        {visibleCases.map(c=><option key={c.id} value={c.id}>{projectCaseLabel(c).title} · {c.status}</option>)}
      </select>
    </label>
    <label>Show records known by this date
      <input type="date" value={cutoff} onChange={e=>setCutoff(e.target.value)}/>
    </label>
    <Link className="rcThreeLink" href={'/cases/new'+(selectedProject?'?project='+encodeURIComponent(selectedProject.id):'')}>{selectedProject?'+ Task / case':'+ Project or case'}</Link>
    <span>{loading?'Opening task…':caseData?(caseData.caseRecord.status==='CLOSED'?'Archived':caseData.caseRecord.status.toLowerCase().replaceAll('_',' ')):'Choose a task'} · {objects.length} saved records</span>
  </div>
  {screen===0&&selectedProject&&<section className="rcProjectNode" aria-label="Recorded project hierarchy">
    <div className="rcAttractor"><i aria-hidden="true"/><div><h2>{selectedProject.name}</h2>{selectedProject.description&&<p>{selectedProject.description}</p>}</div></div>
    <div className="rcTaskBranches">
      {visibleCases.map(c=><div className="rcTaskBranch" key={c.id}>
        <button type="button" disabled={working} aria-pressed={c.id===caseId} onClick={()=>changeCase(c.id)}><i aria-hidden="true"/><span>{projectCaseLabel(c).title}<small>{c.status}</small></span></button>
        {c.id===caseId&&caseData?.caseRecord.id===caseId&&<div className="rcEvidenceBranches">
          {asOfObjects.filter(o=>o.kind==='EVIDENCE').map(o=><button key={o.id} type="button" aria-pressed={selectedObject===o.id}
            onClick={()=>{setSelectedObject(o.id);setActiveStep(3);showScreen(1)}} title={payloadDescription(o)}><i aria-hidden="true"/><span>{payloadDescription(o).slice(0,90)}</span></button>)}
          {asOfObjects.filter(o=>o.kind==='RECORD'&&o.payload.contract==='SFI-CROSS-CASE-SOURCE-REFERENCE-1.0').map(o=><button key={o.id} type="button" disabled={working} onClick={()=>{const id=o.payload.referencedCaseId;if(typeof id==='string'&&cases.some(c=>c.id===id))changeCase(id)}}><i/><span>{o.payload.referencedEvidenceId?'Shared evidence reference':'Linked case'} · {projectCaseLabel(cases.find(c=>c.id===o.payload.referencedCaseId)??{id:'',subject:'',scope:'Source unavailable'}).title}</span></button>)}
          {!asOfObjects.some(o=>o.kind==='EVIDENCE')&&<small>No evidence rows in the selected UTC date filter.</small>}
        </div>}
      </div>)}
      {!visibleCases.length&&<span>{indexRead==='loading'?'Reading cases…':indexRead==='unavailable'?'Case index unavailable. No conclusion.':'No cases in this project.'}</span>}
    </div>
    <small className="rcHierarchyBoundary">Recorded project → task → evidence links. Not inferred causal relations.</small>
  </section>}
  {screen===0&&caseData&&<section className="rcTaskObjects" aria-label="Task evidence and records">
    <h3>{projectCaseLabel(caseData.caseRecord).title}</h3>
    <div className="rcThreeActions"><button type="button" disabled={working} onClick={()=>{showScreen(2);void reviewRealityChain()}}>Reconstruct the answer · check what is missing</button><Link href={'/method-lab?case='+encodeURIComponent(caseId)}>L · Continue in Laboratory</Link>{sovereign&&<Link href={'/root?mission='+encodeURIComponent('CASE:'+caseId)}>A · Agent missions</Link>}<button type="button" onClick={()=>{showScreen(0);requestAnimationFrame(()=>document.getElementById('rc-activity-history')?.scrollIntoView({block:'start'}))}}>B · Activity and records</button></div>
    <div>{asOfObjects.filter(o=>['SOURCE','RECORD','EVIDENCE','OBSERVATION','TRAJECTORY','RETURN'].includes(o.kind)).map(o=><button key={o.id} type="button" aria-pressed={selectedObject===o.id} onClick={()=>{setSelectedObject(o.id);showScreen(1)}}>{o.kind} · {payloadDescription(o).slice(0,80)}</button>)}</div>
    {!asOfObjects.length&&<span>No records in the selected UTC date filter.</span>}
  </section>}
  <details className="rcWorldContext"><summary>World context for this task (optional)</summary>
    <span>World context · {availability==='active'?'observed inputs':snapshot?'last observation; current read unavailable':'no observation available'}</span>
    {snapshot&&<time dateTime={snapshot.observed_at}>{date(snapshot.observed_at)}</time>}
    <Link href="/observatory?lens=world-vector">Inspect sources ↗</Link><small>Global context, not a measured project effect. Historical case cutoff does not backdate this live reading.</small>
  </details>
  <div className="rcOperationalScroller" aria-label="Reality Chain case work">
    <div className="rcOperationalTrack">
      <section hidden={screen!==0} className="rcHorizon rcThreeHorizon" aria-label="Screen 1 · World, Signal, Observation">
        <div className="rcThreeHorizonTop">

          <h1>What do we know about this task?</h1>
          <p>What existed, what attracted attention, and what was actually recorded.</p>
          <div className="rcThreeStageBand">
            {STEPS.slice(0,3).map((stage,index)=><button key={stage.name} type="button" onClick={()=>{setActiveStep(index);setSelectedObject(null)}} aria-pressed={activeStep===index}>
              <strong>{STEP_LABELS[index]}</strong><em>{stageCoverage[index]} records</em>
            </button>)}
          </div>
        </div>
        <div className="rcThreeHorizonBottom">
          <section className="rcThreePane">
            <h2>Task overview</h2>
            <strong>{caseData?projectCaseLabel(caseData.caseRecord).title:'SELECT A CASE ABOVE'}</strong>
            <p>{caseData?.caseRecord.scope??'Only cases authorized for this account will be readable here.'}</p>
            <dl><div><dt>Task status</dt><dd>{caseData?.caseRecord.status==='CLOSED'?'Archived':caseData?.caseRecord.status.toLowerCase().replaceAll('_',' ')??'Choose a task'}</dd></div>
            <div><dt>SYSTEM BOUNDARY</dt><dd>{caseData?.caseRecord.serviceProfileId??'NOT REPRESENTED'}</dd></div>
            <div><dt>RECORDED DATE FILTER (UTC)</dt><dd>{cutoff||'ALL REPRESENTED HISTORY'}</dd></div></dl>
          </section>
          <section className="rcThreePane">
            <h2>Selected records</h2>
            <strong>{STEP_LABELS[activeStep]}</strong><p>{STEPS[activeStep].role}</p>
            <p>{stageObjects.length} objects represented in this epistemic stage.</p>
            <div className="rcRecordList">{stageObjects.slice(0,12).map(o=><button key={o.id} type="button" onClick={()=>{setSelectedObject(o.id);showScreen(1)}}><time>{date(o.createdAt)}</time><strong>{safeText(o.payload.label??o.payload.statement??o.kind)}</strong></button>)}</div>
            {!stageObjects.length?<p>NOT OBSERVED IN THE CURRENT CASE RECORD.</p>:null}
          </section>
          <section id="rc-activity-history" className="rcThreePane rcObservatoryWallMonitor">
            <h2>Activity history</h2>
            <p>Recorded time is not necessarily event time. A later receipt does not retroactively change prior knowledge.</p>
            <div className="rcTimelineEntries">{asOfObjects.slice(0,16).map(o=><button key={o.id} type="button" onClick={()=>{setSelectedObject(o.id);showScreen(1)}}><time>{date(o.createdAt)}</time><strong>{o.kind} · {o.epistemicRole}</strong></button>)}</div>
            {!asOfObjects.length?<p>NO PERSISTED OBJECTS FOR THIS HISTORICAL READING.</p>:null}
          </section>
        </div>
      </section>

      <section hidden={screen!==1} className="rcHorizon rcThreeHorizon" aria-label="Screen 2 · Evidence, Inference, Authority">
        <div className="rcThreeHorizonTop">

          <h1>What supports the task?</h1>
          <p>What the records support, what remains an interpretation, and who may decide.</p>
          <div className="rcThreeStageBand">
            {STEPS.slice(3,6).map((stage,index)=><button key={stage.name} type="button" onClick={()=>{setActiveStep(index+3);setSelectedObject(null)}} aria-pressed={activeStep===index+3}>
              <strong>{STEP_LABELS[index+3]}</strong><em>{stageCoverage[index+3]} records</em>
            </button>)}
          </div>
        </div>
        <div className="rcThreeHorizonBottom">
          <section className="rcThreePane">
            <h2>Add a document</h2>
            <p>Choose whether to extract a document without storing its bytes, or preserve the original in authorized private Case Storage.</p>
            <label>DOCUMENT · PDF, DOCX, TXT, CSV, JSON
              <input type="file" accept=".pdf,.docx,.txt,.md,.csv,.tsv,.json,.xlsx,.zip,.png,.jpg" onChange={e=>setFile(e.target.files?.[0]??null)}/>
            </label>
            <div className="rcThreeActions">
              <button type="button" disabled={!caseData||!file||working} onClick={extract}>Read text without storing the file (6 MB max)</button>
              <button type="button" disabled={!caseData||!file||working} onClick={uploadOriginal}>Save original privately (25 MB max)</button>
            </div>
            {extraction?<><div className="rcSourceSummary">
              <strong>{extraction.source.filename}</strong>
              <span>SHA-256 · {extraction.source.sha256}</span>
              <span>{extraction.extraction.fragmentCount} EXTRACTED BLOCKS · {extraction.extraction.parser}</span>
              <span>{extraction.extraction.complete?'EXTRACTION WITHIN PARSER LIMITS':'PARTIAL / REVIEW REQUIRED'}</span>
            </div>
              <label>OPTIONAL EXTERNAL SOURCE REFERENCE<input value={externalRef} onChange={e=>setExternalRef(e.target.value)} maxLength={1800}/></label>
              <button type="button" disabled={!!sourceRef||!caseData||working} onClick={register}>{sourceRef?'SOURCE REGISTERED':'Register this source'}</button>
              <div className="rcExtracted">{extraction.extraction.fragments.map((part,index)=><label key={index} className="rcExtractedItem"><input type="checkbox" checked={chosen.includes(index)} onChange={e=>setChosen(old=>e.target.checked?[...old,index]:old.filter(x=>x!==index))}/><span><b>{part.page===null?'PAGE UNKNOWN':'PAGE '+part.page} · PARAGRAPH {part.paragraph}</b><p>{part.text}</p><small>TEXT OFFSETS: {part.start??'UNKNOWN'}–{part.end??'UNKNOWN'}</small></span></label>)}</div>
              <button type="button" disabled={!sourceRef||!chosen.length||working} onClick={savePassages}>Save selected passages as records</button>
            </>:null}
          </section>
          <section className="rcThreePane">
            <h2>Review the recorded material</h2>
            <p>Known then ≠ known now. An unverified quote remains a RECORD, not EVIDENCE.</p>
            {focused?<div className="rcFocused">
              <strong>{focused.kind} · {focused.epistemicRole}</strong>
              <p>{payloadDescription(focused)}</p>
              <details><summary>Technical source details</summary><small>ID: {focused.canonicalRef.id}</small>
              <small>HASH: {focused.canonicalRef.hash??'NOT REPRESENTED'}</small>
              <small>OBSERVED: {date(focused.observedAt)} · RECORDED: {date(focused.createdAt)}</small>
              <small>LOCATOR: {JSON.stringify(focused.payload.locator??'NOT REPRESENTED')}</small>
              <small>SOURCE REFS: {focused.sourceRefs.map(r=>r.id).join(', ')||'NOT REPRESENTED'}</small></details>
              <button type="button" onClick={()=>setSelectedObject(null)}>BACK TO ALL RECORDS</button>
            </div>:<div className="rcRecordList">{!assessmentObjects.length&&<p>No records have been saved for this step yet.</p>}{assessmentObjects.map(o=><button key={o.id} type="button" onClick={()=>setSelectedObject(o.id)}><time>{date(o.createdAt)}</time><strong>{o.kind} · {o.epistemicRole}</strong><span>{payloadDescription(o).slice(0,240)}</span></button>)}</div>}
            <div className="rcThreeDataLine">{sourceObjects.length} SOURCES · {asOfObjects.filter(o=>o.kind==='EVIDENCE').length} ADMITTED EVIDENCE · {asOfObjects.filter(o=>o.kind==='CONTRADICTION').length} CONTRADICTIONS</div>
            {caseId && caseData ? <details style={{marginTop:12,border:'1px solid rgba(200,169,81,.4)',background:'#060605',color:'#E8DDC3'}}><summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>INSPECTOR DE EXPEDIENTE · {asOfObjects.length} OBJETOS</summary><RealityChainCaseInspector key={caseId} caseId={caseId} objects={asOfObjects}/></details> : null}
          </section>
          <section className="rcThreePane rcObservatoryWallMonitor">
            <h2>Explanations and permission</h2>
            <p>Interpretation does not authorize intervention. Independent sources and calibration are not inferred from document counts.</p>
            <dl><div><dt>HYPOTHESES</dt><dd>{asOfObjects.filter(o=>o.kind==='HYPOTHESIS').length} REPRESENTED</dd></div>
              <div><dt>GOVERNANCE DECISIONS</dt><dd>{asOfObjects.filter(o=>o.kind==='GOVERNANCE_DECISION').length} RECORDED</dd></div>
              <div><dt>INDEPENDENT CONFIRMATION</dt><dd>NOT ESTABLISHED FROM COUNTS</dd></div>
              <div><dt>CALIBRATED CONFIDENCE</dt><dd>NOT CALIBRATED</dd></div>
              <div><dt>ABSTENTION</dt><dd>REQUIRED WHERE EVIDENCE OR AUTHORITY IS INSUFFICIENT</dd></div></dl>
            <a className="rcThreeLink" href="/root/evidence-review">OPEN GOVERNED EVIDENCE REVIEW ↗</a>
            {chainReview?.caseId===caseId?<RealityChainAuditPanel audit={chainAudit} section="authority" cutoff={cutoff}/>:null}
          </section>
        </div>
      </section>

      <section hidden={screen!==2} className="rcHorizon rcThreeHorizon" aria-label="Screen 3 · Execution, Return, Learning">
        <div className="rcThreeHorizonTop">

          <h1>Was anything done, and what happened?</h1>
          <p>What was done, what reality returned, and what was actually integrated.</p>
          <div className="rcThreeStageBand">
            {STEPS.slice(6,9).map((stage,index)=><button key={stage.name} type="button" onClick={()=>{setActiveStep(index+6);setSelectedObject(null)}} aria-pressed={activeStep===index+6}>
              <strong>{STEP_LABELS[index+6]}</strong>
              <em>{stageCoverage[index+6]} records</em>
            </button>)}
          </div>
        </div>
        <div className="rcThreeHorizonBottom">
          <section className="rcThreePane">
            <h2>Related cases (optional)</h2>
            <p>One case may become an inspectable source for another. A reference does not automatically validate its claims as EVIDENCE.</p>
            <label>REFERENCE ANOTHER AUTHORIZED CASE
              <select value={caseToLink} onChange={e=>setCaseToLink(e.target.value)}>
                <option value="">SELECT SOURCE CASE</option>
                {availableToLink.map(item=><option key={item.id} value={item.id}>{projectCaseLabel(item).title}</option>)}
              </select>
            </label>
            {caseToLink&&<label>Evidence to reuse (optional)
              <select disabled={referenceRead!=='ready'} value={evidenceToLink} onChange={e=>setEvidenceToLink(e.target.value)}>
                <option value="">Reference the full case</option>
                {referenceEvidence.map(o=><option key={o.id} value={o.id}>{payloadDescription(o).slice(0,130)}</option>)}
              </select>
              {referenceRead==='loading'?'Reading source evidence…':referenceRead==='unavailable'?'Source evidence could not be read.':referenceRead==='ready'&&!referenceEvidence.length?'No admitted evidence in the source case.':null}
            </label>}
            <button type="button" disabled={working||!caseData||!caseToLink||referenceRead==='loading'} onClick={linkExistingCase}>Link source or evidence</button>
            <div className="rcRecordList">{linkedCaseObjects.map(o=><div className="rcRecordItem" key={o.id}><strong>{safeText(o.payload.referencedCaseSubject,'CROSS-CASE SOURCE')}</strong><small>{safeText(o.payload.referencedCaseId)}</small><span>{o.payload.referencedEvidenceId?'Original evidence reference · not admitted in this case':'Case source reference · not evidence'}</span></div>)}</div>
            {!linkedCaseObjects.length?<p>NO CROSS-CASE REFERENCES OBSERVED.</p>:null}
          </section>
          <section className="rcThreePane">
            <h2>Check and close the task</h2>
            <p>The same case can be reconstructed as known at a particular time. A report does not manufacture a decision or external RETURN.</p>
            <div className="rcThreeDataLine">{asOfObjects.length} HISTORICAL OBJECTS · {reports.length} RECORDED REPORTS</div>
            <button type="button" disabled={!caseData||working} onClick={()=>void reviewRealityChain()}>Check what is missing (read only)</button>
            {chainReview&&chainReview.caseId===caseId?<div className="rcFocused" role="status" style={{marginTop:10,padding:12,border:'1px solid rgba(200,169,81,.4)'}}>
              <strong>RECONSTRUCTION · {chainReview.closure.certified?'DOCUMENTARY CONDITIONS MET':'NOT CERTIFIED'}</strong>
              <small>T0: {chainReview.temporal.t0.cutoff??'NOT ESTABLISHED'} · T1: {chainReview.temporal.t1.cutoff??'NOT ESTABLISHED'}</small>
              <details><summary>Technical trace</summary><small>CONTENT SHA-256: {chainReview.inputHash}</small></details>
              <small>UNRESOLVED GAPS: {chainReview.gaps.length} · CROSS-PROVIDER PARITY: NOT VERIFIED</small>
              <ul className="rcGapList">{chainReview.gapExplanations.map((gap,index)=><li key={index}>{humanGap(gap)}</li>)}</ul><details><summary>Original diagnostic details</summary><ul>{chainReview.gapExplanations.map((gap,index)=><li key={index}>{gap}</li>)}</ul></details>
              
              <p><strong>Suggested next check:</strong> {chainReview.nextObservation}</p>
              {chainReview.inactivity?<p>Reviews without progress: {chainReview.inactivity.inactiveCycles}/{chainReview.inactivity.threshold} ciclos efectivos.
                {chainReview.inactivity.verifiedReviewCount===0?' No case-audit reviews recorded.':''}{chainReview.inactivity.sourceReviewReceiptCount? ' Separate continuity source-review receipts: '+chainReview.inactivity.sourceReviewReceiptCount+' (bounded read; not evidence admission).':''}
              </p>:null}

            </div>:null}
            {caseData&&['OPEN','OBSERVING','ANALYZING','AWAITING_GOVERNANCE','AWAITING_RETURN','AWAITING_USER_CLOSE'].includes(caseData.caseRecord.status)?<>
              <p>{chainReview?.caseId===caseId
                ? 'Stopping work leaves the missing items visible. It does not resolve them.'
                : 'Check what is missing before you decide whether to stop working on this task.'}</p>
              {!closeConfirm?<button type="button" disabled={working} onClick={()=>setCloseConfirm(true)}>Stop work and archive the task…</button>:<div className="rcClosureDecision"><strong>Choose a documented closure</strong><p>Administrative closure stops work without certifying conclusions. Inconclusive closure requires the saved limited report; certified closure requires a current report and a verified chain.</p><label>Disposition<select value={closureMode} onChange={e=>setClosureMode(e.target.value as typeof closureMode)}><option value="ADMINISTRATIVE">Administrative</option><option value="INCONCLUSIVE" disabled={!chainReview?.closure.documentedInconclusive}>Inconclusive (documented)</option><option value="CERTIFIED" disabled={!chainReview?.closure.certified}>Certified (documentary checks)</option></select></label><label>Justification<textarea value={closureReason} onChange={e=>setClosureReason(e.target.value)} maxLength={2000}/></label><button type="button" disabled={working||!closureReason.trim()} onClick={()=>void closeCaseGoverned()}>Confirm {closureMode.toLowerCase()} closure</button><button type="button" disabled={working} onClick={()=>setCloseConfirm(false)}>Keep working</button></div>}
            </>:null}
            {caseData?.caseRecord.status==='CLOSED'&&<div className="rcClosureDecision" role="status"><strong>Closed · {chainReview?.caseId===caseId?chainReview.closure.disposition:closedDisposition??'mode not yet verified'}</strong><p>Work on this task has stopped. Closure alone does not certify its conclusions.</p>{closureGaps&&closureGaps.length>0&&<><h3>What remains unresolved</h3><ul className="rcGapList">{closureGaps.map((gap,index)=><li key={index}>{humanGap(gap)}</li>)}</ul><details><summary>Original diagnostic details</summary><ul>{closureGaps.map((gap,index)=><li key={index}>{gap}</li>)}</ul></details></>}</div>}
            {chainReview?.caseId===caseId?<><RealityChainAuditPanel audit={chainAudit} section="trajectory" cutoff={cutoff}/><RealityChainAuditPanel audit={chainAudit} section="clocks" cutoff={cutoff}/><RealityChainAuditPanel audit={chainAudit} section="horizon" onHorizonPage={offset=>void reviewRealityChain(offset,chainAudit?.reconstructionHorizon?.atCursor?.at)} onHorizonCursor={at=>void reviewRealityChain(0,at)} onVerifySource={(id,file)=>void verifyHorizonSource(id,file)} onAnchorReceipt={(id,record)=>void verifyReceiptAnchor(id,record)} working={working}/></>:null}
            <button type="button" disabled={!caseData||working} onClick={makeReport}>Download case trace (JSON and HTML)</button>
            <button type="button" disabled={!caseData||working} onClick={persistTraceManifest}>Save a trace record</button>
            <button type="button" disabled={!caseData||working} onClick={createInstitutionalReport}>Request an institutional report</button>
            {generatedAt?<p>LAST LOCAL EXPORT: {date(generatedAt)}</p>:null}
            <dl><div><dt>EXECUTION RECORDS</dt><dd>{asOfObjects.filter(o=>o.kind==='INTERVENTION').length}</dd></div><div><dt>RETURN RECORDS</dt><dd>{asOfObjects.filter(o=>o.kind==='RETURN').length}</dd></div></dl>
          </section>
          <section className="rcThreePane rcObservatoryWallMonitor">
            <h2>What the records establish</h2>
            {chainReview?.caseId===caseId?<RealityChainAuditPanel audit={chainAudit} section="return" cutoff={cutoff}/>:null}
            <p>Choose an outcome category above to see its records. A missing record is not proof that nothing happened.</p><div className="rcRecordList">{stageObjects.map(o=><button key={o.id} type="button" onClick={()=>{setSelectedObject(o.id);showScreen(1)}}><strong>{payloadDescription(o)}</strong><time>{date(o.createdAt)}</time></button>)}{!stageObjects.length&&<p>No records in this category.</p>}</div>
            {caseId?<><a className="rcThreeLink" href={'/root?reading=REALITY_CHAIN&node='+encodeURIComponent(caseId)}>Open case in ROOT (authorized review) ↗</a><a className="rcThreeLink" href={'/api/cases/'+encodeURIComponent(caseId)+'/reports?format=passport'} target="_blank" rel="noopener noreferrer">View recorded Reality Passport</a></>:<p>SELECT A CASE TO OPEN ITS PASSPORT.</p>}
            <dl><div><dt>WHAT WAS KNOWN?</dt><dd>{asOfObjects.filter(o=>o.kind==='EVIDENCE').length} ADMITTED EVIDENCE OBJECTS</dd></div>
            <div><dt>WHAT WAS INFERRED?</dt><dd>{asOfObjects.filter(o=>o.kind==='HYPOTHESIS').length} RECORDED HYPOTHESES</dd></div>
            <div><dt>WHAT WAS AUTHORIZED?</dt><dd>{asOfObjects.filter(o=>o.kind==='GOVERNANCE_DECISION').length} RECORDED DECISIONS</dd></div>
            <div><dt>WHAT WAS EXECUTED?</dt><dd>{asOfObjects.filter(o=>o.kind==='INTERVENTION').length} INTERVENTION RECORDS</dd></div>
            <div><dt>WHAT DID REALITY RETURN?</dt><dd>{asOfObjects.filter(o=>o.kind==='RETURN').length} RETURN RECORDS</dd></div>
            <div><dt>WHAT WAS LEARNED?</dt><dd>GOVERNED INTEGRATION NOT INFERRED FROM CASE CLOSURE</dd></div></dl>
          </section>
        </div>
      </section>
    </div>
  </div>


  {message?<div className="rcToast" role="status">{message}<button onClick={()=>setMessage('')} aria-label="Dismiss message">×</button></div>:null}
  {error?<div className="rcToast rcToastError" role="alert">{error}<button onClick={()=>setError('')} aria-label="Dismiss error">×</button></div>:null}
 </main>;
}
