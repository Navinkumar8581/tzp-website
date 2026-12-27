import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderOpen,
  GraduationCap,
  Laptop,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatBytes } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import type {
  LibraryChapter,
  LibraryClass,
  LibraryResource,
  LibrarySubject,
} from '../../types';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function LibraryPage() {
  const { apiConnected } = useSite();
  const { t } = useLanguage();

  const [track, setTrack] = useState<'school' | 'computer'>('school');
  const [classes, setClasses] = useState<LibraryClass[]>([]);
  const [subjects, setSubjects] = useState<LibrarySubject[]>([]);
  const [chapters, setChapters] = useState<LibraryChapter[]>([]);
  const [resources, setResources] = useState<LibraryResource[]>([]);

  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(null);
  const [fileType, setFileType] = useState<'' | 'PDF' | 'PPT' | 'PPTX'>('');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ title: string; url: string; fileType: string } | null>(
    null
  );

  usePageMeta(
    'TZP Digital Library',
    'Free open digital library at Tech Zen पाठशाला (TZP) — browse Class 1–10 School Notes and Computer Courses PDF/PPT study materials with no login required.'
  );

  useEffect(() => {
    if (!apiConnected) return;
    apiRequest<{
      classes: LibraryClass[];
      subjects: LibrarySubject[];
      chapters: LibraryChapter[];
    }>('/public/library/structure')
      .then((res) => {
        setClasses(res.data.classes);
        setSubjects(res.data.subjects);
        setChapters(res.data.chapters);
      })
      .catch(() => {});
  }, [apiConnected]);

  useEffect(() => {
    if (!apiConnected) return;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ track, limit: '30' });
    if (selectedClassId) params.set('classId', String(selectedClassId));
    if (selectedSubjectId) params.set('subjectId', String(selectedSubjectId));
    if (selectedChapterId) params.set('chapterId', String(selectedChapterId));
    if (fileType) params.set('fileType', fileType);
    if (search.trim()) params.set('q', search.trim());

    apiRequest<LibraryResource[]>(`/public/library/resources?${params.toString()}`)
      .then((res) => setResources(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Library load failed'))
      .finally(() => setLoading(false));
  }, [apiConnected, track, selectedClassId, selectedSubjectId, selectedChapterId, fileType, search]);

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

  const switchTrack = (next: 'school' | 'computer') => {
    setTrack(next);
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
  };

  const resetFilters = () => {
    setSelectedClassId(null);
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setFileType('');
    setSearch('');
  };

  const handleOpenResource = async (item: LibraryResource, mode: 'preview' | 'download') => {
    try {
      const res = await apiRequest<{ url: string; file_type: string; title: string }>(
        `/public/library/resources/${item.id}/access?mode=${mode}`
      );
      if (mode === 'preview' && res.data.file_type === 'PDF') {
        setPreview({ title: res.data.title, url: res.data.url, fileType: res.data.file_type });
      } else {
        window.open(res.data.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Could not open this resource.', 'यह फ़ाइल खोलने में समस्या आई।')
      );
    }
  };

  const isFiltered = Boolean(selectedClassId || selectedSubjectId || selectedChapterId || fileType || search.trim());

  return (
    <div className="bg-white text-[#171717] min-h-[75vh]">
      {/* 1. CLEAN SEARCH-FIRST HERO */}
      <section className="relative overflow-hidden bg-[#FFF8EB] border-b border-[#F2E2C4] py-8 sm:py-11">
        <div className="tzp-container space-y-5">
          <div className="max-w-3xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4510B] px-3 py-1 text-[11px] font-bold text-white">
              <Sparkles className="h-3.5 w-3.5" />
              {t('Free Open Library • No Student Login', 'मुफ़्त ओपन लाइब्रेरी • बिना लॉगिन')}
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717]">
              {t('TZP Digital Library', 'TZP डिजिटल लाइब्रेरी')}
            </h1>
            <p className="text-sm sm:text-base text-neutral-700 leading-relaxed">
              {t(
                'Pick your class or computer course, or search directly to preview PDFs and download PPT notes in one click.',
                'सीधे अपनी कक्षा या कंप्यूटर कोर्स चुनें, या खोजकर एक क्लिक में PDF/PPT नोट्स देखें और डाउनलोड करें।'
              )}
            </p>
          </div>

          {/* Search Bar + File Type Chips */}
          <div className="flex flex-col sm:flex-row gap-3 max-w-3xl">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#F4510B]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  'Search any note, chapter, subject or course...',
                  'कोई भी नोट्स, अध्याय, विषय या कोर्स खोजें...'
                )}
                className="w-full rounded-xl border border-neutral-300 bg-white py-3 pl-10 pr-4 text-sm font-medium shadow-xs focus:border-[#F4510B] focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl border border-neutral-300 bg-white p-1 self-start sm:self-auto shrink-0">
              {(['', 'PDF', 'PPT', 'PPTX'] as const).map((ft) => (
                <button
                  key={ft || 'ALL'}
                  type="button"
                  onClick={() => setFileType(ft)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    fileType === ft
                      ? 'bg-[#F4510B] text-white'
                      : 'text-[#171717] hover:bg-[#FFF8EB]'
                  }`}
                >
                  {ft || t('All', 'सभी')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-8 sm:py-11">
        <div className="tzp-container space-y-8">
          {/* 2. VISUAL TRACK SELECTOR CARDS */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => switchTrack('school')}
              className={`group flex items-center gap-4 rounded-2xl border-2 p-5 text-left transition-all cursor-pointer ${
                track === 'school'
                  ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                  : 'border-neutral-200 bg-white hover:border-neutral-300'
              }`}
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                  track === 'school' ? 'bg-[#F4510B] text-white' : 'bg-[#F5F5F5] text-[#F4510B]'
                }`}
              >
                <GraduationCap className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold text-[#171717]">
                  {t('School Notes (Class 1–10)', 'स्कूल नोट्स (कक्षा 1–10)')}
                </p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('CBSE & Bihar Board • Class → Subject → Chapter', 'CBSE एवं बिहार बोर्ड • कक्षा → विषय → अध्याय')}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-neutral-400 group-hover:text-[#F4510B]" />
            </button>

            <button
              type="button"
              onClick={() => switchTrack('computer')}
              className={`group flex items-center gap-4 rounded-2xl border-2 p-5 text-left transition-all cursor-pointer ${
                track === 'computer'
                  ? 'border-[#F4510B] bg-[#FFF8EB] shadow-xs'
                  : 'border-neutral-200 bg-white hover:border-neutral-300'
              }`}
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                  track === 'computer' ? 'bg-[#F4510B] text-white' : 'bg-[#F5F5F5] text-[#F4510B]'
                }`}
              >
                <Laptop className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold text-[#171717]">
                  {t('Computer Learning', 'कंप्यूटर लर्निंग')}
                </p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('ADCA, DCA, Tally, Web, Coding, AI', 'ADCA, DCA, टैली, वेब, कोडिंग, AI')}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-neutral-400 group-hover:text-[#F4510B]" />
            </button>
          </div>

          {/* 3. BREADCRUMB NAVIGATION */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
            <nav className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-semibold text-neutral-600">
              <button
                type="button"
                onClick={() => {
                  setSelectedClassId(null);
                  setSelectedSubjectId(null);
                  setSelectedChapterId(null);
                }}
                className={`hover:text-[#F4510B] cursor-pointer ${
                  !selectedClassId ? 'text-[#F4510B] font-extrabold' : ''
                }`}
              >
                {track === 'school' ? t('All Classes', 'सभी कक्षाएँ') : t('All Courses', 'सभी कोर्सेज')}
              </button>

              {selectedClass && (
                <>
                  <ChevronRight className="h-4 w-4 text-neutral-400" />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectId(null);
                      setSelectedChapterId(null);
                    }}
                    className={`hover:text-[#F4510B] cursor-pointer ${
                      !selectedSubjectId && !selectedChapterId ? 'text-[#F4510B] font-extrabold' : ''
                    }`}
                  >
                    {selectedClass.name}
                  </button>
                </>
              )}

              {selectedSubject && (
                <>
                  <ChevronRight className="h-4 w-4 text-neutral-400" />
                  <button
                    type="button"
                    onClick={() => setSelectedChapterId(null)}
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
                {t('Clear Filters', 'फ़िल्टर हटाएँ')}
              </button>
            )}
          </div>

          {/* 4. VISUAL TILE BROWSER (Class/Course Grid → Subject Chips → Chapter Pills) */}
          {!selectedClassId && trackClasses.length > 0 && (
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#171717] mb-3.5 flex items-center gap-2">
                <FolderOpen className="h-5 w-5 text-[#F4510B]" />
                {track === 'school'
                  ? t('Choose Your Class', 'अपनी कक्षा चुनें')
                  : t('Choose a Computer Course', 'कंप्यूटर कोर्स चुनें')}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {trackClasses.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedClassId(item.id);
                      setSelectedSubjectId(null);
                      setSelectedChapterId(null);
                    }}
                    className="group flex flex-col items-start rounded-xl border border-neutral-200 bg-white p-4 text-left hover:border-[#F4510B] hover:bg-[#FFF8EB]/60 transition-all cursor-pointer"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF8EB] text-xs font-extrabold text-[#F4510B] group-hover:bg-[#F4510B] group-hover:text-white transition-colors">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="mt-2.5 text-sm font-extrabold text-[#171717] leading-snug">
                      {item.name}
                    </span>
                    <span className="mt-0.5 text-[11px] font-medium text-neutral-500">
                      {t('Open notes →', 'नोट्स देखें →')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedClassId && track === 'school' && availableSubjects.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-500">
                {t('Subjects', 'विषय')}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(null);
                    setSelectedChapterId(null);
                  }}
                  className={`rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    !selectedSubjectId
                      ? 'bg-[#F4510B] text-white'
                      : 'border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B]'
                  }`}
                >
                  {t('All Subjects', 'सभी विषय')}
                </button>
                {availableSubjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubjectId(sub.id);
                      setSelectedChapterId(null);
                    }}
                    className={`rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      selectedSubjectId === sub.id
                        ? 'bg-[#F4510B] text-white'
                        : 'border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B]'
                    }`}
                  >
                    {sub.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedClassId && availableChapters.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-neutral-500">
                {t('Chapters', 'अध्याय')}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedChapterId(null)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    !selectedChapterId
                      ? 'bg-[#171717] text-white'
                      : 'border border-neutral-200 bg-[#F5F5F5] text-[#171717]'
                  }`}
                >
                  {t('All Chapters', 'सभी अध्याय')}
                </button>
                {availableChapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChapterId(ch.id)}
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

          {/* 5. STUDY MATERIALS / RESOURCES LIST (Always visible — direct 1-click access!) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#171717] flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#F4510B]" />
                {isFiltered
                  ? t('Matching Study Materials', 'खोजी गई अध्ययन सामग्री')
                  : t('Published Study Materials', 'प्रकाशित अध्ययन सामग्री')}
              </h2>
              {resources.length > 0 && (
                <span className="rounded-full bg-[#FFF8EB] px-3 py-1 text-xs font-bold text-[#F4510B]">
                  {resources.length} {t('files', 'फ़ाइलें')}
                </span>
              )}
            </div>

            {error && <ErrorBanner message={error} />}

            {loading ? (
              <LoadingState message={t('Loading study materials...', 'अध्ययन सामग्री लोड हो रही है...')} />
            ) : resources.length === 0 ? (
              <EmptyState
                title={t('No study materials published here yet', 'यहाँ अभी कोई प्रकाशित नोट्स उपलब्ध नहीं हैं')}
                description={t(
                  'Upload PDF or PPT files from Admin Dashboard → Library. They will appear here automatically for instant preview and download.',
                  'Admin Dashboard → Library से PDF या PPT फ़ाइलें अपलोड करें। वे यहाँ तुरंत देखने और डाउनलोड के लिए उपलब्ध होंगी।'
                )}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {resources.map((item) => (
                  <article
                    key={item.id}
                    className="group flex flex-col rounded-2xl border border-neutral-200 bg-white p-5 hover:border-[#F4510B] hover:shadow-sm transition-all"
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                          item.file_type === 'PDF'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-[#FFF8EB] text-[#F4510B] border border-[#FFC928]/60'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {item.file_type}
                      </span>
                      <span className="text-xs font-semibold text-neutral-500">
                        {formatBytes(item.file_size_bytes)}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-[#171717] leading-snug group-hover:text-[#F4510B] transition-colors">
                      {item.title}
                    </h3>

                    {item.description && (
                      <p className="mt-1.5 text-xs sm:text-sm text-neutral-600 line-clamp-2 flex-1">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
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

                    <div className="mt-4 flex gap-2 border-t border-neutral-100 pt-3.5">
                      {item.file_type === 'PDF' && (
                        <button
                          type="button"
                          onClick={() => void handleOpenResource(item, 'preview')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-bold text-[#171717] hover:border-[#F4510B] hover:text-[#F4510B] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t('Preview', 'देखें')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleOpenResource(item, 'download')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F4510B] px-3 py-2 text-xs font-bold text-white hover:bg-[#D94506] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t('Download', 'डाउनलोड')}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Inline PDF Preview Modal */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-neutral-200 px-5 py-3">
              <h3 className="truncate font-extrabold text-[#171717]">{preview.title}</h3>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-[#F4510B] px-3 py-1.5 text-xs font-bold text-white"
                >
                  {t('Open / Download', 'खोलें / डाउनलोड')}
                </a>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-lg border border-neutral-200 p-1.5 hover:bg-neutral-100 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <iframe
              src={preview.url}
              title={preview.title}
              className="flex-1 w-full bg-neutral-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
