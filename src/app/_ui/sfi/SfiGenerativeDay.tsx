'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { usePathname } from 'next/navigation';
import { useAuthState } from '@/app/_ui/auth/AuthProvider';
import { WORLDSPECT_DOMAINS, type WorldSpectVector, type WorldSpectVectorSnapshot } from '@/world/spect/vector-contract';
import './SfiGenerativeDay.css';

type FunctionLink={label:string;href:string;access?:'signed-in'|'root'|'guest'};
type FunctionGroup={label:string;links:FunctionLink[]};
const FUNCTIONS:FunctionGroup[]=[
  {label:'Observe',links:[{label:'World readings & sources',href:'/observatory'},{label:'History & temporal reconstruction',href:'/timeline',access:'signed-in'},{label:'Published observations',href:'/observatory/reports'}]},
  {label:'Investigate',links:[{label:'Hypotheses, experiments & projection',href:'/method-lab',access:'signed-in'},{label:'Material & media analysis',href:'/studio',access:'signed-in'}]},
  {label:'Apply',links:[{label:'Explore capabilities',href:'/servicios'},{label:'Describe a problem',href:'/servicios/solicitar'},{label:'Projects · tasks · evidence',href:'/reality-chain',access:'signed-in'},{label:'Create a project or task',href:'/cases/new',access:'signed-in'}]},
  {label:'Knowledge',links:[{label:'Research, methods & publications',href:'/repository'},{label:'Institutional record',href:'/history/mutations',access:'signed-in'}]},
  {label:'Institute',links:[{label:'About the institute',href:'/institution'},{label:'Founder',href:'/juan'},{label:'Contact & collaboration',href:'/contact'},{label:'Accessibility',href:'/accessibility'},{label:'Privacy',href:'/privacy'},{label:'Terms',href:'/terms'}]},
  {label:'Govern',links:[{label:'Authority & decisions',href:'/root',access:'root'},{label:'Agents & delegated work',href:'/governance',access:'signed-in'},{label:'Learning & continuity',href:'/twin/learning',access:'root'},{label:'Evidence admission',href:'/root/evidence-review',access:'root'},{label:'Discovery & propagation',href:'/root/discovery',access:'root'},{label:'Register a signal',href:'/signal/new',access:'signed-in'}]},
  {label:'Access',links:[{label:'Sign in',href:'/login',access:'guest'},{label:'Create account',href:'/signup',access:'guest'},{label:'Security',href:'/account/security',access:'signed-in'},{label:'Connections',href:'/integrations',access:'signed-in'},{label:'Access administration',href:'/root/access',access:'root'}]},
];
const FUNCTION_PURPOSE:Record<string,readonly [string,string]>={
  "/observatory": [
    "What is happening in the world?",
    "Explore dated measurements and their sources. A measurement is not a prediction."
  ],
  "/timeline": [
    "What changed, and when?",
    "Compare dated records and distinguish what was known then from what became known later."
  ],
  "/observatory/reports": [
    "What has SFI actually reported?",
    "Open published observations and examine the findings and their limitations."
  ],
  "/method-lab": [
    "Can an explanation withstand a test?",
    "Choose an existing method, examine hypotheses or run a bounded experiment. Simulations are not observations."
  ],
  "/studio": [
    "What can this material tell us?",
    "Inspect files and use the specialist analysis tools."
  ],
  "/servicios": [
    "How can SFI help?",
    "Choose an investigation or service based on the problem you need to understand."
  ],
  "/servicios/solicitar": [
    "Tell us what you need.",
    "Describe the problem and the result you are seeking. This starts an inquiry, not an automatic engagement."
  ],
  "/reality-chain": [
    "What is happening with my projects?",
    "Select a task, inspect its documents, see what remains unresolved and decide whether to keep working or close administration."
  ],
  "/cases/new": [
    "Start a project or a task.",
    "Describe the desired outcome or the question you want to investigate."
  ],
  "/repository": [
    "What has SFI developed?",
    "Find research and publications, open their supporting records and check what remains unverified."
  ],
  "/history/mutations": [
    "What changed in SFI?",
    "Inspect the recorded history of institutional changes."
  ],
  "/institution": [
    "What is SFI?",
    "Read about the institute and its research approach."
  ],
  "/juan": [
    "Who founded SFI?",
    "Find Juan's profile and direct contact channels."
  ],
  "/contact": [
    "Work with SFI.",
    "Find the appropriate way to contact the institute."
  ],
  "/accessibility": [
    "Accessibility",
    "Read the accessibility information."
  ],
  "/privacy": [
    "Privacy",
    "Understand how information is handled."
  ],
  "/terms": [
    "Terms of use",
    "Read the terms before using the institute's services."
  ],
  "/root": [
    "What needs a decision?",
    "Inspect the institutional field and review work requiring your authority."
  ],
  "/governance": [
    "What are the agents doing?",
    "Inspect delegated work, its progress and the decisions it may require."
  ],
  "/twin/learning": [
    "What has actually been learned?",
    "Inspect recorded changes and review proposed learning before it becomes institutional knowledge."
  ],
  "/root/evidence-review": [
    "Can this material be used as evidence?",
    "Review candidate records and their provenance before admitting or rejecting them."
  ],
  "/root/discovery": [
    "Where can institutional knowledge be found?",
    "Review discovery records and their exposure status."
  ],
  "/signal/new": [
    "Report something worth investigating.",
    "Describe the signal and preserve its source; it is not yet proof."
  ],
  "/account/security": [
    "Keep your account secure.",
    "Manage existing sign-in and security controls."
  ],
  "/integrations": [
    "Which external tools are connected?",
    "Review available connections and their access boundaries."
  ],
  "/root/access": [
    "Who may access what?",
    "Review institutional permissions and existing access requests."
  ]
};
function activeFunction(path:string){
  return FUNCTIONS.flatMap(group=>group.links.map(link=>({...link,group:group.label})))
    .filter(link=>path===link.href||path.startsWith(link.href+'/'))
    .sort((a,b)=>b.href.length-a.href.length)[0];
}

