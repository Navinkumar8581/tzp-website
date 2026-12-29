import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  GraduationCap,
  Laptop,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  Presentation,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatBytes } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import type {
  LibraryChapter,
  LibraryClass,
  LibraryResource,
  LibraryStats,
  LibrarySubject,
} from '../../types';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const BOOKMARKS_KEY = 'tzp_library_bookmarks_v1';
const RECENT_KEY = 'tzp_library_recent_v1';

type SortOption = 'newest' | 'popular' | 'title_asc' | 'size_asc' | 'size_desc' | 'oldest';
type FileFilter = '' | 'PDF' | 'PPT' | 'PPTX' | 'SAVED';
type ViewMode = 'grid' | 'list';
type PptEngine = 'office' | 'google';

interface PreviewState {
  id: number;
  title: string;
  url: string;
  fileType: 'PDF' | 'PPT' | 'PPTX';
  fileSizeBytes: number;
  className: string;
  subjectName: string | null;
}

function readIdList(key: string): number[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

function readRecentItems(): LibraryResource[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LibraryResource[]).slice(0, 4) : [];
  } catch {
    return [];
  }
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function isPptType(ft: string): boolean {
  return ft === 'PPT' || ft === 'PPTX';
}

export function LibraryPage() {
  const { apiConnected } = useSite();

  const [track, setTrack] = useState<'school' | 'computer'>('school');
  const [classes, setClasses] = useState<LibraryClass[]>([]);
  const [subjects, setSubjects] = useState<LibrarySubject[]>([]);
  const [chapters, setChapters] = useState<LibraryChapter[]>([]);
  const [stats, setStats] = useState<LibraryStats>({
    total_resources: 0,
    total_pdf: 0,
    total_ppt: 0,
    total_downloads: 0,
  });

  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(null);
  const [fileFilter, setFileFilter] = useState<FileFilter>('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [bookmarks, setBookmarks] = useState<number[]>(() => readIdList(BOOKMARKS_KEY));
  const [recentItems, setRecentItems] = useState<LibraryResource[]>(() => readRecentItems());
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [pptEngine, setPptEngine] = useState<PptEngine>('office');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  usePageMeta(
    'TZP Digital Library',
    'Free open digital library at Tech Zen पाठशाला (TZP) — browse Class 1–10 School Notes and Computer Courses PDF/PPT study materials with full-page viewer and 1-click download.'
  );

  // Debounce search input for smooth typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Close viewer on Escape key & sync fullscreen state
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && preview) setPreview(null);
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [preview]);

  // Lock body scroll while full-page viewer is open
  useEffect(() => {
    if (!preview) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [preview]);

  // Load library structure & stats
  useEffect(() => {
    if (!apiConnected) return;
    apiRequest<{
      classes: LibraryClass[];
      subjects: LibrarySubject[];
      chapters: LibraryChapter[];
      stats?: LibraryStats;
    }>('/public/library/structure')
      .then((res) => {
        setClasses(res.data.classes);
        setSubjects(res.data.subjects);
        setChapters(res.data.chapters);
        if (res.data.stats) setStats(res.data.stats);
      })
      .catch(() => {});
  }, [apiConnected]);

  // Load resources (supports pagination & sorting)
  useEffect(() => {
    if (!apiConnected) return;
    const isAppend = page > 1;
    if (isAppend) setLoadingMore(true);
    else setLoading(true);
    setError('');

    const params = new URLSearchParams({
      track,
      sort: sortBy,
      limit: fileFilter === 'SAVED' ? '50' : '12',
      page: String(page),
    });
    if (selectedClassId) params.set('classId', String(selectedClassId));
    if (selectedSubjectId) params.set('subjectId', String(selectedSubjectId));
    if (selectedChapterId) params.set('chapterId', String(selectedChapterId));
    if (fileFilter && fileFilter !== 'SAVED') params.set('fileType', fileFilter);
    if (debouncedSearch) params.set('q', debouncedSearch);

    apiRequest<LibraryResource[]>(`/public/library/resources?${params.toString()}`)
      .then((res) => {
        if (isAppend) {
          setResources((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
          });
        } else {
          setResources(res.data);
        }
        const total = res.meta?.total ?? res.data.length;
        const totalPages = res.meta?.totalPages ?? 1;
        setTotalCount(total);
        setHasMore(page < totalPages);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load library'))
      .finally(() => {
        setLoading(false);
        setLoadingMore(false);
      });
  }, [
    apiConnected,
    track,
    selectedClassId,
    selectedSubjectId,
    selectedChapterId,
    fileFilter,
    sortBy,
    debouncedSearch,
    page,
  ]);

  const trackClasses = useMemo(
    () => classes.filter((c) => c.track === track),
    [classes, track]
  );
  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId]
  );
  const availableSubjects = useMemo(
    () => (selectedClassId ? subjects.filter((s) => s.library_class_id === selectedClassId) : []),
    [subjects, selectedClassId]
  );
  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );
  const availableChapters = useMemo(() => {
    if (!selectedClassId) return [];
    return chapters.filter((ch) => {
      if (ch.library_class_id !== selectedClassId) return false;
      if (track === 'school' && selectedSubjectId) {
        return ch.library_subject_id === selectedSubjectId;
      }
      return true;
    });
  }, [chapters, selectedClassId, selectedSubjectId, track]);

  const displayedResources = useMemo(() => {
    if (fileFilter === 'SAVED') {
      return resources.filter((r) => bookmarks.includes(r.id));
    }
    return resources;
  }, [resources, fileFilter, bookmarks]);

  const switchTrack = (next: 'school' | 'computer') => {
    setTrack(next);
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setPage(1);
  };

  const selectClass = (id: number | null) => {
    setSelectedClassId(id);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setPage(1);
  };

  const selectSubject = (id: number | null) => {
    setSelectedSubjectId(id);
    setSelectedChapterId(null);
    setPage(1);
  };

  const selectChapter = (id: number | null) => {
    setSelectedChapterId(id);
    setPage(1);
  };

  const resetFilters = () => {
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setFileFilter('');
    setSortBy('newest');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const toggleBookmark = (id: number) => {
    setBookmarks((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const recordRecent = (item: LibraryResource) => {
    setRecentItems((prev) => {
      const next = [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 4);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleShare = async (item: LibraryResource) => {
    const shareUrl = `${window.location.origin}/library`;
    const shareText = `${item.title} (${item.file_type}) — ${item.class_name} | Tech Zen पाठशाला (TZP)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: shareText, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        setCopiedId(item.id);
        window.setTimeout(() => setCopiedId(null), 1800);
      }
    } catch {
      // user canceled share
    }
  };

  const handleOpenResource = async (item: LibraryResource, mode: 'preview' | 'download') => {
    setActionBusyId(item.id);
    setError('');
    try {
      const res = await apiRequest<{ url: string; file_type: 'PDF' | 'PPT' | 'PPTX'; title: string }>(
        `/public/library/resources/${item.id}/access?mode=${mode}`
      );
      recordRecent(item);
      if (mode === 'preview') {
        setPptEngine('office');
        setPreview({
          id: item.id,
          title: res.data.title,
          url: res.data.url,
          fileType: res.data.file_type,
          fileSizeBytes: item.file_size_bytes,
          className: item.class_name,
          subjectName: item.subject_name,
        });
      } else {
        // Update local download count immediately for crisp UX
        setResources((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, download_count: (r.download_count || 0) + 1 } : r))
        );
        setStats((prev) => ({ ...prev, total_downloads: prev.total_downloads + 1 }));
        const a = document.createElement('a');
        a.href = res.data.url;
        a.target = '_blank';
        a.rel = 'noreferrer';
        a.click();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this resource.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownloadFromPreview = async () => {
    if (!preview) return;
    try {
      const res = await apiRequest<{ url: string }>(`/public/library/resources/${preview.id}/access?mode=download`);
      setResources((prev) =>
        prev.map((r) => (r.id === preview.id ? { ...r, download_count: (r.download_count || 0) + 1 } : r))
      );
      setStats((prev) => ({ ...prev, total_downloads: prev.total_downloads + 1 }));
      const a = document.createElement('a');
      a.href = res.data.url;
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && viewerRef.current?.requestFullscreen) {
        await viewerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // fullscreen blocked by browser
    }
  };

  const viewerEmbedUrl = useMemo(() => {
    if (!preview) return '';
    if (preview.fileType === 'PDF') {
      return `${preview.url}#view=FitH`;
    }
    if (pptEngine === 'office') {
      return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(preview.url)}`;
    }
    return `https://docs.google.com/gview?url=${encodeURIComponent(preview.url)}&embedded=true`;
  }, [preview, pptEngine]);

  const isFiltered = Boolean(
    selectedClassId || selectedSubjectId || selectedChapterId || fileFilter || debouncedSearch
  );

  return (
    <div className="bg-white text-[#171717] min-h-[75vh]">
      {/* 1. MODERN SEARCH-FIRST HERO + LIVE STATS */}
      <section className="relative overflow-hidden bg-[#FFF8EB] border-b border-[#F2E2C4] py-7 sm:py-9">
        <div className="tzp-container space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4510B] px-3 py-1 text-[11px] font-bold text-white">
                <Sparkles className="h-3.5 w-3.5" />
                Free Open Digital Library • No Student Login
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
                TZP Digital Library
              </h1>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                Read PDFs &amp; PPT presentations in full page or download notes for free across School Classes (1–10) and Computer Courses.
              </p>
            </div>

            {/* Real Database Stats Strip */}
            <div className="grid grid-cols-4 gap-2 sm:gap-2.5 shrink-0">
              <div className="rounded-xl border border-[#F2E2C4] bg-white px-3 py-2 text-center min-w-[70px]">
                <p className="text-base sm:text-xl font-extrabold text-[#171717]">{stats.total_resources}</p>
                <p className="text-[10px] font-bold text-neutral-500">Notes</p>
              </div>
              <div className="rounded-xl border border-[#F2E2C4] bg-white px-3 py-2 text-center min-w-[70px]">
                <p className="text-base sm:text-xl font-extrabold text-red-600">{stats.total_pdf}</p>
                <p className="text-[10px] font-bold text-neutral-500">PDFs</p>
              </div>
              <div className="rounded-xl border border-[#F2E2C4] bg-white px-3 py-2 text-center min-w-[70px]">
                <p className="text-base sm:text-xl font-extrabold text-[#F4510B]">{stats.total_ppt}</p>
                <p className="text-[10px] font-bold text-neutral-500">PPT / Slides</p>
              </div>
              <div className="rounded-xl border border-[#F2E2C4] bg-white px-3 py-2 text-center min-w-[70px]">
                <p className="text-base sm:text-xl font-extrabold text-emerald-700">{stats.total_downloads}</p>
                <p className="text-[10px] font-bold text-neutral-500">Downloads</p>
              </div>
            </div>
          </div>

          {/* Search Bar + Quick Type Chips */}
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#F4510B]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search any chapter, subject, topic, PDF or PPT..."
                className="w-full rounded-xl border border-neutral-300 bg-white py-2.5 pl-10 pr-9 text-sm font-medium shadow-xs focus:border-[#F4510B] focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-3 text-neutral-400 hover:text-[#F4510B] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-neutral-300 bg-white p-1 self-start md:self-auto shrink-0">
              {(
                [
                  { id: '', label: 'All' },
                  { id: 'PDF', label: 'PDF' },
                  { id: 'PPT', label: 'PPT' },
                  { id: 'PPTX', label: 'PPTX' },
                  { id: 'SAVED', label: `Saved (${bookmarks.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id || 'ALL'}
                  type="button"
                  onClick={() => {
                    setFileFilter(tab.id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    fileFilter === tab.id
                      ? 'bg-[#F4510B] text-white'
                      : 'text-[#171717] hover:bg-[#FFF8EB]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-6 sm:py-9">
        <div className="tzp-container space-y-6">
          {/* 2. TRACK SWITCHER CARDS */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => switchTrack('school')}
              className={`group flex items-center gap-3.5 rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                track === 'school'
                  ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                  : 'border-neutral-200 bg-white hover:border-neutral-300'
              }`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  track === 'school' ? 'bg-[#F4510B] text-white' : 'bg-[#F5F5F5] text-[#F4510B]'
                }`}
              >
                <GraduationCap className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-extrabold text-[#171717]">School Notes (Class 1–10)</p>
                <p className="text-[11px] sm:text-xs text-neutral-600 mt-0.5">
                  CBSE &amp; Bihar Board • Class → Subject → Chapter
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-neutral-400 group-hover:text-[#F4510B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => switchTrack('computer')}
              className={`group flex items-center gap-3.5 rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                track === 'computer'
                  ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                  : 'border-neutral-200 bg-white hover:border-neutral-300'
              }`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  track === 'computer' ? 'bg-[#F4510B] text-white' : 'bg-[#F5F5F5] text-[#F4510B]'
                }`}
              >
                <Laptop className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-extrabold text-[#171717]">Computer Learning</p>
                <p className="text-[11px] sm:text-xs text-neutral-600 mt-0.5">
                  ADCA, DCA, Tally, Web, Coding, AI Notes &amp; Slides
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-neutral-400 group-hover:text-[#F4510B] shrink-0" />
            </button>
          </div>

          {/* 3. DIRECT FILTER BAR (Class + Subject + Chapter + Sort + View Mode) */}
          <div className="rounded-2xl border border-neutral-200 bg-[#F5F5F5] p-3 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                  {track === 'school' ? 'Class' : 'Course'}
                </label>
                <select
                  value={selectedClassId ?? ''}
                  onChange={(e) => selectClass(e.target.value ? Number(e.target.value) : null)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold focus:border-[#F4510B] focus:outline-none"
                >
                  <option value="">{track === 'school' ? 'All Classes' : 'All Courses'}</option>
                  {trackClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {typeof c.resource_count === 'number' && c.resource_count > 0 ? `(${c.resource_count})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {track === 'school' && (
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                    Subject
                  </label>
                  <select
                    value={selectedSubjectId ?? ''}
                    disabled={!selectedClassId || availableSubjects.length === 0}
                    onChange={(e) => selectSubject(e.target.value ? Number(e.target.value) : null)}
                    className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold focus:border-[#F4510B] focus:outline-none disabled:opacity-50"
                  >
                    <option value="">
                      {!selectedClassId
                        ? 'Select a class first'
                        : availableSubjects.length === 0
                          ? 'All / General'
                          : 'All Subjects'}
                    </option>
                    {availableSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {typeof s.resource_count === 'number' && s.resource_count > 0 ? `(${s.resource_count})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                  Chapter
                </label>
                <select
                  value={selectedChapterId ?? ''}
                  disabled={!selectedClassId || availableChapters.length === 0}
                  onChange={(e) => selectChapter(e.target.value ? Number(e.target.value) : null)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold focus:border-[#F4510B] focus:outline-none disabled:opacity-50"
                >
                  <option value="">
                    {!selectedClassId
                      ? 'Select a class first'
                      : availableChapters.length === 0
                        ? 'All Chapters'
                        : 'All Chapters'}
                  </option>
                  {availableChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.chapter_number ? `${ch.chapter_number}. ` : ''}
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                  Sort By
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <ArrowUpDown className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-neutral-400" />
                    <select
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(e.target.value as SortOption);
                        setPage(1);
                      }}
                      className="w-full rounded-xl border border-neutral-300 bg-white py-2 pl-8 pr-3 text-xs sm:text-sm font-semibold focus:border-[#F4510B] focus:outline-none"
                    >
                      <option value="newest">Newest First</option>
                      <option value="popular">Most Downloaded</option>
                      <option value="title_asc">Title (A–Z)</option>
                      <option value="size_asc">Smallest File</option>
                      <option value="size_desc">Largest File</option>
                      <option value="oldest">Oldest First</option>
                    </select>
                  </div>

                  {/* Grid / List View Toggle */}
                  <div className="inline-flex rounded-xl border border-neutral-300 bg-white p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      title="Grid View"
                      className={`rounded-lg p-1.5 cursor-pointer ${
                        viewMode === 'grid' ? 'bg-[#F4510B] text-white' : 'text-neutral-500 hover:text-[#171717]'
                      }`}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      title="List View"
                      className={`rounded-lg p-1.5 cursor-pointer ${
                        viewMode === 'list' ? 'bg-[#F4510B] text-white' : 'text-neutral-500 hover:text-[#171717]'
                      }`}
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Breadcrumb + Clear */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-200/80">
              <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-neutral-600">
                <button
                  type="button"
                  onClick={() => selectClass(null)}
                  className={`hover:text-[#F4510B] cursor-pointer ${!selectedClassId ? 'text-[#F4510B] font-extrabold' : ''}`}
                >
                  {track === 'school' ? 'All Classes' : 'All Courses'}
                </button>
                {selectedClass && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                    <button
                      type="button"
                      onClick={() => selectSubject(null)}
                      className={`hover:text-[#F4510B] cursor-pointer ${!selectedSubjectId && !selectedChapterId ? 'text-[#F4510B] font-extrabold' : ''}`}
                    >
                      {selectedClass.name}
                    </button>
                  </>
                )}
                {selectedSubject && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                    <button
                      type="button"
                      onClick={() => selectChapter(null)}
                      className="text-[#F4510B] font-extrabold cursor-pointer"
                    >
                      {selectedSubject.name}
                    </button>
                  </>
                )}
              </nav>

              {isFiltered && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Clear All Filters
                </button>
              )}
            </div>
          </div>

          {/* 4. RECENTLY VIEWED QUICK STRIP (only when student opened items) */}
          {!isFiltered && recentItems.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#F4510B]" />
                Recently Opened
              </h2>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {recentItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleOpenResource(item, 'preview')}
                    className="group flex items-center gap-2.5 rounded-xl border border-neutral-200 bg-[#FFF8EB]/50 p-3 text-left hover:border-[#F4510B] transition-all cursor-pointer min-w-0"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isPptType(item.file_type)
                          ? 'bg-[#FFF8EB] text-[#F4510B] border border-[#FFC928]'
                          : 'bg-red-50 text-red-600 border border-red-200'
                      }`}
                    >
                      {isPptType(item.file_type) ? (
                        <Presentation className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#171717] truncate group-hover:text-[#F4510B]">
                        {item.title}
                      </p>
                      <p className="text-[10px] font-semibold text-neutral-500 truncate">
                        {item.class_name} • {item.file_type}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 5. VISUAL CLASS / COURSE TILE GRID */}
          {!selectedClassId && trackClasses.length > 0 && (
            <div>
              <h2 className="text-base font-extrabold text-[#171717] mb-3 flex items-center gap-2">
                <FolderOpen className="h-5 w-5 text-[#F4510B]" />
                {track === 'school' ? 'Browse by Class' : 'Browse by Computer Course'}
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {trackClasses.map((item, idx) => {
                  const count = Number(item.resource_count ?? 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectClass(item.id)}
                      className="group flex flex-col items-start rounded-xl border border-neutral-200 bg-white p-3.5 text-left hover:border-[#F4510B] hover:bg-[#FFF8EB]/60 transition-all cursor-pointer"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF8EB] text-[11px] font-extrabold text-[#F4510B] group-hover:bg-[#F4510B] group-hover:text-white transition-colors">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            count > 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-500'
                          }`}
                        >
                          {count > 0 ? `${count} ${count === 1 ? 'file' : 'files'}` : 'Soon'}
                        </span>
                      </div>
                      <span className="mt-2.5 text-sm font-extrabold text-[#171717] leading-snug">
                        {item.name}
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium text-neutral-500">
                        Open notes →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. SUBJECT & CHAPTER PILLS (Inside Selected Class!) */}
          {selectedClassId && track === 'school' && availableSubjects.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                Subjects in {selectedClass?.name}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => selectSubject(null)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    !selectedSubjectId
                      ? 'bg-[#F4510B] text-white'
                      : 'border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B]'
                  }`}
                >
                  All Subjects
                </button>
                {availableSubjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => selectSubject(sub.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      selectedSubjectId === sub.id
                        ? 'bg-[#F4510B] text-white'
                        : 'border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B]'
                    }`}
                  >
                    {sub.name}
                    {typeof sub.resource_count === 'number' && sub.resource_count > 0
                      ? ` (${sub.resource_count})`
                      : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedClassId && availableChapters.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                Chapters
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => selectChapter(null)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    !selectedChapterId
                      ? 'bg-[#171717] text-white'
                      : 'border border-neutral-200 bg-[#F5F5F5] text-[#171717]'
                  }`}
                >
                  All Chapters
                </button>
                {availableChapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => selectChapter(ch.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      selectedChapterId === ch.id
                        ? 'bg-[#171717] text-white'
                        : 'border border-neutral-200 bg-[#F5F5F5] text-[#171717] hover:border-[#F4510B]'
                    }`}
                  >
                    {ch.chapter_number ? `${ch.chapter_number}. ` : ''}
                    {ch.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 7. STUDY MATERIALS LIST (Grid & List Views) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#171717] flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#F4510B]" />
                {fileFilter === 'SAVED'
                  ? 'Saved / Bookmarked Notes'
                  : isFiltered
                    ? 'Matching Study Materials'
                    : 'All Study Materials'}
              </h2>
              <span className="rounded-full bg-[#FFF8EB] border border-[#FFC928]/60 px-3 py-1 text-xs font-bold text-[#F4510B]">
                {fileFilter === 'SAVED' ? displayedResources.length : totalCount}{' '}
                {(fileFilter === 'SAVED' ? displayedResources.length : totalCount) === 1 ? 'file' : 'files'}
              </span>
            </div>

            {error && <ErrorBanner message={error} />}

            {loading ? (
              <LoadingState message="Loading study materials..." />
            ) : displayedResources.length === 0 ? (
              <EmptyState
                title={
                  fileFilter === 'SAVED'
                    ? 'No saved notes yet'
                    : 'No notes found for this selection'
                }
                description={
                  fileFilter === 'SAVED'
                    ? 'Tap the bookmark icon on any PDF or PPT note to save it here for quick revision.'
                    : 'New study materials are added regularly. Try clearing filters or searching another topic.'
                }
              />
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {displayedResources.map((item) => {
                  const saved = bookmarks.includes(item.id);
                  const ppt = isPptType(item.file_type);
                  const busy = actionBusyId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="group flex flex-col rounded-2xl border border-neutral-200 bg-white p-4 hover:border-[#F4510B] hover:shadow-sm transition-all"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                            ppt
                              ? 'bg-[#FFF8EB] text-[#F4510B] border border-[#FFC928]'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {ppt ? <Presentation className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                          {item.file_type}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleShare(item)}
                            title="Share note"
                            aria-label="Share note"
                            className="rounded-lg p-1.5 text-neutral-400 hover:bg-[#F5F5F5] hover:text-[#F4510B] cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Share2 className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(item.id)}
                            title={saved ? 'Remove bookmark' : 'Save note'}
                            aria-label={saved ? 'Remove bookmark' : 'Save note'}
                            className={`rounded-lg p-1.5 cursor-pointer ${
                              saved
                                ? 'text-[#F4510B] bg-[#FFF8EB]'
                                : 'text-neutral-400 hover:bg-[#F5F5F5] hover:text-[#F4510B]'
                            }`}
                          >
                            {saved ? (
                              <BookmarkCheck className="h-4 w-4 fill-current" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <h3 className="text-[15px] font-extrabold text-[#171717] leading-snug group-hover:text-[#F4510B] transition-colors">
                        {item.title}
                      </h3>

                      {item.description && (
                        <p className="mt-1 text-xs text-neutral-600 line-clamp-2">
                          {item.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                        <span className="rounded bg-[#F5F5F5] px-2 py-0.5 text-[#171717]">
                          {item.class_name}
                        </span>
                        {item.subject_name && (
                          <span className="rounded bg-[#F5F5F5] px-2 py-0.5 text-neutral-700">
                            {item.subject_name}
                          </span>
                        )}
                        {item.chapter_title && (
                          <span className="rounded bg-[#FFF8EB] px-2 py-0.5 text-[#F4510B]">
                            {item.chapter_title}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-neutral-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(item.published_at || item.created_at) || 'Published'}
                        </span>
                        <span>
                          {formatBytes(item.file_size_bytes)} • {item.download_count || 0} downloads
                        </span>
                      </div>

                      {/* Full View + Download for BOTH PDF and PPT/PPTX */}
                      <div className="mt-3.5 flex gap-2 border-t border-neutral-100 pt-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleOpenResource(item, 'preview')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 px-3 py-2 text-xs font-bold text-[#171717] hover:border-[#F4510B] hover:text-[#F4510B] disabled:opacity-60 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {busy ? 'Opening...' : 'Full View'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleOpenResource(item, 'download')}
                          className="tzp-cta-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F4510B] px-3 py-2 text-xs font-bold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Compact List View */
              <div className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white overflow-hidden">
                {displayedResources.map((item) => {
                  const saved = bookmarks.includes(item.id);
                  const ppt = isPptType(item.file_type);
                  const busy = actionBusyId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 hover:bg-[#FFF8EB]/40 transition-colors"
                    >
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[10px] font-extrabold ${
                          ppt
                            ? 'bg-[#FFF8EB] text-[#F4510B] border border-[#FFC928]'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {item.file_type}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-extrabold text-[#171717] truncate">{item.title}</h3>
                        <p className="text-[11px] font-semibold text-neutral-500 truncate mt-0.5">
                          {item.class_name}
                          {item.subject_name ? ` • ${item.subject_name}` : ''}
                          {item.chapter_title ? ` • ${item.chapter_title}` : ''}
                          {` • ${formatBytes(item.file_size_bytes)}`}
                          {` • ${item.download_count || 0} downloads`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleBookmark(item.id)}
                          aria-label={saved ? 'Remove bookmark' : 'Save note'}
                          className={`rounded-lg border p-2 cursor-pointer ${
                            saved
                              ? 'border-[#F4510B] bg-[#FFF8EB] text-[#F4510B]'
                              : 'border-neutral-200 text-neutral-500 hover:border-[#F4510B]'
                          }`}
                        >
                          {saved ? <BookmarkCheck className="h-4 w-4 fill-current" /> : <Bookmark className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleOpenResource(item, 'preview')}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold text-[#171717] hover:border-[#F4510B] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleOpenResource(item, 'download')}
                          className="tzp-cta-btn inline-flex items-center gap-1 rounded-lg bg-[#F4510B] px-3 py-2 text-xs font-bold text-white hover:bg-[#D94506] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Load More Pagination */}
            {hasMore && fileFilter !== 'SAVED' && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-[#F4510B] bg-white px-6 py-2.5 text-sm font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loadingMore ? 'Loading more...' : 'Load More Notes'}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* TRUE FULL-PAGE / FULL-SCREEN VIEWER FOR BOTH PDF & PPT/PPTX */}
      {preview && (
        <div
          ref={viewerRef}
          className="fixed inset-0 z-50 flex flex-col bg-[#171717] h-dvh w-screen"
          role="dialog"
          aria-modal="true"
          aria-label={`Full view: ${preview.title}`}
        >
          {/* Sleek Viewer Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#171717] border-b border-white/10 px-3 sm:px-5 py-2.5 text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold hover:bg-white/20 cursor-pointer shrink-0"
                aria-label="Close full viewer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
                  isPptType(preview.fileType) ? 'bg-[#FFC928] text-[#171717]' : 'bg-red-600 text-white'
                }`}
              >
                {preview.fileType}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-xs sm:text-sm font-extrabold truncate">{preview.title}</h3>
                <p className="text-[10px] text-white/60 truncate">
                  {preview.className}
                  {preview.subjectName ? ` • ${preview.subjectName}` : ''}
                  {` • ${formatBytes(preview.fileSizeBytes)}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* PPT / PPTX Engine Switcher */}
              {isPptType(preview.fileType) && (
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

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                aria-label="Toggle fullscreen"
                className="hidden sm:inline-flex items-center justify-center rounded-lg bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>

              <a
                href={preview.url}
                target="_blank"
                rel="noreferrer"
                title="Open in new tab"
                className="inline-flex items-center justify-center rounded-lg bg-white/10 p-2 hover:bg-white/20"
              >
                <ExternalLink className="h-4 w-4" />
              </a>

              <button
                type="button"
                onClick={() => void handleDownloadFromPreview()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4510B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#D94506] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>

              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close"
                className="rounded-lg bg-white/10 p-1.5 hover:bg-red-600 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Subtle helper notice for PPT slides */}
          {isPptType(preview.fileType) && (
            <div className="bg-[#242424] px-4 py-1.5 text-center text-[11px] text-white/80 shrink-0 border-b border-white/10">
              If slides take a moment to load, switch between <strong>Office</strong> and <strong>Google</strong> viewer above or tap <strong>Download</strong>.
            </div>
          )}

          {/* Full Viewport Document Frame */}
          <iframe
            key={viewerEmbedUrl}
            src={viewerEmbedUrl}
            title={preview.title}
            className="flex-1 w-full bg-white border-0"
            allowFullScreen
          />
        </div>
      )}
    </div>
  );
}
