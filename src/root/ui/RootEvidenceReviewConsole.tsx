'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthState } from '@/app/_ui/auth/AuthProvider';
import { RootEvidenceCandidateLane } from '@/root/ui/RootEvidenceCandidateLane';
import { InstitutionalEvidenceInventory } from '@/root/ui/InstitutionalEvidenceInventory';
import type { InstitutionalEvidenceInventory as EvidenceInventory } from '@/memory/evidence/institutionalInventoryProjection';
import './RootEvidenceReviewConsole.css';

type Proposal = { id: string; title?: string; status?: string; proposalType?: string };
type ScopedCase = { id: string; subject: string; status: string; updatedAt: string | null };
type Progress = {ok:boolean;status:string;recordedAt?:string|null;counts?:{events:number;root:number;ledger:number}};
type CacheEntry = { at:number; proposals:Proposal[] };

const CACHE_TTL_MS=120_000;
const proposalCache=new Map<string,CacheEntry>();

export function RootEvidenceReviewConsole() {
  const auth=useAuthState();
  const userKey=auth.identity?.userId??'unknown';
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading,setLoading]=useState(false);
  const [inventory, setInventory] = useState<EvidenceInventory | null>(null);
  const [cases, setCases] = useState<ScopedCase[]>([]);
  const [caseWarnings, setCaseWarnings] = useState<string[]>([]);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [reconstruction,setReconstruction]=useState<Progress|null>(null);
  const [scheduled,setScheduled]=useState<boolean|null>(null);
  const [reconstructing,setReconstructing]=useState(false);
  const [message,setMessage]=useState<string|null>(null);
  const [scope,setScope]=useState<'all'|'waiting'>('waiting');

  const loadInventory = useCallback(async () => {
    setInventoryLoading(true);
    try {
      const response = await fetch('/api/root/evidence/inventory', { cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error ?? `inventory_http_${response.status}`);
      setReconstruction(data.reconstruction??null);setScheduled(typeof data.scheduledReconstructionEnabled==='boolean'?data.scheduledReconstructionEnabled:null);
      setInventory(data.inventory as EvidenceInventory|null);
      setCases(Array.isArray(data.cases) ? data.cases : []);
      setCaseWarnings(Array.isArray(data.caseWarnings) ? data.caseWarnings : []);
      setInventoryError(data.inventory?null:data.error??'Evidence inventory unavailable');
    } catch (cause) {
      setInventory(null);
      setReconstruction(null);setScheduled(null);
      setCases([]);
      setInventoryError(cause instanceof Error ? cause.message : String(cause));
    } finally { setInventoryLoading(false); }
  }, []);

  const pull=useCallback(async(force=false)=>{
    const cached=proposalCache.get(userKey);
    if(!force&&userKey!=='unknown'&&cached&&Date.now()-cached.at<CACHE_TTL_MS){setProposals(cached.proposals);setError(null);return;}
    setLoading(true);
    try {
      const response = await fetch('/api/acp/proposals', { cache: 'no-store' });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) throw new Error(`${response.status}: ${json?.error ?? 'proposal_source_failed'}`);
      const next=Array.isArray(json.data?.proposals) ? json.data.proposals : [];
      if(userKey!=='unknown')proposalCache.set(userKey,{at:Date.now(),proposals:next});
      setProposals(next);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {setLoading(false)}
  },[userKey]);

  useEffect(() => { void pull(false); void loadInventory(); }, [pull, loadInventory]);

  const waiting = useMemo(() => proposals
    .filter((proposal) => proposal.status === 'waiting_evidence' || proposal.status === 'needs_evidence')
    .map((proposal) => ({ id: proposal.id, title: proposal.title || proposal.proposalType || 'Proposal waiting for evidence' })), [proposals]);

  const reviewable=useMemo(()=>proposals.map(proposal=>({id:proposal.id,title:(proposal.title||proposal.proposalType||'Untitled proposal')+' · '+(proposal.status??'UNKNOWN').replaceAll('_',' ').toUpperCase()})),[proposals]);
  async function advance(){
    if(reconstructing)return;
    setReconstructing(true);setMessage(null);
    try{
      const res=await fetch('/api/root/evidence/inventory',{method:'POST',cache:'no-store'});
      const data=await res.json();
      setMessage(data.ok?String(data.status).replaceAll('_',' '):'RECONSTRUCTION INCOMPLETE · '+String(data.status??data.error??'UNKNOWN').replaceAll('_',' '));
      await loadInventory();
    }catch{setMessage('Reconstruction could not be confirmed. No completion claimed.');}finally{setReconstructing(false);}
  }

  return <main className="rootEvidenceShell">
    <header className="rootEvidenceHeader">
      <div>
        <small>ROOT · EVIDENCE GOVERNANCE</small>
        <h1>Institutional records</h1>
        <p>Inspect recorded evidence, reconstructed history, working sources and unresolved gaps. SFI may use traceable sources for analysis without treating them as verified claims or canon.</p>
      </div>
      <div className="rootEvidenceActions"><button type="button" disabled={loading || inventoryLoading} onClick={()=>{ void pull(true); void loadInventory(); }}>{loading || inventoryLoading?'READING…':'REFRESH'}</button></div>
    </header>
    <section className="rootEvidenceBoundary"><div><b>HISTORICAL RECORDS · {reconstruction?.status?.replaceAll('_',' ')??'READING'}</b><p>{reconstruction?.counts? `${reconstruction.counts.events} events · ${reconstruction.counts.root} ROOT captures · ${reconstruction.counts.ledger} institutional evidence records assessed`:'No confirmed progress available.'}</p><small>{scheduled===true?'SFI is reviewing archived records in small batches. This count is cumulative, not a count of validated findings.':scheduled===false?'Automatic primary writes restricted by the existing cost gate.':'Automatic work status unavailable.'} {reconstruction?.recordedAt?' Last saved progress: '+reconstruction.recordedAt:''}</small>{message&&<p role="status">{message}</p>}</div><div className="rootEvidenceActions"><button type="button" disabled={reconstructing||inventoryLoading} onClick={()=>void advance()}>{reconstructing?'RECONSTRUCTING…':'RUN ONE BOUNDED BATCH'}</button></div></section>
    <div className="rootEvidenceBody">
      {inventoryError && <p className="rootEvidenceDegraded" role="status">INVENTORY UNAVAILABLE · {inventoryError}</p>}
      {inventoryLoading&&!inventory&&<p role="status">READING INSTITUTIONAL RECORDS…</p>}
      {inventory ? <InstitutionalEvidenceInventory context="ROOT" inventory={inventory} cases={cases} caseWarnings={caseWarnings} /> : null}
      <h2>Work that needs sources</h2><div className="rootEvidenceActions"><button aria-pressed={scope==='all'} onClick={()=>setScope('all')}>RECENT HISTORY ({reviewable.length})</button><button aria-pressed={scope==='waiting'} onClick={()=>setScope('waiting')}>WAITING FOR SOURCES ({waiting.length})</button></div>
      {error && <p className="rootEvidenceDegraded">DEGRADED · {error}</p>}
      {!loading&&!error&&!waiting.length&&scope==='waiting' && <div className="rootEvidenceEmpty"><small>QUEUE STATE</small><strong>NO WAITING EVIDENCE</strong><p>The absence of candidates is not interpreted as absence of evidence in the world.</p></div>}
      <RootEvidenceCandidateLane proposals={scope==='all'?reviewable:waiting} />
    </div>
  </main>;
}