const NX=128, NY=80;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function usable(v:WorldSpectVector){
  return v.status==='ACTIVE'&&v.source_count>0&&Number.isFinite(v.value)&&Number.isFinite(v.trust)&&v.trust>0&&
    Number.isFinite(v.degradation)&&v.degradation<1&&Number.isFinite(v.persistence)&&Number.isFinite(v.volatility)&&
    WORLDSPECT_DOMAINS.includes(v.domain);
}
const domainLabel=(name:string)=>name.toLowerCase().replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());
// The layout is semantic and invariant across observations. Neither a map nor
// a causal graph. Only nodes with actual admissible WorldSpect inputs appear.
const DOMAIN_POSITION:Record<WorldSpectVector['domain'],readonly[number,number]>={
  CULTURAL:[.365,.205],ECONOMY:[.535,.485],GEO_DIGITAL:[.665,.215],GEOPOLITICAL:[.845,.33],
  BIO:[.765,.59],CLIMATE:[.605,.755],INSTITUTIONAL:[.445,.68],MEMETIC:[.185,.455],
  TECH:[.695,.425],AFFECTIVE:[.385,.39],
};
const WARM='246,182,89',COOL='115,185,247';
type FieldPoint={x:number;y:number};
type FieldNode={vector:WorldSpectVector;x:number;y:number;strength:number;persistence:number;volatility:number;rgb:string};
type Filament={points:FieldPoint[];rgb:string;strength:number;speed:number};
function fieldNodes(vectors:WorldSpectVector[]):FieldNode[]{
  return WORLDSPECT_DOMAINS.flatMap(domain=>{
    const vector=vectors.find(v=>v.domain===domain&&usable(v));if(!vector)return [];
    const [x,y]=DOMAIN_POSITION[domain],persistence=clamp(vector.persistence),volatility=clamp(vector.volatility);
    const strength=clamp(vector.value)*clamp(vector.trust)*(1-clamp(vector.degradation));
    return [{vector,x,y,strength,persistence,volatility,rgb:persistence>=volatility?WARM:COOL}];
  });
}

