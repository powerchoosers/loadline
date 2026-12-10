'use client';

import { useEffect, useState } from 'react';

// Stripe Checkout returns here. Nothing is trusted from the address: the app reads the real
// plan and credit balance from Loadline Cloud when it comes back to the front.
const APP_URL = 'com.loadline.aiapp://billing';

type State = 'checking' | 'plan' | 'credits' | 'canceled' | 'none';

export default function BillingComplete() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const canceled = params.get('checkout') === 'canceled' || params.get('credits') === 'canceled';
    setState(canceled ? 'canceled' : params.get('checkout') === 'success' ? 'plan' : params.get('credits') === 'success' ? 'credits' : 'none');
    window.history.replaceState({}, document.title, window.location.pathname);
  }, []);

  const copy =
    state === 'plan'
      ? { title: 'Payment received', body: 'Your Loadline Pro plan is being set up. Return to the app and it will update in a moment.' }
      : state === 'credits'
        ? { title: 'Payment received', body: 'Your credits are being added. Return to the app and your balance will update in a moment.' }
        : state === 'canceled'
          ? { title: 'Checkout canceled', body: 'No payment was taken. You can start again any time from Loadline.' }
          : state === 'none'
            ? { title: 'Nothing to finish here', body: 'Open Loadline to manage your plan and credits.' }
            : { title: 'Finishing up', body: 'One moment.' };
  const done = state === 'plan' || state === 'credits';

  return (
    <div className={`ac-card ac-${done ? 'success' : state}`}>
      <div className="ac-mark" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/loadline.svg" alt="" width={44} height={44} />
        {done && (
          <svg className="ac-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </div>
      <h1 id="ac-title">{copy.title}</h1>
      <p className="ac-body" aria-live="polite">{copy.body}</p>
      <div className="ac-actions">
        {state !== 'checking' && <a className="btn btn-primary" href={APP_URL}>Open Loadline</a>}
      </div>
    </div>
  );
}
