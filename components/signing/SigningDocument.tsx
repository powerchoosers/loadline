'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

export type PdfPage = { width: number; height: number };
export type LoadedPdf = { pdf: PDFDocumentProxy; pages: PdfPage[]; destroy: () => void };

export async function loadPdf(url: string): Promise<LoadedPdf> {
  // Loaded on demand: pdf.js needs browser APIs and is only wanted once there is a document to show.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const response = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('The document could not be loaded. Reload the page.');
  const task = pdfjs.getDocument({ data: new Uint8Array(await response.arrayBuffer()), isEvalSupported: false });
  const pdf = await task.promise;
  const pages: PdfPage[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 });
    pages.push({ width, height });
  }
  return { pdf, pages, destroy: () => void task.destroy() };
}

export function DocumentPage({ pdf, index, size, width, children }: { pdf: PDFDocumentProxy; index: number; size: PdfPage; width: number; children: React.ReactNode }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(index < 2);
  useEffect(() => {
    if (near || !holder.current) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setNear(true); }, { rootMargin: '800px' });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, [near]);
  useEffect(() => {
    if (!near || !width) return;
    let live = true;
    let task: RenderTask | undefined;
    void pdf.getPage(index + 1).then(async page => {
      if (!live) return;
      const viewport = page.getViewport({ scale: (width / size.width) * Math.min(2, window.devicePixelRatio || 1) });
      const buffer = document.createElement('canvas');
      buffer.width = Math.round(viewport.width); buffer.height = Math.round(viewport.height);
      task = page.render({ canvas: buffer, canvasContext: buffer.getContext('2d')!, viewport });
      await task.promise;
      if (!live || !canvas.current) return;
      canvas.current.width = buffer.width; canvas.current.height = buffer.height;
      canvas.current.getContext('2d')!.drawImage(buffer, 0, 0);
    }).catch(() => {});
    return () => { live = false; task?.cancel(); };
  }, [pdf, index, near, width, size.width]);
  return (
    <div ref={holder} className="sign-paper" style={{ width, height: (width * size.height) / size.width }}>
      <canvas ref={canvas} role="img" aria-label={`Page ${index + 1} of the document`} />
      {children}
    </div>
  );
}
