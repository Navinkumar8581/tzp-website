import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatBytes } from '../../services/constants';

const ZOOM_LEVELS = [50, 65, 75, 85, 100, 110, 125, 150, 175, 200, 250, 300];

export type ViewerPptEngine = 'office' | 'google';

export interface ViewerDocument {
  id: number;
  title: string;
  url: string;
  fileType: 'PDF' | 'PPT' | 'PPTX';
  fileSizeBytes: number;
  className: string;
  subjectName?: string | null;
  chapterTitle?: string | null;
}

interface DocumentViewerProps {
  doc: ViewerDocument;
  onClose: () => void;
  onDownload: () => Promise<void> | void;
  downloading?: boolean;
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
}

function isPptType(fileType: string): boolean {
  return fileType === 'PPT' || fileType === 'PPTX';
}

function buildPdfUrl(sourceUrl: string, zoom: number): string {
  const hashIndex = sourceUrl.indexOf('#');
  const base = hashIndex >= 0 ? sourceUrl.slice(0, hashIndex) : sourceUrl;
  return `${base}#toolbar=1&navpanes=0&zoom=${zoom}`;
}

export function DocumentViewer({
  doc,
  onClose,
  onDownload,
  downloading = false,
  isBookmarked = false,
  onToggleBookmark,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [pptEngine, setPptEngine] = useState<ViewerPptEngine>('office');
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const viewerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const ppt = isPptType(doc.fileType);

  const embedUrl = useMemo(() => {
    if (!ppt) return buildPdfUrl(doc.url, zoom);
    if (pptEngine === 'office') {
      return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(doc.url)}`;
    }
    return `https://docs.google.com/gview?url=${encodeURIComponent(doc.url)}&embedded=true`;
  }, [doc.url, ppt, pptEngine, zoom]);

  // Body scroll lock, Escape/Arrow keys, focus return
  useEffect(() => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev && onPrev) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext && onNext) {
        onNext();
      }
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, [onClose, hasPrev, hasNext, onPrev, onNext]);

  // Reset error & start timeout whenever URL/engine/reload changes
  useEffect(() => {
    setLoading(true);
    setLoadError('');
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      setLoading(false);
      setLoadError(
        ppt
          ? 'Slides are taking longer than expected. Switch between Office and Google viewer, open in a new tab, or download the presentation.'
          : 'This PDF is taking longer than expected. Try Retry, open in a new tab, or download the file.'
      );
    }, 28000);
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    };
  }, [embedUrl, reloadKey, ppt]);

  const markLoaded = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setLoading(false);
    setLoadError('');
  };

  const markFailed = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setLoading(false);
    setLoadError('Could not render this file inside the viewer. Please try Retry or use Download.');
  };

  const changeZoom = (delta: -1 | 1) => {
    const idx = ZOOM_LEVELS.indexOf(zoom);
    const nextIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, idx + delta));
    setZoom(ZOOM_LEVELS[nextIdx]);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && viewerRef.current?.requestFullscreen) {
        await viewerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // fullscreen blocked
    }
  };

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    setReloadKey((k) => k + 1);
  };

  const subtitle = [
    doc.className,
    doc.subjectName,
    doc.chapterTitle,
    formatBytes(doc.fileSizeBytes),
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div
      ref={viewerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#171717] h-dvh w-screen"
      role="dialog"
      aria-modal="true"
      aria-label={`Full view: ${doc.title}`}
    >
      {/* Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 bg-[#171717] border-b border-white/15 px-3 sm:px-4 py-2.5 text-white shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close document viewer"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-2 text-xs font-bold hover:bg-white/20 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
              ppt ? 'bg-[#FFC928] text-[#171717]' : 'bg-[#F4510B] text-white'
            }`}
          >
            {doc.fileType}
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="text-xs sm:text-sm font-extrabold truncate">{doc.title}</h2>
            <p className="text-[10px] text-white/65 truncate">{subtitle}</p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* PDF Zoom Controls */}
          {!ppt && (
            <div className="hidden md:inline-flex items-center gap-0.5 rounded-lg bg-white/10 px-1 py-0.5">
              <button
                type="button"
                onClick={() => changeZoom(-1)}
                disabled={zoom === ZOOM_LEVELS[0]}
                aria-label="Zoom out"
                title="Zoom out"
                className="rounded p-1.5 hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[40px] text-center text-[11px] font-bold tabular-nums">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => changeZoom(1)}
                disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
                aria-label="Zoom in"
                title="Zoom in"
                className="rounded p-1.5 hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* PPT / PPTX Engine Toggle */}
          {ppt && (
            <div className="inline-flex rounded-lg bg-white/10 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPptEngine('office')}
                className={`rounded px-2 py-1 cursor-pointer ${
                  pptEngine === 'office' ? 'bg-[#F4510B] text-white' : 'text-white/75 hover:text-white'
                }`}
              >
                Office
              </button>
              <button
                type="button"
                onClick={() => setPptEngine('google')}
                className={`rounded px-2 py-1 cursor-pointer ${
                  pptEngine === 'google' ? 'bg-[#F4510B] text-white' : 'text-white/75 hover:text-white'
                }`}
              >
                Google
              </button>
            </div>
          )}

          {/* Prev / Next Navigation */}
          {(hasPrev || hasNext) && (
            <div className="hidden sm:inline-flex items-center gap-0.5 rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label="Previous note"
                title="Previous note"
                className="rounded p-1.5 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={!hasNext}
                aria-label="Next note"
                title="Next note"
                className="rounded p-1.5 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {onToggleBookmark && (
            <button
              type="button"
              onClick={onToggleBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Save bookmark'}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Save bookmark'}
              className={`rounded-lg p-2 cursor-pointer ${
                isBookmarked ? 'bg-[#FFC928] text-[#171717]' : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {isBookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleRetry}
            title="Reload document"
            aria-label="Reload document"
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label="Toggle fullscreen"
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <a
            href={doc.url}
            target="_blank"
            rel="noreferrer"
            title="Open original file in new tab"
            aria-label="Open original file in new tab"
            className="inline-flex items-center justify-center rounded-lg bg-white/10 p-2 hover:bg-white/20"
          >
            <ExternalLink className="h-4 w-4" />
          </a>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void onDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4510B] px-3 py-2 text-xs font-bold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg bg-white/10 p-2 hover:bg-red-600 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* PPT quick tip strip */}
      {ppt && (
        <div className="bg-[#242424] px-4 py-1.5 text-center text-[11px] text-white/80 shrink-0 border-b border-white/10">
          Viewing slides in full screen • If blank or slow, switch between <strong>Office</strong> &amp; <strong>Google</strong> viewer above or tap <strong>Download</strong>.
        </div>
      )}

      {/* Viewport */}
      <div className="relative flex-1 min-h-0 bg-[#262626]">
        <iframe
          key={`${embedUrl}-${reloadKey}`}
          src={embedUrl}
          title={doc.title}
          onLoad={markLoaded}
          onError={markFailed}
          className="block w-full h-full bg-white border-0"
          allow="fullscreen"
          allowFullScreen
        />

        {loading && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#171717]/80 text-white">
            <Loader2 className="h-8 w-8 animate-spin text-[#FFC928]" />
            <p className="text-sm font-bold">Loading {doc.fileType} document...</p>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#171717]/90 p-5 text-white">
            <div className="max-w-md rounded-2xl border border-white/15 bg-[#242424] p-6 text-center space-y-4">
              <h3 className="text-lg font-extrabold text-[#FFC928]">{doc.fileType} Preview Unavailable</h3>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed">{loadError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/20 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Retry
                </button>
                <a
                  href={doc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-4 py-2 text-xs font-bold hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in Tab
                </a>
                <button
                  type="button"
                  onClick={() => void onDownload()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4510B] px-4 py-2 text-xs font-bold text-white hover:bg-[#D94506] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
