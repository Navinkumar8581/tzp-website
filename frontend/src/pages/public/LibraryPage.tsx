import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  BookText,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  FolderOpen,
  GraduationCap,
  Laptop,
  LayoutGrid,
  List,
  Monitor,
  Presentation,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatBytes } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import type {
  LibraryChapter,
  LibraryClass,
  LibraryResource,
  LibrarySearchResult,
  LibraryStats,
  LibrarySubject,
} from '../../types';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { DocumentViewer, type ViewerDocument } from '../../components/library/DocumentViewer';
import { usePageMeta } from '../../hooks/usePageMeta';

const BOOKMARKS_KEY = 'tzp_library_bookmarks_v1';
const RECENT_KEY = 'tzp_library_recent_v1';

type SortOption = 'newest' | 'popular' | 'title_asc' | 'size_asc' | 'size_desc' | 'oldest';
type FileFilter = '' | 'PDF' | 'PPT' | 'PPTX' | 'SAVED';
type ViewMode = 'grid' | 'list';

const COURSE_SYMBOLS = ['AD', 'DC', 'TG', 'MS', 'XL', '</>', 'CD', 'AI'];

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

function getCourseSymbol(name: string, index: number): string {
  const upper = name.toUpperCase();
  if (upper.includes('ADCA')) return 'AD';
  if (upper.includes('DCA')) return 'DC';
  if (upper.includes('TALLY')) return 'TG';
  if (upper.includes('EXCEL')) return 'XL';
  if (upper.includes('MS OFFICE') || upper.includes('OFFICE')) return 'MS';
  if (upper.includes('TYPING')) return '⌨';
  if (upper.includes('WEB')) return '</>';
  if (upper.includes('PROGRAM') || upper.includes('PYTHON')) return '{}';
  if (upper.includes('AI') || upper.includes('ARTIFICIAL')) return 'AI';
  return COURSE_SYMBOLS[index % COURSE_SYMBOLS.length];
}

