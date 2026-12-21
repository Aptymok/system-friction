'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { WORLDSPECT_DOMAINS, type WorldSpectVector, type WorldSpectVectorSnapshot } from '@/world/spect/vector-contract';
import './SfiGenerativeDay.css';

const MENU = [
  {label:'Institute',links:[['About SFI','/institution'],['Founder','/juan'],['Accessibility','/accessibility'],['Privacy','/privacy'],['Terms','/terms']]},
  {label:'Research',links:[['Research repository','/repository']]},
  {label:'Observatory',links:[['World observation','/observatory'],['World Vector','/world-vector'],['Timeline','/timeline'],['Field','/field']]},
  {label:'Laboratory',links:[['Method Lab','/method-lab'],['Studio','/studio']]},
  {label:'Applications',links:[['Capabilities','/servicios'],['Start an inquiry','/servicios/solicitar'],['Projects & tasks','/reality-chain'],['New case','/cases/new'] ]},
  {label:'Knowledge',links:[['Publications','/publications'],['History','/history/mutations']]},
  {label:'Community',links:[['Contact','/contact']]},
  {label:'Access',links:[['Sign in','/login'],['Create account','/signup'],['Account security','/account/security'],['ROOT','/root'],['Discovery','/root/discovery'],['Evidence review','/root/evidence-review'],['Integrations','/integrations'],['Twin','/twin/learning'],['Signal','/signal/new'],['Access administration','/root/access']]},
] as const;

const NX=120, NY=76;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function usable(v:WorldSpectVector){
  return v.status==='ACTIVE'&&v.source_count>0&&Number.isFinite(v.value)&&Number.isFinite(v.trust)&&v.trust>0&&
    Number.isFinite(v.degradation)&&v.degradation<1&&Number.isFinite(v.persistence)&&Number.isFinite(v.volatility);
}
const domainLabel=(name:string)=>name.toLowerCase().replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());

/** Display-only diffusion/relaxation on a fixed semantic plane. Positions are
 * stable domain coordinates, not geography or inferred causal relationships.
 * A numerical field is not a measurement of physical viscosity. */
function drawWorldField(canvas:HTMLCanvasElement, vectors:WorldSpectVector[], motion:boolean){
  const context=canvas.getContext('2d',{alpha:false});
  if(!context)return ()=>{};
  canvas.width=NX;canvas.height=NY;
  const image=context.createImageData(NX,NY);
  const target=new Float32Array(NX*NY), diffusivity=new Float32Array(NX*NY);
  let field=new Float32Array(NX*NY), next=new Float32Array(NX*NY);
  const active=vectors.filter(usable);
  for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
    const i=y*NX+x, px=x/(NX-1),py=y/(NY-1);
    let sum=0,weight=0,viscosity=0;
    for(const vector of active){
      const k=WORLDSPECT_DOMAINS.indexOf(vector.domain);
      if(k<0)continue;
      const angle=k*2*Math.PI/WORLDSPECT_DOMAINS.length-Math.PI/2;
      const sx=.5+.37*Math.cos(angle),sy=.5+.37*Math.sin(angle);
      const dx=(px-sx)*1.18,dy=py-sy;
      const spread=.035+.045*clamp(vector.volatility);
      const kernel=Math.exp(-(dx*dx+dy*dy)/spread);
      const reliability=clamp(vector.trust)*(1-clamp(vector.degradation));
      const w=kernel*reliability;
      sum+=w*clamp(vector.value);
      weight+=w;
      viscosity+=w*clamp(vector.persistence);
    }
    target[i]=weight>0?clamp(sum/(weight+.15)):0;
    diffusivity[i]=weight>0?.18/(1+3*viscosity/weight):.12;
    field[i]=target[i]*.65;
  }
  let frame=0,last=0,stopped=false,steps=0;
  function draw(t:number){
    if(stopped)return;
    if(document.hidden){if(motion)frame=requestAnimationFrame(draw);return}
    if(t-last<60&&motion){frame=requestAnimationFrame(draw);return}last=t;
    for(let pass=0;pass<(motion?3:24);pass++){
      for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
        const i=y*NX+x,c=field[i],left=field[y*NX+Math.max(0,x-1)],right=field[y*NX+Math.min(NX-1,x+1)],up=field[Math.max(0,y-1)*NX+x],down=field[Math.min(NY-1,y+1)*NX+x];
        next[i]=clamp(c+diffusivity[i]*(left+right+up+down-4*c)+.035*(target[i]-c));
      }
      [field,next]=[next,field];steps++;
    }
    for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
      const i=y*NX+x,v=field[i],gx=field[y*NX+Math.min(x+1,NX-1)]-v,gy=field[Math.min(y+1,NY-1)*NX+x]-v;
      const slope=Math.min(1,Math.sqrt(gx*gx+gy*gy)*18);
      const phase=v*19-(motion?steps*.006:0);
      const contour=Math.pow(Math.max(0,Math.cos(phase*2*Math.PI)),24);
      const light=active.length?clamp(v*.85+slope*.37+contour*slope*.33):0;
      // Muted blue-black ink with warm highlights; no ornamental random data.
      const glow=Math.pow(light,2.4);
      const j=i*4;
      image.data[j]=4+Math.round(light*46+glow*59);
      image.data[j+1]=8+Math.round(light*72+glow*30);
      image.data[j+2]=13+Math.round(light*84+glow*12);
      image.data[j+3]=255;
    }
    context!.putImageData(image,0,0);
    if(motion)frame=requestAnimationFrame(draw);
  }
  draw(100);
  return ()=>{stopped=true;cancelAnimationFrame(frame)};
}

