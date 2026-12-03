'use client';

import { useEffect, useState } from 'react';

// Supabase sends the browser here after Google sign-in. The page hands only the
// one-time code (or the error) to the desktop app, never tokens from a fragment.
const APP_CALLBACK = 'com.loadline.aiapp://auth/callback';
const FORWARDED = ['code', 'error', 'error_code', 'error_description'];

type State = { kind: 'checking' } | { kind: 'success'; href: string } | { kind: 'error'; href: string } | { kind: 'none' };

export default function AuthComplete() {
  const [state, setState] = useState<State>({ kind: 'checking' });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forward = new URLSearchParams();
    for (const key of FORWARDED) {
      const value = params.get(key);
      if (value) forward.set(key, value.slice(0, 2048));
    }
    // One-time data should not stay in the address bar or history.
    window.history.replaceState({}, document.title, window.location.pathname);
    if (![...forward.keys()].length) {
      setState({ kind: 'none' });
      return;
    }
    const href = `${APP_CALLBACK}?${forward.toString()}`;
    const failed = forward.has('error') || forward.has('error_code') || !forward.has('code');
    setState({ kind: failed ? 'error' : 'success', href });
    window.location.href = href;
  }, []);

  const copy =
    state.kind === 'success'
      ? { title: "You're signed in", body: 'Continue in the Loadline app. You can close this tab once it opens.' }
      : state.kind === 'error'
        ? { title: 'Sign-in did not finish', body: 'Return to the Loadline app to see what happened, then try again.' }
        : state.kind === 'none'
          ? { title: 'Nothing to finish here', body: 'Open Loadline and choose Sign in with Google to start again.' }
          : { title: 'Finishing sign-in', body: 'Returning you to the Loadline app.' };

  return (
    <div className={`ac-card ac-${state.kind}`}>
      <div className="ac-mark" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/loadline.svg" alt="" width={44} height={44} />
        {state.kind === 'success' && (
          <svg className="ac-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </div>
      <h1 id="ac-title">{copy.title}</h1>
      <p className="ac-body" aria-live="polite">{copy.body}</p>
      <div className="ac-actions">
        {state.kind === 'success' || state.kind === 'error' ? (
          <a className="btn btn-primary" href={state.href}>Open Loadline</a>
        ) : state.kind === 'none' ? (
          <a className="btn btn-quiet" href="/download">Get Loadline</a>
        ) : null}
      </div>
    </div>
  );
}
