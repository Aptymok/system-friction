'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import './PublicEntryGateway.css';
import {createBrowserSupabaseClient} from '@/integrations/supabase/client';

const plates={dawn:'Horizonte helado de Manhattan al amanecer.png',day:'Horizonte de Manhattan sobre río congelado-4.png',dusk:'Horizonte helado de Manhattan al atardecer-3.png',night:'Horizonte helado de Manhattan nocturno-6.png'} as const;
const asset=(name:string)=>'/assets/sfi/'+encodeURIComponent(name);
const nodes=[
 {label:'Institute',href:'/institution',x:55,y:27},
 {label:'Research',href:'/repository',x:72,y:42},
 {label:'Observatory',href:'/observatory',x:47,y:48},
 {label:'Timeline',href:'/timeline',x:84,y:74},
 {label:'AI Week NYC case',href:'/servicios/case-study/ai-week-nyc-2026',x:62,y:65},
 {label:'Method Lab',href:'/method-lab',x:58,y:37},
 {label:'Reality Chain',href:'/reality-chain',x:74,y:54},
 {label:'ROOT',href:'/root',x:84,y:30},
] as const;
// Approximate solar elevation at Manhattan, computed from UTC (NOAA fractional-year approximation).
function manhattanSolar(date:Date){
 const rad=Math.PI/180;
 const day=(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-Date.UTC(date.getUTCFullYear(),0,1))/86400000+1;
 const hour=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
 const g=2*Math.PI/365*(day-1+(hour-12)/24);
 const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
 const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
 const lat=40.7831*rad;
 const angle=(hour*60+eq-4*73.9712)/4-180;
 const elevation=Math.asin(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(angle*rad))/rad;
 const light=Math.max(0,Math.min(1,(elevation+6)/18));
 const edge=angle<0?'dawn':'dusk';
 const weights={dawn:0,day:0,dusk:0,night:0};
 const twilight=Math.max(0,Math.min(1,(elevation+12)/12));
 weights.night=1-twilight;weights[edge]=twilight*(1-light);weights.day=twilight*light;
 return {elevation,light,weights,phase:elevation>=-.833?'DAYLIGHT':elevation>=-6?'CIVIL TWILIGHT':'NIGHT'};
}