const WorldFieldContext=createContext<{snapshot:WorldSpectVectorSnapshot|null;availability:'loading'|'active'|'unavailable'}>({snapshot:null,availability:'loading'});
export const useObservedWorldField=()=>useContext(WorldFieldContext);
export function SfiGenerativeDay({children}:{children:ReactNode}){
  const path=usePathname()||'/';
  const home=path==='/';
  const identityGate=/^\/(login|forgot|reset|verify|signup|auth-unavailable)(\/|$)/.test(path);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [snapshot,setSnapshot]=useState<WorldSpectVectorSnapshot|null>(null);
  const [availability,setAvailability]=useState<'loading'|'active'|'unavailable'>('loading');
  const [selected,select]=useState<string|null>(null);
  const [menu,setMenu]=useState<string|null>(null);
  const [clock,setClock]=useState('');
  const [paused,setPaused]=useState(false);
  const [motionAllowed,setMotionAllowed]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setMotionAllowed(!media.matches);sync();media.addEventListener('change',sync);
    return()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{setMenu(null);select(null)},[path]);
  useEffect(()=>{
    let alive=true;
    let pending=false;
    const controller=new AbortController();
    async function read(){
      if(pending||document.hidden)return;
      pending=true;
      try{
        const r=await fetch('/api/worldspect/vector',{cache:'no-store',signal:controller.signal});
        const payload=await r.json();
        const snap=payload?.snapshot as WorldSpectVectorSnapshot|undefined;
        if(!r.ok||payload.status!=='ACTIVE'||!snap||!Array.isArray(snap.vectors)||!snap.vectors.some(usable)||!Number.isFinite(Date.parse(snap.observed_at)))throw new Error('No observed field');
        if(alive){setSnapshot(previous=>previous?.id===snap.id?previous:snap);setAvailability('active')}
      }catch{if(alive)setAvailability('unavailable')}
      finally{pending=false;}
    }
    const tick=()=>{
      const now=new Date();
      const f=(zone?:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
      setClock(`NYC ${f('America/New_York')} · UTC ${f('UTC')} · LOCAL ${f()}`);
    };
    tick();void read();
    const updates=setInterval(read,300_000),times=setInterval(tick,30_000);
    const visibility=()=>{if(!document.hidden)void read()};
    document.addEventListener('visibilitychange',visibility);
    return()=>{alive=false;controller.abort();clearInterval(updates);clearInterval(times);document.removeEventListener('visibilitychange',visibility)};
  },[]);
  useEffect(()=>{if(canvas.current)return drawWorldField(canvas.current,snapshot?.vectors??[],home&&motionAllowed&&!paused)},[snapshot,home,motionAllowed,paused]);
  const active=snapshot?.vectors.filter(usable)??[];
  const selectedVector=active.find(v=>v.domain===selected);
  const nav=MENU.find(item=>item.label===menu);
  return <WorldFieldContext.Provider value={{snapshot,availability}}>
    <div className="sfiDayScene" aria-hidden="true"><canvas ref={canvas}/></div>
    <div className="sfiDayFrame" aria-hidden="true"/>
    <div className="sfiFieldTop"><Link href="/">SFI</Link><span>WORLD FIELD</span><span className="sfiFieldState">{availability==='active'?'OBSERVATION AVAILABLE':snapshot?'LAST OBSERVATION · READ UNAVAILABLE':availability==='loading'?'READING':'NO OBSERVATION'}</span></div>
    {home&&<aside className="sfiFieldInspector" aria-label="Explore the observed world domains">
      <div className="sfiFieldDomains">{active.map(v=><button type="button" key={v.domain} aria-pressed={selected===v.domain} onClick={()=>select(selected===v.domain?null:v.domain)}><i/>{domainLabel(v.domain)}</button>)}</div>
      {selectedVector&&<div className="sfiFieldReading">
        <h2>{domainLabel(selectedVector.domain)}</h2>
        <dl><div><dt>Value</dt><dd>{selectedVector.value.toFixed(3)}</dd></div><div><dt>Sources</dt><dd>{selectedVector.source_count}</dd></div><div><dt>Trust index</dt><dd>{selectedVector.trust.toFixed(3)}</dd></div><div><dt>Persistence</dt><dd>{selectedVector.persistence.toFixed(3)}</dd></div></dl>
        {selectedVector.domain==='AFFECTIVE'&&<small>World-level proxy, not measured individual affect.</small>}
        <Link href="/world-vector">Inspect sources and observation ↗</Link>
      </div>}
    </aside>}
    {!identityGate&&<nav className="sfiFieldNav" aria-label="Institutional navigation">
      {nav&&<div className="sfiFieldSubnav" id="sfi-field-subnav"><h2>{nav.label}</h2>{nav.links.map(([label,href])=><Link key={href} href={href} onClick={()=>setMenu(null)}>{label}<span aria-hidden="true">↗</span></Link>)}</div>}
      <div className="sfiFieldRail">{MENU.map(item=><button type="button" key={item.label} onClick={()=>setMenu(menu===item.label?null:item.label)} onKeyDown={e=>{if(e.key==='Escape')setMenu(null)}} aria-expanded={menu===item.label} aria-controls={menu===item.label?'sfi-field-subnav':undefined}><i/>{item.label}</button>)}</div>
    </nav>}
    <footer className="sfiDayHud">
      <span>{clock}</span>
      {snapshot&&<span>OBS {new Date(snapshot.observed_at).toISOString().slice(0,16).replace('T',' ')} UTC · {active.length}/{WORLDSPECT_DOMAINS.length} DOMAINS</span>}
      <span>SIMULATED FIELD · OBSERVED INPUTS</span>
      {home&&motionAllowed&&<button type="button" onClick={()=>setPaused(p=>!p)} aria-pressed={paused}>{paused?'RESUME':'PAUSE'}</button>}
    </footer>
    {children}
  </WorldFieldContext.Provider>;
}
