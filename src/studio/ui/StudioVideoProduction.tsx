'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
type Job={id:string;state:string;stage?:string;expectedSeconds?:number;actualSeconds?:number;providerStatus?:string;outputObjectId?:string;reason?:string};
type Reply={ok?:boolean;error?:string;configured?:boolean;model?:string;mode?:string;jobs?:Job[];job?:Job};
export default function StudioVideoProduction({objectId}:{objectId:string}) {
  const endpoint='/api/studio/objects/'+encodeURIComponent(objectId)+'/video-production';
  const [ready,setReady]=useState<boolean|null>(null),[model,setModel]=useState(''),[jobs,setJobs]=useState<Job[]>([]);
  const [prompt,setPrompt]=useState(''),[seconds,setSeconds]=useState('6'),[consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[visible,setVisible]=useState(false);
  const lock=useRef(false);
  const load=useCallback(async()=>{
    try {
      const rsp=await fetch(endpoint,{cache:'no-store'}),data=await rsp.json() as Reply;
      if(!rsp.ok||!data.ok) throw new Error(data.error||'No se pudo consultar el motor.');
      setReady(data.configured===true);setModel(data.model??'');setJobs(data.jobs??[]);setError('');
    } catch(cause) { setReady(null);setError(cause instanceof Error?cause.message:String(cause)); }
  },[endpoint]);
  useEffect(()=>{if(visible)void load();},[visible,load]);
  const run=useCallback(async(body:object)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try {
      const rsp=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      const data=await rsp.json() as Reply;
      if(!rsp.ok||!data.ok||!data.job)throw new Error(data.error||'No se obtuvo confirmación del trabajo.');
      const job=data.job;
      setJobs(prev=>[job,...prev.filter(item=>item.id!==job.id)]);
    } catch(cause) {setError((cause instanceof Error?cause.message:String(cause))+' · Consulta los trabajos antes de intentar una generación nueva.');}
    finally {lock.current=false;setBusy(false);}
  },[endpoint]);
  const waiting=jobs.find(job=>job.state==='running'&&job.stage==='WAITING');
  useEffect(()=>{
    if(!visible||busy||error||!waiting)return;
    const timer=window.setTimeout(()=>void run({action:'inspect',jobId:waiting.id}),12000);
    return()=>window.clearTimeout(timer);
  },[visible,busy,error,waiting,run]);
  return <details onToggle={event=>setVisible(event.currentTarget.open)} style={{marginTop:24,border:'1px solid rgba(148,202,224,.22)',padding:16}}>
    <summary style={{cursor:'pointer',fontWeight:600}}>Generación de video · motor externo</summary>
    {visible && <div style={{display:'grid',gap:10,marginTop:14,fontSize:13}}>
      <p style={{margin:0,color:'#b6c6cd'}}>Texto a video con proveedor explícito. El expediente sirve como referencia de procedencia; no se envía su imagen ni se promete continuidad entre fotogramas.</p>
      <strong>{ready===true?'Configuración detectada · acceso al modelo aún no verificado':ready===false?'Motor sin habilitar en este despliegue':'Estado del motor no comprobado'}</strong>
      {model&&<span>Modelo configurado: {model}</span>}
      <button type="button" disabled={busy} onClick={()=>void load()}>Actualizar trabajos</button>
      <label>Descripción del video
        <textarea rows={4} maxLength={4000} value={prompt} disabled={busy||ready!==true} onChange={e=>setPrompt(e.target.value)} style={{display:'block',width:'100%',background:'#0e1c22',color:'#edf8ff',padding:9}}/>
      </label>
      <label>Duración objetivo (2–12 segundos)
        <input type="number" min={2} max={12} step={0.1} value={seconds} disabled={busy||ready!==true} onChange={e=>setSeconds(e.target.value)} style={{display:'block',background:'#0e1c22',color:'#edf8ff',padding:7}}/>
      </label>
      <label style={{display:'flex',gap:8}}><input type="checkbox" checked={consent} disabled={busy||ready!==true} onChange={e=>setConsent(e.target.checked)}/>
        Autorizo enviar esta descripción al proveedor y ejecutar una generación, que puede generar cargos. Sin cambio automático de proveedor ni reintento de pago.
      </label>
      <button type="button" disabled={busy||ready!==true||!consent||!prompt.trim()||!(Number(seconds)>=2&&Number(seconds)<=12)||jobs.some(j=>j.state==='running'||j.state==='queued')}
        onClick={()=>{setConsent(false);void run({action:'submit',jobId:crypto.randomUUID(),prompt,expectedSeconds:Number(seconds),costAuthorized:true});}}>
        {busy?'Procesando…':'Solicitar una generación'}
      </button>
      {error&&<p role="alert" style={{margin:0,color:'#ffb4a8'}}>{error}</p>}
      {jobs.map(job=><div key={job.id} style={{borderTop:'1px solid #476273',paddingTop:8,display:'grid',gap:5}}>
        <strong>{job.stage==='STORED_REVIEW_REQUIRED'?'Archivo completo por duración · revisión humana pendiente':job.stage==='STORED_DURATION_MISMATCH'?'Archivo guardado · duración insuficiente o diferente':job.stage==='MATERIALIZING'?'Materializando resultado · no iniciar otra generación':job.stage==='SUBMISSION_UNCONFIRMED'?'Solicitud no confirmada · no repetir automáticamente':job.state==='running'?'En cola o generación externa':job.stage??job.state}</strong>
        <span>Objetivo: {job.expectedSeconds??'—'} s · Medido: {job.actualSeconds??'no observado'}{typeof job.actualSeconds==='number'?' s':''}</span>
        {job.providerStatus&&<span>Proveedor: {job.providerStatus}</span>}
        {job.reason&&<span role="alert" style={{color:'#ffb4a8'}}>{job.reason}</span>}
        {job.state==='running'&&job.stage==='WAITING'&&<button type="button" disabled={busy} onClick={()=>void run({action:'inspect',jobId:job.id})}>Consultar resultado sin volver a generar</button>}
        {job.outputObjectId&&<a href={'/studio?objectId='+encodeURIComponent(job.outputObjectId)} style={{color:'#a9e2ff'}}>Abrir archivo resultante / expediente</a>}
        {job.outputObjectId&&['STORED_REVIEW_REQUIRED','STORED_DURATION_MISMATCH'].includes(job.stage??'')&&<video controls preload="metadata" style={{width:'100%',maxHeight:360,background:'#000'}} src={'/api/studio/objects/'+encodeURIComponent(job.outputObjectId)+'/content'}/>}
      </div>)}
    </div>}
  </details>;
}
