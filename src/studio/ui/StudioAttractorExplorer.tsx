'use client';

import { useEffect,useMemo,useState } from 'react';
import { studioAttractorProjection,type StudioAttractorNode } from './studioAttractorProjection';

type Row=Record<string,unknown>;
const sections=[
  ['world','World / vector cultural'],['scoreFriction','ScoreFriction'],['mihm','MIHM'],['fad','FAD'],
  ['t0','T0 · estado inicial'],['invariants','Invariantes mínimas'],['observationWindow','Ventana de observación'],
  ['hypotheses','Hipótesis rivales'],['h1','H1 · predicción'],['h2','H2 · predicción'],
  ['contrast','Contraste'],['agent','Agente / ejecutor'],['rationale','Por qué se decidió'],['authority','Autoridad y autorización'],
  ['action','Acción ejecutada'],['expectedReturn','RETURN esperado'],['observedReturn','RETURN observado'],
  ['learning','Aprendizaje integrado'],['appliedChange','Qué se aplicó / modificó'],
  ['t1','T1 · estado posterior'],['winningHypothesis','Hipótesis ganadora'],
  ['targetFulfilled','¿Se cumplió?'],['nextObservation','Siguiente observación necesaria'],
] as const;
function details(v:unknown):string{
  if(v===null||v===undefined)return 'NO OBSERVADO';
  return typeof v==='string'?v:JSON.stringify(v,null,2)??'NO OBSERVADO';
}
export default function StudioAttractorExplorer({objects,sessions}:{objects:Row[];sessions:Row[]}){
  const graph=useMemo(()=>studioAttractorProjection(objects,sessions),[objects,sessions]);
  const roots=graph.nodes.filter(x=>x.kind==='attractor'||(!x.parentId&&(x.kind==='project'||x.kind==='node'||x.kind==='object')));
  const [rootId,setRootId]=useState('');
  const selectedRoot=roots.some(x=>x.id===rootId)?rootId:roots[0]?.id??'';
  const visible=useMemo(()=>{
    const allowed=new Set<string>();
    if(!selectedRoot)return graph.nodes.filter(x=>!x.parentId);
    allowed.add(selectedRoot);
    let change=true;
    while(change){
      change=false;
      for(const node of graph.nodes)if(node.parentId&&allowed.has(node.parentId)&&!allowed.has(node.id)){
        allowed.add(node.id);change=true;
      }
    }
    return graph.nodes.filter(n=>allowed.has(n.id));
  },[graph.nodes,selectedRoot]);
  const [selectedId,setSelectedId]=useState('');
  const current=visible.find(x=>x.id===selectedId)??visible[0]??null;
  const level=(node:StudioAttractorNode)=>{
    let depth=0;let parent=node.parentId;
    while(parent && depth<3){depth++;parent=graph.nodes.find(n=>n.id===parent)?.parentId??null;}
    return depth;
  };
  const coords=new Map<string,{x:number;y:number}>(visible.map((node,index):[string,{x:number;y:number}]=>[node.id,{x:110+level(node)*235,y:72+index*94}]));
  const width=940,height=Math.max(260,visible.length*94+110);
  const [evidence,setEvidence]=useState<{
    objectId:string;sourceStatus:string;projectBoundary?:{project:'PERSONAL'|'SFI'|'KXTXR'|null;status:string;evidenceTransferAuthorized:false};sourceFailures:Array<{source:string;error:string}>;
    evidence:Array<{id:string|null;type:string;at:string|null;label:string;source:string;status:string;details:string|null;measurement:{variable:string|null;value:number|string;unit:string|null}|null}>;
    governedLinks?:{
      declaredReferences:{caseIds:string[];agentIds:string[];rootReceiptRefs:string[]};
      cases:Array<{caseId:string;readStatus:string;inputHash:string|null;gaps:string[];nextObservation:unknown;closureCertified:boolean;temporal:{t0:string|null;t1:string|null;comparison:string;basis:string}|null}>;
      agents:Array<{id:string;name:string;lifecycle:string;registryProject:'SFI';executorBound:boolean|null;latestExecutionAt:string|null;executionEvidenceRefs:string[];observedForThisStudioObject:boolean}>;
      agentReadStatus:string;
      root:{declaredReceiptRefs:string[];observedAuditRecords:Array<{id:string;at:string|null;action:string|null;target:string|null}>;validatedReceipts:unknown[];readStatus:string;warning:string};
      certifiedCrossSurfaceClosure:boolean;
    };
  }|null>(null);
  const [evidenceError,setEvidenceError]=useState('');
  const [evidenceLoading,setEvidenceLoading]=useState(false);
  const [referenceType,setReferenceType]=useState<'caseId'|'agentId'|'rootAuditId'>('caseId');
  const [referenceId,setReferenceId]=useState('');
  const [referenceBusy,setReferenceBusy]=useState(false);
  const [referenceMessage,setReferenceMessage]=useState('');
  const [evidenceRevision,setEvidenceRevision]=useState(0);
  async function saveReference() {
    if(!objectId || !referenceId.trim() || referenceBusy)return;
    setReferenceBusy(true);setReferenceMessage('');
    try{
      const response=await fetch('/api/studio/objects/'+encodeURIComponent(objectId)+'/governed-refs',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({[referenceType]:referenceId.trim()}),
      });
      const result=await response.json() as {ok:boolean;error?:string;persisted?:boolean};
      if(!response.ok || !result.ok || result.persisted!==true){
        throw new Error(result.error??'REFERENCE_NOT_PERSISTED');
      }
      setReferenceId('');
      setReferenceMessage('Referencia autorizada, guardada y releída del estado persistido. No constituye autorización de ejecutar.');
      setEvidenceRevision(value=>value+1);
    }catch(error){
      setReferenceMessage('No se guardó la referencia: '+(error instanceof Error?error.message:String(error)));
    }finally{setReferenceBusy(false);}
  }
  const [fieldEvidence,setFieldEvidence]=useState<{
    evidence:Array<{id:string;type:string;at:string|null;label:string;source:string;
      status:string;details:string|null;references:{objectId:string|null;sourceEventId:string|null}}>;
    completeness:string;sources:{archiveRead:string;objectsRead:string};
  }|null>(null);
  const [fieldReadError,setFieldReadError]=useState('');
  const objectId=current?.sourceObjectId??null;
  const fieldNodeMatch=current?.id.match(/^field-node:([0-9a-f-]{36}):([0-9a-f-]{36})$/i);
  const fieldSessionId=fieldNodeMatch?.[1]??null;
  const fieldNodeId=fieldNodeMatch?.[2]??null;
  useEffect(()=>{
    setFieldEvidence(null);setFieldReadError('');
    if(!fieldSessionId||!fieldNodeId)return;
    const controller=new AbortController();
    const query=new URLSearchParams({sessionId:fieldSessionId,nodeId:fieldNodeId});
    fetch('/api/studio/field/passport-evidence?'+query.toString(),{
      cache:'no-store',signal:controller.signal,
    }).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw new Error(String(data.error??'FIELD_READ_UNAVAILABLE'));
      return data;
    }).then(data=>{if(!controller.signal.aborted)setFieldEvidence(data);})
      .catch(error=>{if(!controller.signal.aborted)setFieldReadError(String(error));});
    return ()=>controller.abort();
  },[fieldSessionId,fieldNodeId]);
  useEffect(()=>{
    setEvidence(null);setEvidenceError('');
    if(!objectId){setEvidenceLoading(false);return;}
    const controller=new AbortController();
    setEvidenceLoading(true);
    fetch('/api/studio/objects/'+encodeURIComponent(objectId)+'/passport-evidence',{
      method:'GET',signal:controller.signal,cache:'no-store',
    }).then(async response=>{
      const payload=await response.json();
      if(!response.ok)throw new Error(String(payload.error??'READ_UNAVAILABLE'));
      return payload;
    }).then(payload=>{if(!controller.signal.aborted)setEvidence(payload);})
      .catch(error=>{if(!controller.signal.aborted)setEvidenceError(error instanceof Error?error.message:'READ_UNAVAILABLE');})
      .finally(()=>{if(!controller.signal.aborted)setEvidenceLoading(false);});
    return ()=>controller.abort();
  },[objectId,evidenceRevision]);
  const pass=current?.passport??{};
  const stages=pass.stageEvidence as Record<string,unknown>|undefined;
  return <section style={{border:'1px solid rgba(138,198,230,.27)',padding:16,
    background:'rgba(15,30,44,.2)',display:'grid',gap:12}}>
    <div style={{fontSize:11,letterSpacing:'.15em',color:'#86cef3'}}>STUDIO · MAPA DE ATRACTORES Y PASAPORTES</div>
    <h2 style={{margin:0,fontSize:24,fontWeight:450}}>Center → project → object → evidence</h2>
    <p style={{fontSize:12,color:'#a9becb',margin:0,lineHeight:1.6}}>
      Objects and session fields actually associated with your identity. Relations appear only where persisted session data or metadata records the link. A visual connection certifies neither causality, authority, scientific results nor RETURN.
    </p>
    {roots.length>0&&<label style={{display:'grid',gap:5,fontSize:12}}>
      Choose an attractor or recovered group
      <select value={selectedRoot} onChange={e=>{setRootId(e.target.value);setSelectedId('');}}
        style={{padding:9,background:'#122638',color:'#eaf5fd',border:'1px solid #3f617a'}}>
        {roots.map(node=><option key={node.id} value={node.id}>
          {node.kind==='attractor'?'Atractor: ':"Group: "}{node.label}
        </option>)}
      </select>
    </label>}
    {!graph.nodes.length?<p style={{margin:0,color:'#b2bbc3'}}>
      No Studio objects were recovered for this identity. No projects, campaigns or receipts were invented.
    </p>:<>
      <div style={{overflowX:'auto',border:'1px solid rgba(255,255,255,.12)'}}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
          aria-label="Mapa interactivo de relaciones declaradas de Studio">
          {graph.edges.filter(edge=>coords.has(edge.from)&&coords.has(edge.to)).map((edge,index)=>{
            const a=coords.get(edge.from)!;const b=coords.get(edge.to)!;
            return <line key={index} x1={a.x+60} y1={a.y} x2={b.x-60} y2={b.y}
              stroke="#547993" strokeWidth="1.5" strokeDasharray="5 4"/>;
          })}
          {visible.map(node=>{
            const pos=coords.get(node.id)!;
            const selected=current?.id===node.id;
            return <g key={node.id} role="button" tabIndex={0}
              onClick={()=>setSelectedId(node.id)}
              onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelectedId(node.id);}}}
              style={{cursor:'pointer'}}>
              <rect x={pos.x-73} y={pos.y-28} width={146} height={57} rx={9}
                fill={selected?'#245b70':'#152b3b'} stroke={selected?'#b1eeff':'#42657b'}
                strokeWidth={selected?2:1}/>
              <text x={pos.x} y={pos.y-5} textAnchor="middle" fontSize="11" fill="#9ecae1">
                {node.kind.toUpperCase()}
              </text>
              <text x={pos.x} y={pos.y+13} textAnchor="middle" fontSize="11" fill="#effaff">
                {node.label.length>20?node.label.slice(0,18)+'…':node.label}
              </text>
            </g>;
          })}
        </svg>
      </div>
      {current&&<article style={{padding:14,border:'1px solid rgba(160,210,235,.18)',
        background:'rgba(15,33,45,.35)',display:'grid',gap:10}}>
        <strong style={{fontSize:17}}>Pasaporte · {current.label}</strong>
        <div style={{color:'#9bb8cc',fontSize:11}}>
          {current.kind} · {current.source} · {current.epistemic}
        </div>
        {typeof pass.description==='string'&&<p style={{margin:0,fontSize:12,color:'#d0dce4'}}>
          {pass.description}
        </p>}
        <div style={{display:'grid',gap:5,fontSize:11,color:'#b2c5d1'}}>
          {graph.edges.filter(edge=>edge.from===current.id||edge.to===current.id).map((edge,index)=>{
            const other=graph.nodes.find(node=>node.id===(edge.from===current.id?edge.to:edge.from));
            return <div key={index} style={{borderLeft:'2px solid #547993',paddingLeft:9}}>
              {edge.from===current.id?'Conecta con':'Procede de'}: {other?.label??'Nodo no recuperado'} · {edge.relation}
              {' '} (Studio relation, not certified causality)
            </div>;
          })}
        </div>
        {current.sourceObjectId&&<a style={{color:'#90d2f4',fontSize:12}}
          href={'/studio?objectId='+encodeURIComponent(current.sourceObjectId)}>
          Open persisted object and measurements
        </a>}
        <div style={{color:'#b9c9d4',fontSize:12}}>
          {current.kind==='object'?
            "Partial reconstruction: fields are shown only when present in metadata associated with the object.":
            "Grouping center: executors, results and dates are not attributed by membership."}
        </div>
        <div style={{display:'grid',
          gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:8}}>
          {sections.map(([key,label])=><div key={key} style={{
            border:'1px solid rgba(150,195,220,.14)',padding:10,display:'grid',gap:4}}>
            <strong style={{fontSize:11,color:'#b2d9ed'}}>{label}</strong>
            <pre style={{margin:0,whiteSpace:'pre-wrap',overflowWrap:'anywhere',
              color:stages?.[key]==null?'#a2a9b0':'#e8f3f8',fontSize:11}}>
              {details(stages?.[key])}
            </pre>
          </div>)}
        </div>
        {fieldNodeId&&<section style={{
          padding:12,border:'1px solid rgba(147,202,230,.27)',display:'grid',gap:8,
        }}>
          <strong style={{fontSize:13}}>Recorded history of the selected node</strong>
          {fieldReadError&&<p role="alert" style={{fontSize:11,color:'#eab6ab'}}>
            Lectura no disponible: {fieldReadError}
          </p>}
          {fieldEvidence&&<>
            <p style={{fontSize:11,color:'#abc7d3',margin:0}}>
              {fieldEvidence.evidence.length} associations or events read · State: {fieldEvidence.completeness}
            </p>
            {fieldEvidence.evidence.map(item=><div key={item.id}
              style={{padding:7,display:'grid',gap:4,
                borderBottom:'1px solid rgba(255,255,255,.12)'}}>
              <strong style={{fontSize:11}}>{item.type} · {item.label}</strong>
              <span style={{fontSize:10,color:'#aec6d1'}}>
                {item.at??"Undated"} · {item.source} · {item.status}
              </span>
              {item.details&&<span style={{fontSize:11,color:'#d4e5eb'}}>
                {item.details}
              </span>}
              {item.references.objectId&&<a style={{fontSize:11,color:'#90d6f1'}}
                href={'/studio?objectId='+encodeURIComponent(item.references.objectId)}>
                Open linked object
              </a>}
            </div>)}
          </>}
          <p style={{fontSize:10,color:'#d4baa2',margin:0}}>
            History records persisted proposals and associations; a proposed campaign is not an executed publication.
          </p>
        </section>}
        {current.sourceObjectId&&<section style={{
          border:'1px solid rgba(145,210,235,.23)',padding:12,display:'grid',gap:9,
        }}>
          <strong style={{fontSize:13}}>Registros persistidos vinculados a este objeto</strong>
          <div style={{display:'grid',gap:8,padding:10,
            border:'1px solid rgba(140,190,216,.24)',background:'rgba(12,34,48,.2)'}}>
            <strong style={{fontSize:12}}>Link evidence from another function</strong>
            <p style={{fontSize:11,color:'#a2bfce',margin:0}}>
              Identify an existing reference. Studio verifies your permissions in the corresponding function before saving; it does not create cases, agents or authorizations.
            </p>
            <select value={referenceType} onChange={event=>{
              setReferenceType(event.target.value as 'caseId'|'agentId'|'rootAuditId');
              setReferenceId('');setReferenceMessage('');
            }} style={{padding:8,background:'#162c40',color:'#e6f8ff',
              border:'1px solid #567589'}}>
              <option value="caseId">Caso de Case Platform</option>
              <option value="agentId">Agente de Cognitive</option>
              <option value="rootAuditId">ROOT audit record</option>
            </select>
            <input type="text" value={referenceId} maxLength={120}
              placeholder={referenceType==='agentId'?"Exact agent identifier":'Identificador UUID existente'}
              onChange={event=>setReferenceId(event.target.value)}
              style={{padding:8,background:'#162c40',color:'#e6f8ff',
                border:'1px solid #567589'}}/>
            <button type="button" disabled={!referenceId.trim()||referenceBusy}
              onClick={saveReference} style={{padding:'8px 12px',justifySelf:'start',
                background:'#235348',border:'1px solid #679b89',color:'#f1fff9',
                cursor:referenceBusy?'wait':'pointer'}}>
              {referenceBusy?'COMPROBANDO PERMISOS…':'VINCULAR REFERENCIA EXISTENTE'}
            </button>
            {referenceMessage&&<p role="status" style={{fontSize:11,
              color:'#bddacb',margin:0}}>{referenceMessage}</p>}
          </div>
          <p style={{fontSize:11,color:'#a3b6c2',margin:0}}>
            Studio evidence, hypotheses, interventions, analyses and archive; their existence certifies neither hypotheses, authority nor RETURN.
          </p>
          {evidenceLoading&&<p role="status">Reading authorized sources…</p>}
          {evidenceError&&<p role="alert" style={{color:'#edbaaa'}}>
            Fuente no disponible: {evidenceError}
          </p>}
          {evidence&&<>
            <p style={{color:'#9bbcd0',margin:0,fontSize:11}}>
              Lectura: {evidence.sourceStatus} · {evidence.evidence.length} registros mostrados
              {evidence.sourceFailures.length>0?" · Some sources did not respond":''}
            </p>
            <p style={{fontSize:11,color:'#a9c1cf',margin:0}}>Project: {evidence.projectBoundary?.project??'UNCLASSIFIED'} · {evidence.projectBoundary?.status??'NOT_RECORDED'}. Classification is not evidence transfer authority.</p>
            {evidence.evidence.map(item=><div key={item.type+':'+item.id}
              style={{display:'grid',gap:3,borderBottom:'1px solid rgba(255,255,255,.1)',padding:'7px 0'}}>
              <strong style={{fontSize:11}}>{item.type} · {item.label}</strong>
              <span style={{fontSize:10,color:'#a0b7c6'}}>
                {item.at??"Date unavailable"} · {item.source} · {item.status}
              </span>
              {item.details&&<p style={{fontSize:11,color:'#d4e0e6',margin:'3px 0',
                overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{item.details}</p>}
              {item.measurement&&<span style={{fontSize:11,color:'#afdfd1'}}>
                Declared measurement: {item.measurement.variable??"unidentified variable"} =
                {' '+String(item.measurement.value)+' '+(item.measurement.unit??'')}
              </span>}
            </div>)}
            {!evidence.evidence.length&&<p style={{fontSize:11,color:'#b3bdc3'}}>
              No record recovered in this reading. This does not establish historical absence.
            </p>}
            {evidence.governedLinks&&<div style={{display:'grid',gap:9,padding:10,
              border:'1px solid rgba(151,206,235,.25)'}}>
              <strong style={{fontSize:13}}>Governed links between functions</strong>
              <p style={{fontSize:11,color:'#a9c1cf',margin:0}}>
                Only explicit references recorded in the object. Links are not inferred by name. Case reads retain Case Platform authorization.
              </p>
              {evidence.governedLinks.cases.map(link=><div key={link.caseId} style={{display:'grid',gap:3}}>
                <strong style={{fontSize:11}}>Caso: {link.caseId}</strong>
                <span style={{fontSize:11,color:'#bacbd4'}}>{link.readStatus}</span>
                {link.temporal&&<span style={{fontSize:11,color:'#d2e4ed'}}>
                  T0: {link.temporal.t0??'NO OBSERVADO'} · T1: {link.temporal.t1??'NO OBSERVADO'}
                  {' '} · Comparison: {link.temporal.comparison}
                </span>}
                {link.inputHash&&<span style={{fontSize:10,color:'#aecbd7',overflowWrap:'anywhere'}}>
                  Reconstruction identity: {link.inputHash}
                </span>}
                {link.gaps.length>0&&<span style={{fontSize:11,color:'#d9bfa2'}}>
                  Pending: {link.gaps.join(' · ')}
                </span>}
                {typeof link.nextObservation==='string'&&<span style={{fontSize:11}}>
                  Next observation: {link.nextObservation}
                </span>}
              </div>)}
              {evidence.governedLinks.agents.map(agent=><div key={agent.id} style={{display:'grid',gap:3}}>
                <strong style={{fontSize:11}}>Agente: {agent.name} ({agent.id})</strong>
                <span style={{fontSize:11,color:'#bacbd4'}}>
                  Registry: {agent.registryProject??'UNCLASSIFIED'} · {agent.lifecycle} · execution from another project is not attributed here.
                </span>
                <span style={{fontSize:10,color:'#d9bfa2'}}>
                  Execution on this object: NOT ATTRIBUTED
                </span>
              </div>)}
              {evidence.governedLinks.declaredReferences.rootReceiptRefs.length>0&&<div style={{
                display:'grid',gap:6,border:'1px solid rgba(190,175,137,.25)',padding:9,
              }}>
                <strong style={{fontSize:11}}>ROOT audit records</strong>
                <p style={{fontSize:11,color:'#e2bea0',margin:0}}>
                  Referencias declaradas: {evidence.governedLinks.declaredReferences.rootReceiptRefs.length}.
                  Lectura: {evidence.governedLinks.root.readStatus}.
                </p>
                {evidence.governedLinks.root.observedAuditRecords.map(audit=><div key={audit.id}
                  style={{fontSize:11,color:'#c8d9df',overflowWrap:'anywhere'}}>
                  {audit.at??"Undated"} · {audit.action??"Unidentified action"} ·
                  {' '+(audit.target??"No registered object")} · {audit.id}
                </div>)}
                <p style={{fontSize:10,color:'#d1b89b',margin:0}}>
                  An audit record does not establish sufficient authority, successful execution or RETURN.
                </p>
              </div>}
              {evidence.governedLinks.cases.length===0&&
                evidence.governedLinks.agents.length===0&&
                evidence.governedLinks.declaredReferences.rootReceiptRefs.length===0&&
                <p style={{fontSize:11,color:'#acb9c3',margin:0}}>
                  No explicit references to Case Platform, Cognitive or ROOT.
                </p>}
              <span style={{fontSize:10,color:'#e2bea0'}}>
                Certified cross-functional closure: NO. Reading a record does not establish RETURN or authorization.
              </span>
            </div>}
          </>}
        </section>}
        <p style={{fontSize:11,color:'#d2bb98',margin:0}}>
          State: PARTIAL PASSPORT. Declaring T1 and a winning hypothesis requires contrast, authority, execution and RETURN with verifiable evidence.
        </p>
      </article>}
    </>}
  </section>;
}
