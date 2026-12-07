'use client';

import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { createBrowserSupabaseClient } from '@/runtime/supabase/client';

type ActivationResponse = {
  ok?: boolean;
  activated?: boolean;
  passwordAccepted?: boolean;
  message?: string;
};

type GateState = 'VERIFYING' | 'VERIFIED' | 'ACTION_REQUIRED' | 'ACTIVE';

function readableResetError(error?: string) {
  if (!error) return '';
  const normalized = error.toLowerCase();
  if (normalized.includes('invalid') || normalized.includes('token') || normalized.includes('expired')) {
    return 'The link is invalid or has expired. Request a new one.';
  }
  if (normalized.includes('entrada_invalida')) {
    return 'Use a valid password, confirm it matches and open this page from the link received by email.';
  }
  return 'The password could not be updated. Request a new link.';
}

function AccessRail({ state }: { state: GateState }) {
  const identityVerified = state === 'VERIFIED' || state === 'ACTIVE';
  const accessActive = state === 'ACTIVE';
  return (
    <ol className="sfiAuthRail" aria-label="Activation sequence">
      <li data-state="complete">
        <span>01</span>
        <strong>INVITATION</strong>
        <small>Grant emitido</small>
      </li>
      <li data-state={identityVerified ? 'complete' : state === 'ACTION_REQUIRED' ? 'blocked' : 'current'}>
        <span>02</span>
        <strong>IDENTITY</strong>
        <small>{identityVerified ? 'Verified' : state === 'ACTION_REQUIRED' ? 'Review required' : 'Verifying'}</small>
      </li>
      <li data-state={accessActive ? 'complete' : identityVerified ? 'current' : 'pending'}>
        <span>03</span>
        <strong>ACCESS</strong>
        <small>{accessActive ? 'Activo' : identityVerified ? 'Por activar' : 'Pendiente'}</small>
      </li>
    </ol>
  );
}

function AuthFrame({
  eyebrow,
  title,
  lead,
  state,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  state: GateState;
  children: ReactNode;
}) {
  return (
    <main className="sfiAuthGate" data-sfi-auth-surface="institutional-access">
      <div className="sfiAuthField" aria-hidden="true" />
      <div className="sfiAuthShell">
        <section className="sfiAuthPanel">
          <header className="sfiAuthHeader">
            <div className="sfiAuthBrand">
              <span className="sfiAuthSigil">SFI.</span>
              <span>SYSTEM FRICTION INSTITUTE</span>
            </div>
            <code>ACCESS / IDENTITY</code>
          </header>

          <div className="sfiAuthIntro">
            <span>{eyebrow}</span>
            <h1>{title}</h1>
            <p>{lead}</p>
          </div>

          <AccessRail state={state} />
          {children}

          <footer className="sfiAuthFooter">
            <span>OBSERVATION</span>
            <span>EVIDENCE</span>
            <span>INFERENCE</span>
            <span>AUTHORITY</span>
            <span>EXECUTION</span>
            <span>RETURN</span>
          </footer>
        </section>

        <aside className="sfiAuthBoundary">
          <div>
            <span>AUTHORITY BOUNDARY</span>
            <h2>ACCESS ≠ AUTHORITY</h2>
            <p>
              This confirmation enables an account within its assigned limits.
              It grants no ROOT, sovereign authority, institutional appointment or canonical promotion.
            </p>
          </div>
          <dl>
            <div>
              <dt>IDENTITY</dt>
              <dd>Verified by the authentication provider.</dd>
            </div>
            <div>
              <dt>CREDENTIAL</dt>
              <dd>Defined only by the invited person.</dd>
            </div>
            <div>
              <dt>AUTHORITY</dt>
              <dd>Permanece separada y gobernada por SFI.</dd>
            </div>
          </dl>
          <small>systemfriction.org · institutional access surface</small>
        </aside>
      </div>
    </main>
  );
}

