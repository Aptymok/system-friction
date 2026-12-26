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

/** Same SFT source grammar for the canvas legend and read-only node marks. */
export function SftVisualMark({status}:{status:string}){
 const state=Object.hasOwn(SFT_VISUAL_GRAMMAR,status)?status as SftVisualStatus:'UNKNOWN';
 const sample=SFT_VISUAL_GRAMMAR[state];
 return <svg aria-hidden="true" data-epistemic={state} width="65" height="14" viewBox="0 0 65 14">
 {state==='BLOCKED'?<><path d="M2 7 H40" stroke={sample.darkColor} strokeWidth={sample.width}/><path d="M40 2 V12" stroke={sample.darkColor} strokeWidth="1.8"/><path d="M46 7 H63" stroke={sample.darkColor} strokeDasharray=".3 2"/></>:state==='CONTRADICTED'?<><path d="M2 2 L63 12 M2 12 L63 2" stroke={sample.darkColor} strokeWidth={sample.width}/></>:Array.from({length:sample.threads},(_,i)=><path key={i} d="M2 7 H63" transform={'translate(0 '+((i-(sample.threads-1)/2)*(state==='UNKNOWN'?1.25:3.1))+')'} fill="none" stroke={sample.darkColor} strokeWidth={sample.width} strokeDasharray={sample.dash.length?sample.dash.join(' '):undefined}/>)}
 </svg>;
}
