'use client';

import { useEffect, useRef, useState } from 'react';

export type Adopted = { signature: string; initials: string; name: string };

export const initialsOf = (name: string) => name.trim().split(/\s+/).map(word => Array.from(word)[0] || '').join('').slice(0, 4).toUpperCase();

const INK = '#14213d';

/** Draws typed text as a signature on a transparent canvas, shrinking it to fit. */
function typedImage(text: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  const family = getComputedStyle(document.querySelector('.sign-page')!).getPropertyValue('--font-signature') || 'cursive';
  let size = height * 0.62;
  const font = () => `600 ${size}px ${family}, cursive`;
  context.font = font();
  while (context.measureText(text).width > width - 32 && size > 18) { size -= 2; context.font = font(); }
  context.fillStyle = INK; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, width / 2, height / 2);
  return trim(canvas);
}

/** Crops the empty margin so the signature fills the box it is placed in. */
function trim(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (pixels[(y * width + x) * 4 + 3] > 8) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  if (right < 0) return '';
  const pad = 6;
  left = Math.max(0, left - pad); top = Math.max(0, top - pad); right = Math.min(width - 1, right + pad); bottom = Math.min(height - 1, bottom + pad);
  const out = document.createElement('canvas');
  out.width = right - left + 1; out.height = bottom - top + 1;
  out.getContext('2d')!.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

function DrawPad({ label, width, height, onChange }: { label: string; width: number; height: number; onChange: (image: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  const point = (event: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { id: event.pointerId, x: ((event.clientX - rect.left) / rect.width) * width, y: ((event.clientY - rect.top) / rect.height) * height };
  };
  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = canvas.current!.getContext('2d')!;
    context.strokeStyle = INK; context.lineWidth = 3.5; context.lineCap = 'round'; context.lineJoin = 'round';
    context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke();
  };
  const finish = () => { if (!last.current) return; last.current = null; onChange(trim(canvas.current!)); };
  return (
    <div className="sign-pad">
      <div className="sign-pad-head">
        <span>{label}</span>
        <button type="button" onClick={() => { canvas.current!.getContext('2d')!.clearRect(0, 0, width, height); onChange(''); }}>Clear</button>
      </div>
      <canvas
        ref={canvas} width={width} height={height} aria-label={`${label}: draw with a mouse, finger or pen`}
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); const next = point(event); last.current = next; stroke(next, { x: next.x + 0.1, y: next.y }); }}
        onPointerMove={event => { if (last.current?.id !== event.pointerId) return; const next = point(event); stroke(last.current, next); last.current = next; }}
        onPointerUp={finish} onPointerCancel={finish}
      />
    </div>
  );
}

export default function AdoptSignature({ signerName, needsInitials, statement, onAdopt, onCancel }: {
  signerName: string; needsInitials: boolean; statement: string; onAdopt: (value: Adopted) => void; onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'type' | 'draw'>('type');
  const [name, setName] = useState(signerName);
  const [initialsText, setInitialsText] = useState(initialsOf(signerName));
  const [typed, setTyped] = useState({ signature: '', initials: '' });
  const [drawn, setDrawn] = useState({ signature: '', initials: '' });

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => {
      if (live) setTyped({ signature: name.trim() ? typedImage(name.trim(), 640, 170) : '', initials: initialsText.trim() ? typedImage(initialsText.trim(), 260, 150) : '' });
    });
    return () => { live = false; };
  }, [name, initialsText]);

  const value = mode === 'type' ? typed : drawn;
  const ready = name.trim().length >= 2 && !!value.signature && (!needsInitials || !!value.initials);

  return (
    <dialog ref={dialog} className="sign-dialog" aria-labelledby="adopt-title" onCancel={event => { event.preventDefault(); onCancel(); }}>
      <form onSubmit={event => { event.preventDefault(); if (ready) onAdopt({ signature: value.signature, initials: needsInitials ? value.initials : '', name: name.trim() }); }}>
        <h2 id="adopt-title">Adopt your signature</h2>
        <label className="sign-label">Full name<input value={name} maxLength={200} autoComplete="name" onChange={event => { setName(event.target.value); setInitialsText(initialsOf(event.target.value)); }} /></label>
        <div className="sign-tabs" role="tablist" aria-label="Signature style">
          <button type="button" role="tab" aria-selected={mode === 'type'} onClick={() => setMode('type')}>Type</button>
          <button type="button" role="tab" aria-selected={mode === 'draw'} onClick={() => { setMode('draw'); setDrawn({ signature: '', initials: '' }); }}>Draw</button>
        </div>
        {mode === 'type' ? (
          <>
            <div className="sign-preview">{typed.signature && <img src={typed.signature} alt={`Signature preview for ${name}`} />}</div>
            {needsInitials && (
              <div className="sign-initials-row">
                <label className="sign-label">Initials<input value={initialsText} maxLength={4} onChange={event => setInitialsText(event.target.value)} /></label>
                <div className="sign-preview is-small">{typed.initials && <img src={typed.initials} alt="Initials preview" />}</div>
              </div>
            )}
          </>
        ) : (
          <>
            <DrawPad label="Signature" width={640} height={170} onChange={image => setDrawn(current => ({ ...current, signature: image }))} />
            {needsInitials && <DrawPad label="Initials" width={640} height={150} onChange={image => setDrawn(current => ({ ...current, initials: image }))} />}
          </>
        )}
        <p className="sign-small">{statement}</p>
        <div className="sign-dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!ready}>Adopt and place</button>
        </div>
      </form>
    </dialog>
  );
}
