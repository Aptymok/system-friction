'use client';

import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserSupabaseClient } from '@/integrations/supabase/client';

type Identity = {
  userId: string;
  email: string | null;
  alias: string | null;
  role: string;
  displayTitle: string | null;
};

type State = {
  session: Session | null;
  status: 'hydrating' | 'anonymous' | 'authenticated' | 'config-missing' | 'unavailable';
  identity: Identity | null;
};

const C = createContext<State>({ session: null, status: 'hydrating', identity: null });

function accountIdentity(json: any): Identity | null {
  if (!json?.ok || !json.data?.user?.id) return null;
  const role = json.data?.isRoot ? 'root' : json.data?.role || json.data?.profile?.role || 'observer';
  const alias = json.data?.profile?.alias || json.data?.user?.email?.split('@')?.[0] || null;
  const title = json.data?.profile?.module_access?.display_title;
  const displayTitle = typeof title === 'string' && title.trim()
    ? title.trim()
    : (role === 'root' || role === 'system') ? 'Founder — System Friction Institute' : null;
  return {
    userId: String(json.data.user.id),
    email: typeof json.data.user.email === 'string' ? json.data.user.email : null,
    alias: typeof alias === 'string' ? alias : null,
    role: String(role),
    displayTitle,
  };
}

/** Supabase Auth is the sole session authority; profile and SFI permissions are resolved separately. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const identityCache = useRef<Identity | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const lastChecked = useRef(0);
  const identityGeneration = useRef(0);
  const [state, setState] = useState<State>({ session: null, status: 'hydrating', identity: null });

  const refreshIdentity = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    const generation = identityGeneration.current;
    const task = (async () => {
    try {
      const response = await fetch('/api/account/me', {
        method: 'GET', credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const json = await response.json().catch(() => null);
      if (generation !== identityGeneration.current) return;
      if (response.status === 401) {
        identityCache.current = null;
        setState({ session: null, status: 'anonymous', identity: null });
        return;
      }
      if (response.status === 503 || !response.ok) {
        setState((current) => current.identity
          ? { ...current, status: 'authenticated' }
          : { session: null, status: 'unavailable', identity: null });
        return;
      }
      const identity = accountIdentity(json);
      identityCache.current = identity;
      setState(identity
        ? { session: null, status: 'authenticated', identity }
        : { session: null, status: 'unavailable', identity: null });
    } catch {
      if (generation !== identityGeneration.current) return;
      setState((current) => current.identity
        ? { ...current, status: 'authenticated' }
        : { session: null, status: 'unavailable', identity: null });
    } finally {
      lastChecked.current = Date.now();
    }
    })();
    inFlight.current = task;
    void task.finally(() => { if (inFlight.current === task) inFlight.current = null; });
    return task;
  }, []);

  useEffect(() => {
    let live = true;
    void refreshIdentity();
    const handleFocus = () => {
      if (live && document.visibilityState === 'visible' && Date.now() - lastChecked.current > 15000) void refreshIdentity();
    };
    const handlePageShow = handleFocus;
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);

    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (!live) return;
      if (event === 'SIGNED_OUT') {
        identityGeneration.current += 1;
        identityCache.current = null;
        inFlight.current = null;
        setState({ session: null, status: 'anonymous', identity: null });
        return;
      }
      if (session && identityCache.current?.userId === session.user.id) {
        if (event === 'TOKEN_REFRESHED' || (event === 'SIGNED_IN' && Date.now() - lastChecked.current < 15000)) {
          setState({ session, status: 'authenticated', identity: identityCache.current });
          return;
        }
      }
      if (session && identityCache.current && identityCache.current.userId !== session.user.id) {
        identityGeneration.current += 1;
        identityCache.current = null;
        inFlight.current = null;
        setState({ session: null, status: 'hydrating', identity: null });
      }
      void refreshIdentity();
    });

    return () => {
      live = false;
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      subscription?.data.subscription.unsubscribe();
    };
  }, [supabase, refreshIdentity]);

  return <C.Provider value={state}>{children}</C.Provider>;
}

export const useAuthState = () => useContext(C);
