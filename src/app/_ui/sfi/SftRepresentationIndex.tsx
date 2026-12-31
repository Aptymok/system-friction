'use client';
import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import Link from 'next/link';
import {useId,useRef,useState} from 'react';

type Surface='FIELD'|'WORLD'|'CHAIN'|'TIMELINE'|'CONDITIONAL'|'LAB'|'STUDIO'|'REPOSITORY';
type Disposition='EXISTING_VISUAL'|'CONTEXT_ONLY'|'CONDITIONAL'|'UNAVAILABLE';
type Subfigure={id:string;title:string};
type Representation={page:number;id:string;title:string;type:Disposition;surface:Surface;boundary:string;subfigures?:readonly Subfigure[]};
const enumerate=(prefix:string,titles:readonly string[],start=1,pad=0):Subfigure[]=>titles.map((title,i)=>({id:prefix+String(i+start).padStart(pad,'0'),title}));
const make=(page:number,id:string,title:string,type:Disposition,surface:Surface,boundary:string,subfigures?:Subfigure[]):Representation=>({page,id,title,type,surface,boundary,...(subfigures?{subfigures}:{})});
const X='EXISTING_VISUAL',C='CONTEXT_ONLY',Q='CONDITIONAL',U='UNAVAILABLE';
// Indexed against the authorized SFT-0.3 manuscript, SHA256
// 77e4ff96f6aedeec283d906a6e732d069921238b9e1d200a88fb8d13593e425f.
// Descriptive titles in English, not copies of figures or a public manuscript.
// Status classifies the native reading surface, NOT a live measurement or
// an experimental result. The original conceptual diagrams below add no data.
export const SFT_REPRESENTATIONS:readonly Representation[]=[
 make(1,'COVER','Field and reference origin',X,'FIELD','The gold field coordinate reference is a declared origin, not measured pressure.'),
 make(2,'N00','Relational field',X,'FIELD','Conceptual nodes are available; physical viscosity is not measured.'),
 make(3,'S00','Epistemic line grammar',X,'WORLD','Existing legend separates line status from quantity and domain hue.',enumerate('S00-', ['Observed','Declared','Derived','Inferred','Hypothesized','Simulated','Unknown','Not observed','Blocked','Contradicted'])),
 make(4,'S01','Typed relation layers',C,'CHAIN','Recorded link classes only; layered topology requires typed source relations.'),
 make(5,'S02','Endpoint, history and trajectory',C,'TIMELINE','Registered clocks are available. Trajectory thickness requires independently measured cumulative load.'),
 make(6,'S03','Drag field and path cost',U,'LAB','Requires measured path, independent cost and native units; contours cannot substitute for drag.'),
 make(7,'S04','Transfer and redistribution',Q,'LAB','Requires matched source and recipient, boundary, capacity, units and independent service outcome.'),
 make(8,'S05','Recovery, reserve and stable output',Q,'LAB','Requires actual reserve, functional threshold and timed service return.'),
 make(9,'S06','Separate quantity families',C,'LAB','Thermodynamic, information, operational and relational quantities must retain distinct units.'),
 make(10,'S05b','Frozen inscription and observer',C,'CHAIN','Inspect retained chain, hashes, declared scope and missing relations.'),
 make(11,'S06b','Origin and evolving derivatives',C,'CHAIN','Requires identifiable revisions; pre-record history remains unknown.'),
 make(12,'S07b','Nonadjacent moment relations',C,'TIMELINE','Only explicitly recorded relations and clocks; no inferred material trajectory.'),
 make(13,'S08b','Recognized possibilities and observer',U,'LAB','Observer controls choose a reading, not a measured set of recognized possibilities.'),
 make(14,'S09b','Experience and material history',U,'STUDIO','Separate registered material from a measured participant outcome; consent required.'),
 make(15,'S10a','Conditional reconstructed paths',Q,'CONDITIONAL','Existing conditional hypotheses are alternatives, not events that occurred.'),
 make(16,'S10b','Integration without rewriting',C,'CHAIN','Preserve original identity; changes to observer require a separate contrast.'),
 make(17,'S11b','Actual, possible and feasible sets',U,'LAB','Requires recognized alternatives, feasibility, costs and authority.'),
 make(18,'S12a','Narrative and counternarrative',U,'STUDIO','Requires declared framing and independent outcome; not inferred from story.'),
 make(19,'S12b','Adversarial narrative checks',U,'LAB','Requires actual independent contrast and outcomes; manuscript paths are conceptual.',enumerate('S12b-',['Unverified assumptions','Omissions','Others’ agency','Alternative narrative','Order permutation','Translation','Prediction','Return'])),
 make(20,'S13','Instrument roles and independent validation',C,'LAB','Instrument role registry is not evidence of independent calibration.'),
 make(21,'S14','State versus state plus history',Q,'LAB','Render only matched actual predictions, reference, units, holdout and uncertainty.'),
 make(22,'S15a','Operational hypotheses H1–H8',Q,'LAB','Unfrozen hypotheses; individual evidence and falsifiers remain separate.',enumerate('H',['Predictive history','Independent operational load','Multinode redistribution','Cross-scale correspondence','Recovery latency','Dynamic homeostasis','Scale non-equivalence','Agency and trajectory selection'])),
 make(23,'S15b','Archive hypotheses H9–H13',Q,'LAB','Separate documentary controls from empirical outcomes; no validation transfers automatically.',enumerate('H',['Relational preservation','Original versus reconstruction','Integration without rewriting','Noncontiguous moments','Narration and recognized options'],9)),
 make(24,'S16','Calibration simulation panels',Q,'LAB','Requires executed simulation and seed/configuration; no measured-world inference.',enumerate('S16-',['Null system','Injected memory','History ablation','Permutation','Window sensitivity'])),
 make(25,'S16b','Simulation error and window sensitivity',Q,'LAB','Simulated manuscript illustration cannot be relabeled as actual field evidence.'),
 make(26,'S17','Research admission gates',C,'LAB','A gate depends on verified prerequisites, not advancement by time.',enumerate('G',['Specification','Synthetic calibration','Independent operational measurement','Enriched baseline contrast','Redistribution contrast','Scale evaluation','Independent replication'])),
 make(27,'S18','Scope and falsifiability',U,'LAB','Conceptual relationship; no empirical rank or universal scale established.'),
 make(28,'S19','Path-dependent operational cost',Q,'LAB','Requires matched endpoint and present state, complete path measurements and controls.'),
 make(29,'S20','Responses across scales',Q,'LAB','Requires typed scales, matched boundaries, independent observations and lag.'),
 make(30,'S21','Archive contrasts and confusion matrix',Q,'LAB','Documentary provenance classification and observer outcomes are distinct; no fabricated matrix.'),
 make(31,'S22','Revisions and rework',C,'TIMELINE','Recorded revisions and clocks only; actual rework cost requires measurement.'),
 make(32,'S23','Explicit falsification criteria',Q,'LAB','Proposed thresholds remain distinct from frozen criteria and actual tests.',enumerate('K',['History gain','Operational load difference','Redistribution replication','Archive provenance accuracy','Observer displacement relative to placebo'])),
 make(33,'S24','Research levels',C,'REPOSITORY','Declared research plan, not achieved validation stages.',enumerate('L',['Level 0','Level 1','Level 2','Level 3','Level 4'],0)),
 make(34,'S25','Applicability boundary',C,'REPOSITORY','Declared scope and limitations; no extrapolated universal claim.'),
 make(35,'S26','Research program',C,'REPOSITORY','Convergence is a proposed investigation, not a measured result.'),
 make(36,'S27','Continuity and field reference',X,'FIELD','Existing conceptual reference is not attainment or verified influence.'),
 make(37,'AP','Epistemic guardrails',C,'REPOSITORY','Declared rules, with actual admission and authority checks required.'),
 make(38,'PP1','Reality Passport seal and index',C,'CHAIN','Retained record and evidence scope; an icon is not a signature.'),
 make(39,'PP2','Machine-readable lineage',C,'CHAIN','Linked revisions, clocks and hashes; no retroactive rewrite.'),
 make(40,'A1/P1','Transmission residual',Q,'LAB','Requires comparable expected and observed series with frozen baseline and uncertainty.'),
 make(41,'A1/P2','Directional transmission matrix',U,'WORLD','Six proposed families are not equivalent to ten current WorldSpect domains; qualify each directed edge.'),
 make(42,'A1/P3','Transmission chain and latency',Q,'CHAIN','Each stage requires a matched, timed source and declared edge; no automatic transmission inference.',enumerate('A1/P3-', ['Rain','Soil','Harvest','Logistics','Prices','Financial capacity','Conflict/protest'])),
 make(43,'A1/P4','Dyad tension residuals',U,'LAB','Requires separately standardized dimensions and independently supported baselines.',enumerate('T',['Excess transmission','Absent transmission','Anomalous latency','Redistribution','Broken coupling'])),
 make(44,'A1/P5','Vector catalog, first group',C,'WORLD','Palette and proposed variables, not frozen triggers or measured loads.',enumerate('V',['Precipitation and drought','Navigation water levels','Discrete physical events','Crop and yield','Outbreaks','Food and fertilizer prices','Energy','Bilateral trade','Financial cushions'],1,2)),
 make(45,'A1/P6','Vector catalog, second group',C,'WORLD','Requires native measures, source/date/license and thresholds; no inferred loads.',enumerate('V',['Maritime chokepoints','Port congestion and freight','Inventories','Conflict and protest','Trade restrictions','Diplomatic interactions','Narrative attention and tone','Forced migration'],10,2)),
 make(46,'A1/P7','Admission funnel and research questions',C,'WORLD','A source count is not eligibility; each source requires actual qualification.',enumerate('Q',Array.from({length:5},(_,i)=>'Research question '+(i+1)))),
 make(47,'A1/P8','Three longitudinal chains',Q,'CONDITIONAL','The 2010–2026 program is a proposed retrospective design; require aligned actual episodes.',enumerate('C',['Climate to food','Chokepoint to energy','Water to logistics and manufacturing'])),
 make(48,'A1/P9','Vector palette and scope limits',C,'REPOSITORY','Declared limits and domain palette; no canonical equivalence to current categories.'),
];
const DISPOSITION:Record<Disposition,string>={
 EXISTING_VISUAL:'Existing visual · conceptual',CONTEXT_ONLY:'Record context only',CONDITIONAL:'Conditional · verify native data',UNAVAILABLE:'Measured projection not established',
};
const SURFACES:Record<Exclude<Surface,'WORLD'>,{label:string;href:string|null;access:'public'|'signed'|'institutional'}>={
 FIELD:{label:'Current field',href:null,access:'public'},
 REPOSITORY:{label:'Research Hub · public programme',href:SFI_RESEARCH_HUB.programme,access:'public'},
 CHAIN:{label:'Reality Chain · Passport · Horizon',href:'/reality-chain',access:'signed'},
 TIMELINE:{label:'Registered timeline',href:'/timeline',access:'signed'},
 CONDITIONAL:{label:'Conditional trajectories',href:'/timeline#conditional-projection',access:'signed'},
 LAB:{label:'Method Lab',href:'/method-lab',access:'institutional'},
 STUDIO:{label:'Studio',href:'/studio',access:'institutional'},
};
type DiagramKind='field'|'layers'|'paths'|'drag'|'transfer'|'reserve'|'units'|'record'|'revision'|'moments'|'boundary'|'conditional'|'compare'|'gates'|'scales'|'matrix'|'transmission'|'grammar'|'experience'|'narratives'|'tests'|'simulation'|'vectors';
export const SFT_CONCEPTUAL_DIAGRAMS:Readonly<Record<string,DiagramKind>>={
 COVER:'field',N00:'field',S00:'grammar',S01:'layers',S02:'paths',S03:'drag',S04:'transfer',S05:'reserve',S06:'units',
 S05b:'record',S06b:'revision',S07b:'moments',S08b:'boundary',S09b:'experience',S10a:'conditional',S10b:'revision',S11b:'boundary',S12a:'narratives',S12b:'tests',
 S13:'compare',S14:'compare',S15a:'tests',S15b:'tests',S16:'simulation',S16b:'simulation',S17:'gates',S18:'compare',S19:'paths',S20:'scales',S21:'matrix',S22:'revision',S23:'tests',S24:'gates',S25:'boundary',S26:'compare',S27:'field',AP:'gates',
 PP1:'record',PP2:'revision','A1/P1':'transmission','A1/P2':'matrix','A1/P3':'transmission','A1/P4':'units','A1/P5':'vectors','A1/P6':'vectors','A1/P7':'gates','A1/P8':'transmission','A1/P9':'vectors',
};
const PAPER='#f0eadb',INK='#332b20',BLUE='#486e8e',GREEN='#658477',RED='#a04c48',GOLD='#a67d33',VIOLET='#82749f';
const axis='#8b8068';
const node=(x:number,y:number,color=INK,filled=false)=><circle key={x+':'+y} cx={x} cy={y} r={6} fill={filled?color:PAPER} stroke={color} strokeWidth="1.4"/>;
const txt=(x:number,y:number,label:string,color=INK,anchor:'start'|'middle'|'end'='start')=><text x={x} y={y} fill={color} textAnchor={anchor}>{label}</text>;
const line=(d:string,color=axis,dash?:string,width=1.4)=><path d={d} fill="none" stroke={color} strokeDasharray={dash} strokeWidth={width} strokeLinecap="round"/>;
const rect=(x:number,y:number,w:number,h:number,color=axis)=><rect x={x} y={y} width={w} height={h} fill={PAPER} stroke={color} />;
const titleByKind:Record<DiagramKind,string>={
 field:'Qualitative contour grammar; no physical force or pressure is calculated.',
 layers:'Separate relation layers and explicitly typed links; connector presence and strength require records.',
 paths:'Different paths may converge in a projected state; load and history remain separate observations.',
 drag:'Conceptual distortion and a path-cost question; this is not a fluid simulation or measured integral.',
 transfer:'Illustrative source-to-recipient paths; line width is not measured load or conservation.',
 reserve:'Schematic recovery and threshold; reserve and elapsed recovery time are not measured.',
 units:'Distinct quantity families cannot be added without a valid shared unit.',
 record:'A declared record boundary and retained relationship; icon is not a signature.',
 revision:'The original stays identifiable and later revisions do not rewrite it.',
 moments:'Only recorded temporal relations can connect moments; gaps remain gaps.',
 boundary:'Declared inside/outside boundary; feasible or recognized set is not measured.',
 conditional:'Dashed alternatives are possibilities, not actual events; no outcome has been inferred.',
 compare:'Independent outcome and matched comparator are prerequisites, not obtained performance.',
 gates:'Gate progression depends on admitted evidence; none is marked passed in this illustration.',
 scales:'Different boundaries may require separate measurements; no scale equivalence is inferred.',
 matrix:'Empty matrix cells are unobserved, not zero, and have no fabricated directed load.',
 transmission:'A proposed transmission chain or residual needs matched clocks, sources and uncertainty.',
 grammar:'Line styles indicate epistemic class, not measured quantity.',
 experience:'A registered material event does not establish an experienced outcome; keep observation and consent distinct.',
 narratives:'Alternative framings are hypotheses. They do not establish material history or a participant outcome.',
 tests:'Each declared hypothesis or countercheck requires its own independent evidence and an outcome. No test status is inferred.',
 simulation:'No executed seed, series or independent reference is available in this reading. The chart is deliberately empty, not a null result.',
 vectors:'The catalogue describes candidate vector families. No magnitude, threshold or native mapping is established.',
};
function Diagram({kind,item}:{kind:DiagramKind;item:Representation}){
 const id=useId(); let graphic:React.ReactNode;
 switch(kind){
  case 'field': graphic=<>{Array.from({length:15},(_,i)=>{const y=23+i*16;return <g key={i}>{line(`M15 ${y} C145 ${y} 112 ${y-26} 258 ${y-26} S425 ${y} 625 ${y}`,GOLD,'2 3',.85)}</g>})}<ellipse cx="200" cy="142" rx="30" ry="30" fill={PAPER} stroke={GOLD}/><ellipse cx="440" cy="142" rx="42" ry="42" fill={PAPER} stroke={GOLD} strokeDasharray="5 4"/>{node(200,142,INK,true)}{node(440,142,INK,true)}{line('M231 142 C285 100 365 180 397 142',RED,'5 5')}{txt(200,190,'Declared origin',INK,'middle')}{txt(440,195,'Relational context',INK,'middle')}</>;break;
  case 'layers': graphic=<>{[BLUE,GREEN,GOLD].map((c,i)=>{const y=28+i*86;return <g key={c}><polygon points={`38,${y+20} 442,${y} 580,${y+55} 160,${y+74}`} stroke={c} fill={c} fillOpacity=".075"/>{line(`M106 ${y+30}L230 ${y+23}L416 ${y+12}L407 ${y+47}L234 ${y+49}L106 ${y+30}M230 ${y+23}L407 ${y+47}`,c)}{[[106,y+30],[230,y+23],[416,y+12],[407,y+47],[234,y+49]].map(([x,yy])=>node(x!,yy!,c))}{txt(40,y+12,['Structural','Informational','Regulatory'][i]!,c)}</g>})}{line('M106 58V230',GOLD,'5 5')}{line('M230 51V223',BLUE,'5 5')}{line('M407 75V247',RED,'5 5')}{txt(590,109,'Typed',RED,'middle')}{txt(590,123,'links',RED,'middle')}</>;break;
  case 'paths': graphic=<>{line('M45 32V194H596')}{line('M57 63 C180 72 195 170 285 148 S424 62 584 111',BLUE,undefined,2)}{line('M57 153 C172 251 235 33 342 67 S461 142 584 111',RED,'6 4',2.8)}{node(584,111,INK,true)}{txt(586,93,'Same projected endpoint',INK,'end')}{txt(58,45,'History A',BLUE)}{txt(58,170,'History B',RED)}{[GOLD,GREEN,VIOLET].map((c,i)=><g key={c}>{line(`M45 ${218+i*19}Q85 ${202+i*19} 125 ${218+i*19}T205 ${218+i*19}T285 ${218+i*19}T365 ${218+i*19}T445 ${218+i*19}T525 ${218+i*19}T605 ${218+i*19}`,c)}{txt(15,221+i*19,'τ'+(i+1),c)}</g>)}{txt(596,278,'Clocks differ · no scale calibrated',INK,'end')}</>;break;
  case 'drag': graphic=<>{Array.from({length:15},(_,i)=>{const y=20+17*i;return <g key={i}>{line(`M20 ${y}C100 ${y} 140 ${y+(i<7?-25:25)} 215 ${y+(i<7?-25:25)}S300 ${y} 348 ${y}`,GOLD,undefined,.9)}</g>})}<circle cx="185" cy="139" r="31" fill={PAPER} stroke={GOLD} strokeWidth="2"/><circle cx="185" cy="139" r="49" fill="none" stroke={GOLD} strokeDasharray="5 6"/>{line('M150 139H95l10 -6m-10 6l10 6',GOLD)}{rect(380,20,239,242,GOLD)}{line('M410 42V228H597',axis)}<ellipse cx="505" cy="133" rx="83" ry="40" fill={GOLD} fillOpacity=".2" stroke={GOLD} transform="rotate(29 505 133)"/>{txt(502,137,'Cost ?',INK,'middle')}{txt(416,55,'Cost',INK)}{txt(594,245,'Path',INK,'end')}{txt(174,285,'Qualitative distortion',INK,'middle')}</>;break;
  case 'transfer': graphic=<>{[48,96,144,192,240].map((y,i)=><g key={i}>{rect(43,y-10,13,20)}{rect(520,y-10,13,20,[GREEN,BLUE,GREEN,GOLD,RED][i])}{txt(25,y+4,'N'+(i+1),INK,'end')}{txt(546,y+4,'N'+(i+1))}</g>)}{[[48,96,GREEN],[48,192,GREEN],[96,240,VIOLET],[144,96,GOLD],[144,240,GOLD],[192,144,BLUE],[240,48,RED]].map(([a,b,c],i)=><g key={i}>{line(`M56 ${a}C230 ${a} 365 ${b} 520 ${b}`,String(c),'6 3',2.6)}</g>)}{[20,32].map(r=><circle key={r} cx="527" cy="240" r={r} fill="none" stroke={RED} strokeDasharray="3 4"/>)}{txt(43,18,'Source')}{txt(520,18,'Recipient')}{txt(320,280,'Direction only · no measured transfer magnitude',INK,'middle')}</>;break;
  case 'boundary': graphic=<><ellipse cx="250" cy="146" rx="177" ry="127" fill={GOLD} fillOpacity=".22" stroke={GOLD}/><path d="M126 81Q215 25 327 78T386 196Q320 260 214 223T126 81Z" fill={PAPER} stroke={GOLD} strokeWidth="2"/>{node(250,145,INK,true)}{line('M276 145C350 58 440 55 528 86',GREEN,'6 4')}{txt(210,119,'Declared set',INK,'middle')}{txt(440,115,'Outside boundary',INK)}{txt(438,144,'Not measured',RED)}{txt(250,285,'No inferred feasible set',INK,'middle')}</>;break;
  case 'conditional': graphic=<>{line('M30 148H606',INK,undefined,3)}{[140,288,436].map((x,i)=><g key={i}>{node(x,148,INK,true)}{line(`M${x} 148 C${x+40} 148 ${x+65} 55 ${x+130} 42`,[BLUE,GREEN,GOLD][i],'6 5')}{line(`M${x} 148 C${x+40} 148 ${x+65} 240 ${x+130} 254`,[BLUE,GREEN,GOLD][i],'6 5')}{node(x+130,42,[BLUE,GREEN,GOLD][i])}{node(x+130,254,[BLUE,GREEN,GOLD][i])}</g>)}{txt(320,16,'Illustrative alternatives',INK,'middle')}{txt(320,285,'Solid: declared reference · dashed: conditional',INK,'middle')}</>;break;
  case 'reserve': graphic=<>{line('M45 25V256H600')}{line('M48 172H600',RED,'4 5')}{line('M49 77H212Q239 77 250 200T331 98H588',BLUE,undefined,2)}{line('M49 125Q158 125 217 169T328 112H589',GREEN,'5 4')}{txt(48,165,'Declared threshold',RED)}{txt(251,232,'Disturbance',INK,'middle')}{txt(410,89,'Recovery?',INK)}{txt(598,280,'Time not calibrated',INK,'end')}</>;break;
  case 'units': graphic=<>{['Thermodynamic','Information','Operational','Relational'].map((label,i)=><g key={label}>{rect(28,31+i*60,584,45,[BLUE,GOLD,GREEN,VIOLET][i])}{txt(45,58+i*60,label)}{txt(594,58+i*60,'Unit / source required',INK,'end')}</g>)}{txt(320,285,'No common scalar declared',RED,'middle')}</>;break;
  case 'record': graphic=<>{rect(40,42,356,204,GOLD)}{[[99,97],[207,81],[319,123],[133,199],[268,194]].map(([x,y])=>node(x!,y!,BLUE))}{line('M99 97L207 81L319 123L268 194L133 199L99 97M207 81L268 194',BLUE)}{line('M397 144H508',GREEN,'5 4')}{node(536,144,GREEN)}{txt(219,28,'Retained source boundary',INK,'middle')}{txt(536,172,'Reader',INK,'middle')}</>;break;
  case 'revision': graphic=<>{[110,316,522].map((x,i)=><g key={i}>{rect(x-52,70,104,122,[BLUE,GREEN,GOLD][i])}{txt(x,118,['Original','Revision','New record'][i]!,INK,'middle')}{txt(x,145,'Identity retained',INK,'middle')}</g>)}{line('M162 130H264M368 130H470',GREEN,'6 4')}{txt(320,242,'Lineage, not a rewritten past',INK,'middle')}</>;break;
  case 'moments': graphic=<>{line('M35 199H604',axis)}{[82,209,339,557].map((x,i)=><g key={i}>{line(`M${x} 199V${[111,75,125,58][i]}`,BLUE,'4 4')}{node(x,[111,75,125,58][i]!,BLUE)}</g>)}{line('M82 111Q200 11 339 125M209 75Q375 220 557 58',GREEN,'5 4')}{txt(320,230,'Registered clocks only · no material trajectory inferred',INK,'middle')}</>;break;
  case 'compare': graphic=<>{rect(34,42,220,55,BLUE)}{rect(34,164,220,55,GREEN)}{rect(392,92,215,85,GOLD)}{txt(144,65,'Comparator',INK,'middle')}{txt(144,187,'Candidate',INK,'middle')}{line('M254 69H320L392 117M254 190H320L392 151',axis,'5 4')}{txt(499,127,'Independent outcome',INK,'middle')}{txt(499,147,'MISSING until observed',RED,'middle')}{txt(320,256,'Equal evaluation boundary',INK,'middle')}</>;break;
  case 'gates': graphic=<>{Array.from({length:5},(_,i)=><g key={i}>{rect(28+i*121,83,100,101,GOLD)}{txt(78+i*121,116,'Gate '+(i+1),INK,'middle')}{txt(78+i*121,144,'?',RED,'middle')}{i<4&&line(`M${128+i*121} 134H${149+i*121}`,axis,'4 4')}</g>)}{txt(320,238,'Status not inferred from progression',INK,'middle')}</>;break;
  case 'scales': graphic=<>{rect(44,36,275,223,GOLD)}{rect(85,67,193,160,BLUE)}{node(144,116,BLUE)}{node(224,176,BLUE)}{line('M144 116L224 176',BLUE)}{line('M320 144H413L438 89M413 144L438 206',GREEN,'5 4')}{rect(438,61,169,56,BLUE)}{rect(438,178,169,56,GOLD)}{txt(523,93,'Local measurement?',INK,'middle')}{txt(523,210,'Wider measurement?',INK,'middle')}</>;break;
  case 'matrix': graphic=<>{Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=><g key={i+'-'+j}>{rect(143+i*66,27+j*57,66,57)}{txt(176+i*66,60+j*57,'?',axis,'middle')}</g>))}{txt(320,281,'Blank / unknown ≠ zero',RED,'middle')}{txt(54,140,'Source →',INK)}{txt(500,140,'Target',INK)}</>;break;
  case 'transmission': graphic=<>{['Source','Relation','Recipient','Outcome'].map((a,i)=><g key={a}>{rect(23+i*154,92,132,71,[BLUE,GOLD,GREEN,RED][i])}{txt(89+i*154,122,a,INK,'middle')}{txt(89+i*154,142,'Not measured',RED,'middle')}{i<3&&line(`M${155+i*154} 128H${177+i*154}`,axis,'4 5')}</g>)}{txt(320,220,'Matched observation clocks and source records required',INK,'middle')}</>;break;
  case 'experience': graphic=<>{rect(42,40,554,70,BLUE)}{rect(42,180,554,70,GREEN)}{txt(63,68,'Material history')}{txt(576,91,'Registered record required',INK,'end')}{txt(63,209,'Experienced outcome')}{txt(576,231,'Independent observation required',INK,'end')}{line('M320 110V180',RED,'3 5')}{txt(333,145,'Not equivalent',RED)}</>;break;
  case 'narratives': graphic=<>{line('M35 135H603',INK)}{line('M45 135C170 20 235 234 345 110S506 80 595 135',BLUE,'6 4')}{line('M45 135C180 244 225 56 340 176S475 222 595 135',GREEN,'6 4')}{txt(42,40,'Framing A',BLUE)}{txt(42,252,'Framing B',GREEN)}{node(595,135,INK)}{txt(595,156,'Independent outcome?',RED,'end')}</>;break;
  case 'tests': graphic=<>{(item.subfigures??[{id:'Check',title:item.title}]).map((sub,i)=>{const count=item.subfigures?.length??1,cols=count>5?2:1,x=25+(i%cols)*305,y=24+Math.floor(i/cols)*48;return <g key={sub.id}>{rect(x,y,cols===2?285:590,37,GOLD)}{txt(x+10,y+23,sub.id,BLUE)}{txt(x+(cols===2?275:580),y+23,'Outcome ?',RED,'end')}</g>})}{txt(320,282,'Evidence and falsification separately required',INK,'middle')}</>;break;
  case 'simulation': graphic=<>{line('M52 25V245H608')}{txt(52,16,'Metric: undeclared here')}{txt(608,267,'Window / time: not observed',INK,'end')}<rect x="95" y="75" width="455" height="117" stroke={GOLD} strokeDasharray="5 5" fill="none"/>{txt(320,128,'NO SIMULATION SERIES ADMITTED',RED,'middle')}{txt(320,151,'Missing is not zero',INK,'middle')}</>;break;
  case 'vectors': graphic=<>{(item.subfigures??[{id:'Scope',title:'Declared vector families'}]).map((sub,i)=>{const cols=item.subfigures?3:1,x=26+(i%cols)*203,y=27+Math.floor(i/cols)*75;return <g key={sub.id}>{rect(x,y,cols===3?188:587,58,[BLUE,GREEN,GOLD,VIOLET,RED][i%5])}{txt(x+11,y+23,sub.id,INK)}{txt(x+11,y+43,'Value: UNKNOWN',RED)}</g>})}{txt(320,282,'Proposed variables · no measured loads',INK,'middle')}</>;break;
  case 'grammar': graphic=<>{['Observed','Declared','Derived','Inferred','Hypothesized','Simulated','Unknown','Not observed','Blocked','Contradicted'].map((a,i)=><g key={a}>{line(`M28 ${21+i*26}H245`,i===9?RED:i===0?INK:GOLD,[undefined,'1 3','6 3','7 4','5 4','3 3','2 6','1 7','8 7','3 3'][i])}{txt(270,25+i*26,a)}</g>)}</>;break;
 }
 return <figure className="sfiSftDiagram" data-epistemic={kind==='simulation'?'UNAVAILABLE':'CONCEPTUAL'} data-sft-diagram={kind}><svg viewBox="0 0 640 294" role="img" aria-labelledby={id+'title '+id+'desc'}><title id={id+'title'}>{item.title+': conceptual diagram'}</title><desc id={id+'desc'}>{titleByKind[kind]}</desc>{graphic}</svg><figcaption><strong>{kind==='simulation'?'UNAVAILABLE · NO SERIES':'CONCEPTUAL · NOT MEASURED'}</strong> {titleByKind[kind]}</figcaption></figure>;
}
export type SftRepresentationIndexProps={signedIn:boolean;institutionalAccess:boolean;/** ID from current owner-scoped case record only; never derived from a URL query. */caseId:string|null;nativeContextCount:number;worldSurface:{href:'/world-vector';label:string};caution:'A lens is not evidence that its measurements exist. No unavailable plot is drawn in this field.'};
export function SftRepresentationIndex({signedIn,institutionalAccess,caseId,nativeContextCount,worldSurface,caution}:SftRepresentationIndexProps){
 const [selected,setSelected]=useState('COVER');
 const detailRef=useRef<HTMLDivElement>(null);
 const active=SFT_REPRESENTATIONS.find(x=>x.id===selected)??SFT_REPRESENTATIONS[0]!;
 const activeDiagram=SFT_CONCEPTUAL_DIAGRAMS[active.id];
 const choose=(id:string)=>{setSelected(id);requestAnimationFrame(()=>detailRef.current?.scrollIntoView({block:'start',behavior:'instant'}));};
 const selectedCase=signedIn&&caseId?caseId:null;
 const sourceCount=Number.isSafeInteger(nativeContextCount)&&nativeContextCount>0?nativeContextCount:0;
 return <details className="sfiSftIndex">
  <summary aria-label="SFT representations · 48 manuscript pages"><span>SFT <span className="sfiSftIndexWide">representations · </span>48</span></summary>
  <div className="sfiSftIndexPanel" aria-label="System Friction Theory representation index">
   <header><small>SFT v1 · visual atlas</small><h2>Visual atlas</h2><p>48 manuscript pages, including individual hypotheses, gates and vectors. This is an index of conceptual figures and native reading surfaces, not a measured projection or certification. The manuscript is a working draft.</p>
   <p>{caution}</p><p>{sourceCount?sourceCount+' native source records in the current field read. Counts do not represent pressure.':'No native source context returned by the current field read. No measurement or pressure is inferred.'}</p>
   <p>{selectedCase?'Selected case · Reality Chain links use the current recorded case.':'No selected case · catalog remains available; no case evidence is inferred.'}</p>
   <small>Where a reading requires authorization, the server still verifies scope. Opening a figure produces no observations or measurements.</small></header>
   <div className="sfiSftReader" ref={detailRef}>
    <label htmlFor="sfi-sft-select">Select representation</label>
    <select id="sfi-sft-select" value={active.id} onChange={e=>setSelected(e.target.value)}>{SFT_REPRESENTATIONS.map(x=><option key={x.id} value={x.id}>p.{String(x.page).padStart(2,'0')} · {x.title}</option>)}</select>
    <div className="sfiSftReaderHeading"><small>p.{String(active.page).padStart(2,'0')} · {active.id}</small><h3>{active.title}</h3></div>
    {activeDiagram?<Diagram kind={activeDiagram} item={active}/>:<div className="sfiSftUnavailable" data-epistemic="UNAVAILABLE"><strong>Measured graphic not available</strong><p>{active.boundary}</p></div>}
    <p className="sfiSftMeasuredBoundary">Native reading: {active.boundary} {sourceCount===0?'No native source context is available.':''}</p>
   </div>
   <ol className="sfiSftIndexList">{SFT_REPRESENTATIONS.map(item=>{
    const surface=item.surface==='WORLD'?{...worldSurface,access:'public' as const}:SURFACES[item.surface];
    const allowed=surface.access==='public'||surface.access==='signed'&&signedIn||surface.access==='institutional'&&signedIn&&institutionalAccess;
    const href=item.surface==='CHAIN'&&selectedCase?'/reality-chain?case='+encodeURIComponent(selectedCase):surface.href;
    return <li key={item.id} data-representation={item.id} data-disposition={item.type}>
     <div className="sfiSftIndexMeta"><small>p.{String(item.page).padStart(2,'0')} · {item.id}</small><small>{DISPOSITION[item.type]}</small></div>
     <h3><button type="button" className="sfiSftPageChoice" aria-pressed={active.id===item.id} onClick={()=>choose(item.id)}>{item.title} ↗</button></h3><p>{item.boundary}</p>
     {item.subfigures&&<ul className="sfiSftIndexSubfigures">{item.subfigures.map(sub=><li key={sub.id} data-subfigure={sub.id}><small>{sub.id}</small> {sub.title}</li>)}</ul>}
     {allowed?(href?(item.surface==='REPOSITORY'?<a href={href} rel="noreferrer">{surface.label} ↗</a>:<Link href={href} prefetch={false}>{surface.label} ↗</Link>):<small>Present field · no native measurement inferred</small>):<small>{surface.label} · authorization required</small>}
    </li>;
   })}</ol>
  </div>
 </details>;
}
