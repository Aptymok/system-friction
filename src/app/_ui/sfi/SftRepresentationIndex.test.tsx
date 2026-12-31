import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {SftRepresentationIndex,SFT_REPRESENTATIONS,SFT_CONCEPTUAL_DIAGRAMS} from './SftRepresentationIndex';

const render=(props:Omit<Parameters<typeof SftRepresentationIndex>[0],'worldSurface'|'caution'>)=>renderToStaticMarkup(createElement(SftRepresentationIndex,{...props,worldSurface:{href:'/world-vector',label:'World observations'},caution:'A lens is not evidence that its measurements exist. No unavailable plot is drawn in this field.'}));
test('complete unique canonical 48-page index, all nested instrument tests separately discoverable',()=>{
 assert.deepEqual(SFT_REPRESENTATIONS.map(x=>x.page),Array.from({length:48},(_,i)=>i+1));
 assert.equal(new Set(SFT_REPRESENTATIONS.map(x=>x.id)).size,48);
 const all=render({signedIn:false,institutionalAccess:false,caseId:null,nativeContextCount:0});
 for(const x of SFT_REPRESENTATIONS)assert.match(all,new RegExp('data-representation="'+x.id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"'));
 for(const id of [...Array.from({length:13},(_,i)=>'H'+(i+1)),...Array.from({length:7},(_,i)=>'G'+(i+1)),...Array.from({length:5},(_,i)=>'K'+(i+1)),...Array.from({length:17},(_,i)=>'V'+String(i+1).padStart(2,'0'))])assert.ok(all.includes('data-subfigure="'+id+'"'),id);
});
test('anonymous index is an accessible native details control, no private case links or privileged routes, empty context explicit',()=>{
 const html=render({signedIn:false,institutionalAccess:false,caseId:'private-case',nativeContextCount:0});
 assert.match(html,/<details[^>]*class="sfiSftIndex"/);assert.match(html,/<summary[^>]*>/);
 assert.match(html,/SFT representations/);assert.match(html,/SFT v1 · visual atlas/);assert.doesNotMatch(html,/SFT-0\.3/);assert.match(html,/No native source context/);
 assert.match(html,/conceptual/i);assert.match(html,/href="\/world-vector"/);assert.match(html,/A lens is not evidence that its measurements exist\. No unavailable plot is drawn in this field\./);assert.match(html,/not a measured/i);
 assert.doesNotMatch(html,/href="\/(?:reality-chain|method-lab|studio|timeline)/);assert.doesNotMatch(html,/private-case/);
 assert.match(html,/data-epistemic="CONCEPTUAL"/);assert.match(html,/CONCEPTUAL · NOT MEASURED/);assert.doesNotMatch(html,/<canvas|<img/);
});
test('signed selected-case routing uses only encoded authorized case ID, preserves generic index, scoped route gates remain',()=>{
 const html=render({signedIn:true,institutionalAccess:true,caseId:'case-1',nativeContextCount:11});
 assert.match(html,/href="\/reality-chain\?case=case-1"/);assert.match(html,/href="\/method-lab"/);assert.match(html,/href="\/studio"/);assert.match(html,/href="\/timeline#conditional-projection"/);
 assert.match(html,/11 native source records/);assert.match(html,/data-representation="A1\/P9"/);
 assert.doesNotMatch(html,/href="\/method-lab\?case=/);assert.match(html,/data-epistemic="CONCEPTUAL"/);assert.match(html,/CONCEPTUAL · NOT MEASURED/);assert.doesNotMatch(html,/<canvas|<img/);
 const lower=render({signedIn:true,institutionalAccess:false,caseId:null,nativeContextCount:0});
 assert.match(lower,/href="\/reality-chain"/);assert.match(lower,/No selected case/);assert.doesNotMatch(lower,/href="\/(?:method-lab|studio)/);
});
test('home entry renders dedicated index outside collapsed work panel and selected-case branch',()=>{
 const source=readFileSync(new URL('./SfiGenerativeDay.tsx',import.meta.url),'utf8');
 const idx=source.indexOf('<SftRepresentationIndex '),work=source.indexOf('className="sfiFieldProjects"'),caseRead=source.indexOf('<CaseRepresentationReading ');
 assert.ok(idx>0&&idx<work&&idx<caseRead);
 assert.equal(source.match(/<SftRepresentationIndex /g)?.length,1);
 assert.ok(!source.includes('<RepresentationLenses/>'));
 assert.match(source,/<SftRepresentationIndex worldSurface=\{\{href:'\/world-vector',label:'World observations'\}\} caution="A lens is not evidence that its measurements exist\. No unavailable plot is drawn in this field\."/);
 assert.match(source,/visibleIndex\?\.tasks\.some\(t=>t\.id===caseCandidate\)/);
 const css=readFileSync(new URL('./SfiGenerativeDay.css',import.meta.url),'utf8');
 assert.match(css,/\.sfiSftIndexPanel\{box-sizing:border-box;position:absolute/);
 assert.match(css,/@media\(max-width:850px\)\{\.sfiFieldTop>\.sfiFieldState\{min-width:0/);
 assert.match(css,/max-height:calc\(100dvh - 170px\)/);
});

test('public programme readings use the fixed Research Hub URL without leaking selected case context',()=>{
 const hub='https://research.systemfriction.org/program/';
 const html=render({signedIn:true,institutionalAccess:true,caseId:'private-program-case-123',nativeContextCount:0});
 assert.match(html,/href="https:\/\/research\.systemfriction\.org\/program\/"[^>]*rel="noreferrer"/);
 const hubHrefs=[...html.matchAll(/href="(https:\/\/research\.systemfriction\.org\/[^"]+)"/g)].map(m=>m[1]);
 assert(hubHrefs.length>0);
 assert(hubHrefs.every(href=>href===hub));
 assert.match(html,/href="\/reality-chain\?case=private-program-case-123"/);
 assert.match(html,/href="\/method-lab"/);
});

test('all 48 page selectors have semantically assigned visual treatments, with six references distinct and simulation data missing',()=>{
 assert.deepEqual(Object.keys(SFT_CONCEPTUAL_DIAGRAMS).sort(),SFT_REPRESENTATIONS.map(x=>x.id).sort());
 assert.equal(new Set(Object.values(SFT_CONCEPTUAL_DIAGRAMS)).size,23);
 const mapped=['S01','S02','S03','S04','S08b','S10a'].map(id=>SFT_CONCEPTUAL_DIAGRAMS[id]);
 assert.deepEqual(mapped,['layers','paths','drag','transfer','boundary','conditional']);
 assert.equal(SFT_CONCEPTUAL_DIAGRAMS.S16,'simulation');
 assert.equal(SFT_CONCEPTUAL_DIAGRAMS.S16b,'simulation');
});
