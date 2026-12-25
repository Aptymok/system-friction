'use client';
import { useState } from 'react';
import type { projectCaseReconstructionHorizon } from '@/core/case-platform/temporalProvenance';

/** Tenant-authorized Reality Chain read projections. Never grants evidence, action, or RETURN authority. */
export type RealityChainAuditRead = {
  reconstructionHorizon?:ReturnType<typeof projectCaseReconstructionHorizon>;
  temporalProvenance?: {
    contract:string; cutoff:string; totalFacts:number; truncated:boolean;
    snapshotObjectCount:number; warning:string;
    events:{objectRef:string;clock:string;value:string;source:string|null;interpretation:string;relationToCutoff:string}[];
  };
  authorityEvidence?: {
    counts:{accepted:number;rejected:number;pending:number;authorityDecisions:number;verifiedExecutions:number};
    snapshotIntegrity:string;truncated:boolean;boundary:string;
    evidence:{evidenceRef:string;state:string;rootSources:string[];assessmentCount:number}[];
    authority:{decisionId:string;proposalId:string;decision:string;authorityRole:string|null;decidedBy:string|null;recordedAt:string;recordIntegrity:string}[];
  };
  trajectoryContrast?: {
    declaredCaseObjective:string|null;attainment:string;contrast:string;readScope:string;truncated:boolean;boundary:string;
    clock:{sourceCutoff:string;t1ObservedAndValidated:boolean};
    counts:{attractors:number;trajectories:number;datedCaseObservations:number;chainAcceptedEvidence:number;caseReturns:number};
    attractors:{ref:string;statedGoal:string|null;status:string}[];
    trajectories:{ref:string;statedDirection:string|null;status:string}[];
    gaps:string[];
  };
  returnLearning?: {
    counts:{recordedReturns:number;verifiedReturns:number;contradictedCandidates:number};
    learningStatus:string;readScope:string;truncated:boolean;boundary:string;nextDiscriminator:string;
    records:{returnRef:string;executionRef:string|null;state:string;canonicalContrast:string;minimumSatisfaction?:string;learningCandidate:string}[];
  };
};

type Section='authority'|'trajectory'|'clocks'|'return'|'horizon';
const human=(value:unknown)=>typeof value==='string'&&value.trim()?value:'NO REPRESENTADO';
const label=(s:string)=>s.replaceAll('_',' ');
const rowStyle={display:'grid',gap:'4px',padding:'10px',borderBottom:'1px solid rgba(200,169,81,.2)'} as const;

