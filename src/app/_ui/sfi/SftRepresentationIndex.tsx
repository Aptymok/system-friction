'use client';
import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import Link from 'next/link';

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
// Status classifies the implemented reading surface, NOT a live measurement or
// an experimental result. None of these entries constructs geometry or data.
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
export type SftRepresentationIndexProps={signedIn:boolean;institutionalAccess:boolean;/** ID from current owner-scoped case record only; never derived from a URL query. */caseId:string|null;nativeContextCount:number;worldSurface:{href:'/world-vector';label:string};caution:'A lens is not evidence that its measurements exist. No unavailable plot is drawn in this field.'};
export function SftRepresentationIndex({signedIn,institutionalAccess,caseId,nativeContextCount,worldSurface,caution}:SftRepresentationIndexProps){
 const selectedCase=signedIn&&caseId?caseId:null;
 const sourceCount=Number.isSafeInteger(nativeContextCount)&&nativeContextCount>0?nativeContextCount:0;
 return <details className="sfiSftIndex">
  <summary aria-label="SFT representations · 48 manuscript pages"><span>SFT <span className="sfiSftIndexWide">representations · </span>48</span></summary>
  <div className="sfiSftIndexPanel" aria-label="System Friction Theory representation index">
   <header><small>SFT-0.3 · representation index</small><h2>Visual atlas</h2><p>48 manuscript pages, including individual hypotheses, gates and vectors. This is an index of conceptual figures and native reading surfaces, not a measured projection or certification. The manuscript is a working draft.</p>
   <p>{caution}</p><p>{sourceCount?sourceCount+' native source records in the current field read. Counts do not represent pressure.':'No native source context returned by the current field read. No measurement or pressure is inferred.'}</p>
   <p>{selectedCase?'Selected case · Reality Chain links use the current recorded case.':'No selected case · catalog remains available; no case evidence is inferred.'}</p>
   <small>Where a reading requires authorization, the server still verifies scope. No data is generated by opening this index.</small></header>
   <ol className="sfiSftIndexList">{SFT_REPRESENTATIONS.map(item=>{
    const surface=item.surface==='WORLD'?{...worldSurface,access:'public' as const}:SURFACES[item.surface];
    const allowed=surface.access==='public'||surface.access==='signed'&&signedIn||surface.access==='institutional'&&signedIn&&institutionalAccess;
    const href=item.surface==='CHAIN'&&selectedCase?'/reality-chain?case='+encodeURIComponent(selectedCase):surface.href;
    return <li key={item.id} data-representation={item.id} data-disposition={item.type}>
     <div className="sfiSftIndexMeta"><small>p.{String(item.page).padStart(2,'0')} · {item.id}</small><small>{DISPOSITION[item.type]}</small></div>
     <h3>{item.title}</h3><p>{item.boundary}</p>
     {item.subfigures&&<ul className="sfiSftIndexSubfigures">{item.subfigures.map(sub=><li key={sub.id} data-subfigure={sub.id}><small>{sub.id}</small> {sub.title}</li>)}</ul>}
     {allowed?(href?(item.surface==='REPOSITORY'?<a href={href} rel="noreferrer">{surface.label} ↗</a>:<Link href={href} prefetch={false}>{surface.label} ↗</Link>):<small>Present field · no new plot generated</small>):<small>{surface.label} · authorization required</small>}
    </li>;
   })}</ol>
  </div>
 </details>;
}