export function PublicEntryGateway(){
 const [now,setNow]=useState<Date|null>(null);
 useEffect(()=>{const tick=()=>setNow(new Date());tick();const id=window.setInterval(tick,1000);return()=>window.clearInterval(id)},[]);
 const solar=now?manhattanSolar(now):null;
 const clocks=[{label:'MANHATTAN',zone:'America/New_York'},{label:'UTC',zone:'UTC'},{label:'OBSERVER',zone:undefined}];
 const [open,setOpen]=useState(false);
 const [paused,setPaused]=useState(false);
  useEffect(()=>{
    // A misconfigured Supabase redirect allowlist can land an invite callback
    // on Home. Do not carry raw access/refresh tokens to another URL.
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const kind = fragment.get('type');
    const accessToken = fragment.get('access_token');
    const refreshToken = fragment.get('refresh_token');
    const code = query.get('code');
    const hasAuthTokens = ['invite', 'recovery', 'signup', 'email'].includes(kind || '') && Boolean(accessToken && refreshToken);
    if (!hasAuthTokens && !code) return;

    const supabase = createBrowserSupabaseClient();
    // Remove one-time credentials immediately, before any async verification.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (!supabase) {
      window.location.replace('/reset?mode=invite&error=auth_unavailable');
      return;
    }

    let active = true;
    void (async()=>{
      try {
        const existing = await supabase.auth.getSession();
        const result = hasAuthTokens
          ? existing.data.session?.access_token === accessToken
            ? existing
            : await supabase.auth.setSession({access_token:accessToken!,refresh_token:refreshToken!})
          : existing.data.session?.user.user_metadata?.sfi_invitation === true
            ? existing
            : await supabase.auth.exchangeCodeForSession(code!);
        if (!active) return;
        if (result.error || !result.data.session) {
          window.location.replace('/reset?mode=invite&error=invalid_or_expired');
          return;
        }
        // Do not repurpose ordinary Supabase recovery/PKCE callbacks as
        // institutional invitations without an identity marked by SFI.
        const metadata = result.data.session.user.user_metadata ?? {};
        const eligibleResponse = await fetch('/api/account/invitation-session', {
          credentials: 'same-origin', cache: 'no-store',
        }).catch(() => null);
        const eligibility = eligibleResponse?.ok
          ? await eligibleResponse.json().catch(() => null) as { eligible?: boolean } | null
          : null;
        if (!active) return;
        if ((kind === 'invite' || kind === 'recovery' || metadata.sfi_invitation === true
          || eligibility?.eligible === true) && eligibility?.eligible === true) {
          window.location.replace('/reset?mode=invite');
        } else {
          // A public signup remains personal, unless a valid separate
          // institutional grant is already bound to the verified identity.
          window.location.replace('/entry');
        }
      } catch {
        if (active) window.location.replace('/reset?mode=invite&error=auth_unavailable');
      }
    })();
    return ()=>{active=false};
  },[]);


 return <main className="sfiEditorialJourney" data-paused={paused}><section className="sfiCinema" aria-label="The Felt World">
  <div className="sfiCinemaFilm" aria-hidden="true">{(Object.keys(plates) as (keyof typeof plates)[]).map(key=><img key={key} src={asset(plates[key])} alt="" className="sfiSolarPlate" style={{opacity:solar?.weights[key]??(key==='night'?1:0)}} />)}</div>
  <div className="sfiObserverLayer" aria-hidden="true"><svg viewBox="0 0 100 180"><ellipse cx="50" cy="172" rx="24" ry="4" fill="#101820" opacity=".5"/><g className="sfiObserverBody" fill="#151a20" stroke="#303943" strokeWidth="1"><g className="sfiObserverLegA"><path d="M38 103L36 139 31 169 44 169 49 137 51 105Z"/></g><g className="sfiObserverLegB"><path d="M50 103L54 139 59 169 72 169 65 137 63 105Z"/></g><path d="M37 40Q50 34 64 42L69 103Q50 113 31 103Z"/><g className="sfiObserverArmA"><path d="M35 43Q28 45 26 58L22 100 31 102 40 58Z"/></g><g className="sfiObserverArmB"><path d="M64 43Q72 46 74 58L78 100 69 102 60 58Z"/></g><ellipse cx="50" cy="24" rx="12" ry="15"/><rect x="37" y="45" width="27" height="46" rx="9" fill="#242b31"/><path d="M40 53H61M41 78H60" stroke="#555c60"/></g></svg></div>
  <button className="sfiMotionToggle" type="button" onClick={()=>setPaused(p=>!p)} aria-pressed={paused}>{paused?'RESUME MOTION':'PAUSE MOTION'}</button>
  <div className="sfiCinemaFrame" aria-hidden="true">{['tl','tr','bl','br'].map(c=><i key={c} className={'sfiRegistration '+c}/>)}</div>
  <header className="sfiCinemaMeta"><span>SFI / INSTITUTIONAL FIELD</span><span>01 / {solar?.phase??"SOLAR REFERENCE"}</span></header>
  <section className="sfiCinemaTime" aria-label="Temporal reference field"><small>THREE REFERENCES / ONE PRESENT</small><div>{clocks.map(c=><div key={c.label}><small>{c.label}</small><time>{now?new Intl.DateTimeFormat('en-GB',{timeZone:c.zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now):'--:--:--'}</time><small>{now?new Intl.DateTimeFormat('en-US',{timeZone:c.zone,timeZoneName:'shortOffset'}).formatToParts(now).find(p=>p.type==='timeZoneName')?.value?.replace('GMT','UTC'):'—'}</small></div>)}</div><i aria-hidden="true"/></section>
  <Link className="sfiCinemaAccess" href="/login">ACCESS</Link>
  <h1>System Friction<br/>Institute.</h1>
  <p className="sfiCinemaMotto">Nothing acts alone.<br/>Reality answers back.</p>
  <div className="sfiCinemaMark"><svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="#e5c67b" strokeWidth="1.1"><path d="M60 17 96 39 96 81 60 103 24 81 24 39Z M60 17V103 M24 39 96 81 M96 39 24 81 M60 30 86 45 86 75 60 90 34 75 34 45Z M60 36 81 48 81 72 60 84 39 72 39 48Z"/><g fill="#e5c67b">{[[60,36],[81,48],[81,72],[60,84],[39,72],[39,48]].map(([x,y])=><circle key={x+':'+y} cx={x} cy={y} r="2.2"/>)}</g></g></svg><button type="button" aria-label="Reveal SFI constellation" aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="sfiCinemaTrigger"/></div>
  {open&&<nav className="sfiCinemaConstellation" aria-label="Explore SFI instruments manually"><Link href="/servicios" className="sfiCinemaNode" style={{left:"34%",top:"62%"}}><span/>Services</Link><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#e5c67b" strokeWidth=".13" strokeDasharray=".4 .65"><path d="M92 13 L84 30 L72 42 L55 27 L58 37 L47 48 L34 62 L62 65 L74 54 L84 30 M74 54 L84 74"/></g></svg>{nodes.map((n,i)=><Link key={n.label} href={n.href} className="sfiCinemaNode" style={{left:n.x+'%',top:n.y+'%',animationDelay:i*110+'ms'}}><span/>{n.label}</Link>)}</nav>}
 </section>
 <section className="sfiIceThreshold" aria-hidden="true" style={{backgroundImage:`url("${asset("Grieta de Hielo Cristalino-5.png")}")`}}/>
 <section className="sfiDepth" aria-labelledby="sfiDepthTitle" style={{backgroundImage:`url("${asset("Misterioso mundo submarino bajo el hielo agrietado-1.png")}")`}}>
 <div className="sfiWaterMotion" aria-hidden="true"><i/><i/><i/></div>
 <div className="sfiDepthEnvelope">
 <header><small>SFI / 02 — BENEATH THE OBSERVABLE</small><small>INSTITUTIONAL INDEX</small></header>
 <h2 id="sfiDepthTitle">What sustains<br/>the visible?</h2>
 <nav aria-label="Institutional surfaces">{[{label:'Services',href:'/servicios'},...nodes].map((n,i)=><Link key={n.href} href={n.href}><small>{String(i+1).padStart(2,'0')}</small><span>{n.label}</span><span aria-hidden="true">↗</span></Link>)}</nav>
 <footer>OBSERVATION / RELATION / RETURN</footer>
 </div>
 </section>
 </main>
}
