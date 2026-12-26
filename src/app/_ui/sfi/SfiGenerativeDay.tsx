'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { projectCaseLabel } from '@/root/caseDisplayName';
import { usePathname } from 'next/navigation';
import { useAuthState } from '@/app/_ui/auth/AuthProvider';
import { WORLDSPECT_DOMAINS, type WorldSpectVector, type WorldSpectVectorSnapshot, type WorldTemporalScreen } from '@/world/spect/vector-contract';
import { projectNativeSourceTopography, sampleNativeSourceCoverage, type PublicNativeSourceContext } from '@/world/spect/source-registry';
import './SfiGenerativeDay.css';

type FunctionLink={label:string;href:string;access?:'signed-in'|'root'|'guest'};
type FunctionGroup={label:string;links:FunctionLink[]};
const FUNCTIONS:FunctionGroup[]=[
  {label:'Observe',links:[{label:'World readings & sources',href:'/observatory'},{label:'History & temporal reconstruction',href:'/timeline',access:'signed-in'},{label:'Published observations',href:'/observatory/reports'}]},
  {label:'Investigate',links:[{label:'Hypotheses, experiments & projection',href:'/method-lab',access:'signed-in'},{label:'Material & media analysis',href:'/studio',access:'signed-in'}]},
  {label:'Apply',links:[{label:'Explore capabilities',href:'/servicios'},{label:'Describe a problem',href:'/servicios/solicitar'},{label:'Projects · tasks · evidence',href:'/reality-chain',access:'signed-in'},{label:'Create a project or task',href:'/cases/new',access:'signed-in'}]},
  {label:'Knowledge',links:[{label:'Research, methods & publications',href:'/repository'},{label:'Institutional record',href:'/history/mutations',access:'signed-in'}]},
  {label:'Institute',links:[{label:'About the institute',href:'/institution'},{label:'Founder',href:'/juan'},{label:'Contact & collaboration',href:'/contact'},{label:'Accessibility',href:'/accessibility'},{label:'Privacy',href:'/privacy'},{label:'Terms',href:'/terms'}]},
  {label:'Govern',links:[{label:'Authority & decisions',href:'/root',access:'root'},{label:'Agents & delegated work',href:'/governance',access:'signed-in'},{label:'Learning & continuity',href:'/twin/learning',access:'root'},{label:'Evidence & reconstruction',href:'/root/evidence-review',access:'root'},{label:'Discovery & propagation',href:'/root/discovery',access:'root'},{label:'Register a signal',href:'/signal/new',access:'signed-in'}]},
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
    "What has SFI recovered, and what remains unknown?",
    "Inspect original records, historical assessments, working sources and unresolved gaps."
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
const DOMAIN_LABELS:Record<WorldSpectVector['domain'],string>={CULTURAL:'Culture',ECONOMY:'Economy',GEO_DIGITAL:'Geo-digital',GEOPOLITICAL:'Geopolitics',BIO:'Biology',CLIMATE:'Climate',INSTITUTIONAL:'Institutions',MEMETIC:'Memetics',TECH:'Technology',AFFECTIVE:'Affective'};
const domainLabel=(name:string)=>DOMAIN_LABELS[name as WorldSpectVector['domain']]??name.toLowerCase().replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());
// The layout is semantic and invariant across observations. Neither a map nor
// a causal graph. All categories are declared anchors; only admitted inputs
// can contribute to the pressure model.
export const DOMAIN_POSITION:Record<WorldSpectVector['domain'],readonly[number,number]>={
  CULTURAL:[.365,.205],ECONOMY:[.535,.485],GEO_DIGITAL:[.665,.215],GEOPOLITICAL:[.845,.33],
  BIO:[.765,.59],CLIMATE:[.605,.755],INSTITUTIONAL:[.445,.68],MEMETIC:[.185,.455],
  TECH:[.695,.425],AFFECTIVE:[.385,.39],
};
// System Friction Theory SFT-0.3 expanded, 10 Dec 2026, S00 p.3;
// exact PDF SHA-256 77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f.
// RGB, dash lengths and relative stroke widths extracted from the vector PDF,
// not inferred from color names. Observed ink is inverted to ivory on dark UI;
// the paper-backed legend preserves the original dark stroke.
export const SFT_VISUAL_GRAMMAR={
  OBSERVED:{color:'#1b1713',darkColor:'#e8ddc3',dash:[],width:1.29515,threads:1},
  DECLARED:{color:'#4a6f8f',darkColor:'#4a6f8f',dash:[5.97766,1.59404],width:.69739,threads:1},
  DERIVED:{color:'#5f7f67',darkColor:'#5f7f67',dash:[2.98883,1.99255],width:.79701,threads:1},
  INFERRED:{color:'#7c6b9b',darkColor:'#7c6b9b',dash:[.49814,2.98883],width:.99628,threads:1},
  HYPOTHESIZED:{color:'#b8703a',darkColor:'#b8703a',dash:[8.96649,2.98883,.99628,2.98883],width:.79701,threads:1},
  SIMULATED:{color:'#3a7d80',darkColor:'#3a7d80',dash:[],width:.59776,threads:2},
  UNKNOWN:{color:'#b09a74',darkColor:'#b09a74',dash:[],width:.29887,threads:5},
  NOT_OBSERVED:{color:'#5d6b80',darkColor:'#5d6b80',dash:[1.49442,9.96277],width:.79701,threads:1},
  BLOCKED:{color:'#a5483f',darkColor:'#a5483f',dash:[],width:.99628,threads:1,bar:true},
  CONTRADICTED:{color:'#a9526c',darkColor:'#a9526c',dash:[],width:.69739,threads:2,crossed:true},
} as const;
export type SftVisualStatus=keyof typeof SFT_VISUAL_GRAMMAR;
const SFT_STATUS_LABELS:Record<SftVisualStatus,string>={OBSERVED:'Observed',DECLARED:'Declared',DERIVED:'Derived',INFERRED:'Inferred',HYPOTHESIZED:'Hypothesized',SIMULATED:'Simulated',UNKNOWN:'Unknown',NOT_OBSERVED:'Not observed',BLOCKED:'Blocked',CONTRADICTED:'Contradicted'};
// Annex A1/P5 p.44: six source-defined family swatches. WorldSpect's ten
// categories are a different schema; no equivalence is asserted. Until a
// typed institutional mapping exists, domain anchors use status color only.
const SFT_ANNEX_DOMAIN_PALETTE=[
  {label:'Climate and exogenous',color:'#3a7d80'},{label:'Biology and health',color:'#5f7f67'},{label:'Economy and finance',color:'#b8902f'},
  {label:'Energy and logistics',color:'#b8703a'},{label:'Geopolitics',color:'#a5483f'},{label:'Culture and information',color:'#7c6b9b'},
] as const;
function sftSvgLine(status:SftVisualStatus){const s=SFT_VISUAL_GRAMMAR[status];return {stroke:s.darkColor,strokeWidth:s.width*1.333,strokeDasharray:s.dash.length?s.dash.join(' '):undefined,fill:'none'};}
function hexRgb(hex:string){return `${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)}`;}
function SftGrammarLegend(){return <details className="sfiEpistemicLegend"><summary>Visual grammar · SFT-0.3 / S00</summary><p>Line style denotes epistemic status; domain hue is separate. Line thickness is not load unless a calibrated transfer or residual supports it.</p>
  <div className="sfiGrammarSamples">{(Object.keys(SFT_VISUAL_GRAMMAR) as SftVisualStatus[]).map(status=>{const s=SFT_VISUAL_GRAMMAR[status];const d='M2 10 C14 4 22 16 34 10 S54 4 66 10';return <div key={status} data-status={status}><svg aria-hidden="true" width="76" height="24" viewBox="0 0 68 24" style={{background:'#f4eddf'}}>
    {status==='BLOCKED'?<><path d="M2 10 C15 3 24 17 40 10" fill="none" stroke={s.color} strokeWidth={s.width}/><path d="M40 2 V18" stroke={s.color} strokeWidth="1.7933"/><path d="M46 10 H66" stroke={s.color} strokeWidth=".29887" strokeDasharray=".29887 1.99255"/></>:status==='CONTRADICTED'?<><path d={d} fill="none" stroke={s.color} strokeWidth={s.width}/><path d="M2 10 C14 16 22 4 34 10 S54 16 66 10" fill="none" stroke={s.color} strokeWidth={s.width}/></>:Array.from({length:s.threads},(_,i)=><path key={i} d={d} transform={`translate(0 ${(i-(s.threads-1)/2)*(status==='UNKNOWN'?1.25:3.1)})`} fill="none" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash.length?s.dash.join(' '):undefined}/>)}</svg><span>{SFT_STATUS_LABELS[status]}</span></div>})}</div>
  <small>Documented memberships are declared edges; coverage contours derived; modeled flow simulated; sparse marks mean measurement not obtained. With no source context, flat declared reference lines encode no relief or movement. The central SFI node is a stable declared reference, not measured attainment.</small><p>Annex A1/P5 domain palette (six families; no canonical equivalence to these ten WorldSpect categories has been established):</p><div className="sfiGrammarFamilies">{SFT_ANNEX_DOMAIN_PALETTE.map(family=><div key={family.label}><i style={{background:family.color}}/><span>{family.label}</span></div>)}</div></details>;}
