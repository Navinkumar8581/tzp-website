import { useEffect, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { GALLERY_CATEGORIES } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import type { GalleryItem, PaginationMeta } from '../../types';
import { EmptyState, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function GalleryPage() {
  const { apiConnected } = useSite();
  const { t } = useLanguage();
  const [category, setCategory] = useState<string>('All');
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  usePageMeta(
    'Gallery',
    'Photo Gallery of Tech Zen पाठशाला (TZP) — Institute, Classroom, Computer Lab, Students, Events and Achievements.'
  );

  useEffect(() => {
    if (!apiConnected) return;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '12' });
    if (category !== 'All') params.set('category', category);

    apiRequest<GalleryItem[]>(`/public/gallery?${params.toString()}`)
      .then((res) => {
        if (page === 1) {
          setItems(res.data);
        } else {
          setItems((prev) => [...prev, ...res.data]);
        }
        setMeta(res.meta || null);
      })
      .catch(() => {
        if (page === 1) setItems([]);
      })
      .finally(() => setLoading(false));
  }, [apiConnected, category, page]);

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    setPage(1);
  };

  return (
    <div>
      <section className="bg-[#FFF8EB] text-[#171717] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            <ImageIcon className="h-3.5 w-3.5" />
            {t('Campus Moments', 'संस्थान की झलकियाँ')}
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">{t('Gallery', 'गैलरी')}</h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-neutral-700">
            {t(
              'Published photos from our institute, classrooms, computer lab, events and verified achievements.',
              'संस्था, क्लासरूम, कंप्यूटर लैब, कार्यक्रमों और सत्यापित उपलब्धियों की प्रकाशित तस्वीरें।'
            )}
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="tzp-container">
          <div className="mb-8 flex flex-wrap gap-2">
            {GALLERY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#F4510B] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat === 'All' ? t('All', 'सभी') : cat}
              </button>
            ))}
          </div>

          {loading && page === 1 ? (
            <LoadingState message={t('Loading gallery...', 'गैलरी लोड हो रही है...')} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t('No published photos yet', 'अभी कोई प्रकाशित तस्वीर उपलब्ध नहीं है')}
              description={t(
                'Photos uploaded and published from Admin Dashboard → Gallery will appear here automatically.',
                'Admin Dashboard → Gallery से तस्वीरें अपलोड और प्रकाशित किए जाने पर वे यहाँ दिखेंगी।'
              )}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-xs hover:border-[#F4510B] hover:shadow-md transition-all cursor-pointer"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      <img
                        src={item.url}
                        alt={item.alt_text}
                        loading="lazy"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#F4510B]">
                        {item.category}
                      </span>
                      <h2 className="mt-1 text-sm font-bold text-[#171717] line-clamp-1">
                        {item.title}
                      </h2>
                      {item.caption && (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{item.caption}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {meta && page < meta.totalPages && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => setPage((p) => p + 1)}
                    disabled={loading}
                    className="rounded-xl bg-[#F4510B] px-6 py-3 text-sm font-bold text-white hover:bg-[#D94506] disabled:opacity-60"
                  >
                    {loading ? t('Loading...', 'लोड हो रहा है...') : t('Load More', 'और देखें')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-2 text-white hover:bg-black cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxItem.url}
              alt={lightboxItem.alt_text}
              className="max-h-[75vh] w-full object-contain bg-neutral-950"
            />
            <div className="p-5">
              <span className="text-xs font-bold uppercase text-[#F4510B]">
                {lightboxItem.category}
              </span>
              <h3 className="text-lg font-extrabold text-[#171717] mt-0.5">{lightboxItem.title}</h3>
              {lightboxItem.caption && (
                <p className="text-sm text-slate-600 mt-1">{lightboxItem.caption}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
