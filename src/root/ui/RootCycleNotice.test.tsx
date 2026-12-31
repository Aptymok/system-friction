import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { RootCycleNotice } from './RootCycleNotice';
import { readInstitutionalRunHealth } from '@/core/continuity/institutionalRunHealth';
const cutoff='2026-12-31T07:55:00.000Z';
const row=(slot:string,status='EVIDENCE_PENDING')=>({id:slot,role:'institutional_cycle',trigger:'scheduled',status,started_at:slot,finished_at:new Date(Date.parse(slot)+1000).toISOString(),created_at:new Date(Date.parse(slot)+2000).toISOString(),limitations:[...Array(7).fill('fixed limitation'),'cognitive_spine_memory_scan_truncated','adaptive_learning:ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED','secret arbitrary private warning']});
const markup=async(read:(slot:string)=>Promise<{data:Record<string,unknown>[]|null;error:unknown}>)=>renderToStaticMarkup(<RootCycleNotice health={await readInstitutionalRunHealth(cutoff,read)}/>);
test('real scheduled evidence pending streak renders human-readable warning categories, times and links, never raw limitations', async()=>{
 const html=await markup(async slot=>({data:[row(slot)],error:null}));
 for(const part of ['data-severity="critical"','PERSISTENT_EVIDENCE_PENDING','Memory scan truncation reported','Adaptive-learning scope warning reported','2026-12-31 07:35:00 UTC','Previous scheduled receipt','Next recommended action','no owner assigned','/twin/learning','/root?view=activity'])assert.ok(html.includes(part),part);
 assert.ok(!html.includes('secret arbitrary private warning'));
});
test('missing due receipt preserves prior receipt without fake closure or green status', async()=>{
 const html=await markup(async slot=>({data:slot.includes('12-30')?[row(slot,'CLOSED')]:[],error:null}));
 assert.match(html,/data-condition="NOT_OBSERVED"/);assert.match(html,/data-severity="warning"/);assert.match(html,/Previous scheduled receipt: CLOSED/);
});
test('read failure differs from no receipt and a valid CLOSED receipt stays scoped', async()=>{
 const failed=await markup(async()=>({data:null,error:'secret primary error'}));
 assert.match(failed,/Previous scheduled receipt: READ UNAVAILABLE/);assert.match(failed,/data-condition="READ_UNAVAILABLE"/);assert.match(failed,/data-severity="critical"/);assert.doesNotMatch(failed,/secret primary error/);
 const closed=await markup(async slot=>({data:[row(slot,'CLOSED')],error:null}));
 assert.match(closed,/data-condition="CLOSED"/);assert.match(closed,/closure does not establish external RETURN/);assert.doesNotMatch(closed,/no owner assigned/);
});
test('notice is mounted in founder-gated /root landing before controls, outside modal/decision surfaces',()=>{
 const page=fs.readFileSync('src/app/[scene]/page.tsx','utf8');
 const graph=fs.readFileSync('src/root/ui/RootNeuralGraphView.tsx','utf8');
 assert.ok(page.indexOf("await requireFounderPage('/root')")<page.indexOf('readRootLandingInstitutionalHealth(),'));
 assert.match(page,/institutionalHealth=\{institutionalHealth\}/);
 assert.ok(graph.indexOf('<RootCycleNotice health={institutionalHealth}/>')<graph.indexOf('<div className="rootFieldViewControls">'));
 const reader=fs.readFileSync('src/root/readRootLandingInstitutionalHealth.ts','utf8');
 assert.match(reader,/readScheduledInstitutionalHealth\(createServiceSupabaseClient\(\), cutoff\)/);
 assert.doesNotMatch(reader,/insert\(|update\(|runInstitutionalCycle\(/);
});
