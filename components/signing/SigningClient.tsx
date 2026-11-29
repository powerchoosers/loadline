'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import AdoptSignature, { type Adopted } from './AdoptSignature';
import { DocumentPage, loadPdf, type LoadedPdf } from './SigningDocument';

// The signer endpoint. It accepts only the token from the emailed link.
const SIGN_API = 'https://utpmvqdmwelnopcdyfpd.supabase.co/functions/v1/esign-sign';

type Field = { id: string; type: 'signature' | 'initials' | 'text' | 'date'; page: number; x: number; y: number; w: number; h: number; required: boolean; label: string };
type Session = {
  state: 'ready' | 'signed' | 'completed' | 'declined' | 'voided' | 'expired';
  title: string; message: string; documentId: string; expiresAt: string; pageCount: number;
  sender: { name: string; email: string };
  signer: { name: string; email: string; consented: boolean };
  consent: { version: string; title: string; paragraphs: string[]; statement: string };
  fields: Field[]; documentUrl: string | null;
};

const LABELS = { signature: 'Sign here', initials: 'Initial', text: 'Text', date: 'Date signed' };

export default function SigningClient() {
  const token = useRef('');
  const [session, setSession] = useState<Session>();
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [agree, setAgree] = useState(false);
  const [doc, setDoc] = useState<LoadedPdf>();
  const [width, setWidth] = useState(0);
  const [adopting, setAdopting] = useState<string>();
  const [adopted, setAdopted] = useState<Adopted>();
  const [placed, setPlaced] = useState<Record<string, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [intent, setIntent] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const column = useRef<HTMLDivElement>(null);

  const call = useCallback(async <T,>(action: string, extra: Record<string, unknown> = {}): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(SIGN_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...extra, action, token: token.current }), referrerPolicy: 'no-referrer' });
    } catch {
      throw new Error('We could not reach Loadline. Check your connection and try again.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : 'Signing is not available right now. Try again.');
    return result as T;
  }, []);

  const load = useCallback(async () => {
    try { setSession(await call<Session>('open')); setFatal(''); }
    catch (problem) { setFatal((problem as Error).message); }
  }, [call]);

  useEffect(() => {
    // The token is after "#", so it is never sent to the web server or in a referrer.
    const read = () => {
      token.current = window.location.hash.slice(1);
      setSession(undefined); setDoc(undefined); setAdopted(undefined); setPlaced({}); setValues({}); setIntent(false); setAgree(false); setError('');
      if (!/^[0-9a-f]{64}$/.test(token.current)) { setFatal('This signing link is not complete. Open it from the button in your email.'); return; }
      void load();
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [load]);

  const reviewing = session?.state === 'ready' && session.signer.consented;
  const url = reviewing ? session.documentUrl : null;
  useEffect(() => {
    if (!url) return;
    let live = true;
    let loaded: LoadedPdf | undefined;
    void loadPdf(url).then(next => { if (!live) { next.destroy(); return; } loaded = next; setDoc(next); })
      .catch(() => { if (live) setError('The document could not be shown. Reload the page.'); });
    return () => { live = false; loaded?.destroy(); };
  }, [url]);

  useEffect(() => {
    const node = column.current;
    if (!node) return;
    const measure = () => setWidth(Math.min(860, Math.max(260, node.clientWidth - 24)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [doc]);

  async function run(key: string, work: () => Promise<void>) {
    if (busy) return;
    setBusy(key); setError('');
    try { await work(); } catch (problem) { setError((problem as Error).message); } finally { setBusy(''); }
  }

  if (fatal) return <Notice title="We could not open this document"><p>{fatal}</p><button type="button" className="btn btn-quiet" onClick={() => { setFatal(''); void load(); }}>Try again</button></Notice>;
  if (!session) return <div className="sign-center" role="status"><span className="sign-spinner" aria-hidden="true" /><p>Opening your document…</p></div>;

  const { sender, signer } = session;
  if (session.state !== 'ready') {
    const copy = {
      completed: ['Signing is complete', 'Everyone has signed. A completed copy with its certificate was emailed to you.'],
      signed: ['You have signed', 'Thank you. When everyone has signed, a completed copy will be emailed to you.'],
      declined: ['This document was declined', `Nothing more is needed. Contact ${sender.name} at ${sender.email} with any questions.`],
      voided: ['This document was withdrawn', `${sender.name} canceled this request. Contact them at ${sender.email} with any questions.`],
      expired: ['This link has expired', `Ask ${sender.name} at ${sender.email} to send a new link.`],
    }[session.state];
    return (
      <Notice title={copy[0]} done={session.state === 'completed' || session.state === 'signed'}>
        <p>{copy[1]}</p>
        {session.state === 'completed' && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void run('download', async () => { window.location.assign((await call<{ url: string }>('download')).url); })}>{busy ? 'Preparing…' : 'Download signed copy'}</button>}
        {error && <p className="sign-error" role="alert">{error}</p>}
      </Notice>
    );
  }

  const declineBlock = declining ? (
    <div className="sign-decline">
      <label className="sign-label">Reason (optional)<textarea rows={3} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <div className="sign-dialog-actions">
        <button type="button" className="btn btn-quiet btn-small" disabled={!!busy} onClick={() => setDeclining(false)}>Keep reviewing</button>
        <button type="button" className="btn btn-small sign-danger" disabled={!!busy} onClick={() => void run('decline', async () => { await call('decline', { reason }); setDeclining(false); await load(); })}>{busy === 'decline' ? 'Declining…' : 'Decline to sign'}</button>
      </div>
    </div>
  ) : <button type="button" className="sign-link" onClick={() => setDeclining(true)}>Decline to sign</button>;

  if (!signer.consented) {
    return (
      <div className="sign-consent">
        <Brand />
        <p className="sign-small">{sender.name} ({sender.email}) sent a document to {signer.email}</p>
        <h1>{session.title}</h1>
        {session.message && <blockquote>{session.message}</blockquote>}
        <section aria-labelledby="consent-title">
          <h2 id="consent-title">{session.consent.title}</h2>
          {session.consent.paragraphs.map(text => <p key={text}>{text}</p>)}
        </section>
        <label className="sign-check"><input type="checkbox" checked={agree} onChange={event => setAgree(event.target.checked)} /><span>I agree to use electronic records and signatures for this document.</span></label>
        {error && <p className="sign-error" role="alert">{error}</p>}
        <button type="button" className="btn btn-primary sign-wide" disabled={!agree || !!busy} onClick={() => void run('consent', async () => { await call('consent', { agree: true, version: session.consent.version }); await load(); })}>{busy === 'consent' ? 'Saving…' : 'I agree, show the document'}</button>
        {declineBlock}
      </div>
    );
  }

  const isDone = (field: Field) => field.type === 'date' ? true : field.type === 'text' ? !!values[field.id]?.trim() : !!placed[field.id];
  const ordered = [...session.fields].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const required = ordered.filter(field => field.required && field.type !== 'date');
  const completed = required.filter(isDone).length;
  const next = required.find(field => !isDone(field));
  const needsInitials = session.fields.some(field => field.type === 'initials');
  const goTo = (field: Field) => {
    const node = document.getElementById(`field-${field.id}`);
    node?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    (node?.matches('input,button') ? node : node?.querySelector<HTMLElement>('input,button'))?.focus({ preventScroll: true });
  };
  const today = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date());

  const finish = () => void run('submit', async () => {
    await call('submit', { intent: true, signedName: adopted!.name, signature: adopted!.signature, initials: adopted!.initials || undefined, values });
    await load();
    window.scrollTo(0, 0);
  });

  return (
    <div className="sign-review">
      <header className="sign-bar">
        <Brand />
        <div className="sign-bar-title"><h1>{session.title}</h1><p>From {sender.name} · {sender.email}</p></div>
        <span className="sign-count" role="status">{completed} of {required.length} done</span>
        {next && <button type="button" className="btn btn-quiet btn-small" disabled={!doc} onClick={() => goTo(next)}>Next field</button>}
      </header>

      <div className="sign-column" ref={column}>
        {!doc && !error && <div className="sign-center" role="status"><span className="sign-spinner" aria-hidden="true" /><p>Loading pages…</p></div>}
        {doc && width > 0 && doc.pages.map((size, index) => (
          <DocumentPage key={index} pdf={doc.pdf} index={index} size={size} width={width}>
            {ordered.filter(field => field.page === index).map(field => {
              const height = field.h * width * size.height / size.width;
              const style = { left: `${field.x * 100}%`, top: `${field.y * 100}%`, width: `${field.w * 100}%`, height: `${field.h * 100}%`, fontSize: Math.min(16, Math.max(9, height * 0.58)) };
              const name = `${field.label || LABELS[field.type]}${field.required ? '' : ' (optional)'}, page ${index + 1}`;
              if (field.type === 'text') return <input key={field.id} id={`field-${field.id}`} className={`sign-field is-text${values[field.id]?.trim() ? ' is-done' : ''}`} style={style} aria-label={name} aria-required={field.required} placeholder={field.label || (field.required ? 'Required' : 'Optional')} maxLength={200} value={values[field.id] || ''} onChange={event => setValues(current => ({ ...current, [field.id]: event.target.value }))} />;
              if (field.type === 'date') return <span key={field.id} id={`field-${field.id}`} className="sign-field is-date is-done" style={style} aria-label={`${name}: ${today}`}>{today}</span>;
              const image = field.type === 'signature' ? adopted?.signature : adopted?.initials;
              return (
                <button key={field.id} id={`field-${field.id}`} type="button" className={`sign-field${placed[field.id] ? ' is-done' : ''}`} style={style} aria-label={placed[field.id] ? `${name}: added. Select to change.` : name}
                  onClick={() => { if (!adopted || placed[field.id] || !image) setAdopting(field.id); else setPlaced(current => ({ ...current, [field.id]: true })); }}>
                  {placed[field.id] && image ? <img src={image} alt="" /> : LABELS[field.type]}
                </button>
              );
            })}
          </DocumentPage>
        ))}
      </div>

      <footer className="sign-footer">
        {adopted && <button type="button" className="sign-link" onClick={() => setAdopting('')}>Change signature</button>}
        {declineBlock}
        <div className="sign-finish">
          <label className="sign-check"><input type="checkbox" checked={intent} onChange={event => setIntent(event.target.checked)} /><span>{session.consent.statement}</span></label>
          <button type="button" className="btn btn-primary" disabled={!!next || !intent || !adopted || !doc || !!busy} onClick={finish}>{busy === 'submit' ? 'Signing…' : 'Finish signing'}</button>
        </div>
        {error && <p className="sign-error" role="alert">{error}</p>}
      </footer>

      {adopting !== undefined && (
        <AdoptSignature
          signerName={adopted?.name || signer.name} needsInitials={needsInitials} statement={session.consent.statement}
          onCancel={() => setAdopting(undefined)}
          onAdopt={value => {
            setAdopted(value);
            if (adopting) setPlaced(current => ({ ...current, [adopting]: true }));
            setAdopting(undefined);
          }}
        />
      )}
    </div>
  );
}

function Brand() {
  return <div className="sign-brand">Loadline</div>;
}

function Notice({ title, done, children }: { title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <div className="sign-center">
      <Brand />
      {done && <span className="sign-done" aria-hidden="true">✓</span>}
      <h1>{title}</h1>
      {children}
    </div>
  );
}
