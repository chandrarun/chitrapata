import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, Expand, ExternalLink, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';

type PdfViewerProps = {
  src: string;
  title: string;
};

export function PdfViewer({ src, title }: PdfViewerProps) {
  const labelId = useId();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  const exitFullscreen = useCallback(() => setFullscreen(false), []);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitFullscreen();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [fullscreen, exitFullscreen]);

  const embedSrc = `${src}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`;

  const chrome = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
      <p id={labelId} className="min-w-0 truncate font-display text-sm text-muted">
        {title}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-text"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(75, z - 15))}
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-12 text-center text-xs tabular-nums text-muted">{zoom}%</span>
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-text"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(175, z + 15))}
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <a
          href={src}
          download
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs text-muted transition hover:bg-surface-2 hover:text-text"
        >
          <Download className="h-4 w-4" />
          Download
        </a>
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs text-muted transition hover:bg-surface-2 hover:text-text"
        >
          <ExternalLink className="h-4 w-4" />
          Open
        </a>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-text transition hover:bg-accent/20"
          aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          onClick={() => setFullscreen((v) => !v)}
        >
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
          {fullscreen ? 'Exit' : 'Fullscreen'}
        </button>
      </div>
    </div>
  );

  const frame = (
    <div className="relative min-h-0 flex-1 overflow-auto bg-[#1a2420]">
      <iframe
        ref={frameRef}
        title={title}
        src={embedSrc}
        className="h-full w-full border-0 bg-white origin-top transition-transform duration-200"
        style={{
          minHeight: fullscreen ? '100%' : '70vh',
          transform: `scale(${zoom / 100})`,
          width: `${10000 / zoom}%`,
          height: fullscreen ? `${10000 / zoom}%` : undefined,
        }}
        aria-labelledby={labelId}
      />
    </div>
  );

  if (fullscreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        className="fixed inset-0 z-50 flex flex-col bg-bg"
      >
        {chrome}
        {frame}
      </div>
    );
  }

  return (
    <div className="flex min-h-[70vh] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_20px_50px_-28px_rgba(20,36,28,0.35)]">
      {chrome}
      {frame}
    </div>
  );
}
