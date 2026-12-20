'use client';

import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { buildSystemicTopography, type TopographyMode } from '@/core/graph/systemicTopography';

type FieldNode={id:string;label:string;type:string;tone:string;shape:'circle'|'rounded'|'diamond'|'hex'|'triangle'|'ring'|'pill';x:number;y:number;radius:number;selected:boolean;showLabel?:boolean};
type FieldEdge={id:string;source:string;target:string;weight:number;selected:boolean;supportQualified:boolean};

export function RootCognitiveFieldPixi({nodes,edges,width,height,onSelect,topographyMode='OBJECT_DENSITY'}:{nodes:FieldNode[];edges:FieldEdge[];width:number;height:number;topographyMode?:TopographyMode;onSelect:(id:string)=>void}) {
  const host=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{
    if(!host.current) return;
    let disposed=false;
    const app=new Application();
    const mount=host.current;
    void (async()=>{
      await app.init({width,height,antialias:true,backgroundAlpha:0,resolution:Math.min(window.devicePixelRatio||1,2),autoDensity:true});
      if(disposed){app.destroy(true);return;}
      mount.replaceChildren(app.canvas);
      app.canvas.style.width='100%'; app.canvas.style.height='100%'; app.canvas.style.display='block';

      const world=new Container();
      app.stage.addChild(world);
      const terrainLayer=new Graphics();
      const edgeLayer=new Graphics();
      const nodeLayer=new Container();
      terrainLayer.eventMode='none';edgeLayer.eventMode='none';
      world.addChild(terrainLayer,edgeLayer,nodeLayer);

      const state=new Map(nodes.map(n=>[n.id,{...n,tx:n.x,ty:n.y,vx:0,vy:0}]));
      // The terrain is recomputed from the same displayed node coordinates and
      // admitted relation subset; it is never an imported map or a simulated physical field.
      let lastTerrainAt=0;
      const terrainPositions=new Map<string,{x:number;y:number}>();
      function redrawTerrain(){
        terrainLayer.clear();
        const terrain=buildSystemicTopography([...state.values()],edges,width,height,topographyMode);
        for(const [index,contour] of terrain.contours.entries()){
          if(!contour.segments.length)continue;
          for(const segment of contour.segments){
            terrainLayer.moveTo(segment[0],segment[1]).lineTo(segment[2],segment[3]);
          }
          // Dark navy base; thin cool contour lines and restrained warm summits.
          terrainLayer.stroke({color:index>=6?0xB9A77C:0x6389AD,width:index%3===0?1.05:.65,alpha:index>=6?.43:.24+index*.02});
        }
        terrainPositions.clear();
        for(const n of state.values())terrainPositions.set(n.id,{x:n.x,y:n.y});
        lastTerrainAt=performance.now();
        mount.dataset.topographyState=terrain.state;
      }
      redrawTerrain();
      const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const bendSigns=new Map(edges.map(edge=>[edge.id,edge.id.split('').reduce((sum,ch)=>sum+ch.charCodeAt(0),0)%2===0?1:-1]));
      const glyphs=new Map<string,{g:Graphics;t:Text}>();
      for(const n of nodes){
        const g=new Graphics();
        const r=n.radius+(n.selected?4:0);
        // Layered halos follow the actual glyph tone, never independent decorative nodes.
        g.circle(0,0,r+17).fill({color:n.tone,alpha:n.selected?.07:.025});
        g.circle(0,0,r+10).fill({color:n.tone,alpha:n.selected?.12:.045});
        g.circle(0,0,r+5).fill({color:n.tone,alpha:n.selected?.18:.09});
        // Human-scale target: visual density may stay high without forcing pixel-perfect clicking.
        g.circle(0,0,Math.max(18,r+10)).fill({color:0xffffff,alpha:.001});
        if(n.shape==='diamond') g.poly([0,-r,r,0,0,r,-r,0]).fill({color:n.tone,alpha:n.selected?.95:.82});
        else if(n.shape==='hex') g.poly([-r*.86,-r*.5,0,-r,r*.86,-r*.5,r*.86,r*.5,0,r,-r*.86,r*.5]).fill({color:n.tone,alpha:n.selected?.95:.82});
        else if(n.shape==='triangle') g.poly([0,-r,r,r,-r,r]).fill({color:n.tone,alpha:n.selected?.95:.82});
        else if(n.shape==='rounded') g.roundRect(-r,-r,r*2,r*2,Math.max(2,r*.32)).fill({color:n.tone,alpha:n.selected?.95:.82});
        else if(n.shape==='pill') g.roundRect(-r*1.45,-r*.72,r*2.9,r*1.44,r).fill({color:n.tone,alpha:n.selected?.95:.82});
        else if(n.shape==='ring') g.circle(0,0,r).stroke({color:n.tone,width:Math.max(2,r*.28),alpha:n.selected?.95:.82});
        else g.circle(0,0,r).fill({color:n.tone,alpha:n.selected?.95:.82});
        g.circle(0,0,r+4).stroke({color:n.tone,width:n.selected?2:.75,alpha:n.selected?.85:.42});
        g.circle(0,0,r+10).stroke({color:0xe8c987,width:n.selected?1.4:.45,alpha:n.selected?.65:.12});
        g.eventMode='static';
        g.cursor='pointer';
        g.on('pointerover',()=>{g.scale.set(n.selected?1.08:1.16);});
        g.on('pointerout',()=>{g.scale.set(1);});
        g.on('pointertap',()=>onSelect(n.id));
        const t=new Text({text:n.label,style:{fontFamily:'Georgia,Times New Roman,serif',fontSize:13,fill:0xf3ead8}});
        t.alpha=n.selected?1:.88; t.x=r+7; t.y=-9;
        const group=new Container(); group.addChild(g,t); nodeLayer.addChild(group);
        glyphs.set(n.id,{g:group as unknown as Graphics,t});
      }

      let zoom=1;
      let panX=0,panY=0;
      const applyCamera=()=>{world.scale.set(zoom);world.position.set(panX,panY);};
      applyCamera();
      let frameRequired=true;
      const wheel=(ev:WheelEvent)=>{
        ev.preventDefault();
        const rect=app.canvas.getBoundingClientRect();
        const mx=(ev.clientX-rect.left)*(width/rect.width), my=(ev.clientY-rect.top)*(height/rect.height);
        const beforeX=(mx-panX)/zoom,beforeY=(my-panY)/zoom;
        zoom=Math.max(.42,Math.min(4.5,zoom*Math.exp(-ev.deltaY*.0012)));
        panX=mx-beforeX*zoom; panY=my-beforeY*zoom; applyCamera(); frameRequired=true;
      };
      app.canvas.addEventListener('wheel',wheel,{passive:false});

      app.ticker.add(()=>{
        if(reducedMotion&&!frameRequired)return;
        frameRequired=false;
        const byId=state;
        if(!reducedMotion){
        for(const e of edges){
          const a=byId.get(e.source),b=byId.get(e.target); if(!a||!b) continue;
          const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy));
          const desired=88+(1-Math.max(0,Math.min(1,e.weight||0)))*115;
          const force=(d-desired)*(.00055+.0011*Math.max(0,Math.min(1,e.weight||0)));
          a.vx+=dx/d*force;a.vy+=dy/d*force;b.vx-=dx/d*force;b.vy-=dy/d*force;
        }
        // Coarse collision/repulsion keeps dense canonical fields selectable without erasing density.
        const cellSize=34;
        const buckets=new Map<string,any[]>();
        for(const n of state.values()){
          const key=`${Math.floor(n.x/cellSize)}:${Math.floor(n.y/cellSize)}`;
          const bucket=buckets.get(key)??[];
          bucket.push(n as any);buckets.set(key,bucket as any);
        }
        for(const n of state.values()){
          const cx=Math.floor(n.x/cellSize),cy=Math.floor(n.y/cellSize);
          for(let gx=cx-1;gx<=cx+1;gx+=1)for(let gy=cy-1;gy<=cy+1;gy+=1){
            const bucket=buckets.get(`${gx}:${gy}`)??[];
            for(const other of bucket as any[]){
              if(other.id===n.id)continue;
              const dx=n.x-other.x,dy=n.y-other.y;
              const distance=Math.max(.001,Math.hypot(dx,dy));
              const minDistance=18+n.radius+other.radius;
              if(distance<minDistance){
                const push=(minDistance-distance)*.006;
                n.vx+=dx/distance*push;n.vy+=dy/distance*push;
              }
            }
          }
          n.vx+=(n.tx-n.x)*.006;n.vy+=(n.ty-n.y)*.006;
          n.vx*=.91;n.vy*=.91;
          n.x=Math.max(24,Math.min(width-24,n.x+n.vx));
          n.y=Math.max(24,Math.min(height-24,n.y+n.vy));
        }
        if(topographyMode!=='OFF'&&performance.now()-lastTerrainAt>400&&[...state.values()].some(n=>{
          const prev=terrainPositions.get(n.id);
          return !prev||Math.hypot(n.x-prev.x,n.y-prev.y)>5;
        }))redrawTerrain();
        }
        edgeLayer.clear();
        const detail=zoom>.72;
        for(const e of edges){
          const a=state.get(e.source),b=state.get(e.target); if(!a||!b) continue;
          const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy));
          // Curvature is layout only; no arrow, propagation, or direction is inferred.
          const sign=bendSigns.get(e.id)??1;
          const bend=Math.min(32,d*.12)*sign;
          const cx=(a.x+b.x)/2-dy/d*bend,cy=(a.y+b.y)/2+dx/d*bend;
          const tone=e.selected?0xF3D392:e.supportQualified?0xC9A45C:0x658BB0;
          const weight=Number.isFinite(e.weight)?Math.max(0,Math.min(1,e.weight)):0;
          const lineWidth=(e.selected?1.8:.45+weight*.8)/zoom;
          if(e.selected||e.supportQualified)edgeLayer.moveTo(a.x,a.y).quadraticCurveTo(cx,cy,b.x,b.y).stroke({color:tone,width:lineWidth+3/zoom,alpha:e.selected?.17:.055});
          edgeLayer.moveTo(a.x,a.y).quadraticCurveTo(cx,cy,b.x,b.y).stroke({color:tone,width:lineWidth,alpha:detail?(e.selected?.95:e.supportQualified?.58:.26):.15});
        }
        for(const n of state.values()){
          const item=glyphs.get(n.id);if(!item)continue;
          (item.g as any).position.set(n.x,n.y);
          item.t.visible=zoom>1.75||n.selected||(Boolean(n.showLabel)&&zoom>=.9);
          item.t.scale.set(1/Math.max(1,zoom*.72));
        }
      });
      mount.dataset.semanticZoom='active';
    })();
    return()=>{disposed=true;try{app.destroy(true,{children:true});}catch{}};
  },[nodes,edges,width,height,onSelect,topographyMode]);
  return <div ref={host} className="rootCognitivePixi" data-systemic-topography="SFI-SYSTEMIC-TOPOGRAPHY-1.0" aria-label="System Friction Institute cognitive field"/>;
}
