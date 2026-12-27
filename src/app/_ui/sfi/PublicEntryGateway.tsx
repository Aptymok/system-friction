'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {useAuthState} from '@/app/_ui/auth/AuthProvider';
import {createBrowserSupabaseClient} from '@/integrations/supabase/client';

export function PublicEntryGateway({slogan}:{slogan:string}){
 const router=useRouter();
 const auth=useAuthState();
 const [question,setQuestion]=useState('');
 const [error,setError]=useState(false);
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

 function begin(event:FormEvent<HTMLFormElement>){
   event.preventDefault();
   const scope=question.trim();
   if(!scope)return;
   try{
     // Explicit transfer within this tab, not automatic transmission or a case write.
     sessionStorage.setItem('sfi-service-inquiry-draft',JSON.stringify({scope,subject:'',serviceProfileId:null,intent:'PROJECT',createdAt:Date.now()}));
   }catch{setError(true);return}
   router.push(auth.status==='authenticated'?'/cases/new':'/servicios/solicitar');
 }
 return <main className="sfiFieldHome">
   <h1>System Friction<br/>Institute.</h1>
   <p className="sfiFieldSlogan">{slogan}</p>
   <form onSubmit={begin}>
     <input aria-label="What do you want to understand or resolve?" placeholder="What do you want to understand?" value={question} maxLength={850} onChange={e=>{setQuestion(e.target.value);setError(false)}} required/>
     <button type="submit" aria-label="Begin an inquiry">↗</button>
   </form>
   <small>{error?'The draft could not be transferred. Please use Apply → Describe a problem.':'Describe your question without confidential information.'}</small>
 </main>
}
