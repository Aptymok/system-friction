'use client';

import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/runtime/supabase/client';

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
    : (role === 'root' || role === 'system')
      ? 'Founder — System Friction Institute'
      : null;

  return {
    userId: String(json.data.user.id),
    email: typeof json.data.user.email === 'string' ? json.data.user.email : null,
    alias: typeof alias === 'string' ? alias : null,
    role: String(role),
    displayTitle,
  };
}

/**
 * The server endpoint is the canonical identity source for both Supabase and
 * Neon sessions. Browser Supabase configuration is optional: Neon-only users
 * must still hydrate from the HttpOnly server cookie.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const pathname = usePathname();
  const [state, setState] = useState<State>({
    session: null,
    status: 'hydrating',
    identity: null,
  });

  useEffect(() => {
    let live = true;
    let requestSequence = 0;

    const refreshIdentity = async () => {
      const sequence = ++requestSequence;
      try {
        const response = await fetch('/api/account/me', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        const json = await response.json().catch(() => null);
        if (!live || sequence !== requestSequence) return;

        if (response.status === 401) {
          setState({ session: null, status: 'anonymous', identity: null });
          return;
        }
        if (response.status === 503 || !response.ok) {
          setState({ session: null, status: 'unavailable', identity: null });
          return;
        }

        const identity = accountIdentity(json);
        setState(identity
          ? { session: null, status: 'authenticated', identity }
          : { session: null, status: 'unavailable', identity: null });
      } catch {
        if (live && sequence === requestSequence) {
          setState({ session: null, status: 'unavailable', identity: null });
        }
      }
    };

    // Do not gate this request on the Supabase browser client. /api/account/me
    // validates the HttpOnly session cookie and supports both auth providers.
    void refreshIdentity();

    const handleFocus = () => { void refreshIdentity(); };
    const handlePageShow = () => { void refreshIdentity(); };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);

    const subscription = supabase?.auth.onAuthStateChange(() => {
      void refreshIdentity();
    });

    return () => {
      live = false;
      requestSequence += 1;
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      subscription?.data.subscription.unsubscribe();
    };
  }, [supabase, pathname]);

  return <C.Provider value={state}>{children}</C.Provider>;
}

export const useAuthState = () => useContext(C);
