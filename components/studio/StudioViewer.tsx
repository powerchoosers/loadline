'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';

// A shared Studio document, on its own: read it page by page, pin notes on it, download it. The key to the one PDF
// arrives after # in the link (written by the desktop app's studio-link.ts), so it never reaches this server.

const STORAGE = 'https://utpmvqdmwelnopcdyfpd.supabase.co/storage/v1/object/sign/workspace-artifacts/';
const filePath = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/document\.pdf$/i;
const tokenShape = /^[\w-]+\.[\w-]+\.[\w-]+$/;

type Note = { id: string; page: number; x: number; y: number; text: string };
type Doc = { title: string; url: string; pages: number; pdf: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

function readLink() {
  const key = new URLSearchParams(location.hash.slice(1));
  const file = key.get('f') || '';
  const token = key.get('t') || '';
  if (!filePath.test(file) || !tokenShape.test(token)) return null;
  return { url: `${STORAGE}${file}?token=${token}`, title: (key.get('n') || 'Shared document').slice(0, 200), id: file.split('/')[1] };
}
const fileName = (title: string) => (title.replace(/[^\p{L}\p{N}\s.-]+/gu, '').trim().replace(/\s+/g, '-').slice(0, 90) || 'Loadline-document') + '.pdf';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  );
}

export default function StudioViewer() {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [problem, setProblem] = useState('');
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(0);
  const [annotating, setAnnotating] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState<Note | null>(null);
  const [copied, setCopied] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const storeKey = useRef('');

  useEffect(() => {
    let live = true;
    const link = readLink();
    if (!link) { setProblem('This link is incomplete. Ask the person who sent it to share it again.'); return; }
    storeKey.current = `studio-notes:${link.id}`;
    try { setNotes(JSON.parse(localStorage.getItem(storeKey.current) || '[]')); } catch { /* private mode */ }
    (async () => {
      const response = await fetch(link.url);
      if (!response.ok) throw new Error('This link has expired or the document was removed. Ask for a new one.');
      const data = new Uint8Array(await response.arrayBuffer());
      const source = '/vendor/pdfjs/pdf.min.mjs';
      const pdfjs = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ source);
      pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
      const blobUrl = URL.createObjectURL(new Blob([data.slice()], { type: 'application/pdf' }));
      const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
      if (!live) return;
      document.title = link.title;
      setDoc({ title: link.title, url: blobUrl, pages: pdf.numPages, pdf });
    })().catch(cause => { if (live) setProblem(cause instanceof Error && cause.message.startsWith('This link') ? cause.message : 'The document could not be opened. Try the link again.'); });
    return () => { live = false; };
  }, []);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.round(element.clientWidth)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [doc]);

  // The next page is drawn off screen, then fades in over the one showing.
  useEffect(() => {
    if (!doc || !width) return;
    let live = true;
    (async () => {
      const source = await doc.pdf.getPage(page);
      const base = source.getViewport({ scale: 1 });
      const viewport = source.getViewport({ scale: (width / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.setAttribute('aria-label', `Page ${page} of ${doc.pages}`);
      await source.render({ canvasContext: canvas.getContext('2d'), canvas, viewport }).promise;
      const host = sheet.current;
      if (!live || !host) return;
      host.style.aspectRatio = `${base.width} / ${base.height}`;
      host.appendChild(canvas);
      while (host.children.length > 2) host.firstElementChild?.remove();
      canvas.addEventListener('animationend', () => { while (host.children.length > 1) host.firstElementChild?.remove(); }, { once: true });
    })();
    return () => { live = false; };
  }, [doc, page, width]);

  const save = useCallback((next: Note[]) => {
    setNotes(next);
    try { localStorage.setItem(storeKey.current, JSON.stringify(next)); } catch { /* private mode */ }
  }, []);
  const turn = (next: number) => { setOpen(null); setPage(next); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const place = (event: MouseEvent<HTMLDivElement>) => {
    if (!annotating || open) return;
    const box = event.currentTarget.getBoundingClientRect();
    setOpen({ id: crypto.randomUUID(), page, x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, text: '' });
  };
  const finish = (text: string) => {
    if (!open) return;
    const rest = notes.filter(note => note.id !== open.id);
    save(text.trim() ? [...rest, { ...open, text: text.trim().slice(0, 2000) }] : rest);
    setOpen(null);
  };
  const copyNotes = async () => {
    const lines = [...notes].sort((a, b) => a.page - b.page).map((note, index) => `${index + 1}. Page ${note.page}: ${note.text}`);
    try { await navigator.clipboard.writeText(`Notes on “${doc?.title}”\n${lines.join('\n')}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* blocked */ }
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(null); setAnnotating(false); }
      if ((event.target as HTMLElement).closest('textarea')) return;
      if (event.key === 'ArrowRight' && doc && page < doc.pages) turn(page + 1);
      if (event.key === 'ArrowLeft' && page > 1) turn(page - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [doc, page]);

  if (problem) return <div className="studio-room is-message"><p role="alert">{problem}</p></div>;
  const shown = notes.filter(note => note.page === page && note.id !== open?.id);

  return (
    <div className="studio-room">
      <header className="studio-room-head">
        <h1>{doc?.title || 'Opening document…'}</h1>
        {doc && <a className="studio-room-download" href={doc.url} download={fileName(doc.title)}>Download PDF</a>}
      </header>

      <div className={`studio-room-stage${annotating ? ' is-annotating' : ''}`} ref={stage}>
        <div className="studio-room-sheet" ref={sheet} />
        {doc && (
          <div className="studio-room-layer" onClick={place}>
            {shown.map((note, index) => (
              <button key={note.id} type="button" className="studio-room-pin" style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%` }}
                aria-label={`Note: ${note.text}`} onClick={event => { event.stopPropagation(); setOpen(note); }}>{index + 1}</button>
            ))}
            {open && open.page === page && (
              <form className="studio-room-note" style={{ left: `${Math.min(open.x, 0.62) * 100}%`, top: `${open.y * 100}%` }}
                onClick={event => event.stopPropagation()}
                onSubmit={event => { event.preventDefault(); finish(new FormData(event.currentTarget).get('text') as string); }}>
                <textarea name="text" autoFocus rows={2} placeholder="Add a comment…" defaultValue={open.text} aria-label="Comment"
                  onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
                <div>
                  {notes.some(note => note.id === open.id) && <button type="button" onClick={() => finish('')}>Delete</button>}
                  <button type="button" onClick={() => setOpen(null)}>Cancel</button>
                  <button type="submit" className="is-save">Save</button>
                </div>
              </form>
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
            title={annotating ? 'Stop annotating (Esc)' : 'Annotate'} onClick={() => { setAnnotating(on => !on); setOpen(null); }}>
            {annotating ? <span aria-hidden="true">✕</span> : (
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 4.1 12 6M5.1 8l-2.9-.8M6 12l-1.9 2M7.2 2.2 8 5.1" />
                <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
              </svg>
            )}
          </button>
          {notes.length > 0 && (
            <button type="button" className="studio-room-pill is-button" onClick={() => void copyNotes()}>
              {copied ? 'Copied' : `Copy notes (${notes.length})`}
            </button>
          )}
        </nav>
      )}
      {annotating && <p className="studio-room-hint">Click the page to comment. Your notes stay in this browser; copy them to send them back.</p>}
    </div>
  );
}
