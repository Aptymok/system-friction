import type { CanonicalGraphNode } from '../../packages/graph/src';
import { buildRealityPassport } from '../core/graph/realityChainProjection';

/**
 * Read-only laboratory preview. This is NOT canonical graph insertion.
 * It cannot mint observed evidence, authority, execution or RETURN.
 */
export type ResearchPassportInput = {
  objectId: string;
  title: string;
  epistemicState: string;
  returnState: string;
  evidenceRefs: string[];
  lineage: string[];
  version: string;
  updatedAt: string | null;
  limitations: string[];
  findings: Array<{ id: string; state: string; evidenceRefs: string[] }>;
};

export function previewMethodLabRealityPassport(input: ResearchPassportInput) {
  const known = new Set(['OBSERVED', 'DECLARED', 'DERIVED', 'INFERRED', 'SIMULATED']);
  const epistemic = known.has(input.epistemicState) ? input.epistemicState : 'UNKNOWN';
  const traceRefs = [...new Set([...input.evidenceRefs, ...input.lineage])];
  const node: CanonicalGraphNode = {
    nodeId: `method-lab-preview:${input.objectId}`,
    label: input.title,
    ontologyType: 'HYPOTHESIS',
    profile: 'sfi',
    origin: 'METHOD_LAB_READ_ONLY_PROJECTION',
    provenance: 'METHOD_LAB_EVENT_LEDGER',
    lineage: traceRefs,
    attributes: {
      realityChainStage: 'HYPOTHESIS',
      epistemicClass: epistemic,
      sourceVersion: input.version,
      captureTime: input.updatedAt,
      verificationState: 'NOT VERIFIED',
      authority: 'NONE',
      executionState: 'NOT_APPLICABLE',
      expectedReturn: input.returnState === 'PENDING' ? 'INDEPENDENT_EMPIRICAL_CONTRAST_PENDING' : null,
      observedReturn: null,
      nextBestObservation: 'Admissible independent dataset, competent comparator and held-out outcome',
      persisted: false,
      authorityExpanded: false,
      mayMintReturn: false,
      mayPromoteCanon: false,
    },
    createdAt: input.updatedAt ?? '1970-01-01T00:00:00.000Z',
    updatedAt: input.updatedAt ?? '1970-01-01T00:00:00.000Z',
  };
  const passport = buildRealityPassport(node, []);
  return {
    representation: 'READ_ONLY_METHOD_LAB_PREVIEW' as const,
    sourceObjectId: input.objectId,
    graphPersisted: false as const,
    canonicalAuthority: false as const,
    completeness: {
      stagePresent: true,
      verificationObserved: false,
      observedReturnPresent: false,
      linkToCanonicalGraphVerified: false,
      provenanceRefs: traceRefs.length,
      findingsRegistered: input.findings.length,
    },
    sourceLimitations: [...input.limitations],
    passport,
  };
}

/**
 * Editorial projection of Research Series / 001, adopted by ROOT decision
 * a12e19b9-2b37-45be-b24a-f3ea36b2e72a.
 * This is a publication view of the existing research ledger, not a second
 * Reality Chain, evidence writer, review, certificate or permission.
 */
export const SFI_RESEARCH_EDITORIAL_CONTRACT = 'SFI-RESEARCH-EDITORIAL-1.0' as const;
export const SFI_RESEARCH_EDITORIAL_REFERENCE = 'https://doi.org/10.5281/zenodo.24298387';
export const SFI_RESEARCH_EDITORIAL_FILE = 'REALITY_PASSPORT.html';

type EditorialInput = Pick<import('./researchObjects').MethodLabResearchObject,
  'objectId' | 'objectClass' | 'version' | 'publicTitle' | 'publicSummary' |
  'publicFindings' | 'publicLimitations' | 'publicMetrics' | 'method' |
  'epistemicState' | 'returnState' | 'publicationState' | 'updatedAt'>;