function NativeSourceDetails({source}:{source:PublicNativeSourceContext}){return <><p>{source.nativeValue===null?'Native scalar unavailable':`${source.nativeValue.toLocaleString('en-US')} ${source.nativeUnit}`}</p><small>{source.scope} · {source.timeBasis}</small>
  {source.nativeKind&&<p>Native quantity: {source.nativeKind.toLowerCase().replaceAll('_',' ')}</p>}
  {source.referencePeriod!==null&&<p>Reference period: {typeof source.referencePeriod==='object'?JSON.stringify(source.referencePeriod):String(source.referencePeriod)}</p>}
  {source.referenceBaseline!==null&&<p>Reference baseline: {String(source.referenceBaseline)}</p>}
  {source.nativeUncertainty&&<p>{source.nativeUncertainty.label}: {source.nativeUncertainty.low.toLocaleString('en-US')}–{source.nativeUncertainty.high.toLocaleString('en-US')} {source.nativeUnit}</p>}
  {source.sourcePublishedAt&&<p>Source published: {source.sourcePublishedAt}</p>}{source.sourceUpdatedAt&&<p>Source updated: {source.sourceUpdatedAt}</p>}{source.sourceVersion&&<p>Source version: {source.sourceVersion}</p>}
  <p>Retrieved {source.retrievedAt}</p>{source.attribution&&<p>{source.attribution}</p>}{source.license&&<a href={source.license} target="_blank" rel="noreferrer">Source terms / license ↗</a>}
  <a href={source.documentation} target="_blank" rel="noreferrer">Source definition ↗</a></>;}

type FieldPoint={x:number;y:number};
type FieldProbe={point:FieldPoint;potential:number;diffusivity:number;volatility:number;domains:{domain:string;contribution:number}[]};
type ProbeReader=(point:FieldPoint)=>FieldProbe|null;
type FieldNode={vector:WorldSpectVector;x:number;y:number;strength:number;persistence:number;volatility:number};
type Filament={points:FieldPoint[];rgb:string;speed:number};
function fieldNodes(vectors:WorldSpectVector[]):FieldNode[]{
  return WORLDSPECT_DOMAINS.flatMap(domain=>{
    const vector=vectors.find(v=>v.domain===domain&&usable(v));if(!vector)return [];
    const [x,y]=DOMAIN_POSITION[domain],persistence=clamp(vector.persistence),volatility=clamp(vector.volatility);
    const strength=clamp(vector.value)*clamp(vector.trust)*(1-clamp(vector.degradation));
    return [{vector,x,y,strength,persistence,volatility}];
  });
}

/** Deterministic numerical potential, diffusion and simulated streamlines.
 * The only inputs are measured-domain records; the filaments are numerical
 * visualization, NOT evidence of physical flows, edges or future trajectories.
 * Raster sampling is bounded; rendering resolution is independent of the grid. */