/** Deterministic numerical potential, diffusion and simulated streamlines.
 * The only inputs are measured-domain records; the filaments are numerical
 * visualization, NOT evidence of physical flows, edges or future trajectories.
 * Raster sampling is bounded; rendering resolution is independent of the grid. */
export function drawWorldField(canvas:HTMLCanvasElement,vectors:WorldSpectVector[],motion:boolean,current=true){
  const context=canvas.getContext('2d',{alpha:false});if(!context)return ()=>{};
  const width=Math.max(1,canvas.clientWidth||window.innerWidth),height=Math.max(1,canvas.clientHeight||window.innerHeight);
  const scale=Math.min(window.devicePixelRatio||1,1.7,Math.sqrt(2_200_000/(width*height)));
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  context.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  const aspect=Math.max(.7,Math.min(2.5,width/height));
  const nodes=fieldNodes(vectors),count=NX*NY;
  const target=new Float32Array(count),diffusivity=new Float32Array(count),swirl=new Float32Array(count);
  let field=new Float32Array(count),next=new Float32Array(count);
  const idx=(x:number,y:number)=>y*NX+x;
  // A Gaussian contribution from each admitted observation; uncertainty reduces
  // its strength, persistence reduces spatial diffusion, volatility widens it.
  for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
    const i=idx(x,y),px=x/(NX-1),py=y/(NY-1);
    let potential=0,weight=0,persist=0,vol=0;
    for(const n of nodes){
      const dx=(px-n.x)*aspect,dy=py-n.y,spread=.021+.048*n.volatility;
      const kernel=Math.exp(-(dx*dx+dy*dy)/spread);
      const w=kernel*n.strength;
      // A narrow kernel keeps the local potential centered on an actual
      // observed domain instead of painting unresolved maxima as new nodes.
      const local=n.strength*.9*Math.exp(-(dx*dx+dy*dy)/.0032);
      potential+=w+local;weight+=w+local;persist+=(w+local)*n.persistence;vol+=(w+local)*n.volatility;
    }
    target[i]=potential;field[i]=potential;
    diffusivity[i]=weight>1e-8?.18/(1+3*persist/weight):.12;
    swirl[i]=weight>1e-8?vol/weight:0;
  }
  // Fixed-step diffusion/relaxation with a stable coefficient; same snapshot
  // produces the same equilibrium regardless of frame rate or device.
  for(let k=0;k<24;k++){
    for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
      const i=idx(x,y),c=field[i],lap=field[idx(Math.max(0,x-1),y)]+field[idx(Math.min(NX-1,x+1),y)]+
        field[idx(x,Math.max(0,y-1))]+field[idx(x,Math.min(NY-1,y+1))]-4*c;
      next[i]=Math.max(0,c+diffusivity[i]*lap+.035*(target[i]-c));
    }
    [field,next]=[next,field];
  }
  const sample=(data:Float32Array,x:number,y:number)=>{
    const u=clamp(x)*(NX-1),v=clamp(y)*(NY-1),a=Math.floor(u),b=Math.floor(v),rx=u-a,ry=v-b;
    return lerp(lerp(data[idx(a,b)],data[idx(Math.min(NX-1,a+1),b)],rx),
      lerp(data[idx(a,Math.min(NY-1,b+1))],data[idx(Math.min(NX-1,a+1),Math.min(NY-1,b+1))],rx),ry);
  };
  const flow=(p:FieldPoint)=>{
    const dx=1/(NX-1),dy=1/(NY-1);
    const gx=(sample(field,p.x+dx,p.y)-sample(field,p.x-dx,p.y))/(2*dx*aspect);
    const gy=(sample(field,p.x,p.y+dy)-sample(field,p.x,p.y-dy))/(2*dy);
    // An explicitly simulated rotational component lets filaments bend around
    // the stable coordinates instead of drawing invented inter-domain links.
    const turn=.29+1.1*sample(swirl,p.x,p.y),mag=Math.hypot(gx,gy);
    if(mag<.00004)return null;
    const u=(gx-gy*turn),v=(gy+gx*turn),length=Math.hypot(u,v);
    const step=.009*(.45+sample(diffusivity,p.x,p.y)/.18);
    return {x:step*u/(aspect*length),y:step*v/length};
  };
  const integrate=(seed:FieldPoint,direction:number)=>{
    let p=seed;const points:FieldPoint[]=[];
    for(let step=0;step<75;step++){
      const v=flow(p);if(!v)break;
      const mid={x:p.x+v.x*direction/2,y:p.y+v.y*direction/2};
      const m=flow(mid);if(!m)break;
      const n={x:p.x+direction*m.x,y:p.y+direction*m.y};
      if(n.x<.012||n.x>.988||n.y<.025||n.y>.966)break;
      if(points.length>18&&Math.hypot(n.x-points[points.length-18].x,n.y-points[points.length-18].y)<.005)break;
      points.push(n);p=n;
    }
    return points;
  };
  const filaments:Filament[]=[];
  for(const n of nodes){
    // Deterministic angular seeds, not fake observation points. Their count,
    // extent and opacity are modulated by the measured domain's value/quality.
    const total=n.strength>0?Math.round(24+48*Math.sqrt(n.strength)):0;
    for(let i=0;i<total;i++){
      const theta=i*2.399963229728653,r=.019+.16*((i%11)/10)*(.65+n.volatility);
      const seed={x:n.x+Math.cos(theta)*r/aspect,y:n.y+Math.sin(theta)*r};
      if(seed.x<=0||seed.x>=1||seed.y<=0||seed.y>=1)continue;
      const points=[...integrate(seed,-1).reverse(),seed,...integrate(seed,1)];
      if(points.length<14)continue;
      filaments.push({points,rgb:n.rgb,strength:n.strength,speed:.45+clamp(Math.abs(n.vector.velocity))});
    }
  }
  // Cache the generated base in memory; no assets, external requests, GPU
  // shader dependency, timers or writes. Only the small tracer overlay animates.
  const base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
  const c=base.getContext('2d',{alpha:false});if(!c)return ()=>{};
  c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  const background=c.createLinearGradient(0,height*.1,width,height);
  background.addColorStop(0,'#060b12');background.addColorStop(.47,'#091827');background.addColorStop(1,'#040912');
  c.fillStyle=background;c.fillRect(0,0,width,height);
  const opacity=current?1:.47;
  const rgba=(rgb:string,alpha:number)=>`rgba(${rgb},${Math.max(0,Math.min(1,opacity*alpha))})`;
  // Subtle equipotential contours: numerical field topology, no decorative
  // stars or false points. Marching squares uses actual potential samples.
  const maximum=field.reduce((m,v)=>Math.max(m,v),0);
  if(maximum>0){
    c.lineWidth=.5;
    for(let l=1;l<=12;l++){
      const level=maximum*l/13;c.strokeStyle=rgba('104,156,205',.025+(l%3===0?.045:0));c.beginPath();
      for(let y=0;y<NY-1;y++)for(let x=0;x<NX-1;x++){
        const corners=[{x,y,v:field[idx(x,y)]},{x:x+1,y,v:field[idx(x+1,y)]},{x:x+1,y:y+1,v:field[idx(x+1,y+1)]},{x,y:y+1,v:field[idx(x,y+1)]}];
        const hits:FieldPoint[]=[];
        for(let j=0;j<4;j++){
          const a=corners[j],b=corners[(j+1)%4];
          if((a.v<level)===(b.v<level))continue;
          const t=(level-a.v)/(b.v-a.v);
          hits.push({x:lerp(a.x,b.x,t)*width/(NX-1),y:lerp(a.y,b.y,t)*height/(NY-1)});
        }
        for(let j=0;j+1<hits.length;j+=2){c.moveTo(hits[j].x,hits[j].y);c.lineTo(hits[j+1].x,hits[j+1].y);}
      }
      c.stroke();
    }
  }
  const path=(points:FieldPoint[])=>{
    c.beginPath();c.moveTo(points[0].x*width,points[0].y*height);
    for(let i=1;i<points.length;i++)c.lineTo(points[i].x*width,points[i].y*height);
  };
  c.lineJoin='round';c.lineCap='round';c.globalCompositeOperation='screen';
  for(let k=0;k<filaments.length;k++){
    const f=filaments[k],primary=k%7===0;
    path(f.points);c.lineWidth=primary?2.8:1.5;c.strokeStyle=rgba(f.rgb,(primary?.085:.032)*(.45+f.strength));c.stroke();
    c.lineWidth=primary?1.1:.45;c.strokeStyle=rgba(f.rgb,(primary?.65:.23)*(.5+f.strength));c.stroke();
  }
  // Exactly one luminous node for each active observed domain. Its radius,
  // halo and color are a visual encoding, not an estimate of physical size.
  for(const n of nodes){
    const x=n.x*width,y=n.y*height,core=3+6*Math.sqrt(n.strength),radius=core*(4.2+2*n.volatility);
    const halo=c.createRadialGradient(x,y,0,x,y,radius);
    halo.addColorStop(0,rgba(n.rgb,.66));halo.addColorStop(.23,rgba(n.rgb,.25));halo.addColorStop(1,rgba(n.rgb,0));
    c.fillStyle=halo;c.fillRect(x-radius,y-radius,radius*2,radius*2);
    c.beginPath();c.arc(x,y,core+3,0,Math.PI*2);c.lineWidth=.7;c.strokeStyle=rgba(n.rgb,.58);c.stroke();
    c.beginPath();c.arc(x,y,core,0,Math.PI*2);c.fillStyle=rgba(n.rgb,.81);c.fill();
    c.beginPath();c.arc(x,y,core*.47,0,Math.PI*2);c.fillStyle=rgba('255,244,212',.93);c.fill();
  }
  c.globalCompositeOperation='source-over';
  // Keep title and bottom navigation legible without putting opaque boxes over
  // the actual field.
  const veil=c.createLinearGradient(0,0,width*.52,0);
  veil.addColorStop(0,'rgba(3,8,15,.58)');veil.addColorStop(.56,'rgba(3,8,15,.13)');veil.addColorStop(1,'rgba(3,8,15,0)');
  c.fillStyle=veil;c.fillRect(0,0,width,height);

  let frame=0,last=-Infinity,stopped=false;
  const render=(time:number)=>{
    if(stopped)return;
    if(document.hidden){if(motion)frame=requestAnimationFrame(render);return}
    if(motion&&time-last<65){frame=requestAnimationFrame(render);return}last=time;
    context.drawImage(base,0,0,width,height);
    if(motion&&current){
      // Small light tracers display field movement; the latent numerical paths
      // and observed values never change in the absence of a new snapshot.
      context.globalCompositeOperation='screen';
      for(let i=0;i<filaments.length;i+=5){
        const f=filaments[i],t=((time*.00008*f.speed+i*.137)%1+1)%1;
        const j=t*(f.points.length-1),lo=Math.floor(j),hi=Math.min(f.points.length-1,lo+1),p=f.points[lo],q=f.points[hi];
        const x=lerp(p.x,q.x,j-lo)*width,y=lerp(p.y,q.y,j-lo)*height;
        context.beginPath();context.arc(x,y,1.1+f.strength,0,Math.PI*2);
        context.fillStyle=rgba(f.rgb,.58);context.fill();
      }
      context.globalCompositeOperation='source-over';
    }
    if(motion)frame=requestAnimationFrame(render);
  };
  render(0);return ()=>{stopped=true;cancelAnimationFrame(frame);};
}