function escapeEditorialHtml(value: unknown): string {
  return String(value ?? 'NOT REPRESENTED').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/** Deterministic HTML/print view. Only the explicitly public projection is read.
 * All raw reference values, private findings, metrics, and summaries are excluded.
 * HTML is not a claim that the manuscript, review, DOI or RETURN has occurred.
 */
export function renderResearchEditorialPassportHtml(input: EditorialInput): string {
  const e = escapeEditorialHtml;
  const stages: [string, string][] = [
    ["T0′ / Known baseline", 'NOT REPRESENTED — source cutoff must be supplied in the research record.'],
    ['O + E / Observation and provenance', 'Source-level records remain in Method Lab; public finding references below are counts, not independent verification.'],
    ['I / Inference', 'Declared object epistemic state: ' + input.epistemicState],
    ['U / Authority', 'This projection grants no authority; separate approval and disclosure review are required.'],
    ['P / Procedure', 'Declared method: ' + input.method + '. Execution and code evidence require separate inspection.'],
    ['X / Consequence', 'NOT REPRESENTED by this editorial projection.'],
    ['R / RETURN and contrast', 'Registered state: ' + input.returnState + '. No independent outcome or verification is established by this view.'],
    ['K / Correction', 'Consult versioned lineage and contradictory findings in the source record.'],
    ["T1′ / Revised knowledge", 'Current research object version: ' + input.version],
  ];
  const rows = stages.map(([k,v]) => '<tr><th scope="row">'+e(k)+'</th><td>'+e(v)+'</td></tr>').join('');
  const findings = input.publicFindings.map(f => '<tr><th scope="row">'+e(f.id)+' — '+e(f.title)+'</th><td>'+e(f.state)+'</td><td>'+e(f.summary)+'</td><td>'+e(f.evidenceRefs.length ? f.evidenceRefs.length+' registered reference(s); verification not implied' : 'MISSING / NOT REPRESENTED')+'</td></tr>').join('');
  const limits = input.publicLimitations.map(v => '<li>'+e(v)+'</li>').join('');
  const metrics = Object.entries(input.publicMetrics).sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([k,v])=>'<tr><th scope="row">'+e(k)+'</th><td>'+e(v)+'</td></tr>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(input.publicTitle)+'</title>'+
    '<style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{max-width:190mm;margin:0 auto;padding:14mm;color:#151515;background:white;font:16px/1.5 Georgia,serif}header,small,.meta,.eyebrow,th{font:12px/1.5 system-ui,sans-serif}header{display:flex;justify-content:space-between;border-bottom:2px solid #b79d43;padding-bottom:12px}h1{font:normal 40px/1.12 Georgia,serif;margin:26px 0 16px;overflow-wrap:anywhere}h2{font:normal 26px Georgia,serif;border-top:1px solid #ddd;padding-top:15px}aside{background:#f5f2e7;border-left:3px solid #b79d43;padding:12px 16px;margin:20px 0}table{width:100%;border-collapse:collapse;overflow-wrap:anywhere}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #ddd;padding:8px}th{width:27%}td{font-size:14px}.eyebrow{color:#786527;margin-top:34px}.meta{overflow-wrap:anywhere}a{color:#786527}@media print{body{max-width:none;margin:0;padding:0}tr,aside{break-inside:avoid}h2{break-after:avoid}}@media(max-width:600px){body{padding:18px}h1{font-size:30px}td,th{font-size:11px}}</style></head><body>'+
    '<header><span>SYSTEM FRICTION INSTITUTE</span><span>RESEARCH / '+e(input.objectClass)+'</span></header>'+
    '<div class="eyebrow">REALITY PASSPORT / EDITORIAL PROJECTION</div><h1>'+e(input.publicTitle)+'</h1>'+
    '<p class="meta">OBJECT: '+e(input.objectId)+'<br>VERSION: '+e(input.version)+'<br>REGISTERED UPDATE: '+e(input.updatedAt)+'<br>PUBLICATION STATE: '+e(input.publicationState)+'<br>PEER REVIEW / DOI / AUTHORSHIP: NOT REPRESENTED BY THIS PROJECTION</p>'+
    '<aside><div class="eyebrow" style="margin:0">PUBLIC CLAIM BOUNDARY</div><p>'+e(input.publicSummary || 'NOT REPRESENTED — no public summary supplied.')+'</p><p>Source rights, scientific validation and publication permission require separate evidence. This is not a certificate or an anonymous venue-specific submission.</p></aside>'+
    '<h2>Reader’s map / Evidence contract</h2><p>Reportable states, not a causal diagram. Missing steps remain missing. Event time, acquisition time and institutional registration time must not be conflated.</p><table>'+rows+'</table>'+
    '<h2>Epistemic readout / Public findings</h2>'+(findings?'<table><thead><tr><th>Finding</th><th>State</th><th>Statement</th><th>Evidence linkage</th></tr></thead><tbody>'+findings+'</tbody></table>':'<p>NOT REPRESENTED — no public findings supplied.</p>')+
    '<h2>Public metrics</h2>'+(metrics?'<table>'+metrics+'</table>':'<p>NOT REPRESENTED</p>')+
    '<h2>Limitations and adverse evidence</h2>'+(limits?'<ul>'+limits+'</ul>':'<p>MISSING — no public limitations supplied; review required.</p>')+
    '<footer><small>PROVENANCE / METHOD LAB EVENT LEDGER / '+e(SFI_RESEARCH_EDITORIAL_CONTRACT)+' / <a href="'+SFI_RESEARCH_EDITORIAL_REFERENCE+'">Research Series 001</a>. Companion package retains version and hashes; typography does not encode scientific validity.</small></footer></body></html>';
}

import type { CanonicalGraphEdge } from '../../packages/graph/src';
import { projectCaseReconstructionHorizon, compareTemporalFact } from '../core/case-platform/temporalProvenance';
import { assertMethodLabExperimentRun, type MethodLabExperimentPreregistration, type MethodLabExperimentRun } from './experimentContract';

/** Existing owner-scoped experiment read model, never a second case/graph writer.
 * Evidence refs outside the bounded read are unresolved, NOT declared deleted. */
export function previewMethodLabExperimentReconstruction(input:{
  plan:MethodLabExperimentPreregistration;run:MethodLabExperimentRun;
  planRecordId:string;planRecordedAt:string;runRecordId:string;runRecordedAt:string;
  caseId:string;ownedEvidence:Array<{id:string;caseId:string;createdAt:string;observedAt:string|null}>;
}){
  const {plan,run}=input;const a=assertMethodLabExperimentRun(plan,run).artifacts;
  const {PREREGISTERED,EXECUTED,RESULT,CONTRAST,REPRODUCIBILITY_RECEIPT}=a;
  if(PREREGISTERED.preregistrationRef!==input.planRecordId)throw Error('LAB_RECONSTRUCTION_PLAN_RECORD_MISMATCH');
  const frozenEvidenceRefs=plan.T0.frozenInputRefs.filter(ref=>!plan.INPUTS.some(i=>i.ref===ref&&i.role!=='EVIDENCE'));
  const ids=[...new Set([...frozenEvidenceRefs,...plan.INPUTS.filter(x=>x.role==='EVIDENCE').map(x=>x.ref),...RESULT.evidenceRefs,...(CONTRAST.realityReturn?.evidenceRefs??[])])];
  const unique=(arr:string[])=>[...new Set(arr)];
  const found=input.ownedEvidence.filter(e=>e.caseId===input.caseId&&ids.includes(e.id)&&Number.isFinite(Date.parse(e.createdAt)));
  const foundIds=new Set(found.map(e=>e.id));
  const missing=ids.filter(id=>!foundIds.has(id));
  const ts=input.runRecordedAt;
  const nodes:CanonicalGraphNode[]=[],edges:CanonicalGraphEdge[]=[];
  const add=(id:string,stage:string,state:string,captureTime:string|null,recordTime:string,lineage:string[],attr:Record<string,unknown>)=>{
    nodes.push({nodeId:id,label:id,ontologyType:stage,profile:'sfi',origin:'METHOD_LAB_OWNER_SCOPED_PROJECTION',provenance:'PERSISTED_EXPERIMENT_RECEIPTS',lineage,
      createdAt:recordTime,updatedAt:recordTime,attributes:{realityChainStage:stage,epistemicClass:state,captureTime,verificationState:'NOT VERIFIED',persisted:false,
      authorityExpanded:false,mayMintReturn:false,mayPromoteCanon:false,...attr}});
  };
  const link=(from:string,to:string,rel:string)=>{
    edges.push({edgeId:from+'->'+to+':'+rel,sourceNodeId:from,targetNodeId:to,relation:rel,weight:1,profile:'sfi',origin:'METHOD_LAB_OWNER_SCOPED_PROJECTION',
      provenance:'RECORDED_REFERENCE_NOT_INDEPENDENT_SOURCE',lineage:[],attributes:{state:'DERIVED'},createdAt:ts,updatedAt:ts});
  };
  const pid='prereg:'+input.planRecordId,rid='run:'+input.runRecordId,cid='contrast:'+input.runRecordId,ret='return:'+input.runRecordId;
  add(pid,'HYPOTHESIS','DECLARED',plan.preregisteredAt,input.planRecordedAt,unique(plan.T0.frozenInputRefs),{expectedReturn:plan.EXPECTED_SIGNAL.description,sourceVersion:plan.METHOD.version});
  add(rid,'INFERENCE',RESULT.epistemicClass,EXECUTED.finishedAt,ts,unique([pid,...RESULT.evidenceRefs]),{sourceVersion:RESULT.resultHash,expectedReturn:plan.RETURN_WINDOW.required?plan.EXPECTED_SIGNAL.description:null});
  link(pid,rid,'DERIVES_FROM');
  for(const ref of ids){
    const e=found.find(x=>x.id===ref);
    add('evidence:'+ref,'EVIDENCE',e?'DECLARED':'MISSING',e?.observedAt??null,e?.createdAt??ts,[ref],{uncertainty:null,nextBestObservation:e?'Authenticate source, bytes and uncertainty':'Resolve reference inside authorized scope'});
    if(frozenEvidenceRefs.includes(ref)||plan.INPUTS.some(i=>i.role==='EVIDENCE'&&i.ref===ref))link('evidence:'+ref,pid,'EVIDENCE_SUPPORT');
    if(RESULT.evidenceRefs.includes(ref))link('evidence:'+ref,rid,'EVIDENCE_SUPPORT');
  }
  if(CONTRAST.realityReturn){
    add(ret,'RETURN','DECLARED',CONTRAST.realityReturn.observedAt,ts,CONTRAST.realityReturn.evidenceRefs,{expectedReturn:plan.EXPECTED_SIGNAL.description,nextBestObservation:'Verify recorded RETURN material and independent functional outcome'});
    for(const ref of CONTRAST.realityReturn.evidenceRefs)link('evidence:'+ref,ret,'EVIDENCE_SUPPORT');
    link(rid,ret,'EXPECTED_RETURN');
  }
  add(cid,'CONTRAST',CONTRAST.status==='AVAILABLE'?'DERIVED':'UNKNOWN',null,ts,[rid,...(CONTRAST.realityReturn?[ret]:[])],{expectedReturn:plan.RETURN_WINDOW.required?plan.EXPECTED_SIGNAL.description:null});
  link(rid,cid,'CONTRAST');if(CONTRAST.realityReturn)link(ret,cid,'CONTRAST');
  const records=[...found.map(e=>({kind:'EVIDENCE',createdAt:e.createdAt,observedAt:e.observedAt,canonicalRef:{id:e.id},payload:{scope:'OWNER_SCOPED_EVIDENCE_ROW'}})),
    {kind:'HYPOTHESIS',createdAt:input.planRecordedAt,canonicalRef:{id:pid},sourceRefs:unique([...frozenEvidenceRefs,...plan.INPUTS.filter(i=>i.role==='EVIDENCE').map(i=>i.ref)]).map(id=>({id})),payload:{}},
    {kind:'INFERENCE',createdAt:ts,canonicalRef:{id:rid},recordRefs:[{id:pid}],evidenceRefs:RESULT.evidenceRefs.map(id=>({id})),payload:{}},
    ...(CONTRAST.realityReturn?[{kind:'RETURN',createdAt:ts,observedAt:CONTRAST.realityReturn.observedAt,canonicalRef:{id:ret},recordRefs:[{id:rid}],evidenceRefs:CONTRAST.realityReturn.evidenceRefs.map(id=>({id})),payload:{}}]:[])];
  const horizon=projectCaseReconstructionHorizon(records,[],[],false,100,0,[],[],ts);
  return {representation:'READ_ONLY_OWNER_SCOPED_METHOD_LAB_RECONSTRUCTION',canonicalGraphPersisted:false,independentReviewVerified:false,
    realityChain:{nodes,edges},passports:nodes.map(n=>buildRealityPassport(n,edges)),horizon,
    unresolvedEvidenceRefs:missing,scopeBoundary:'BOUNDED_OWNER_READ_NOT_CASE_COMPLETENESS_OR_SOURCE_CUSTODY',
    registeredQuestions:{what:plan.HYPOTHESIS.statement,why:plan.METHOD.description,how:plan.METHOD.methodId,who:{preregisteredBy:plan.preregisteredBy,executors:REPRODUCIBILITY_RECEIPT.executorRefs,independentApprover:null},
      when:{cutoff:plan.T0.cutoff,planRegisteredAt:input.planRecordedAt,runStartedAt:EXECUTED.startedAt,runFinishedAt:EXECUTED.finishedAt,runRecordedAt:ts,
        returnObservedAt:CONTRAST.realityReturn?.observedAt??null,returnWindow:plan.RETURN_WINDOW},
      contrast:{expected:plan.EXPECTED_SIGNAL,falsification:plan.FALSIFICATION,stopping:plan.STOPPING_RULE,reportedStatus:CONTRAST.status},
      binding:{registeredPreregistrationHash:PREREGISTERED.preregistrationHash,registeredInputHash:REPRODUCIBILITY_RECEIPT.inputHash,registeredResultHash:RESULT.resultHash,sourceBytesVerified:false}},
    evidenceRegisteredAfterCutoff:found.filter(e=>compareTemporalFact(e.createdAt,plan.T0.cutoff)==='AFTER_CUTOFF').map(e=>e.id),
    groundTruthValidated:false,canonicalMutation:false};
}
