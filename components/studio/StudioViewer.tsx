'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { burst, cursor } from './marks';

// A shared Studio document: read it page by page, comment on any part of it, see the team's comments, download it.
// The key after # in the link is the whole permission; the desktop app's studio-share function checks it every time.

const API = 'https://utpmvqdmwelnopcdyfpd.supabase.co/functions/v1/studio-share';
const PAGE_W = 816;
const PAGE_H = 1056;

type Anchor = { page: number; left: number; top: number; width: number; height: number; quote: string };
type Comment = { id: string; parentId: string | null; author: string; team: boolean; body: string; anchor: Anchor | null; resolved: boolean; at: string };
type Doc = { title: string; pages: number; html: string; download: string };
type Box = { left: number; top: number; width: number; height: number };

async function call(key: string, body: Record<string, unknown>) {
  const response = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, ...body }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'That did not work. Try again.');
  return data;
}
const when = (value: string) => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  );
}

export default function StudioViewer() {
  const [key, setKey] = useState('');
  const [doc, setDoc] = useState<Doc | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [problem, setProblem] = useState('');
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(0);
  const [annotating, setAnnotating] = useState(false);
  const [hover, setHover] = useState<Box | null>(null);
  const [draft, setDraft] = useState<Anchor | null>(null);
  const [openId, setOpenId] = useState('');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const lastHover = useRef<Box | null>(null);
  if (hover) lastHover.current = hover;

  useEffect(() => {
    const found = new URLSearchParams(location.hash.slice(1)).get('k') || '';
    try { setName(localStorage.getItem('studio-name') || ''); } catch { /* private mode */ }
    if (!found) { setProblem('This link is incomplete. Ask the person who sent it to share it again.'); return; }
    setKey(found);
    call(found, { action: 'open' }).then(data => {
      document.title = data.title;
      setDoc({ title: data.title, pages: data.pages, html: data.html, download: data.download });
      setComments(data.comments);
    }).catch(cause => setProblem(cause.message));
  }, []);

  // New comments from the team (and from others with the link) appear while the page is open.
  useEffect(() => {
    if (!key || !doc) return;
    const read = () => { if (!document.hidden) call(key, { action: 'comments' }).then(data => setComments(data.comments)).catch(() => {}); };
    const timer = setInterval(read, 4000);
    document.addEventListener('visibilitychange', read);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', read); };
  }, [key, doc]);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setScale(element.clientWidth / PAGE_W));
    observer.observe(element);
    return () => observer.disconnect();
  }, [doc]);

  const close = useCallback(() => { setDraft(null); setOpenId(''); setText(''); setError(''); }, []);
  const turn = (next: number) => { close(); setHover(null); lastHover.current = null; setPage(next); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { if (draft || openId) close(); else setAnnotating(false); }
      if ((event.target as HTMLElement).closest('textarea, input')) return;
      if (event.key === 'ArrowRight' && doc && page < doc.pages) turn(page + 1);
      if (event.key === 'ArrowLeft' && page > 1) turn(page - 1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });

  const place = (box: Box) => {
    const top = box.top - PAGE_H * (page - 1);
    const corner = (on: boolean) => (on ? '10px' : '4px');
    const l = box.left <= 1, r = box.left + box.width >= PAGE_W - 1, t = top <= 1, b = top + box.height >= PAGE_H - 1;
    return { left: box.left * scale, top: top * scale, width: box.width * scale, height: box.height * scale, borderRadius: `${corner(t && l)} ${corner(t && r)} ${corner(b && r)} ${corner(b && l)}` };
  };
  const find = (event: MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const frame = stage.current?.querySelector<HTMLIFrameElement>('.is-active iframe');
    const hit = frame?.contentDocument?.elementFromPoint((event.clientX - bounds.left) / scale, (event.clientY - bounds.top) / scale + PAGE_H * (page - 1));
    if (!hit || hit.matches('html,body,.pdf-page,.pdf-page-inner,.pdf-body')) return null;
    const element = hit.closest('svg') ?? hit;
    const rect = element.getBoundingClientRect();
    return { element, box: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } };
  };
  const pick = (event: MouseEvent<HTMLDivElement>) => {
    if (!annotating || event.target !== event.currentTarget) return;
    if (draft || openId) { close(); return; }
    const found = find(event);
    if (!found) return;
    burst(event.clientX, event.clientY);
    const words = (found.element.textContent || '').replace(/\s+/g, ' ').trim();
    setHover(null);
    setDraft({ page, ...found.box, quote: words ? words.slice(0, 600) : found.element.matches('img') ? 'Image' : 'Graphic' });
  };

  const send = async (parentId?: string) => {
    if (!text.trim() || !name.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const data = await call(key, { action: 'comment', name: name.trim(), body: text.trim(), parentId, anchor: parentId ? undefined : draft });
      setComments(data.comments);
      try { localStorage.setItem('studio-name', name.trim()); } catch { /* private mode */ }
      setText('');
      if (!parentId) setDraft(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'That did not work.'); }
    finally { setBusy(false); }
  };

  if (problem) return <div className="studio-room is-message"><p role="alert">{problem}</p></div>;

  const pins = comments.filter(item => !item.parentId && item.anchor && !item.resolved);
  const open = pins.find(item => item.id === openId);
  const chosen = draft ?? open?.anchor ?? null;
  const chosenPlace = chosen && scale ? place(chosen) : null;
  const composer = (parentId?: string) => (
    <form className="studio-room-compose" onSubmit={event => { event.preventDefault(); void send(parentId); }}>
      <input value={name} onChange={event => setName(event.target.value)} placeholder="Your name" aria-label="Your name" maxLength={80} />
      <div>
        <textarea autoFocus rows={1} value={text} onChange={event => setText(event.target.value)} placeholder={parentId ? 'Reply…' : 'Add a comment…'} aria-label={parentId ? 'Reply' : 'Comment'} maxLength={4000}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(parentId); } }} />
        <button type="submit" aria-label="Save comment" disabled={busy || !text.trim() || !name.trim()}>
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );

  return (
    <div className="studio-room">
      <header className="studio-room-head">
        <h1>{doc?.title || 'Opening document…'}</h1>
        {doc?.download && <a className="studio-room-download" href={doc.download}>Download PDF</a>}
      </header>

      <div className="studio-room-stage" ref={stage} style={{ height: scale ? PAGE_H * scale : undefined }}>
        {doc && scale > 0 && Array.from({ length: doc.pages }, (_, index) => (
          <div key={index} className={`studio-room-sheet${index + 1 === page ? ' is-active' : ''}`} aria-hidden={index + 1 !== page}>
            <iframe title={`Page ${index + 1}`} sandbox="allow-same-origin" scrolling="no" srcDoc={doc.html} tabIndex={-1}
              style={{ width: PAGE_W, height: PAGE_H * doc.pages, marginTop: -PAGE_H * index, zoom: scale }} />
          </div>
        ))}
        {doc && (
          <div className={`studio-room-layer${annotating ? ' is-annotating' : ''}`} style={annotating ? { cursor } : undefined}
            onPointerMove={event => { if (annotating && !chosen) setHover(find(event)?.box ?? null); }} onPointerLeave={() => setHover(null)} onClick={pick}>
            {annotating && !chosen && lastHover.current && <span className={`studio-room-box is-hover${hover ? '' : ' is-away'}`} style={place(lastHover.current)} />}
            {chosenPlace && <span className="studio-room-box" style={chosenPlace} />}
            {pins.filter(pin => pin.anchor!.page === page).map(pin => (
              <button key={pin.id} type="button" className="studio-room-pin" style={{ left: place(pin.anchor!).left, top: place(pin.anchor!).top }}
                aria-label={`Comment ${pins.indexOf(pin) + 1} by ${pin.author}`} onClick={event => { event.stopPropagation(); setDraft(null); setText(''); setOpenId(pin.id); }}>
                {pins.indexOf(pin) + 1}
              </button>
            ))}
            {chosenPlace && (
              <div className="studio-room-pop" onClick={event => event.stopPropagation()}
                style={{ left: Math.max(0, Math.min(chosenPlace.left, PAGE_W * scale - 320)), top: chosenPlace.top + chosenPlace.height + 10 > PAGE_H * scale - 180 ? Math.max(8, chosenPlace.top - 190) : chosenPlace.top + chosenPlace.height + 10 }}>
                <button type="button" className="studio-room-close" aria-label="Close" onClick={close}>✕</button>
                {open && (
                  <ul>
                    {[open, ...comments.filter(item => item.parentId === open.id)].map(item => (
                      <li key={item.id}>
                        <span aria-hidden="true">{item.author.trim().charAt(0).toUpperCase()}</span>
                        <div><p><strong>{item.author}</strong><small>{when(item.at)}</small></p><p>{item.body}</p></div>
                      </li>
                    ))}
                  </ul>
                )}
                {composer(open?.id)}
              </div>
            )}
          </div>
        )}
      </div>

      {doc && (
        <nav className="studio-room-bar" aria-label="Document controls">
          {doc.pages > 1 && (
            <div className="studio-room-pill">
              <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => turn(page - 1)}><Chevron direction="left" /></button>
              <span>{page} of {doc.pages}</span>
              <button type="button" aria-label="Next page" disabled={page >= doc.pages} onClick={() => turn(page + 1)}><Chevron direction="right" /></button>
            </div>
          )}
          <button type="button" className="studio-room-round" aria-pressed={annotating} aria-label={annotating ? 'Stop annotating' : 'Annotate'}
            title={annotating ? 'Stop annotating (Esc)' : 'Annotate'} onClick={() => { setAnnotating(on => !on); close(); setHover(null); lastHover.current = null; }}>
            {annotating ? <span aria-hidden="true">✕</span> : (
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 4.1 12 6M5.1 8l-2.9-.8M6 12l-1.9 2M7.2 2.2 8 5.1" />
                <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
              </svg>
            )}
          </button>
        </nav>
      )}
      {annotating && <p className="studio-room-hint">Click any part of the page to comment. Everyone with this link can see the comments.</p>}
    </div>
  );
}