type ProjectFocus={project:string;task:string|null;cutoff:string|null};
const WorldFieldContext=createContext<{snapshot:WorldSpectVectorSnapshot|null;availability:'loading'|'active'|'unavailable';focusProject:(focus:ProjectFocus|null)=>void}>({snapshot:null,availability:'loading',focusProject:()=>{}});
export const useObservedWorldField=()=>useContext(WorldFieldContext);
export function SfiGenerativeDay({children}:{children:ReactNode}){
  const path=usePathname()||'/';
  const home=path==='/';
  const auth=useAuthState();
  const signedIn=auth.status==='authenticated';
  const sovereign=signedIn&&['root','system'].includes(auth.identity?.role.toLowerCase()??'');
  const currentFunction=activeFunction(path);
  const purpose=currentFunction?FUNCTION_PURPOSE[currentFunction.href]:undefined;
  const viewGroup=currentFunction?.group??'Institute';
  const groups=FUNCTIONS.map(group=>({...group,links:group.links.filter(link=>!link.access||link.access==='guest'&&!signedIn||link.access==='signed-in'&&signedIn||link.access==='root'&&sovereign)})).filter(group=>group.links.length);
  const identityGate=/^\/(login|forgot|reset|verify|signup|auth-unavailable)(\/|$)/.test(path);
  const canvas=useRef<HTMLCanvasElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const [snapshot,setSnapshot]=useState<WorldSpectVectorSnapshot|null>(null);
  const [availability,setAvailability]=useState<'loading'|'active'|'unavailable'>('loading');
  const [selected,select]=useState<string|null>(null);
  const [menu,setMenu]=useState<string|null>(null);
  const [clock,setClock]=useState('');
  const [paused,setPaused]=useState(false);
  const [projectFocus,focusProject]=useState<ProjectFocus|null>(null);
  const [motionAllowed,setMotionAllowed]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setMotionAllowed(!media.matches);sync();media.addEventListener('change',sync);
    return()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{setMenu(null);select(null);panel.current?.scrollTo({top:0,left:0})},[path]);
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
  useEffect(()=>{
    let dispose:()=>void=()=>{},scheduled=0;
    const redraw=()=>{dispose();if(canvas.current)dispose=drawWorldField(canvas.current,snapshot?.vectors??[],motionAllowed&&!paused,availability==='active')};
    const resize=()=>{cancelAnimationFrame(scheduled);scheduled=requestAnimationFrame(redraw)};
    redraw();window.addEventListener('resize',resize);
    const observer=new ResizeObserver(resize);if(canvas.current)observer.observe(canvas.current);
    const visibility=()=>{if(!document.hidden)resize()};document.addEventListener('visibilitychange',visibility);
    return()=>{dispose();cancelAnimationFrame(scheduled);observer.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility)};
  },[snapshot,home,motionAllowed,paused,availability]);
  const active=snapshot?.vectors.filter(usable)??[];
  const selectedVector=active.find(v=>v.domain===selected);
  const nav=groups.find(item=>item.label===menu);
  return <WorldFieldContext.Provider value={{snapshot,availability,focusProject}}>
    <div className="sfiInstitutionField" data-mode={home?'field':identityGate?'identity':'workspace'} data-function={viewGroup}>
    <div className="sfiDayScene" aria-hidden="true"><canvas ref={canvas}/></div>
    <div className="sfiDayFrame" aria-hidden="true"/>
    <div className="sfiFieldTop"><Link href="/">SFI</Link><span>{home?'WORLD FIELD':currentFunction?.group??'Institute'}</span><span className="sfiFieldState">{availability==='active'?'OBSERVATION AVAILABLE':snapshot?'LAST OBSERVATION · READ UNAVAILABLE':availability==='loading'?'READING':'NO OBSERVATION'}</span></div>
    {!identityGate&&<aside className="sfiFieldInspector" aria-label="Explore the observed world domains">
      <div className="sfiFieldDomains">{active.map(v=>{
        const [x,y]=DOMAIN_POSITION[v.domain];
        return <button type="button" key={v.domain} style={{'--node-x':`${x*100}%`,'--node-y':`${y*100}%`} as CSSProperties}
          aria-label={`Inspect ${domainLabel(v.domain)}`} aria-pressed={selected===v.domain}
          onClick={()=>select(selected===v.domain?null:v.domain)}><i/><span>{domainLabel(v.domain)}</span></button>;
      })}</div>
      {selectedVector&&<div className="sfiFieldReading">
        <h2>{domainLabel(selectedVector.domain)}</h2>
        <dl><div><dt>Value</dt><dd>{selectedVector.value.toFixed(3)}</dd></div><div><dt>Sources</dt><dd>{selectedVector.source_count}</dd></div><div><dt>Trust index</dt><dd>{selectedVector.trust.toFixed(3)}</dd></div><div><dt>Persistence</dt><dd>{selectedVector.persistence.toFixed(3)}</dd></div><div><dt>Volatility</dt><dd>{selectedVector.volatility.toFixed(3)}</dd></div><div><dt>Degradation</dt><dd>{selectedVector.degradation.toFixed(3)}</dd></div></dl>
        {selectedVector.domain==='AFFECTIVE'&&<small>World-level proxy, not measured individual affect.</small>}
        <Link href="/observatory?lens=world-vector">Inspect sources and observation ↗</Link><button type="button" onClick={()=>select(null)}>Close reading</button>
      </div>}
    </aside>}
    {path==='/reality-chain'&&projectFocus&&<div className="sfiFieldProjectFocus" aria-label="Project in focus"><small>PROJECT IN FOCUS</small><strong>{projectFocus.project}</strong>{projectFocus.task&&<span>{projectFocus.task}</span>}{projectFocus.cutoff&&<small>Case as of {projectFocus.cutoff}</small>}<small>Current world context · project effect not inferred</small></div>}
    {!home&&!identityGate&&<aside className="sfiWorkspaceGuide" aria-label="Current area navigation">
      <h2>{viewGroup}</h2>
      {(groups.find(group=>group.label===viewGroup)?.links??[]).map(link=><Link href={link.href} key={link.href} aria-current={currentFunction?.href===link.href?'page':undefined}>{link.label}</Link>)}
      <Link className="sfiWorldContextLink" href="/observatory">World readings ↗</Link>
    </aside>}
    {!identityGate&&<nav className="sfiFieldNav" aria-label="Institutional navigation">
      {nav&&<div className="sfiFieldSubnav" id="sfi-field-subnav"><h2>{nav.label}</h2>{nav.links.map(({label,href})=><Link key={href} href={href} aria-current={currentFunction?.href===href?'page':undefined} onClick={()=>setMenu(null)}>{label}<span aria-hidden="true">↗</span></Link>)}{nav.label==='Access'&&signedIn&&<form action="/logout" method="post"><button type="submit">Sign out</button></form>}</div>}
      <div className="sfiFieldRail"><Link href="/" aria-current={home?'page':undefined}><i/>Field</Link>{groups.map(item=><button type="button" key={item.label} onClick={()=>setMenu(menu===item.label?null:item.label)} onKeyDown={e=>{if(e.key==='Escape')setMenu(null)}} data-active={currentFunction?.group===item.label} aria-expanded={menu===item.label} aria-controls={menu===item.label?'sfi-field-subnav':undefined}><i/>{item.label}</button>)}</div>
    </nav>}
    <footer className="sfiDayHud">
      <span>{clock}</span>
      {snapshot&&<span>OBS {new Date(snapshot.observed_at).toISOString().slice(0,16).replace('T',' ')} UTC · {active.length}/{WORLDSPECT_DOMAINS.length} DOMAINS</span>}
      <span>SIMULATED STREAMLINES · OBSERVED INPUTS</span>
      {motionAllowed&&<button type="button" onClick={()=>setPaused(p=>!p)} aria-pressed={paused}>{paused?'RESUME':'PAUSE'}</button>}
    </footer>
    {home||identityGate?<div className="sfiPageContent">{children}</div>:<section className="sfiWorkspacePanel" aria-label={currentFunction?.label??'Institutional workspace'}>
      <header className="sfiWorkspaceBar"><div><small>{viewGroup} / {currentFunction?.label??'Record'}</small>{purpose&&<><h1>{purpose[0]}</h1><p>{purpose[1]}</p></>}</div><Link href="/" aria-label="Return to full world field">Full field ↗</Link></header>
      <div ref={panel} className="sfiPageContent sfiWorkspaceReading">{children}</div>
    </section>}
    </div>
  </WorldFieldContext.Provider>;
}