export function drawWorldField(canvas:HTMLCanvasElement,vectors:WorldSpectVector[],motion:boolean,current=true,onProbeReader?:(reader:ProbeReader)=>void,screen:WorldTemporalScreen|null=null,nativeTopography:ReturnType<typeof projectNativeSourceTopography>=projectNativeSourceTopography([])){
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
  onProbeReader?.(p=>{
    if(!nodes.length)return null;
    // Read the exact relaxed numerical field rendered on this canvas.
    const domains=nodes.map(n=>{
      const d=((p.x-n.x)*aspect)**2+(p.y-n.y)**2;
      return {domain:n.vector.domain,contribution:n.strength*(Math.exp(-d/(.021+.048*n.volatility))+.9*Math.exp(-d/.0032))};
    }).sort((a,b)=>b.contribution-a.contribution);
    return {point:p,potential:sample(field,p.x,p.y),diffusivity:sample(diffusivity,p.x,p.y),volatility:sample(swirl,p.x,p.y),domains};
  });
  // A declared left-to-right reference flow bends around the relaxed
  // potential. This is a simulated drag/flow interpretation, not a measured
  // fluid viscosity, Navier–Stokes solution or verified SFT prediction.
  const flow=(p:FieldPoint)=>{
    const dy=1/(NY-1);
    const gy=(sample(field,p.x,p.y+dy)-sample(field,p.x,p.y-dy))/(2*dy);
    const potential=sample(field,p.x,p.y),diffusion=sample(diffusivity,p.x,p.y);
    const u=.012*(.56+.44*diffusion/.18)/(1+.48*potential);
    return {x:u,y:-u*aspect*.48*Math.tanh(gy*.4)};
  };
  const filaments:Filament[]=[];
  const seeds=Math.max(22,Math.min(78,Math.round(height/13)));
  if(nodes.length)for(let i=0;i<seeds;i++){
    let p={x:.006,y:(i+.5)/seeds};const points:FieldPoint[]=[p];
    for(let step=0;step<230;step++){
      const v=flow(p),m=flow({x:p.x+v.x/2,y:p.y+v.y/2});
      p={x:p.x+m.x,y:p.y+m.y};
      if(p.x>.994||p.y<.008||p.y>.992)break;
      points.push(p);
    }
    if(points.length>6)filaments.push({points,rgb:hexRgb(SFT_VISUAL_GRAMMAR.SIMULATED.darkColor),speed:.65});
  }
  // Cache the generated base in memory; no assets, external requests, GPU
  // shader dependency, timers or writes. Only the small tracer overlay animates.
  const base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
  const c=base.getContext('2d',{alpha:false});if(!c)return ()=>{};
  c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  const background=c.createLinearGradient(0,height*.1,width,height);
  background.addColorStop(0,'#050505');background.addColorStop(.47,'#0c0b09');background.addColorStop(1,'#080807');
  c.fillStyle=background;c.fillRect(0,0,width,height);
  const opacity=current||!nodes.length?1:.47;
  const rgba=(rgb:string,alpha:number)=>`rgba(${rgb},${Math.max(0,Math.min(1,opacity*alpha))})`;
  // SFT cover (SFT-0.3 p.1) supplies the graphic field vocabulary only.
  // Without admitted data use a flat DECLARED reference plane. Horizontal
  // spacing is constant, not simulated motion, pressure, or measured relief.
  if(!nodes.length&&nativeTopography.sourceCount===0){
    const declared=SFT_VISUAL_GRAMMAR.DECLARED;
    c.strokeStyle=rgba(hexRgb(declared.darkColor),.23);c.lineWidth=declared.width;c.setLineDash([...declared.dash]);
    const rows=Math.max(14,Math.min(44,Math.floor(height/24)));
    c.beginPath();for(let row=1;row<rows;row++){const y=height*row/rows;c.moveTo(0,y);c.lineTo(width,y);}c.stroke();c.setLineDash([]);
  }
  // Subtle equipotential contours: numerical field topology, no decorative
  // stars or false points. Marching squares uses actual potential samples.
  // Separate coverage terrain: each distinct qualified source receipt adds one
  // unit to a bounded spatial kernel at its semantic domain. The field's
  // elevation is documentary source availability, NEVER native magnitude,
  // pressure, uncertainty calibration, geographic position or causal effect.
  const coverageTerrain=!nodes.length&&nativeTopography.sourceCount>0;
  const contourField=coverageTerrain?new Float32Array(count):field;
  if(coverageTerrain){
    for(let y=0;y<NY;y++)for(let x=0;x<NX;x++) {
      const px=x/(NX-1),py=y/(NY-1);
      contourField[idx(x,y)]=sampleNativeSourceCoverage(nativeTopography,DOMAIN_POSITION,{x:px,y:py},aspect);
    }
  }
  const maximum=contourField.reduce((m,v)=>Math.max(m,v),0);
  if(maximum>0){
    const derived=SFT_VISUAL_GRAMMAR.DERIVED;c.lineWidth=derived.width;c.setLineDash([...derived.dash]);
    for(let l=1;l<=8;l++){
      const level=maximum*l/9;c.strokeStyle=rgba(hexRgb(derived.darkColor),coverageTerrain?.80:.58);c.beginPath();
      for(let y=0;y<NY-1;y++)for(let x=0;x<NX-1;x++){
        const corners=[{x,y,v:contourField[idx(x,y)]},{x:x+1,y,v:contourField[idx(x+1,y)]},{x:x+1,y:y+1,v:contourField[idx(x+1,y+1)]},{x,y:y+1,v:contourField[idx(x,y+1)]}];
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
  c.setLineDash([]);
  // Declared semantic positions are visible even when the source panel is
  // entirely empty. Open rings mean unavailable context, not zero pressure.
  if(!nodes.length){
    for(const domain of nativeTopography.domains){
      const [px,py]=DOMAIN_POSITION[domain.domain],x=px*width,y=py*height;
      const observed=domain.sourceCount>0;
      const status=SFT_VISUAL_GRAMMAR[observed?'OBSERVED':'NOT_OBSERVED'];
      c.strokeStyle=rgba(hexRgb(status.darkColor),observed?.95:.85);
      c.lineWidth=status.width;c.setLineDash([...status.dash]);
      c.beginPath();c.arc(x,y,observed?5:4,0,Math.PI*2);c.stroke();
      if(width<540){c.setLineDash([]);c.font='8px ui-monospace,monospace';c.fillStyle=rgba(hexRgb(status.darkColor),.9);c.fillText(domain.domain==='GEOPOLITICAL'?'GEO-POL':domain.domain==='GEO_DIGITAL'?'GEO-DIG':domain.domain==='INSTITUTIONAL'?'INST':domain.domain,x+7,y+2);}
    }
    c.setLineDash([]);
  }
  const path=(points:FieldPoint[],offset=0)=>{
    c.beginPath();c.moveTo(points[0].x*width,points[0].y*height+offset);
    for(let i=1;i<points.length;i++)c.lineTo(points[i].x*width,points[i].y*height+offset);
  };
  c.lineJoin='round';c.lineCap='round';c.globalCompositeOperation='screen';
  for(let k=0;k<filaments.length;k++){
    const f=filaments[k];
    c.lineWidth=SFT_VISUAL_GRAMMAR.SIMULATED.width;c.strokeStyle=rgba(f.rgb,.68);
    path(f.points,-.85);c.stroke();path(f.points,.85);c.stroke();
  }
  // Derived simultaneous deviations: connect observed domain positions only.
  // No direction of causation, geographic position or fabricated relationship.
  for(const configuration of screen?.configurations??[]){
    const related=configuration.domains.map(domain=>nodes.find(n=>n.vector.domain===domain)).filter(n=>n!==undefined);
    if(related.length<2)continue;
    const hub=related[0];c.setLineDash([...SFT_VISUAL_GRAMMAR.DERIVED.dash]);c.strokeStyle=rgba(hexRgb(SFT_VISUAL_GRAMMAR.DERIVED.darkColor),.95);c.lineWidth=SFT_VISUAL_GRAMMAR.DERIVED.width;
    for(const node of related.slice(1)){
      c.beginPath();c.moveTo(hub.x*width,hub.y*height);c.lineTo(node.x*width,node.y*height);c.stroke();
    }
    c.setLineDash([]);
  }
  // Exactly one fixed-size derived composite marker for each admitted domain.
  // Domain hue follows the source palette where directly applicable; no load width.
  for(const n of nodes){
    const x=n.x*width,y=n.y*height,core=4;
    // Constant marker size: no residual or transferred load is encoded here.
    const derived=SFT_VISUAL_GRAMMAR.DERIVED;
    c.beginPath();c.arc(x,y,core+5,0,Math.PI*2);c.lineWidth=derived.width;c.strokeStyle=rgba(hexRgb(derived.darkColor),.95);c.setLineDash([...derived.dash]);c.stroke();c.setLineDash([]);
    c.beginPath();c.arc(x,y,core,0,Math.PI*2);c.fillStyle=rgba(hexRgb(derived.darkColor),.9);c.fill();
    const signal=screen?.signals.find(s=>s.domain===n.vector.domain);
    if(signal){
      c.setLineDash([...derived.dash]);c.strokeStyle=rgba(hexRgb(derived.darkColor),.95);c.lineWidth=derived.width;
      c.beginPath();c.arc(x,y,core+10,0,Math.PI*2);c.stroke();c.setLineDash([]);
    }
  }
  c.globalCompositeOperation='source-over';
  // Keep title and bottom navigation legible without putting opaque boxes over
  // the actual field.
  const veil=c.createLinearGradient(0,0,width*.52,0);
  veil.addColorStop(0,'rgba(4,4,4,.56)');veil.addColorStop(.56,'rgba(4,4,4,.12)');veil.addColorStop(1,'rgba(4,4,4,0)');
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
        context.beginPath();context.arc(x,y,1.1,0,Math.PI*2);
        context.fillStyle=rgba(f.rgb,.58);context.fill();
      }
      context.globalCompositeOperation='source-over';
    }
    if(motion)frame=requestAnimationFrame(render);
  };
  render(0);return ()=>{stopped=true;cancelAnimationFrame(frame);};
}