function SupabasePasswordRecovery({ error }: { error?: string }) {
  const sb = useMemo(() => createBrowserSupabaseClient(), []);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attention, setAttention] = useState(Boolean(error));
  const [message, setMessage] = useState(
    error ? readableResetError(error) : 'Verifying the secure recovery link…',
  );

  useEffect(() => {
    if (!sb) {
      setAttention(true);
      setMessage('The Supabase identity service is unavailable.');
      return;
    }
    let active = true;
    const verify = async () => {
      const query = new URLSearchParams(window.location.search);
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const code = query.get('code');
      const accessToken = fragment.get('access_token');
      const refreshToken = fragment.get('refresh_token');
      const hasCallback = Boolean(code || (accessToken && refreshToken));
      let { data: { session } } = await sb.auth.getSession();

      if (code) {
        const exchanged = await sb.auth.exchangeCodeForSession(code);
        if (exchanged.error) throw exchanged.error;
        session = exchanged.data.session;
      } else if (accessToken && refreshToken && session?.access_token !== accessToken) {
        const exchanged = await sb.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (exchanged.error) throw exchanged.error;
        session = exchanged.data.session;
      }

      if (hasCallback) window.history.replaceState(window.history.state, '', '/reset?mode=recovery');
      if (!active) return;
      if (!session) {
        setReady(false);
        setAttention(true);
        setMessage('The recovery link is invalid or expired. Request a new one.');
        return;
      }
      setReady(true);
      setAttention(false);
      setMessage('Identity verified. Define a new password to restore access.');
    };

    void verify().catch(() => {
      if (active) {
        setReady(false);
        setAttention(true);
        setMessage('The recovery link could not be verified. Request a new one.');
      }
    });
    return () => { active = false; };
  }, [sb]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sb || !ready || busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    const confirmation = String(form.get('confirmation') || '');
    if (password.length < 12) {
      setAttention(true);
      setMessage('Use a password of at least 12 characters.');
      return;
    }
    if (password !== confirmation) {
      setAttention(true);
      setMessage('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setAttention(false);
    const updated = await sb.auth.updateUser({ password });
    if (updated.error) {
      setAttention(true);
      setMessage('The password could not be updated. Request a new link.');
      setBusy(false);
      return;
    }
    window.location.replace('/login?state=password_reset');
  };

  const state: GateState = attention ? 'ACTION_REQUIRED' : ready ? 'VERIFIED' : 'VERIFYING';
  return (
    <AuthFrame
      eyebrow="IDENTITY RECOVERY"
      title="Reset password"
      lead="Open this page from the secure recovery link sent by Supabase Auth."
      state={state}
    >
      <form onSubmit={submit} className="sfiAuthForm">
        <label>
          <span>NEW PASSWORD</span>
          <input name="password" type="password" autoComplete="new-password" minLength={12} required disabled={!ready || busy} />
        </label>
        <label>
          <span>CONFIRM PASSWORD</span>
          <input name="confirmation" type="password" autoComplete="new-password" minLength={12} required disabled={!ready || busy} />
        </label>
        <button disabled={!ready || busy}>{busy ? 'SAVING…' : 'SAVE PASSWORD'}</button>
        <p className="sfiAuthMessage" role={attention ? 'alert' : 'status'}>{message}</p>
        {!ready ? <a className="sfiAuthLink" href="/forgot">Request a new recovery link</a> : null}
        <p className="sfiAuthPrivacy">
          SFI never needs to send you a temporary password or know the password you choose.
        </p>
      </form>
    </AuthFrame>
  );
}

export function PasswordResetSurface({
  mode,
  token,
  error,
}: {
  mode: 'invite' | 'recovery';
  token?: string;
  error?: string;
}) {
  const inviteMode = mode === 'invite';
  const sb = useMemo(() => createBrowserSupabaseClient(), []);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);
  const [attention, setAttention] = useState(false);
  const [message, setMessage] = useState('Verifying el enlace seguro…');

  useEffect(() => {
    if (!inviteMode) return;
    if (!sb) {
      setAttention(true);
      setMessage('The invitation activation service is unavailable.');
      return;
    }
    let active = true;
    const check = async () => {
      // Both Supabase implicit-token and PKCE-code links may land directly on
      // /reset?mode=invite, even when the provider ignored the requested origin.
      // Handle both here rather than depending on the public Home fallback.
      const query = new URLSearchParams(window.location.search);
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const code = query.get('code');
      const accessToken = fragment.get('access_token');
      const refreshToken = fragment.get('refresh_token');
      const callbackType = fragment.get('type');
      const hasTokenPair = Boolean(accessToken && refreshToken);
      const hasCallback = Boolean(code || hasTokenPair);
      let { data: { session } } = await sb.auth.getSession();

      if (hasTokenPair && (!session || session.access_token !== accessToken)) {
        const result = await sb.auth.setSession({
          access_token: accessToken!, refresh_token: refreshToken!,
        });
        session = result.data.session;
      } else if (code && (!session || session.user.user_metadata?.sfi_invitation !== true)) {
        const result = await sb.auth.exchangeCodeForSession(code);
        session = result.data.session;
      }

      // Scrub any one-use token or exchange code from browser history.
      if (hasCallback) window.history.replaceState(window.history.state, '', '/reset?mode=invite');
      if (!active) return;

      // Metadata is not authority. Existing personal users may be invited
      // later, and must pass the same server-side grant + identity check.
      const callbackExpected = !hasTokenPair || callbackType === 'invite' || callbackType === 'recovery';
      const response = session && callbackExpected
        ? await fetch('/api/account/invitation-session', {
            credentials: 'same-origin', cache: 'no-store',
          }).catch(() => null)
        : null;
      const verdict = response?.ok ? await response.json().catch(() => null) as { eligible?: boolean } | null : null;
      if (!active) return;
      if (session && verdict?.eligible === true) {
        setReady(true);
        setAttention(false);
        setMessage('Identity and invitation verified. Define your credential to complete access.');
      } else {
        setReady(false);
        setAttention(true);
        setMessage('No verified invitation was found for this session. Request a new link or sign in with the invited account.');
      }
    };
    void check().catch(() => {
      if (active) { setReady(false); setAttention(true); setMessage('Unable to verify this link. Request a new one.'); }
    });
    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if (!active || !session) return;
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        // Do not declare readiness from an Auth event alone. Verify the
        // existing institutional grant through the governed server route.
        void fetch('/api/account/invitation-session', {
          credentials: 'same-origin', cache: 'no-store',
        }).then(async response => {
          const data = response.ok ? await response.json() as { eligible?: boolean } : null;
          if (!active) return;
          if (data?.eligible === true) {
            setReady(true);
            setAttention(false);
            setMessage('Identity and invitation verified. Define your credential to complete access.');
          }
        }).catch(() => null);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [inviteMode, sb]);

  if (!inviteMode) {
    return <SupabasePasswordRecovery error={error} />;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sb || !ready || busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    const confirmation = String(form.get('confirmation') || '');

    if (password.length < 12) {
      setAttention(true);
      setMessage('Use a password of at least 12 characters.');
      return;
    }
    if (password !== confirmation) {
      setAttention(true);
      setMessage('The two passwords do not match.');
      return;
    }

    setBusy(true);
    setAttention(false);
    const updated = await sb.auth.updateUser({ password });
    if (updated.error) {
      setAttention(true);
      setMessage('The password could not be updated. Request a new link.');
      setBusy(false);
      return;
    }

    let activation: Response;
    try {
      activation = await fetch('/api/account/activate', { method: 'POST', credentials: 'same-origin' });
    } catch {
      setAttention(true);
      setMessage('The password was saved, but SFI could not confirm institutional access. Request review before continuing.');
      setBusy(false);
      return;
    }

    let activationBody: ActivationResponse = {};
    try {
      activationBody = await activation.json() as ActivationResponse;
    } catch {
      activationBody = {};
    }

    if (!activation.ok || activationBody.ok !== true || activationBody.activated !== true) {
      setAttention(true);
      setMessage(
        activationBody.message
          ? `${activationBody.message} The password is already saved; you do not need to define it again.`
          : 'The password was saved, but SFI did not confirm institutional access. Request review before continuing.',
      );
      setBusy(false);
      return;
    }

    setActivated(true);
    setMessage('Identidad verificada y acceso institucional activado.');
    window.location.href = '/entry';
  };

  const state: GateState = activated
    ? 'ACTIVE'
    : attention
      ? 'ACTION_REQUIRED'
      : ready
        ? 'VERIFIED'
        : 'VERIFYING';

  return (
    <AuthFrame
      eyebrow="INSTITUTIONAL INVITATION"
      title="Confirmar acceso"
      lead="You received an access grant to System Friction Institute. Verify your identity and define your own credential to complete activation."
      state={state}
    >
      <form onSubmit={submit} className="sfiAuthForm">
        <div className="sfiAuthStatus" data-state={state.toLowerCase()} aria-live="polite">
          <span>{state.replace('_', ' ')}</span>
          <p>{message}</p>
        </div>

        <label>
          <span>NEW PASSWORD</span>
          <input name="password" type="password" autoComplete="new-password" minLength={12} required disabled={!ready || busy} />
        </label>
        <label>
          <span>CONFIRM PASSWORD</span>
          <input name="confirmation" type="password" autoComplete="new-password" minLength={12} required disabled={!ready || busy} />
        </label>

        <button disabled={!ready || busy}>
          {busy ? 'ACTIVANDO…' : 'CONFIRMAR Y ACTIVAR'}
        </button>
        {attention && !ready ? <a href="/forgot" className="sfiAuthLink">
          Link expired or failed? Request a new one without another founder invitation.
        </a> : null}

        <p className="sfiAuthPrivacy">
          Your password remains private. SFI does not generate it, know it or share it.
        </p>
      </form>
    </AuthFrame>
  );
}
