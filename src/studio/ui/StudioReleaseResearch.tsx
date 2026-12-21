'use client';

import { useState } from 'react';
import type { ReleaseDirection, ReleaseDiscoveryEvidence } from './localReleaseMaterials';

type DiscoverySource = {
  title:string; url:string; publisher:string|null; publishedAt:string|null;
  retrievedAt:string; epistemicClass:string;
};
type DiscoveryResult = {
  ok:boolean; error?:string; details?:string; scope?:string;
  marketEvidence?:{
    status:string; provider:string; query:string; sources:DiscoverySource[];
    warnings:string[]; audienceSize:null; listenerDemographics:null;
  };
  targetSector?:{name:string|null;epistemicClass:string};
  methodologicalRouting?:{
    state:string;status:string;primary:string|null;supporting:string[];
    FAD:string;MIHM:string;blockers:Array<{message:string}>;
  };
  publication?:{status:string};
};
export default function StudioReleaseResearch({direction,onDiscovery}:{direction:ReleaseDirection;onDiscovery:(evidence:ReleaseDiscoveryEvidence|null)=>void}) {
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<DiscoveryResult|null>(null);
  const [error,setError]=useState('');
  async function research() {
    if(busy)return;
    setBusy(true);setError('');setResult(null);onDiscovery(null);
    try {
      const response=await fetch('/api/studio/release/discovery',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({
          title:direction.title.trim(),artist:direction.artist.trim(),
          sector:direction.sector.trim(),
        }),
      });
      const payload=await response.json().catch(()=>null) as DiscoveryResult|null;
      if(!response.ok || !payload?.ok){
        throw new Error(payload?.details||payload?.error||'La investigación no pudo ejecutarse.');
      }
      setResult(payload);
      if(payload.marketEvidence) onDiscovery({ status:payload.marketEvidence.status, provider:payload.marketEvidence.provider, query:payload.marketEvidence.query, sources:payload.marketEvidence.sources.map(source=>({title:source.title,url:source.url,publisher:source.publisher})) });
    }catch(cause){
      setError(cause instanceof Error?cause.message:'La investigación no está disponible.');
    }finally{setBusy(false);}
  }
  function download() {
    if(!result)return;
    const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement('a');
    anchor.href=url;anchor.download='studio-release-public-discovery.json';anchor.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const sources=result?.marketEvidence?.sources??[];
  return <section style={{display:'grid',gap:9,padding:12,border:'1px solid rgba(127,200,245,.25)'}}>
    <strong>Public research without API cost</strong>
    <p style={{fontSize:11,color:'#a1b5c5',margin:0,lineHeight:1.5}}>
      Search indexed news about the proposed sector. Only the entered title, artist and sector are sent. Audio and measurements remain on your device. Results are not saved automatically.
    </p>
    <button type="button" disabled={busy||!direction.title.trim()||!direction.artist.trim()} onClick={research}
      style={{justifySelf:'start',padding:'9px 12px',color:'#e6f6ff',background:'#21475e',border:'1px solid #648ca5',cursor:'pointer'}}>
      {busy?"CONSULTING SOURCES…":"INVESTIGATE SECTOR AND SELECT METHOD"}
    </button>
    {error&&<p role="alert" style={{color:'#f3b3a4',margin:0}}>{error}</p>}
    {result&&<div aria-live="polite" style={{display:'grid',gap:8}}>
      <strong>External observation result</strong>
      <p style={{margin:0}}>Retrieved indexed sources: {sources.length}. Audience quantified: NOT OBSERVED.</p>
      <p style={{margin:0}}>Method suggested by the existing selector: {result.methodologicalRouting?.primary??'NO SELECCIONADO'}.
        FAD: {result.methodologicalRouting?.FAD}. MIHM: {result.methodologicalRouting?.MIHM}.</p>
      <p style={{fontSize:11,color:'#bacad3',margin:0}}>
        Method selection does not execute an evaluation. Sources are research leads, not evidence that those people listen to the work.
      </p>
      {sources.length? <ul style={{paddingLeft:18,margin:0,display:'grid',gap:5}}>
        {sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer"
          style={{color:'#9dd4f5'}}>{s.title}</a>
          <span style={{fontSize:10,color:'#9ab2bf'}}> · {s.publisher??'Fuente no identificada'}</span>
        </li>)}
      </ul>:<p style={{margin:0,color:'#d8bd91'}}>
        No eligible sources in this query. That does not establish absence of an audience.
      </p>}
      <button type="button" onClick={download} style={{justifySelf:'start',padding:'8px 12px',
        color:'#e6f6ff',background:'#1c3d38',border:'1px solid #517c71',cursor:'pointer'}}>
        DESCARGAR HALLAZGOS Y TRAZABILIDAD
      </button>
    </div>}
  </section>;
}