export function RealityChainAuditPanel({audit,section,cutoff,onHorizonPage,onHorizonCursor,onVerifySource,onAnchorReceipt,working}:{audit:RealityChainAuditRead|null;section:Section;cutoff?:string;onHorizonPage?:(offset:number)=>void;onHorizonCursor?:(at:string|null)=>void;onVerifySource?:(objectId:string,file:File)=>void;onAnchorReceipt?:(receiptId:string,recordId:string)=>void;working?:boolean}) {
  const [cursor,setCursor]=useState('');
  const [receiptId,setReceiptId]=useState('');const [recordId,setRecordId]=useState('');
  if(!audit)return null;
  if(section==='horizon'){
    const x=audit.reconstructionHorizon;
    return <details id="rc-horizon" className="rcRecordList" data-sfi-reconstruction-horizon="SFI-CASE-RECONSTRUCTION-HORIZON-READ-1.0">
      <summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>RECONSTRUCTION HORIZON · EVIDENCE INVENTORY</summary>
      {!x?<p>Horizon reading unavailable. No loss or expiry is inferred.</p>:<>
        <p><strong>{label(x.status)}</strong> · Crossing instant: {x.horizonCrossedAt??'NOT ESTABLISHED'}</p>
        <p>{x.counts.evidence} evidence records · {x.counts.linked} linked · {x.counts.unlinked} unlinked · {x.counts.invalidated} invalidated · {x.counts.removed} removed case copies · {x.counts.missingReferences} unresolved references.</p>
        {onHorizonCursor?<div><label>Reconstruction cursor (UTC)<input type="datetime-local" value={cursor} onChange={e=>setCursor(e.target.value)}/></label><button type="button" disabled={!cursor||working} onClick={()=>onHorizonCursor(cursor.length===16?cursor+':00Z':cursor+'Z')}>Compare recorded context</button><button type="button" disabled={working} onClick={()=>{setCursor('');onHorizonCursor(null)}}>Current</button></div>:null}
        {x.atCursor?<div style={rowStyle}><strong>{x.atCursor.at}</strong><span>{x.atCursor.currentRecordsKnownByCursor} current records registered by cursor · {x.atCursor.currentRecordsRegisteredLater} later · {x.atCursor.removedByCursor} retained removal receipts by cursor · {x.atCursor.checkedByCursor} source checks by cursor · {x.atCursor.decisionsRecordedByCursor} decisions by cursor</span><small>{label(x.atCursor.boundary)}</small></div>:null}
        <p>{label(x.availability)}. The date filter on the workbench is not proof of access at decision time.</p>
        {x.decisions.map(d=><div key={d.decisionId} style={rowStyle}><strong>DECISION · {d.decisionAt??'UNKNOWN'}</strong><small>{d.decisionId}</small><span>{d.signedContextReceipt?'Signed context · '+d.signedContextCount+' references · '+d.signedContextReceipt:'No verified signed context'}</span><span>{d.recordedBeforeOrAt} registered before or at decision · {d.recordedAfter} after · {d.indeterminate} indeterminate · {d.independentDigestMatches} matching byte checks by a different recorded actor after decision</span></div>)}
        {onAnchorReceipt?<div style={rowStyle}><strong>THIRD-PARTY COMMITMENT · ZENODO</strong><span>Select a signed or observed receipt. Publish only its SHA-256 as a file named sfi-receipt-sha256.txt, then enter the published record ID. SFI reads back the public file; no private payload is uploaded.</span><select value={receiptId} onChange={e=>setReceiptId(e.target.value)}><option value="">Select receipt</option>{[...x.decisions.flatMap(d=>d.signedContextReceipt?[{id:d.decisionId,hash:d.signedContextReceipt}]:[]),...x.removed.map(r=>({id:r.receiptId,hash:r.receiptHash})),...x.sources.flatMap(s=>s.checks.map(c=>({id:c.receiptId,hash:c.receiptHash})))].map(r=><option key={r.id} value={r.id}>{r.hash}</option>)}</select><input aria-label="Published Zenodo record ID" placeholder="Zenodo record ID" inputMode="numeric" value={recordId} onChange={e=>setRecordId(e.target.value)}/><button type="button" disabled={working||!receiptId||!/^\d{1,18}$/.test(recordId)} onClick={()=>onAnchorReceipt(receiptId,recordId)}>Verify public commitment</button></div>:null}
        <p>External hash commitments: {x.receiptAnchors.length}. A public record confirms a matching commitment, not source truth or guaranteed permanent custody.</p>
        {x.receiptAnchors.map(a=><div key={a.anchorId} style={rowStyle}><strong><a href={'https://doi.org/'+a.doi} target="_blank" rel="noreferrer">{a.doi}</a></strong><small>Receipt {a.receiptId} · {a.receiptHash} · observed {a.verifiedAt}</small></div>)}
        <p>Source byte verifications: {x.sourceVerificationCount}. A match compares actual supplied bytes to the recorded digest; it does not certify origin or independent custody.</p>
        {x.sources.map(s=><div key={JSON.stringify(s.ref)} style={rowStyle}><strong style={{color:s.checks.some(c=>c.result==='MATCH')?'#C8A951':'#D3A459'}}>SOURCE · {s.checks.some(c=>c.result==='MATCH')?'MATCH OBSERVED':s.checks.length?'MISMATCH OBSERVED':'UNVERIFIED'}</strong><small>{s.ref.id} · {s.ref.hash??'NO BYTE HASH'}</small>{s.checks.map(c=><span key={c.receiptId}>{c.result} · {c.checkedAt} · auditor {c.auditorId} · receipt {c.receiptHash}</span>)}{s.eligible&&s.objectId&&onVerifySource?<label>Verify source bytes (max 2 MB)<input type="file" disabled={working} onChange={e=>{const file=e.currentTarget.files?.[0];if(file)onVerifySource(s.objectId!,file);e.currentTarget.value='';}}/></label>:<span>Byte commitment or verification capability unavailable.</span>}</div>)}
        {x.inventory.map(e=><div key={JSON.stringify(e.ref)} style={rowStyle}><strong>{e.linkage} · {label(e.adjudication)}</strong><small>{e.ref.id} · {e.ref.version??'NO VERSION'} · {e.recordedAt??'UNKNOWN'}</small><span>{label(e.auditAvailability)}</span></div>)}
        {x.removed.map(r=><div key={r.receiptId} style={rowStyle}><strong style={{color:"#D86B63"}}>CASE COPY REMOVED · {r.removedAt}</strong><small>{r.evidenceRef.id} · receipt {r.receiptId} · {r.receiptHash}</small><span>Other copies and independent retrieval not verified.</span></div>)}
        {x.missingRefs.map(r=><div key={JSON.stringify(r)} style={rowStyle}><strong>UNRESOLVED REFERENCE</strong><small>{r.id} · {r.version??'NO VERSION'}</small></div>)}
        <p>Inventory position {x.offset+1} · {x.inventory.length} evidence and {x.missingRefs.length} unresolved refs on this page.</p>
        {onHorizonPage?<div><button type="button" disabled={working||x.offset===0} onClick={()=>onHorizonPage(Math.max(0,x.offset-x.pageLimit))}>Previous</button><button type="button" disabled={working||x.nextOffset===null} onClick={()=>{if(x.nextOffset!==null)onHorizonPage(x.nextOffset)}}>Next</button></div>:null}
        <p>{x.boundary}</p>
      </>}
    </details>;
  }
  if(section==='authority'){
    const x=audit.authorityEvidence;
    return <details className="rcRecordList" data-c15-c16-authority-evidence-ledger="SFI-CASE-AUTHORITY-EVIDENCE-READ-1.0">
      <summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>C15/C16 · EVIDENCE AND AUTHORITY</summary>
      {!x?<p>LECTURA NO DISPONIBLE. La ausencia de lectura no demuestra ausencia de registros.</p>:<>
        {cutoff?<p>Current case reading, not a reconstructed adjudication at local cutoff {cutoff}.</p>:null}
        <p>{x.counts.accepted} accepted · {x.counts.rejected} rejected · {x.counts.pending} pending. {x.counts.authorityDecisions} decisions and {x.counts.verifiedExecutions} executions with verified links.</p>
        <p>Record integrity: {human(x.snapshotIntegrity)}. Counts establish neither authority nor new evidence.</p>
        {x.evidence.slice(0,30).map((e,i)=><div key={e.evidenceRef+':'+i} style={rowStyle}><strong>PRUEBA · {label(e.state)}</strong><small>{e.evidenceRef}</small><span>{e.rootSources.length} traced sources · {e.assessmentCount} evaluaciones</span></div>)}
        {x.authority.slice(0,30).map((e,i)=><div key={e.decisionId+':'+i} style={rowStyle}><strong>{label(e.decision)} · {label(e.recordIntegrity)}</strong><small>{e.proposalId} · {human(e.decidedBy)}</small><span>{human(e.authorityRole)} · {e.recordedAt}</span></div>)}
        {x.truncated||x.evidence.length>30||x.authority.length>30?<p>Vista limitada. No equivale al expediente completo.</p>:null}
        <p>{x.boundary}</p>
      </>}
    </details>;
  }
  if(section==='trajectory'){
    const x=audit.trajectoryContrast;
    return <details className="rcRecordList" data-c17-trajectory-contrast="SFI-CASE-TRAJECTORY-CONTRAST-READ-1.0">
      <summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>C17 · TRAYECTORIA Y ATRACTORES</summary>
      {!x?<p>Projection unavailable; this does not imply absence of outcomes.</p>:<>
        <p>Objetivo declarado: {human(x.declaredCaseObjective)}. Alcance: {human(x.readScope)}.</p>
        <p>Attainment: {human(x.attainment)} · Comparison: {human(x.contrast)} · T1 validated: {x.clock.t1ObservedAndValidated?'YES':'NOT DEMONSTRATED'}.</p>
        <p>{x.counts.attractors} atractores declarados · {x.counts.trajectories} trayectorias · {x.counts.datedCaseObservations} observaciones fechadas · {x.counts.chainAcceptedEvidence} evidencias adjudicadas · {x.counts.caseReturns} RETURN.</p>
        {x.attractors.slice(0,20).map(e=><div key={e.ref} style={rowStyle}><strong>ATRACTOR DECLARADO · NO CONVERGENCIA PROBADA</strong><small>{e.ref}</small><span>{human(e.statedGoal)}</span></div>)}
        {x.trajectories.slice(0,20).map(e=><div key={e.ref} style={rowStyle}><strong>TRAYECTORIA REGISTRADA · NO EFECTO CAUSAL PROBADO</strong><small>{e.ref}</small><span>{human(e.statedDirection)}</span></div>)}
        {x.gaps.map((gap,i)=><p key={gap+':'+i}>PENDING · {label(gap)}</p>)}
        {x.truncated||x.attractors.length>20||x.trajectories.length>20?<p>Bounded index; not the full history.</p>:null}
        <p>{x.boundary}</p>
      </>}
    </details>;
  }
  if(section==='clocks'){
    const x=audit.temporalProvenance;
    return <details className="rcRecordList" data-c14-temporal-source-clocks="SFI-CASE-TEMPORAL-PROVENANCE-1.0">
      <summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>C14 · RELOJES DOCUMENTALES / PROVEEDOR / SFI</summary>
      <p>Document date, provider publication date, observation and SFI intake are distinct clocks.</p>
      {!x?<p>Temporal index unavailable. Absence of sources is not inferred.</p>:<>
        <p>{x.totalFacts} fechas de {x.snapshotObjectCount} objetos · Corte registrado: {x.cutoff}.</p>
        {x.events.slice(0,40).map((e,i)=><div key={e.objectRef+':'+e.clock+':'+i} style={rowStyle}><strong>{label(e.clock)} · {e.value}</strong><small>{e.objectRef}</small><span>{human(e.source)} · {label(e.interpretation)} · {label(e.relationToCutoff)}</span></div>)}
        {x.truncated||x.totalFacts>40?<p>Vista limitada; consulte el expediente completo.</p>:null}
        <p>{x.warning}</p>
      </>}
    </details>;
  }
  const x=audit.returnLearning;
  return <details className="rcRecordList" data-c18-return-learning-review="SFI-CASE-RETURN-LEARNING-READ-1.0">
    <summary style={{cursor:'pointer',padding:12,color:'#C8A951'}}>C18 · RETURN / CONTRAST / LEARNING CANDIDATE</summary>
    {!x?<p>Comparison index unavailable. Learning is not inferred.</p>:<>
      <p>{x.counts.recordedReturns}  recorded outcomes · {x.counts.verifiedReturns} linked to execution · {x.counts.contradictedCandidates} contradicted predictions for review.</p>
      <p>State: {human(x.learningStatus)}. Alcance: {human(x.readScope)}.</p>
      {x.records.slice(0,30).map((e,i)=><div key={e.returnRef+':'+i} style={rowStyle}><strong>{label(e.state)}</strong><small>RETURN {e.returnRef} · EXECUTION {human(e.executionRef)}</small><span>Comparison: {human(e.canonicalContrast)}. Minimum RETURN: {human(e.minimumSatisfaction)}. Candidate learning: {human(e.learningCandidate)}. Causality and institutional promotion NO demostradas.</span></div>)}
      {x.truncated||x.records.length>30?<p>Bounded list; not the full historical count.</p>:null}
      <p>Next test: {human(x.nextDiscriminator)}</p>
      <p>{x.boundary}</p>
    </>}
  </details>;
}