type FieldProject={id:string;name:string;status:string;tenantId:string;description?:string;attractorRef?:{id:string}|null};
type FieldTask={id:string;subject:string;scope:string;status:string;projectId?:string|null};
type FieldAttractor={id:string;label:string;status:string;objective?:string;case_id?:string;attractor_key?:string};
type FieldEvidenceLink={case_id:string;evidence_id:string;evidence_source:string;relation_type:string;label?:string};
type FieldIndex={owner:string;projects:FieldProject[];tasks:FieldTask[];personal:FieldAttractor[];institutional:FieldAttractor[];direct:{case_id:string;canonical_ref?:{id:string}}[];evidence:FieldEvidenceLink[];warnings:string[]};
type WorkNode={id:string;label:string;kind:'project'|'case'|'attractor'|'evidence';status:string;description?:string;href?:string;x:number;y:number};
type WorkLink={source:string;target:string;label:string};
/** Recorded owner-scoped hierarchy. Position follows membership, never uncalibrated pressure. */
export function workTopology(index:FieldIndex|null){
  const nodes:WorkNode[]=[],links:WorkLink[]=[],unassigned:FieldTask[]=[];
  if(!index)return {nodes,links,unassigned};
  const add=(node:Omit<WorkNode,'x'|'y'>,x:number,y:number)=>{if(!nodes.some(n=>n.id===node.id))nodes.push({...node,x:clamp(x),y:clamp(y)});};
  const addLink=(source:string,target:string,label:string)=>{if(nodes.some(n=>n.id===source)&&nodes.some(n=>n.id===target)&&!links.some(l=>l.source===source&&l.target===target))links.push({source,target,label})};
  const canonical=[...index.institutional,...index.personal];
  const attractors=[...new Map(canonical.map(a=>[a.id,a])).values()];
  const match=(id:string)=>attractors.find(a=>a.id===id||a.attractor_key===id);
  // Project declarations are themselves valid declared attractor identities; do not fabricate numerical attainment.
  for(const p of index.projects){
    const ref=p.attractorRef?.id;
    if(ref&&!match(ref)&&ref.startsWith('ATTRACTOR:'))attractors.push({id:ref,label:p.name,status:'declared',objective:p.description});
  }
  const principal=attractors.find(a=>a.attractor_key==='SFI-INSTITUTIONAL-ATTRACTOR-001');
  const ordered=[...(principal?[principal]:[]),...attractors.filter(a=>a!==principal)];
  ordered.forEach((a,i)=>{
    const root=a===principal;
    const [x,y]=root?[.56,.39]:[.74+((i-1)%2)*.13,.18+Math.floor(Math.max(0,i-1)/2)*.155];
    add({id:'attractor:'+a.id,label:root?'SFI':a.label,kind:'attractor',status:a.status,description:a.objective??(root?'Declared institutional attractor; no measured attainment or world effect.':undefined),href:a.case_id?'/reality-chain?case='+encodeURIComponent(a.case_id):'/reality-chain'},x,y);
  });
  const projects=index.projects.map(p=>({p,a:p.attractorRef?.id?match(p.attractorRef.id):undefined})).filter(x=>x.a!==undefined);
  for(const {p,a} of projects){
    const parent=nodes.find(n=>n.id==='attractor:'+a!.id)!;
    // A project declaration may share its attractor node; canonical SFI retains a child project.
    const isOwn=a!.id===p.attractorRef?.id&&a!.id.startsWith('ATTRACTOR:');
    const siblings=projects.filter(x=>x.a?.id===a!.id);
    const offset=siblings.indexOf(projects.find(x=>x.p.id===p.id)!);
    const dx=(offset-(siblings.length-1)/2)*.11;
    if(!isOwn){add({id:'project:'+p.id,label:p.name,kind:'project',status:p.status,description:p.description,href:'/reality-chain?project='+encodeURIComponent(p.id)},parent.x+dx,parent.y+.075);addLink(parent.id,'project:'+p.id,'Recorded attractor reference');}
  }
  const parentFor=(t:FieldTask)=>{
    const item=projects.find(x=>x.p.id===t.projectId);
    if(item){const a=item.a!;return nodes.find(n=>n.id==='project:'+item.p.id)??nodes.find(n=>n.id==='attractor:'+a.id);}
    const direct=index.direct.find(d=>d.case_id===t.id&&d.canonical_ref?.id&&match(d.canonical_ref.id));
    const a=direct?.canonical_ref?.id?match(direct.canonical_ref.id):index.personal.find(a=>a.case_id===t.id);
    return a?nodes.find(n=>n.id==='attractor:'+a.id):undefined;
  };
  const assigned=index.tasks.map(t=>({t,parent:parentFor(t)}));
  for(const {t,parent} of assigned){
    if(!parent){unassigned.push(t);continue;}
    const siblings=assigned.filter(item=>item.parent?.id===parent.id);
    const i=siblings.findIndex(item=>item.t.id===t.id);
    const radius=.10+.047*Math.floor(i/12);const angle=(i%12)*2*Math.PI/Math.min(12,siblings.length)-Math.PI/2;
    add({id:'case:'+t.id,label:projectCaseLabel(t).title,kind:'case',status:t.status,description:t.scope,href:'/reality-chain?case='+encodeURIComponent(t.id)},parent.x+radius*Math.cos(angle),parent.y+radius*.80*Math.sin(angle));
    addLink(parent.id,'case:'+t.id,'Recorded case membership');
  }
  // Only actual evidence references whose authorized parent is present may appear.
  const visibleEvidence=index.evidence.filter(e=>nodes.some(n=>n.id==='case:'+e.case_id));
  for(const e of visibleEvidence){
    const parent=nodes.find(n=>n.id==='case:'+e.case_id)!;
    const siblings=visibleEvidence.filter(v=>v.case_id===e.case_id);const i=siblings.indexOf(e);
    // Per-case node identity keeps shared evidence connected to each recorded case.
    const id='evidence:'+e.case_id+':'+e.evidence_source+':'+e.evidence_id;
    const angle=2*Math.PI*i/Math.max(1,siblings.length);
    add({id,label:e.label??'Linked evidence',kind:'evidence',status:'Recorded link',href:'/reality-chain?case='+encodeURIComponent(e.case_id)},parent.x+.032*Math.cos(angle),parent.y+.032*Math.sin(angle));
    addLink(parent.id,id,e.relation_type.replaceAll('_',' '));
  }
  return {nodes,links,unassigned};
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
  const [pressureWithheld,setPressureWithheld]=useState(false);
  const [sourceContext,setSourceContext]=useState<PublicNativeSourceContext[]>([]);
  const nativeTopography=useMemo(()=>projectNativeSourceTopography(sourceContext),[sourceContext]);
  const [availability,setAvailability]=useState<'loading'|'active'|'unavailable'>('loading');
  const [temporalScreen,setTemporalScreen]=useState<WorldTemporalScreen|null>(null);
  const [screenStatus,setScreenStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
  const [signalOpen,setSignalOpen]=useState(false);
  const matchedScreen=availability==='active'&&snapshot&&temporalScreen?.snapshotId===snapshot.id?temporalScreen:null;
  const [selected,select]=useState<string|null>(null);
  const [menu,setMenu]=useState<string|null>(null);
  const [clock,setClock]=useState('');
  const [paused,setPaused]=useState(true);
  const [projectFocus,focusProject]=useState<ProjectFocus|null>(null);
  const [motionAllowed,setMotionAllowed]=useState(false);
  const probeReader=useRef<ProbeReader|null>(null);
  const [probePoint,setProbePoint]=useState<FieldPoint|null>(null);
  const pointRef=useRef<FieldPoint|null>(null);
  pointRef.current=probePoint;
  const [probe,setProbe]=useState<FieldProbe|null>(null);
  const [index,setIndex]=useState<FieldIndex|null>(null);
  const [indexError,setIndexError]=useState(false);
  const [fieldProject,setFieldProject]=useState<string|null>(null);
  const [workSelected,setWorkSelected]=useState<string|null>(null);
  const [outside,setOutside]=useState<'world'|'work'|'records'|null>(null);
  const [projectsCollapsed,setProjectsCollapsed]=useState(false);

  const owner=signedIn?auth.identity?.userId??null:null;
  const visibleIndex=owner&&index?.owner===owner?index:null;
  useEffect(()=>{
    setIndex(null);setIndexError(false);setFieldProject(null);setWorkSelected(null);setProbePoint(null);setProbe(null);
    if(!home||!owner)return;
    const controller=new AbortController();
    void fetch('/api/cases?view=field',{cache:'no-store',signal:controller.signal}).then(async r=>{
      const v=await r.json();
      if(!r.ok||!v.ok||!Array.isArray(v.projects)||!Array.isArray(v.cases))throw new Error('Project index unavailable');
      const institutional:FieldAttractor[]=Array.isArray(v.institutionalAttractors)?v.institutionalAttractors:[];
      const warnings:string[]=Array.isArray(v.fieldWarnings)?v.fieldWarnings:[];
      if(sovereign){
        try{const response=await fetch('/api/sfi/attractors',{cache:'no-store',signal:controller.signal});const a=await response.json();if(!response.ok||!a.ok||!Array.isArray(a.data))throw new Error('unavailable');institutional.push(...a.data.map((item:FieldAttractor & {vector?:{desiredFutureState?:string}})=>({id:item.id,label:item.label,status:item.status,attractor_key:item.attractor_key,objective:item.vector?.desiredFutureState})));}catch{warnings.push('Institutional attractors unavailable');}
      }
      if(!controller.signal.aborted)setIndex({owner,projects:v.projects,tasks:v.cases,personal:Array.isArray(v.personalAttractors)?v.personalAttractors:[],institutional,direct:Array.isArray(v.caseAttractorRefs)?v.caseAttractorRefs:[],evidence:Array.isArray(v.evidenceLinks)?v.evidenceLinks:[],warnings});
    }).catch(()=>{if(!controller.signal.aborted)setIndexError(true)});
    return()=>controller.abort();
  },[home,owner,sovereign]);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setMotionAllowed(!media.matches);sync();media.addEventListener('change',sync);
    return()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{setMenu(null);select(null);setSignalOpen(false);setProbePoint(null);setProbe(null);panel.current?.scrollTo({top:0,left:0})},[path]);
  useEffect(()=>{
    let alive=true;
    let pending=false;
    let lastCompletedRead=0;
    let screenedId:string|null=null;
    const controller=new AbortController();
    async function read(){
      if(pending||document.hidden)return;
      pending=true;
      try{
        const r=await fetch('/api/worldspect/vector',{cache:'no-store',signal:controller.signal});
        const payload=await r.json();
        const snap=payload?.snapshot as WorldSpectVectorSnapshot|undefined;
        const withheld=r.ok&&payload?.measurementAdmission==='WITHHELD_PENDING_VALIDATION';
        if(alive){setPressureWithheld(withheld);setSourceContext(withheld&&Array.isArray(payload.sourceContext)?payload.sourceContext:[])}
        if(withheld){
          if(alive){setSnapshot(null);setTemporalScreen(null);setAvailability('unavailable');setScreenStatus('unavailable');setProbe(null);}
          screenedId=null;
          return;
        }
        if(!r.ok||payload.status!=='ACTIVE'||!snap||!Array.isArray(snap.vectors)||!snap.vectors.some(usable)||!Number.isFinite(Date.parse(snap.observed_at)))throw new Error('No observed field');
        if(alive){setSnapshot(previous=>previous?.id===snap.id?previous:snap);setAvailability('active')}
        if(alive&&screenedId!==snap.id){
          setScreenStatus('loading');setTemporalScreen(null);
          try{
            const response=await fetch('/api/worldspect/longitudinal?view=field',{cache:'no-store',signal:controller.signal});
            const result=await response.json();
            const screen=result?.screen as WorldTemporalScreen|undefined;
            if(!response.ok||!result.ok||!screen||screen.snapshotId!==snap.id||!Array.isArray(screen.signals)||!Array.isArray(screen.configurations)||!Array.isArray(screen.comparableDomains))throw new Error('Matching history unavailable');
            if(alive){setTemporalScreen(screen);setScreenStatus('ready');screenedId=snap.id;}
          }catch{if(alive)setScreenStatus('unavailable')}
        }
      }catch{if(alive){setAvailability('unavailable');setPressureWithheld(false);setSourceContext([]);}}
      finally{pending=false;lastCompletedRead=Date.now();}
    }
    const tick=()=>{
      const now=new Date();
      const f=(zone?:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
      setClock(`NYC ${f('America/New_York')} · UTC ${f('UTC')} · LOCAL ${f()}`);
    };
    tick();void read();
    const updates=setInterval(read,300_000),times=setInterval(tick,30_000);
    const visibility=()=>{if(!document.hidden && Date.now()-lastCompletedRead>300000)void read()};
    document.addEventListener('visibilitychange',visibility);
    return()=>{alive=false;controller.abort();clearInterval(updates);clearInterval(times);document.removeEventListener('visibilitychange',visibility)};
  },[]);
  useEffect(()=>{
    let dispose:()=>void=()=>{},scheduled=0;
    const redraw=()=>{dispose();probeReader.current=null;if(canvas.current)dispose=drawWorldField(canvas.current,snapshot?.vectors??[],home&&motionAllowed&&!paused,availability==='active',reader=>{probeReader.current=reader;setProbe(pointRef.current?reader(pointRef.current):null)},matchedScreen,nativeTopography)};
    const resize=()=>{cancelAnimationFrame(scheduled);scheduled=requestAnimationFrame(redraw)};
    redraw();window.addEventListener('resize',resize);
    const observer=new ResizeObserver(resize);if(canvas.current)observer.observe(canvas.current);
    const visibility=()=>{if(!document.hidden)resize()};document.addEventListener('visibilitychange',visibility);
    return()=>{dispose();cancelAnimationFrame(scheduled);observer.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility)};
  },[snapshot,home,motionAllowed,paused,availability,matchedScreen,nativeTopography]);
  const active=snapshot?.vectors.filter(usable)??[];
  const selectedVector=active.find(v=>v.domain===selected);
  const selectedNativeDomain=nativeTopography.domains.find(domain=>domain.domain===selected);
  const domainCoverageCount=nativeTopography.observedDomainCount;
  const selectedSignal=matchedScreen?.signals.find(s=>s.domain===selected);
  const inspectPoint=(point:FieldPoint)=>{
    setSignalOpen(false);select(null);setProbePoint(point);setProbe(probeReader.current?.(point)??null);
  };
  const topology=useMemo(()=>workTopology(visibleIndex),[visibleIndex]);
  const workNode=topology.nodes.find(n=>n.id===workSelected);
  const related=topology.links.filter(l=>l.source===workSelected||l.target===workSelected);
  const principalWork=topology.nodes.find(n=>n.kind==='attractor'&&n.label==='SFI');
  const institutionDomain=nativeTopography.domains.find(d=>d.domain==='INSTITUTIONAL');
  const workCoverage=workNode&&nativeTopography.sourceCount?sampleNativeSourceCoverage(nativeTopography,DOMAIN_POSITION,{x:workNode.x,y:workNode.y},1):null;
  const chooseWork=(id:string)=>{setWorkSelected(id);setProjectsCollapsed(false);setSignalOpen(false);select(null);setProbePoint(null);setProbe(null);};
  const projectSelection=visibleIndex?.projects.find(p=>p.id===fieldProject);
  const nav=groups.find(item=>item.label===menu);
  return <WorldFieldContext.Provider value={{snapshot,availability,focusProject}}>
    <div className="sfiInstitutionField" data-mode={home?'field':identityGate?'identity':'workspace'} data-function={viewGroup} data-authenticated={signedIn}>
    <div className="sfiDayScene"><canvas ref={canvas} aria-hidden="true"/>{signedIn&&!identityGate&&<button type="button" className="sfiFieldProbe" aria-label="Inspect admitted model potential at a point in the world field" onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();inspectPoint(e.detail===0?{x:.5,y:.5}:{x:clamp((e.clientX-rect.left)/rect.width),y:clamp((e.clientY-rect.top)/rect.height)})}}/>}</div>
    <div className="sfiDayFrame" aria-hidden="true"/>
    <div className="sfiFieldTop"><Link href="/" aria-label="System Friction Institute home"><img src="/icon.svg" alt="" width={42} height={42}/><span>SFI</span></Link><span>{home?'WORLD FIELD':currentFunction?.group??'Institute'}</span><span className="sfiFieldState">{pressureWithheld?(nativeTopography.sourceCount?'NATIVE CONTEXT · PRESSURE WITHHELD':'NO CONTEXT · PRESSURE WITHHELD'):availability==='active'?'OBSERVATION AVAILABLE':snapshot?'LAST OBSERVATION · READ UNAVAILABLE':availability==='loading'?'READING':'NO OBSERVATION'}</span>{!identityGate&&<button className="sfiSignalControl" type="button" aria-expanded={signalOpen} aria-label={pressureWithheld?"Inspect native source context":"Inspect temporal signal candidates"} onClick={()=>{setSignalOpen(v=>!v);select(null);setProbePoint(null);setProbe(null)}}>{pressureWithheld?`SOURCES · ${nativeTopography.sourceCount}`:matchedScreen?`SIGNALS · ${matchedScreen.signals.length}`:screenStatus==='loading'&&availability!=='unavailable'?'SCREENING':'HISTORY UNAVAILABLE'}</button>}</div>
    {!identityGate&&<aside className="sfiFieldInspector" aria-label="Explore the observed world domains">
      <div className="sfiFieldDomains" aria-label="Declared semantic domains and source coverage">{nativeTopography.domains.map(domain=>{
        const [x,y]=DOMAIN_POSITION[domain.domain];
        const measured=active.some(v=>v.domain===domain.domain);
        const state=measured?'ADMITTED_SNAPSHOT':domain.status;
        const visualStatus:SftVisualStatus=measured?'DERIVED':domain.sourceCount?'OBSERVED':'NOT_OBSERVED';
        const style=SFT_VISUAL_GRAMMAR[visualStatus];
        const label=measured?'admitted snapshot':domain.sourceCount?`${domain.sourceCount} native source ${domain.sourceCount===1?'record':'records'} · pressure withheld`:domain.registeredSourceCount?'awaiting native source context':'no registered source';
        return <button type="button" key={domain.domain} data-observation-state={state} data-epistemic={visualStatus} style={{'--node-x':`${x*100}%`,'--node-y':`${y*100}%`,'--sft-status-color':style.darkColor} as CSSProperties}
          title={`${domainLabel(domain.domain)}: ${label}`} aria-label={`Inspect ${domainLabel(domain.domain)} · ${label}`} aria-pressed={selected===domain.domain}
          onClick={()=>{setSignalOpen(false);setProbePoint(null);setProbe(null);select(selected===domain.domain?null:domain.domain)}}><i><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke={style.darkColor} strokeWidth={style.width*1.333} strokeDasharray={style.dash.length?style.dash.join(' '):undefined} fill="none"/></svg></i><span>{domainLabel(domain.domain)}{!measured&&<small>{domain.sourceCount?`${domain.sourceCount} source${domain.sourceCount===1?'':'s'}`:domain.registeredSourceCount?'awaiting':'unobserved'}</small>}</span></button>;
      })}</div>
      {home&&!principalWork&&<div className="sfiWorkOverlay" aria-label="Declared public institutional reference"><Link href="/institution" className="sfiWorkNode" data-kind="attractor" data-epistemic="DECLARED" data-principal="true" data-public-reference="true" aria-label="SFI · declared institutional reference, not measured attainment" title="SFI · declared institutional reference" style={{'--node-x':'56%','--node-y':'39%'} as CSSProperties}><i/><span>SFI<small>declared reference</small></span></Link></div>}
      {home&&signedIn&&visibleIndex&&<div className="sfiWorkOverlay" aria-label="Your projects, cases and recorded connections">
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">{principalWork&&<path data-world-context="true" data-epistemic="DECLARED" {...sftSvgLine('DECLARED')} d={`M ${principalWork.x*1000} ${principalWork.y*1000} L ${DOMAIN_POSITION.INSTITUTIONAL[0]*1000} ${DOMAIN_POSITION.INSTITUTIONAL[1]*1000}`}><title>Declared institutional context · not a measured effect</title></path>}{topology.links.map((l,i)=>{const a=topology.nodes.find(n=>n.id===l.source),b=topology.nodes.find(n=>n.id===l.target);if(!a||!b)return null;return <path key={i} data-epistemic="DECLARED" {...sftSvgLine('DECLARED')} d={`M ${a.x*1000} ${a.y*1000} L ${b.x*1000} ${b.y*1000}`} data-focused={workSelected===l.source||workSelected===l.target}><title>{l.label} · declared relation, not measured causal transmission</title></path>})}</svg>
        {topology.nodes.map(n=><button className="sfiWorkNode" key={n.id} type="button" data-kind={n.kind} data-epistemic={n.kind==='evidence'?'OBSERVED':'DECLARED'} data-principal={n.kind==='attractor'&&n.label==='SFI'} aria-pressed={workSelected===n.id} aria-label={n.label+' · '+n.kind+' · '+n.status} title={n.label} style={{'--node-x':n.x*100+'%','--node-y':n.y*100+'%'} as CSSProperties} onClick={()=>chooseWork(n.id)}><i/>{(n.kind==='project'||n.kind==='attractor'||workSelected===n.id)&&<span>{n.label}</span>}</button>)}
      </div>}
      {signalOpen&&<div className="sfiFieldReading sfiSignalReading">
        <h2>{pressureWithheld?'Source context and measurement limits':'Changes worth investigating'}</h2>
        {pressureWithheld?<><p>Source quantities are retained in their native units. Global pressure, dynamics and regime are withheld until independently validated.</p>
          {nativeTopography.sourceCount===0?<p>Awaiting the next qualified source acquisition; earlier composite values are not current evidence.</p>:<details open><summary>{nativeTopography.sourceCount} native source readings</summary>{nativeTopography.domains.flatMap(domain=>domain.sources).map(source=><details key={source.sourceId}><summary>{domainLabel(source.domain)} · {source.metric}</summary><NativeSourceDetails source={source}/></details>)}</details>}</>:matchedScreen?<><p>{matchedScreen.comparableDomains.length}/{WORLDSPECT_DOMAINS.length} world domains can be compared · {matchedScreen.inspectedSnapshots} archived measurements.</p>
        <small>Snapshot: {matchedScreen.observedAt ? new Date(matchedScreen.observedAt).toISOString() : 'Unavailable'}</small>{matchedScreen.insufficientDomains.length>0&&<p>Not enough comparable measurements for {matchedScreen.insufficientDomains.map(domainLabel).join(' · ')}. No trend can be established.</p>}{active.some(v=>v.value===0||v.value===1)&&<p>Measurement scale limit: {active.filter(v=>v.value===0||v.value===1).map(v=>domainLabel(v.domain)).join(' · ')}. These readings are at the end of the scale; changes beyond it cannot be distinguished.</p>}
        {matchedScreen.signals.length===0?<p>{matchedScreen.comparableDomains.length?'No deviation detected by this screen.':'Insufficient comparable history. No conclusion.'}</p>:<div className="sfiSignalList">{matchedScreen.signals.map(signal=><button type="button" key={signal.domain} onClick={()=>{setSignalOpen(false);select(signal.domain)}}><span>{domainLabel(signal.domain)}</span><strong>{signal.delta>0?'Above recent baseline':'Below recent baseline'}</strong><small>{signal.state==='REPEATED_DEVIATION'?'Repeated change':'Change from recent baseline'} · {signal.sampleCount} samples</small></button>)}</div>}
        {matchedScreen.configurations.map(configuration=><p key={configuration.direction}><b>Derived co-occurrence:</b> {configuration.domains.map(domainLabel).join(' · ')}. Not a causal relation.</p>)}
        <details><summary>How this change was detected</summary><p>{matchedScreen.criterion}</p><p>Double teal lines: simulated flow. Short-dash green lines and rings: derived potential and temporal candidates, not causal effects. Domain hue is separate from epistemic status.</p></details></>:<p>{screenStatus==='loading'&&availability!=='unavailable'?'Reading archived observations…':'Matching archived history unavailable. No conclusion.'}</p>}
        <SftGrammarLegend/><Link href="/observatory">Inspect world observations ↗</Link>{signedIn&&<Link href="/timeline#conditional-projection">Explore conditional trajectories ↗</Link>}<button type="button" onClick={()=>setSignalOpen(false)}>Close reading</button>
      </div>}
      {signedIn&&probePoint&&<div className="sfiFieldReading sfiPointReading">
        <h2>Local field reading</h2>
        {probe?<><dl><div><dt>Model potential</dt><dd>{probe.potential.toFixed(4)}</dd></div><div><dt>Diffusion coefficient</dt><dd>{probe.diffusivity.toFixed(3)}</dd></div><div><dt>Weighted volatility</dt><dd>{probe.volatility.toFixed(3)}</dd></div></dl>
        <p>Largest input contributions: {probe.domains.filter(d=>d.contribution>1e-6).slice(0,3).map(d=>domainLabel(d.domain)).join(' · ')||'None resolved'}</p>
        <small>{availability==='active'?'Current snapshot':'Last available snapshot'} · derived from observed domain inputs; not a geographic or physical measurement.</small></>:<p>No admissible observation is available for this point.</p>}
        <Link href="/observatory">Inspect observations ↗</Link><Link href="/cases/new">+ New project</Link><button type="button" onClick={()=>{setProbePoint(null);setProbe(null)}}>Close reading</button>
      </div>}
      {!selectedVector&&selectedNativeDomain&&<div className="sfiFieldReading sfiNativeDomainReading">
        <h2>{domainLabel(selectedNativeDomain.domain)}</h2>
        <p>{selectedNativeDomain.sourceCount?'Native source context available. Contours represent distinct retrieved source records, not pressure or the measured magnitude of this domain.':selectedNativeDomain.registeredSourceCount?'A source is registered, but no qualified native context was returned by the current read.':'No source is registered for this domain in the current public panel. Its conditions remain unobserved.'}</p>
        <p>{selectedNativeDomain.sourceCount}/{selectedNativeDomain.registeredSourceCount} registered sources represented · Pressure and dynamics not admitted.</p><small>Domain hue is withheld: WorldSpect’s ten categories are not canonically mapped to the six SFT Annex A1 families.</small>
        {selectedNativeDomain.sources.map(source=><details key={source.sourceId}><summary>{source.metric}</summary><NativeSourceDetails source={source}/></details>)}
        <SftGrammarLegend/><Link href="/observatory">Inspect world observations ↗</Link><button type="button" onClick={()=>select(null)}>Close reading</button>
      </div>}
      {selectedVector&&<div className="sfiFieldReading">
        <h2>{domainLabel(selectedVector.domain)}</h2>
        <p>{selectedSignal?'The recent observations differ from their comparable baseline. This is a reason to investigate, not a diagnosis or prediction.':'This is the latest recorded composite of available sources. Its value alone does not establish that conditions are improving or worsening.'}</p><details><summary>Measurements and their limits</summary><dl><div><dt>Value</dt><dd>{selectedVector.value.toFixed(3)}</dd></div><div><dt>Sources</dt><dd>{selectedVector.source_count}</dd></div><div><dt>Trust index</dt><dd>{selectedVector.trust.toFixed(3)}</dd></div><div><dt>Persistence</dt><dd>{selectedVector.persistence.toFixed(3)}</dd></div><div><dt>Volatility</dt><dd>{selectedVector.volatility.toFixed(3)}</dd></div><div><dt>Degradation</dt><dd>{selectedVector.degradation.toFixed(3)}</dd></div></dl></details>
        {selectedSignal&&<div className="sfiSignalDetail"><small>DERIVED TEMPORAL CANDIDATE</small><p>{selectedSignal.delta>0?'Above':'Below'} the recent comparable baseline · {selectedSignal.state==='REPEATED_DEVIATION'?'repeated change':'change'}. This suggests a question for investigation, not an explanation.</p><small>{selectedSignal.sampleCount} comparable snapshots · from {selectedSignal.windowStart.slice(0,10)}. Sources: {selectedSignal.sourceIds.join(', ')}</small></div>}
        {selectedVector.domain==='AFFECTIVE'&&<small>World-level proxy, not measured individual affect.</small>}
        <Link href="/observatory?lens=world-vector">Inspect sources and observation ↗</Link><button type="button" onClick={()=>select(null)}>Close reading</button>
      </div>}
    </aside>}
    {!identityGate&&<div className="sfiWorldOutside">
      <div className="sfiOutsideIcons"><button type="button" title="World conditions" aria-label="World conditions" aria-expanded={outside==='world'} onClick={()=>setOutside(v=>v==='world'?null:'world')}>◎</button>{signedIn&&<button type="button" title="Projects and agents" aria-label="Projects and agents" aria-expanded={outside==='work'} onClick={()=>setOutside(v=>v==='work'?null:'work')}>⌘</button>}{sovereign&&<button type="button" title="Reports and activity" aria-label="Reports and activity" aria-expanded={outside==='records'} onClick={()=>setOutside(v=>v==='records'?null:'records')}>≡</button>}</div>
      {outside&&<div className="sfiWorldOutsideMenu">
        {outside==='world'?<><SftGrammarLegend/><Link href="/observatory">World conditions</Link><Link href="/observatory/reports">Published observations</Link>{nativeTopography.domains.map(domain=><button key={domain.domain} onClick={()=>{setSignalOpen(false);setProbePoint(null);setProbe(null);select(domain.domain);setOutside(null)}}>{domainLabel(domain.domain)} · {active.some(v=>v.domain===domain.domain)?'admitted snapshot':domain.sourceCount?`${domain.sourceCount} sources`:domain.registeredSourceCount?'awaiting source':'unobserved'}</button>)}</>:outside==='work'?<><Link href="/reality-chain">Projects, tasks and evidence</Link><Link href="/method-lab">Investigations and hypotheses</Link><Link href="/governance">Agents and their work</Link>{sovereign&&<Link href="/root">Institutional connections</Link>}</>:<><Link href="/root?view=reports">Reports and client research</Link><Link href="/root?view=activity">SFI and agent activity</Link><Link href="/twin/learning">Learning and returns</Link><Link href="/root/evidence-review">Evidence and reconstruction</Link><Link href="/root/discovery">External discovery</Link></>}
      </div>}
    </div>}
    {signedIn&&home&&<section className="sfiFieldProjects" data-collapsed={projectsCollapsed} aria-label="Your recorded projects and tasks">
      <header><strong>Your field</strong><button type="button" title={projectsCollapsed?"Expand your field":"Minimize your field"} aria-label={projectsCollapsed?"Expand your field":"Minimize your field"} aria-expanded={!projectsCollapsed} aria-controls="sfi-your-field-content" onClick={()=>setProjectsCollapsed(v=>!v)}>{projectsCollapsed?"▴":"−"}</button><Link href="/cases/new" aria-label="New project" title="New project">+</Link><Link href="/method-lab" title="Laboratory">L</Link><Link href={sovereign?'/root':'/governance'} title="Agent actions">A</Link><Link href={sovereign?'/root?view=activity':'/reality-chain'} title="Activity and records">B</Link></header>
      <div id="sfi-your-field-content" hidden={projectsCollapsed}>
      {indexError?<p>Projects could not be read. <Link href="/reality-chain">Open work area ↗</Link></p>:!visibleIndex?<p>Reading your projects…</p>:<>
      {!visibleIndex.projects.length&&!visibleIndex.tasks.length&&<p>No projects or tasks recorded. Create a project to begin.</p>}
      <small>{topology.nodes.length} records · {topology.links.length} recorded links. Nested nodes follow declared membership. World pressure effects require independently validated case-domain measurements.</small>
      {visibleIndex.warnings.map(w=><p key={w} role="status">{w}</p>)}
      {workNode&&<div className="sfiWorkSelection"><strong>{workNode.label}</strong><small>{workNode.kind} · {workNode.status.toLowerCase().replaceAll('_',' ')}</small>{workNode.description&&<p>{workNode.description}</p>}{workNode.id===principalWork?.id&&<p>Institutional world domain · {institutionDomain?.sourceCount?institutionDomain.sourceCount+' native source receipts':'no admitted native context'}.</p>}{workCoverage!==null&&<small>Local modeled source coverage: {workCoverage.toFixed(3)} · not case pressure.</small>}<p>{related.length?related.map(l=>l.label+' → '+(topology.nodes.find(n=>n.id===(l.source===workSelected?l.target:l.source))?.label??'Linked record')).join(' · '):'No recorded connection in this view.'}</p>{workNode.href&&<Link href={workNode.href}>Open record ↗</Link>}<button onClick={()=>setWorkSelected(null)}>Close</button></div>}
      <div className="sfiProjectTopology">
      {[...new Map([...visibleIndex.institutional,...visibleIndex.personal].map(a=>[a.id,a])).values()].map(a=><button className="sfiStandaloneTask" key={a.id} type="button" onClick={()=>chooseWork('attractor:'+a.id)}><i/> {a.attractor_key==='SFI-INSTITUTIONAL-ATTRACTOR-001'?'SFI':a.label} · declared attractor</button>)}
{visibleIndex.projects.map(p=><section key={p.id} className="sfiProjectBranch" data-selected={fieldProject===p.id}>
        <button type="button" onClick={()=>{setFieldProject(v=>v===p.id?null:p.id);chooseWork(topology.nodes.some(n=>n.id==='project:'+p.id)?'project:'+p.id:'attractor:'+p.attractorRef?.id)}} aria-expanded={fieldProject===p.id}><i/>{p.name}</button>
        {fieldProject===p.id&&<div className="sfiProjectActions"><Link href={'/reality-chain?project='+encodeURIComponent(p.id)}>Open</Link>{p.status==='ACTIVE'&&<Link href={'/cases/new?project='+encodeURIComponent(p.id)}>+ Task</Link>}{sovereign&&<Link href={'/root?mission='+encodeURIComponent('PROJECT:'+p.id)} title="Inspect authorized agents and conditions">A</Link>}</div>}
        <div className="sfiTaskBranches">{visibleIndex.tasks.filter(t=>t.projectId===p.id).map(t=><button className="sfiStandaloneTask" key={t.id} type="button" onClick={()=>chooseWork('case:'+t.id)} title={t.scope}><i/>{projectCaseLabel(t).title}<small>{t.status.toLowerCase().replaceAll('_',' ')}</small></button>)}</div>
      </section>)}
      {topology.unassigned.length>0&&<details><summary>{topology.unassigned.length} cases need an attractor assignment (not plotted)</summary>{topology.unassigned.map(t=><Link key={t.id} href={'/reality-chain?case='+encodeURIComponent(t.id)}>{projectCaseLabel(t).title}</Link>)}</details>}</div>
      </>}
      {projectSelection&&<small>Recorded links only · project effect on the world is not inferred.</small>}
      </div>
    </section>}
    {path==='/reality-chain' &&projectFocus&&<div className="sfiFieldProjectFocus" aria-label="Project in focus"><small>PROJECT IN FOCUS</small><strong>{projectFocus.project}</strong>{projectFocus.task&&<span>{projectFocus.task}</span>}{projectFocus.cutoff&&<small>Case as of {projectFocus.cutoff}</small>}<small>Current world context · project effect not inferred</small></div>}
    {!identityGate&&<nav className="sfiFieldNav" aria-label="Institutional navigation">
      {nav&&<div className="sfiFieldSubnav" id="sfi-field-subnav"><h2>{nav.label}</h2>{nav.links.map(({label,href})=><Link key={href} href={href} prefetch={false} aria-current={currentFunction?.href===href?'page':undefined} onClick={()=>setMenu(null)}>{label}<span aria-hidden="true">↗</span></Link>)}{nav.label==='Access'&&signedIn&&<form action="/logout" method="post"><button type="submit">Sign out</button></form>}</div>}
      <div className="sfiFieldRail"><Link href="/" aria-current={home?'page':undefined}><i/>Field</Link>{groups.map(item=><button type="button" key={item.label} onClick={()=>setMenu(menu===item.label?null:item.label)} onKeyDown={e=>{if(e.key==='Escape')setMenu(null)}} data-active={currentFunction?.group===item.label} aria-expanded={menu===item.label} aria-controls={menu===item.label?'sfi-field-subnav':undefined}><i/>{item.label}</button>)}</div>
    </nav>}
    <footer className="sfiDayHud">
      <span>{clock}</span>
      {snapshot&&<span>OBS {new Date(snapshot.observed_at).toISOString().slice(0,16).replace('T',' ')} UTC · {active.length}/{WORLDSPECT_DOMAINS.length} DOMAINS</span>}
      <span>{active.length?'SFT S00 · SIMULATED FLOW · DERIVED POTENTIAL':domainCoverageCount?`${domainCoverageCount}/${WORLDSPECT_DOMAINS.length} DOMAINS · NATIVE SOURCE COVERAGE · PRESSURE WITHHELD`:'0 OBSERVED DOMAINS · DECLARED COORDINATE PLANE · NO MEASURED RELIEF OR PRESSURE'}</span>
      {home&&motionAllowed&&active.length>0&&<button type="button" onClick={()=>setPaused(p=>!p)} aria-pressed={paused}>{paused?'RESUME':'PAUSE'}</button>}
    </footer>
    {home||identityGate?<div className="sfiPageContent">{children}</div>:<section className="sfiWorkspacePanel" aria-label={currentFunction?.label??'Institutional workspace'}>
      <header className="sfiWorkspaceBar"><div><small>{viewGroup} / {currentFunction?.label??'Record'}</small>{purpose&&<><h1>{purpose[0]}</h1><p>{purpose[1]}</p></>}</div><Link href="/" aria-label="Return to full world field">Full field ↗</Link></header>
      <div ref={panel} className="sfiPageContent sfiWorkspaceReading">{children}</div>
    </section>}
    </div>
  </WorldFieldContext.Provider>;
}
