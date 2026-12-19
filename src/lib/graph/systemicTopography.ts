/** Presentation-only topography of the admitted, filtered graph layout.
 * A contour is not a measurement of physical space, causality, or system friction.
 * Mass is one unit per visible object or one unit per provenance-qualified relation.
 * Bilinear deposition + a truncated, normalized Gaussian kernel smooth that mass
 * in layout coordinates. Relative levels are calibrated to this view's own peak.
 */
export type TopographyMode='OBJECT_DENSITY'|'QUALIFIED_RELATION_DENSITY'|'OFF';
export type TopographyNode={id:string;x:number;y:number};
export type TopographyEdge={source:string;target:string;supportQualified:boolean};
export type ContourSegment=readonly [number,number,number,number];
export type TopographyContour={fraction:number;value:number;segments:ContourSegment[]};
export type SystemicTopography={
  mode:TopographyMode;
  state:'DERIVED'|'NO_REPRESENTED_INPUT'|'OFF';
  sampleMass:number;
  peak:number|null;
  columns:number;rows:number;
  width:number;height:number;
  values:Float64Array;
  contours:TopographyContour[];
};
export const TOPOGRAPHY_LEVELS=[.12,.2,.30,.42,.55,.68,.82,.94] as const;
const COLUMNS=80, ROWS=48, SIGMA=2.6;
const RADIUS=Math.ceil(SIGMA*3);
const KERNEL=Array.from({length:2*RADIUS+1},(_,i)=>Math.exp(-.5*((i-RADIUS)/SIGMA)**2));
function clamp(v:number,lo:number,hi:number){return Math.min(hi,Math.max(lo,v));}

function smooth(input:Float64Array,cols:number,rows:number,axis:'X'|'Y'){
  const output=new Float64Array(input.length);
  // Forward-distribute each cell's mass; renormalize truncated boundary kernels.
  // The finite view keeps mass instead of treating outside pixels as observed zeros.
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const value=input[y*cols+x];
    if(value===0)continue;
    const center=axis==='X'?x:y;
    const size=axis==='X'?cols:rows;
    const start=Math.max(-RADIUS,-center),end=Math.min(RADIUS,size-1-center);
    let total=0;for(let d=start;d<=end;d++)total+=KERNEL[d+RADIUS];
    for(let d=start;d<=end;d++) {
      const index=axis==='X'?y*cols+x+d:(y+d)*cols+x;
      output[index]+=value*KERNEL[d+RADIUS]/total;
    }
  }
  return output;
}
type Vertex=readonly [number,number,number];
function triangleContour(vertices:readonly [Vertex,Vertex,Vertex],level:number):ContourSegment|null {
  // Marching triangles: a fixed split avoids ambiguous saddle-cell routing.
  const points:Array<readonly [number,number]>=[];
  for(let i=0;i<3;i++){
    const a=vertices[i],b=vertices[(i+1)%3];
    if((a[2]>=level)===(b[2]>=level))continue;
    const t=(level-a[2])/(b[2]-a[2]);
    points.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
  }
  if(points.length!==2)return null;
  const [a,b]=points;
  return Math.hypot(a[0]-b[0],a[1]-b[1])>1e-8?[a[0],a[1],b[0],b[1]]:null;
}
export function buildSystemicTopography(
  nodes:readonly TopographyNode[],edges:readonly TopographyEdge[],
  width:number,height:number,mode:TopographyMode,
):SystemicTopography {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('TOPOGRAPHY_INVALID_LAYOUT');
  const columns=COLUMNS,rows=ROWS;
  const bins=new Float64Array(columns*rows);
  const basis={mode,columns,rows,width,height};
  if(mode==='OFF')return {...basis,state:'OFF',sampleMass:0,peak:null,values:bins,contours:[]};
  const byId=new Map<string,TopographyNode>();
  for(const node of nodes)if(node.id&&Number.isFinite(node.x)&&Number.isFinite(node.y)&&!byId.has(node.id))byId.set(node.id,node);
  let sampleMass=0;
  function deposit(x:number,y:number,mass:number){
    const gx=clamp(x/width*(columns-1),0,columns-1),gy=clamp(y/height*(rows-1),0,rows-1);
    const left=Math.floor(gx),top=Math.floor(gy),right=Math.min(columns-1,left+1),bottom=Math.min(rows-1,top+1);
    const fx=gx-left,fy=gy-top;
    bins[top*columns+left]+=mass*(1-fx)*(1-fy);
    bins[top*columns+right]+=mass*fx*(1-fy);
    bins[bottom*columns+left]+=mass*(1-fx)*fy;
    bins[bottom*columns+right]+=mass*fx*fy;
  }
  if(mode==='OBJECT_DENSITY'){
    for(const n of byId.values()){deposit(n.x,n.y,1);sampleMass++;}
  }else{
    for(const edge of edges){
      if(!edge.supportQualified)continue;
      const a=byId.get(edge.source),b=byId.get(edge.target);
      if(!a||!b)continue;
      // One unit per relation, distributed over its endpoint-to-endpoint chord.
      // Long lines do not acquire more total mass than short ones.
      const steps=clamp(Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/Math.min(width,height)*24),2,24);
      for(let i=0;i<steps;i++){
        const t=(i+.5)/steps;
        deposit(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,1/steps);
      }
      sampleMass++;
    }
  }
  if(!sampleMass)return {...basis,state:'NO_REPRESENTED_INPUT',sampleMass,peak:null,values:bins,contours:[]};
  const values=smooth(smooth(bins,columns,rows,'X'),columns,rows,'Y');
  let peak=0;for(const v of values)peak=Math.max(peak,v);
  if(!(peak>0))return {...basis,state:'NO_REPRESENTED_INPUT',sampleMass:0,peak:null,values,contours:[]};
  const dx=width/(columns-1),dy=height/(rows-1);
  const contours=TOPOGRAPHY_LEVELS.map(fraction=>{
    const value=fraction*peak,segments:ContourSegment[]=[];
    for(let y=0;y<rows-1;y++)for(let x=0;x<columns-1;x++){
      const a:Vertex=[x*dx,y*dy,values[y*columns+x]];
      const b:Vertex=[(x+1)*dx,y*dy,values[y*columns+x+1]];
      const c:Vertex=[(x+1)*dx,(y+1)*dy,values[(y+1)*columns+x+1]];
      const d:Vertex=[x*dx,(y+1)*dy,values[(y+1)*columns+x]];
      for(const triangle of [[a,b,c],[a,c,d]] as const){
        const segment=triangleContour(triangle,value);if(segment)segments.push(segment);
      }
    }
    return {fraction,value,segments};
  });
  return {...basis,state:'DERIVED',sampleMass,peak,values,contours};
}
