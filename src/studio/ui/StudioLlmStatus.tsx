'use client';
import { useEffect, useState } from 'react';

type Provider={
  id:string; configured:boolean; state:string; canaryOk:boolean|null;
  model:string;lastSuccessAt:string|null;
};
type Read={
  ok:boolean; providers:Provider[];
  zeroCostStatus:string;billingFreeTierValidated:boolean;
  externalLlmCallsPerformed:number;
  error?:string;
};

export default function StudioLlmStatus() {
  const [status,setStatus]=useState<Read|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function inspect(signal?:AbortSignal){
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/studio/llm/status',{cache:'no-store',signal});
      const payload=await response.json() as Read;
      if(!response.ok||!payload.ok)throw new Error(payload.error??'PROVIDER_STATUS_UNAVAILABLE');
      if(!signal?.aborted)setStatus(payload);
    }catch(cause){
      if(!signal?.aborted)setError(cause instanceof Error?cause.message:'PROVIDER_STATUS_UNAVAILABLE');
    }finally{
      if(!signal?.aborted)setBusy(false);
    }
  }
  useEffect(()=>{
    const controller=new AbortController();
    void inspect(controller.signal);
    return ()=>controller.abort();
  },[]);
  return <section style={{padding:14,border:'1px solid rgba(148,202,224,.32)',
    background:'rgba(18,37,49,.33)',display:'grid',gap:10}}>
    <strong style={{fontSize:17}}>Inteligencia compartida de Studio</strong>
    <p style={{margin:0,fontSize:12,color:'#acc3d0',lineHeight:1.6}}>
      One model infrastructure for attractor context, hypotheses, campaigns and dossier reconstruction. This reading makes no model calls and consumes no tokens.
    </p>
    <button type="button" disabled={busy} onClick={()=>void inspect()}
      style={{justifySelf:'start',padding:'8px 10px',fontSize:12,
        color:'#eaf8ff',background:'#245669',border:'1px solid #6294aa'}}>
      {busy?"READING STATE…":"CHECK CONFIGURATION AND HEALTH"}
    </button>
    {status&&<div style={{display:'grid',gap:7}}>
      {status.providers.map(provider=><div key={provider.id}
        style={{display:'flex',flexWrap:'wrap',gap:10,fontSize:12,
          padding:8,borderBottom:'1px solid rgba(255,255,255,.1)'}}>
        <strong style={{minWidth:65}}>{provider.id.toUpperCase()}</strong>
        <span>{provider.configured?'Credencial configurada':"No credential"}</span>
        <span>{provider.state}</span>
        <span>{provider.canaryOk===true?'Respuesta registrada':
          provider.canaryOk===false?"Last test failed":"No verified successful test"}</span>
        <span>{provider.model}</span>
      </div>)}
      <p style={{margin:0,fontSize:11,color:'#d8bda1'}}>
        Account free tier: NOT VERIFIED. A configured key does not establish that calls are free. No model publishes, authorizes spending or validates RETURN.
      </p>
    </div>}
    {error&&<p role="alert" style={{fontSize:12,color:'#e5b9aa'}}>{error}</p>}
  </section>;
}