export function LibraryPage() {
  const { apiConnected } = useSite();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL-driven hierarchy state so links are shareable & refresh-safe!
  const urlTrack = searchParams.get('track') === 'computer' ? 'computer' : 'school';
  const urlClassId = Number(searchParams.get('class')) || null;
  const urlSubjectId = Number(searchParams.get('subject')) || null;
  const urlChapterId = Number(searchParams.get('chapter')) || null;
  const urlType = (searchParams.get('type') || '') as FileFilter;
  const urlQuery = searchParams.get('q') || '';

  const [track, setTrack] = useState<'school' | 'computer'>(urlTrack);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(urlClassId);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(urlSubjectId);
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(urlChapterId);
  const [fileFilter, setFileFilter] = useState<FileFilter>(
    ['', 'PDF', 'PPT', 'PPTX', 'SAVED'].includes(urlType) ? urlType : ''
  );
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchInput, setSearchInput] = useState(urlQuery);
  const [activeSearch, setActiveSearch] = useState(urlQuery);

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

  const [searchResults, setSearchResults] = useState<LibrarySearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const [bookmarks, setBookmarks] = useState<number[]>(() => readIdList(BOOKMARKS_KEY));
  const [recentItems, setRecentItems] = useState<LibraryResource[]>(() => readRecentItems());
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [viewerDownloading, setViewerDownloading] = useState(false);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<ViewerDocument | null>(null);

  usePageMeta(
    'TZP Digital Library',
    'Free open digital library at Tech Zen पाठशाला (TZP) — browse Academic classes, subjects, chapters, and Computer Course modules with full-page PDF/PPT view and 1-click download.'
  );

  // Sync URL query params cleanly when state changes
  useEffect(() => {
    const next = new URLSearchParams();
    if (track === 'computer') next.set('track', 'computer');
    if (selectedClassId) next.set('class', String(selectedClassId));
    if (selectedSubjectId) next.set('subject', String(selectedSubjectId));
    if (selectedChapterId) next.set('chapter', String(selectedChapterId));
    if (fileFilter) next.set('type', fileFilter);
    if (activeSearch) next.set('q', activeSearch);
    const currentStr = searchParams.toString();
    const nextStr = next.toString();
    if (currentStr !== nextStr) {
      setSearchParams(next, { replace: true });
    }
  }, [track, selectedClassId, selectedSubjectId, selectedChapterId, fileFilter, activeSearch, searchParams, setSearchParams]);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load library structure + live database stats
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

  // Cross-level instant search when search query is entered
  useEffect(() => {
    if (!apiConnected || !activeSearch) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    let alive = true;
    setSearchLoading(true);
    apiRequest<LibrarySearchResult[]>(`/public/library/search?q=${encodeURIComponent(activeSearch)}`)
      .then((res) => {
        if (alive) setSearchResults(res.data);
      })
      .catch(() => {
        if (alive) setSearchResults([]);
      })
      .finally(() => {
        if (alive) setSearchLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [apiConnected, activeSearch]);

  // Load study materials for current selection / browse state
  useEffect(() => {
    if (!apiConnected) return;
    const isAppend = page > 1;
    if (isAppend) setLoadingMore(true);
    else setLoading(true);
    setError('');

    const params = new URLSearchParams({
      sort: sortBy,
      limit: fileFilter === 'SAVED' ? '50' : '12',
      page: String(page),
    });
    if (fileFilter !== 'SAVED') params.set('track', track);
    if (selectedClassId) params.set('classId', String(selectedClassId));
    if (selectedSubjectId) params.set('subjectId', String(selectedSubjectId));
    if (selectedChapterId) params.set('chapterId', String(selectedChapterId));
    if (fileFilter && fileFilter !== 'SAVED') params.set('fileType', fileFilter);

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
  }, [apiConnected, track, selectedClassId, selectedSubjectId, selectedChapterId, fileFilter, sortBy, page]);

  // Derived structure & counts
  const trackClasses = useMemo(() => classes.filter((c) => c.track === track), [classes, track]);
  const schoolCount = useMemo(
    () => classes.filter((c) => c.track === 'school').reduce((sum, c) => sum + Number(c.resource_count || 0), 0),
    [classes]
  );
  const computerCount = useMemo(
    () => classes.filter((c) => c.track === 'computer').reduce((sum, c) => sum + Number(c.resource_count || 0), 0),
    [classes]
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
      if (track === 'school' && selectedSubjectId) return ch.library_subject_id === selectedSubjectId;
      return true;
    });
  }, [chapters, selectedClassId, selectedSubjectId, track]);
  const selectedChapter = useMemo(
    () => chapters.find((ch) => ch.id === selectedChapterId) ?? null,
    [chapters, selectedChapterId]
  );

  const displayedResources = useMemo(() => {
    if (fileFilter === 'SAVED') return resources.filter((r) => bookmarks.includes(r.id));
    return resources;
  }, [resources, fileFilter, bookmarks]);

  const currentViewerIndex = useMemo(
    () => (previewDoc ? displayedResources.findIndex((r) => r.id === previewDoc.id) : -1),
    [previewDoc, displayedResources]
  );

  // Navigation helpers
  const switchTrack = (next: 'school' | 'computer') => {
    setTrack(next);
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    if (fileFilter === 'SAVED') setFileFilter('');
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

  const clearAll = () => {
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setFileFilter('');
    setSortBy('newest');
    setSearchInput('');
    setActiveSearch('');
    setPage(1);
  };

  const jumpToSearchResult = (item: LibrarySearchResult) => {
    setSearchInput('');
    setActiveSearch('');
    setTrack(item.track);
    setSelectedClassId(item.class_id || null);
    setSelectedSubjectId(item.subject_id || null);
    setSelectedChapterId(item.chapter_id || null);
    setFileFilter('');
    setPage(1);
    if (item.kind === 'material') {
      void openById(item.id, 'preview', {
        id: item.id,
        title: item.title,
        description: null,
        track: item.track,
        file_type: item.file_type || 'PDF',
        file_size_bytes: Number(item.file_size_bytes || 0),
        library_class_id: item.class_id,
        library_subject_id: item.subject_id,
        library_chapter_id: item.chapter_id,
        class_name: item.class_name || '',
        subject_name: item.subject_name || null,
        chapter_title: item.chapter_title || null,
        original_filename: item.original_filename || null,
        download_count: Number(item.download_count || 0),
        published_at: null,
        created_at: new Date().toISOString(),
      });
    }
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
    const shareParams = new URLSearchParams();
    if (item.track === 'computer') shareParams.set('track', 'computer');
    if (item.library_class_id) shareParams.set('class', String(item.library_class_id));
    if (item.library_subject_id) shareParams.set('subject', String(item.library_subject_id));
    if (item.library_chapter_id) shareParams.set('chapter', String(item.library_chapter_id));
    const shareUrl = `${window.location.origin}/library?${shareParams.toString()}`;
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
      // canceled
    }
  };

  const openById = useCallback(
    async (id: number, mode: 'preview' | 'download', item: LibraryResource) => {
      setActionBusyId(id);
      setError('');
      try {
        const res = await apiRequest<{ url: string; file_type: 'PDF' | 'PPT' | 'PPTX'; title: string }>(
          `/public/library/resources/${id}/access?mode=${mode}`
        );
        recordRecent(item);
        if (mode === 'preview') {
          setPreviewDoc({
            id,
            title: res.data.title,
            url: res.data.url,
            fileType: res.data.file_type,
            fileSizeBytes: item.file_size_bytes,
            className: item.class_name,
            subjectName: item.subject_name,
            chapterTitle: item.chapter_title,
          });
        } else {
          setResources((prev) =>
            prev.map((r) => (r.id === id ? { ...r, download_count: (r.download_count || 0) + 1 } : r))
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
    },
    []
  );

  const handleViewerDownload = async () => {
    if (!previewDoc) return;
    setViewerDownloading(true);
    try {
      const res = await apiRequest<{ url: string }>(`/public/library/resources/${previewDoc.id}/access?mode=download`);
      setResources((prev) =>
        prev.map((r) => (r.id === previewDoc.id ? { ...r, download_count: (r.download_count || 0) + 1 } : r))
      );
      setStats((prev) => ({ ...prev, total_downloads: prev.total_downloads + 1 }));
      const a = document.createElement('a');
      a.href = res.data.url;
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setViewerDownloading(false);
    }
  };

  const handleViewerNav = (delta: -1 | 1) => {
    const target = displayedResources[currentViewerIndex + delta];
    if (target) void openById(target.id, 'preview', target);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const isFiltered = Boolean(selectedClassId || selectedSubjectId || selectedChapterId || fileFilter || activeSearch);

  return (
    <div className="bg-white text-[#171717] min-h-[75vh]">
      {/* 1. COMPACT, HIGH-IMPACT HERO — ZERO BLANK SPACE BELOW SEARCH */}
      <section className="relative overflow-hidden bg-[#FFF8EB] tzp-hero-dots border-b border-[#F2E2C4] py-6 sm:py-8">
        <div className="tzp-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
            {/* Left Copy + Prominent Search Box */}
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-[#F2E2C4] px-3 py-1 text-[10px] sm:text-[11px] font-extrabold tracking-wide text-[#F4510B] uppercase">
                <span className="h-2 w-2 rounded-full bg-[#FFC928] ring-2 ring-[#FFC928]/35" />
                TECH ZEN पाठशाला • Free Digital Library
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight leading-[1.06] text-[#171717]">
                Your learning library,{' '}
                <span className="text-[#F4510B]">all in one place.</span>
              </h1>

              <p className="text-xs sm:text-sm text-neutral-700 max-w-2xl leading-relaxed">
                Explore academic notes and practical computer course resources, arranged cleanly so you can open PDFs &amp; PPT slides in full view or download free — no student login needed.
              </p>

              {/* Inline Search Box — Tight spacing, zero wasted gap below! */}
              <form
                onSubmit={handleSearchSubmit}
                role="search"
                className="flex items-center gap-2 rounded-2xl border border-neutral-300 bg-white p-1.5 shadow-sm focus-within:border-[#F4510B] transition-colors"
              >
                <Search className="ml-2.5 h-4 w-4 sm:h-5 sm:w-5 text-[#F4510B] shrink-0" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search classes, subjects, chapters, courses, PDF or PPT..."
                  className="min-w-0 flex-1 bg-transparent py-2 text-xs sm:text-sm font-medium outline-none"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setActiveSearch('');
                    }}
                    aria-label="Clear search"
                    className="rounded-lg p-1.5 text-neutral-400 hover:text-[#F4510B] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="tzp-cta-btn shrink-0 rounded-xl bg-[#F4510B] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#D94506] cursor-pointer"
                >
                  Search
                </button>
              </form>
            </div>

            {/* Right: Compact TZP Visual Card + Live 2×2 Database Stats */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="hidden lg:flex items-center gap-3 rounded-2xl border border-[#F2E2C4] bg-white p-3.5 shadow-xs">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <span className="absolute inset-0 rotate-6 rounded-xl bg-[#FFC928]" />
                  <span className="relative flex h-14 w-14 -rotate-3 items-center justify-center rounded-xl bg-[#F4510B] text-white shadow-sm">
                    <BookOpen className="h-7 w-7" />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#171717]">TZP Open Library</p>
                  <p className="text-[11px] font-semibold text-[#F4510B] tracking-wider uppercase">
                    Learn • Grow • Create
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    PDF &amp; PPT Full View + 1-Click Download
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 lg:grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#F2E2C4] bg-white px-2.5 py-2 text-center">
                  <p className="text-base sm:text-xl font-extrabold text-[#171717]">{stats.total_resources}</p>
                  <p className="text-[10px] font-bold text-neutral-500">Total Notes</p>
                </div>
                <div className="rounded-xl border border-[#F2E2C4] bg-white px-2.5 py-2 text-center">
                  <p className="text-base sm:text-xl font-extrabold text-[#F4510B]">{stats.total_pdf}</p>
                  <p className="text-[10px] font-bold text-neutral-500">PDF Files</p>
                </div>
                <div className="rounded-xl border border-[#F2E2C4] bg-white px-2.5 py-2 text-center">
                  <p className="text-base sm:text-xl font-extrabold text-amber-600">{stats.total_ppt}</p>
                  <p className="text-[10px] font-bold text-neutral-500">PPT Slides</p>
                </div>
                <div className="rounded-xl border border-[#F2E2C4] bg-white px-2.5 py-2 text-center">
                  <p className="text-base sm:text-xl font-extrabold text-emerald-700">{stats.total_downloads}</p>
                  <p className="text-[10px] font-bold text-neutral-500">Downloads</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-5 sm:py-7">
        <div className="tzp-container space-y-6">
          {/* 2. GLOBAL CROSS-LEVEL SEARCH RESULTS (Class / Subject / Chapter / Course / Material) */}
          {activeSearch && (
            <div className="rounded-2xl border-2 border-[#F4510B]/30 bg-[#FFF8EB]/60 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-[#171717] flex items-center gap-2">
                  <Search className="h-4 w-4 text-[#F4510B]" />
                  {searchLoading
                    ? `Searching for “${activeSearch}”...`
                    : `${searchResults.length} result${searchResults.length === 1 ? '' : 's'} for “${activeSearch}”`}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setActiveSearch('');
                  }}
                  className="text-xs font-bold text-[#F4510B] hover:underline cursor-pointer"
                >
                  Clear Search
                </button>
              </div>

              {searchLoading ? (
                <LoadingState message="Searching across all classes, courses & materials..." />
              ) : searchResults.length === 0 ? (
                <EmptyState
                  title="No matching results found"
                  description="Try a shorter keyword like a class number, subject name, chapter topic, or computer course."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {searchResults.map((res) => (
                    <button
                      key={`${res.kind}-${res.id}`}
                      type="button"
                      onClick={() => jumpToSearchResult(res)}
                      className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-3.5 text-left hover:border-[#F4510B] hover:shadow-xs transition-all cursor-pointer"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          res.kind === 'material'
                            ? isPptType(res.file_type || '')
                              ? 'bg-[#FFF8EB] text-[#F4510B] border border-[#FFC928]'
                              : 'bg-red-50 text-red-600 border border-red-200'
                            : res.track === 'computer'
                              ? 'bg-[#FFF8EB] text-[#F4510B]'
                              : 'bg-[#F5F5F5] text-[#171717]'
                        }`}
                      >
                        {res.kind === 'material' ? (
                          isPptType(res.file_type || '') ? (
                            <Presentation className="h-4 w-4" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )
                        ) : res.track === 'computer' ? (
                          <Monitor className="h-4 w-4" />
                        ) : (
                          <BookText className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider text-[#F4510B]">
                          {res.kind}
                        </span>
                        <p className="text-xs sm:text-sm font-extrabold text-[#171717] truncate group-hover:text-[#F4510B]">
                          {res.title}
                        </p>
                        <p className="text-[11px] text-neutral-500 truncate">{res.detail}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#F4510B] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. CHOOSE YOUR LEARNING PATH — TWO CLEAR PRIMARY CARDS */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#F4510B]">
                  Explore
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#171717]">
                  Choose your learning path
                </h2>
              </div>
              <p className="text-xs font-medium text-neutral-500">Two clear paths. One library.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => switchTrack('school')}
                className={`group relative flex items-start gap-4 rounded-2xl border-2 p-4 sm:p-5 text-left transition-all cursor-pointer ${
                  track === 'school'
                    ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                    : 'border-neutral-200 bg-white hover:border-[#F4510B]/50'
                }`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                    track === 'school'
                      ? 'bg-[#F4510B] text-white'
                      : 'bg-[#FFF8EB] text-[#F4510B]'
                  }`}
                >
                  <GraduationCap className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1 pr-7">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                    School Notes • {schoolCount} {schoolCount === 1 ? 'file' : 'files'}
                  </span>
                  <h3 className="mt-0.5 text-base sm:text-lg font-extrabold text-[#171717]">
                    Academic
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-600 leading-relaxed">
                    Find classes, subjects, chapters, PDFs and presentations for school (CBSE &amp; Bihar Board).
                  </p>
                </div>
                <span
                  className={`absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                    track === 'school'
                      ? 'bg-[#F4510B] text-white'
                      : 'bg-[#F5F5F5] text-neutral-500 group-hover:bg-[#F4510B] group-hover:text-white'
                  }`}
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => switchTrack('computer')}
                className={`group relative flex items-start gap-4 rounded-2xl border-2 p-4 sm:p-5 text-left transition-all cursor-pointer ${
                  track === 'computer'
                    ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                    : 'border-neutral-200 bg-white hover:border-[#F4510B]/50'
                }`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                    track === 'computer'
                      ? 'bg-[#F4510B] text-white'
                      : 'bg-[#FFF8EB] text-[#F4510B]'
                  }`}
                >
                  <Laptop className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1 pr-7">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                    Skills &amp; Software • {computerCount} {computerCount === 1 ? 'file' : 'files'}
                  </span>
                  <h3 className="mt-0.5 text-base sm:text-lg font-extrabold text-[#171717]">
                    Computer Courses
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-600 leading-relaxed">
                    Browse course modules, chapters, practical notes and slides (ADCA, DCA, Tally, Coding, AI).
                  </p>
                </div>
                <span
                  className={`absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                    track === 'computer'
                      ? 'bg-[#F4510B] text-white'
                      : 'bg-[#F5F5F5] text-neutral-500 group-hover:bg-[#F4510B] group-hover:text-white'
                  }`}
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          </div>

          {/* 4. BREADCRUMB + BACK LINK + COMPACT FILTER CONTROLS */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-2xl border border-neutral-200 bg-[#F5F5F5] p-3">
            <nav className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-neutral-600">
              <button
                type="button"
                onClick={() => selectClass(null)}
                className={`inline-flex items-center gap-1 hover:text-[#F4510B] cursor-pointer ${
                  !selectedClassId ? 'text-[#F4510B]' : ''
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {track === 'school' ? 'Academic' : 'Computer Courses'}
              </button>
              {selectedClass && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                  <button
                    type="button"
                    onClick={() => selectSubject(null)}
                    className={`hover:text-[#F4510B] cursor-pointer ${
                      !selectedSubjectId && !selectedChapterId ? 'text-[#F4510B]' : ''
                    }`}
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
                    className={`hover:text-[#F4510B] cursor-pointer ${
                      !selectedChapterId ? 'text-[#F4510B]' : ''
                    }`}
                  >
                    {selectedSubject.name}
                  </button>
                </>
              )}
              {selectedChapter && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                  <span className="text-[#F4510B]">
                    {selectedChapter.chapter_number ? `${selectedChapter.chapter_number}. ` : ''}
                    {selectedChapter.title}
                  </span>
                </>
              )}
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              {/* File Type Chips */}
              <div className="inline-flex flex-wrap gap-1 rounded-xl border border-neutral-300 bg-white p-0.5">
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
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      fileFilter === tab.id
                        ? 'bg-[#F4510B] text-white'
                        : 'text-[#171717] hover:bg-[#FFF8EB]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Sort */}
              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as SortOption);
                    setPage(1);
                  }}
                  aria-label="Sort notes"
                  className="rounded-xl border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-[11px] sm:text-xs font-bold focus:border-[#F4510B] focus:outline-none"
                >
                  <option value="newest">Newest First</option>
                  <option value="popular">Most Downloaded</option>
                  <option value="title_asc">Title (A–Z)</option>
                  <option value="size_asc">Smallest File</option>
                  <option value="size_desc">Largest File</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>

              {/* Grid / List toggle */}
              <div className="inline-flex rounded-xl border border-neutral-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  title="Grid view"
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    viewMode === 'grid' ? 'bg-[#F4510B] text-white' : 'text-neutral-500 hover:text-[#171717]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  title="List view"
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    viewMode === 'list' ? 'bg-[#F4510B] text-white' : 'text-neutral-500 hover:text-[#171717]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>

              {isFiltered && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#F4510B] hover:bg-white cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* 5. STEP-BY-STEP DRILL-DOWN CARDS (Old Library Hierarchy in TZP Style!) */}
          {!selectedClassId && trackClasses.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base sm:text-lg font-extrabold text-[#171717] flex items-center gap-2">
                {track === 'school' ? (
                  <>
                    <BookOpen className="h-5 w-5 text-[#F4510B]" />
                    Start with your class
                  </>
                ) : (
                  <>
                    <Monitor className="h-5 w-5 text-[#F4510B]" />
                    Build practical skills — Choose a course
                  </>
                )}
              </h2>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {trackClasses.map((item, idx) => {
                  const count = Number(item.resource_count ?? 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectClass(item.id)}
                      className="group flex flex-col items-start rounded-2xl border border-neutral-200 bg-white p-3.5 text-left hover:border-[#F4510B] hover:bg-[#FFF8EB]/60 hover:shadow-xs transition-all cursor-pointer"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF8EB] text-xs font-extrabold text-[#F4510B] group-hover:bg-[#F4510B] group-hover:text-white transition-colors">
                          {track === 'school'
                            ? String(idx + 1).padStart(2, '0')
                            : getCourseSymbol(item.name, idx)}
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
                      <span className="mt-2.5 text-sm font-extrabold text-[#171717] leading-snug group-hover:text-[#F4510B]">
                        {item.name}
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium text-neutral-500">
                        {track === 'school' ? 'Subjects & notes →' : 'Modules & slides →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subject Drill-Down Cards inside Selected Academic Class */}
          {selectedClassId && !selectedSubjectId && track === 'school' && availableSubjects.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#171717] flex items-center gap-2">
                  <BookText className="h-5 w-5 text-[#F4510B]" />
                  Subjects in {selectedClass?.name}
                </h2>
                <button
                  type="button"
                  onClick={() => selectClass(null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All classes
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {availableSubjects.map((sub) => {
                  const count = Number(sub.resource_count ?? 0);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => selectSubject(sub.id)}
                      className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-3.5 text-left hover:border-[#F4510B] hover:bg-[#FFF8EB]/60 transition-all cursor-pointer"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF8EB] text-[#F4510B] group-hover:bg-[#F4510B] group-hover:text-white transition-colors">
                        <BookText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-[#171717] truncate">{sub.name}</p>
                        <p className="text-[11px] text-neutral-500">
                          {count > 0 ? `${count} ${count === 1 ? 'file' : 'files'}` : 'Browse chapters'}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#F4510B] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chapter / Module Drill-Down Cards */}
          {selectedClassId && availableChapters.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                  {track === 'school'
                    ? `Chapters${selectedSubject ? ` in ${selectedSubject.name}` : ''}`
                    : `Modules / Chapters in ${selectedClass?.name}`}
                </h2>
                {selectedChapterId && (
                  <button
                    type="button"
                    onClick={() => selectChapter(null)}
                    className="text-xs font-bold text-[#F4510B] hover:underline cursor-pointer"
                  >
                    Show all chapters
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {availableChapters.map((ch) => {
                  const active = selectedChapterId === ch.id;
                  const count = Number(ch.resource_count ?? 0);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => selectChapter(active ? null : ch.id)}
                      className={`group flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#F4510B] bg-[#FFF8EB]'
                          : 'border-neutral-200 bg-white hover:border-[#F4510B]'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          active
                            ? 'bg-[#F4510B] text-white'
                            : 'bg-[#F5F5F5] text-[#F4510B] group-hover:bg-[#F4510B] group-hover:text-white'
                        }`}
                      >
                        {ch.chapter_number ?? '#'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-extrabold text-[#171717] truncate">
                          {ch.title}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {count > 0 ? `${count} ${count === 1 ? 'file' : 'files'}` : 'Materials'}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. RECENTLY OPENED QUICK STRIP */}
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
                    onClick={() => void openById(item.id, 'preview', item)}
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

          {/* 7. STUDY MATERIALS LIST (Grid & List Views + Full View & Download for PDF & PPT!) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#171717] flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#F4510B]" />
                {fileFilter === 'SAVED'
                  ? 'Saved / Bookmarked Notes'
                  : selectedChapter
                    ? `${selectedChapter.chapter_number ? `${selectedChapter.chapter_number}. ` : ''}${selectedChapter.title} — Materials`
                    : selectedSubject
                      ? `${selectedSubject.name} — Materials`
                      : selectedClass
                        ? `${selectedClass.name} — Study Materials`
                        : 'Latest Study Materials'}
              </h2>
              <span className="rounded-full bg-[#FFF8EB] border border-[#FFC928]/70 px-3 py-1 text-xs font-bold text-[#F4510B]">
                {fileFilter === 'SAVED' ? displayedResources.length : totalCount}{' '}
                {(fileFilter === 'SAVED' ? displayedResources.length : totalCount) === 1 ? 'file' : 'files'}
              </span>
            </div>

            {error && <ErrorBanner message={error} />}

            {loading ? (
              <LoadingState message="Loading study materials..." />
            ) : displayedResources.length === 0 ? (
              <EmptyState
                title={fileFilter === 'SAVED' ? 'No saved notes yet' : 'No materials published here yet'}
                description={
                  fileFilter === 'SAVED'
                    ? 'Tap the bookmark icon on any PDF or PPT note to save it here for quick revision.'
                    : 'When notes or presentations are published for this section, they will appear right here.'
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
                            title="Share note link"
                            aria-label="Share note link"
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
                        <p className="mt-1 text-xs text-neutral-600 line-clamp-2">{item.description}</p>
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
                            {item.chapter_number ? `${item.chapter_number}. ` : ''}
                            {item.chapter_title}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-medium text-neutral-500">
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Calendar className="h-3 w-3" />
                          {formatDate(item.published_at || item.created_at) || 'Published'}
                        </span>
                        <span className="truncate">
                          {formatBytes(item.file_size_bytes)} • {item.download_count || 0} downloads
                        </span>
                      </div>

                      {item.original_filename && (
                        <p className="mt-1 text-[10px] text-neutral-400 truncate">
                          {item.original_filename}
                        </p>
                      )}

                      <div className="mt-3.5 flex gap-2 border-t border-neutral-100 pt-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void openById(item.id, 'preview', item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 px-3 py-2 text-xs font-bold text-[#171717] hover:border-[#F4510B] hover:text-[#F4510B] disabled:opacity-60 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {busy ? 'Opening...' : 'Full View'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void openById(item.id, 'download', item)}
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
                          {saved ? (
                            <BookmarkCheck className="h-4 w-4 fill-current" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void openById(item.id, 'preview', item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold text-[#171717] hover:border-[#F4510B] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Full View
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void openById(item.id, 'download', item)}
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

      {/* FULL-PAGE VIEWER FOR BOTH PDF & PPT/PPTX */}
      {previewDoc && (
        <DocumentViewer
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDownload={handleViewerDownload}
          downloading={viewerDownloading}
          isBookmarked={bookmarks.includes(previewDoc.id)}
          onToggleBookmark={() => toggleBookmark(previewDoc.id)}
          hasPrev={currentViewerIndex > 0}
          hasNext={currentViewerIndex >= 0 && currentViewerIndex < displayedResources.length - 1}
          onPrev={() => handleViewerNav(-1)}
          onNext={() => handleViewerNav(1)}
        />
      )}
    </div>
  );
}
