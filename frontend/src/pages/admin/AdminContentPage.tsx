import { useEffect, useState } from 'react';
import { Play, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useSite } from '../../context/SiteContext';
import { getYouTubeThumbnailUrl, isSafeYouTubeUrl } from '../../utils/youtube';
import type { AnnouncementItem, YouTubeVideoItem } from '../../types';
import { ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminContentPage() {
  const { refreshSiteData } = useSite();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [heroHeading, setHeroHeading] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [heroIntro, setHeroIntro] = useState('');
  const [aboutSummary, setAboutSummary] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [privacyText, setPrivacyText] = useState('');
  const [termsText, setTermsText] = useState('');

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnMessage, setNewAnnMessage] = useState('');
  const [newAnnAudience, setNewAnnAudience] = useState<'ALL' | 'PUBLIC' | 'PARENT' | 'STUDENT' | 'TEACHER'>('ALL');
  const [newAnnStartsAt, setNewAnnStartsAt] = useState('');
  const [newAnnEndsAt, setNewAnnEndsAt] = useState('');

  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [ytTitle, setYtTitle] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytCategory, setYtCategory] = useState('');
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'hero' | null>(null);

  usePageMeta('Website Content');

  const load = async () => {
    setLoading(true);
    try {
      const [cRes, aRes] = await Promise.all([
        apiRequest<
          Array<{ content_key: string; content_value: string | null; content_json: unknown }>
        >('/admin/content'),
        apiRequest<AnnouncementItem[]>('/admin/announcements'),
      ]);
      const map = new Map(cRes.data.map((r) => [r.content_key, r.content_value || '']));
      setHeroHeading(map.get('hero_heading') || '');
      setHeroSubtitle(map.get('hero_subtitle') || '');
      setHeroIntro(map.get('hero_intro') || '');
      setAboutSummary(map.get('about_summary') || '');
      setFooterNote(map.get('footer_note') || '');
      setPrivacyText(map.get('privacy_policy_text') || '');
      setTermsText(map.get('terms_text') || '');
      const ytRow = cRes.data.find((r) => r.content_key === 'youtube_videos');
      setYtVideos(Array.isArray(ytRow?.content_json) ? (ytRow.content_json as YouTubeVideoItem[]) : []);
      setAnnouncements(aRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/admin/content', {
        method: 'PUT',
        body: JSON.stringify({
          items: [
            { content_key: 'hero_heading', content_value: heroHeading },
            { content_key: 'hero_subtitle', content_value: heroSubtitle },
            { content_key: 'hero_intro', content_value: heroIntro },
            { content_key: 'about_summary', content_value: aboutSummary },
            { content_key: 'footer_note', content_value: footerNote },
            { content_key: 'privacy_policy_text', content_value: privacyText },
            { content_key: 'terms_text', content_value: termsText },
          ],
        }),
      });
      await refreshSiteData();
      setSuccess('वेबसाइट सामग्री अपडेट हो गई।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleImageUpload = async (target: 'logo' | 'hero', file?: File) => {
    if (!file) return;
    setError('');
    setSuccess('');
    setUploadingTarget(target);
    const fd = new FormData();
    fd.append('target', target);
    fd.append('file', file);
    try {
      await apiRequest('/admin/content/upload-image', { method: 'POST', body: fd });
      await refreshSiteData();
      setSuccess(target === 'logo' ? 'Official Logo updated successfully!' : 'Hero Image updated successfully!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleAddAnnouncement = async () => {
    if (!newAnnTitle.trim()) return;
    try {
      await apiRequest('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: newAnnTitle.trim(),
          message: newAnnMessage.trim() || null,
          target_audience: newAnnAudience,
          starts_at: newAnnStartsAt || null,
          ends_at: newAnnEndsAt || null,
          is_published: true,
          display_order: 0,
        }),
      });
      setNewAnnTitle('');
      setNewAnnMessage('');
      setNewAnnStartsAt('');
      setNewAnnEndsAt('');
      await load();
      await refreshSiteData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add announcement');
    }
  };

  const handleDeleteAnnouncement = async (id: number) => {
    await apiRequest(`/admin/announcements/${id}`, { method: 'DELETE' });
    await load();
    await refreshSiteData();
  };

  const saveYouTubeVideos = async (next: YouTubeVideoItem[]) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest('/admin/content', {
        method: 'PUT',
        body: JSON.stringify({
          items: [{ content_key: 'youtube_videos', content_value: null, content_json: next }],
        }),
      });
      setYtVideos(next);
      await refreshSiteData();
      setSuccess('YouTube वीडियो लिस्ट अपडेट हो गई।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save YouTube videos');
    }
  };

  const handleAddYouTubeVideo = async () => {
    if (!ytTitle.trim() || !isSafeYouTubeUrl(ytUrl)) {
      setError('कृपया सही वीडियो शीर्षक और वैध YouTube URL (youtube.com या youtu.be) दर्ज करें।');
      return;
    }
    const next: YouTubeVideoItem[] = [
      ...ytVideos,
      { title: ytTitle.trim(), url: ytUrl.trim(), category: ytCategory.trim() || undefined },
    ];
    await saveYouTubeVideos(next);
    setYtTitle('');
    setYtUrl('');
    setYtCategory('');
  };

  const handleRemoveYouTubeVideo = async (index: number) => {
    const next = ytVideos.filter((_, i) => i !== index);
    await saveYouTubeVideos(next);
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#171717]">Website Content &amp; Branding</h1>
      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {/* Logo & Hero Upload */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
          <h2 className="font-extrabold text-[#171717] flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#F4510B]" /> Official TZP Logo
          </h2>
          <p className="text-xs text-slate-500">Upload PNG/JPG/WebP; it updates Navbar and Footer automatically.</p>
          <input
            id="tzp-logo-file"
            type="file"
            disabled={uploadingTarget !== null}
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleImageUpload('logo', f);
            }}
            className="sr-only"
          />
          <label
            htmlFor="tzp-logo-file"
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#F4510B] bg-[#FFF8EB] px-4 py-2.5 text-xs font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white transition-colors cursor-pointer select-none ${uploadingTarget !== null ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <Upload className="h-4 w-4 shrink-0" />
            {uploadingTarget === 'logo' ? 'Uploading logo...' : 'Choose Logo Image'}
          </label>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
          <h2 className="font-extrabold text-[#171717] flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#F4510B]" /> Homepage Hero Image
          </h2>
          <p className="text-xs text-slate-500">Upload a landscape photo of your institute or computer lab.</p>
          <input
            id="tzp-hero-file"
            type="file"
            disabled={uploadingTarget !== null}
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleImageUpload('hero', f);
            }}
            className="sr-only"
          />
          <label
            htmlFor="tzp-hero-file"
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#F4510B] bg-[#FFF8EB] px-4 py-2.5 text-xs font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white transition-colors cursor-pointer select-none ${uploadingTarget !== null ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <Upload className="h-4 w-4 shrink-0" />
            {uploadingTarget === 'hero' ? 'Uploading hero image...' : 'Choose Hero Image'}
          </label>
        </div>
      </div>

      {/* Text Content Form */}
      <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold mb-1">Hero Heading</label>
            <input value={heroHeading} onChange={(e) => setHeroHeading(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Hero Subtitle</label>
            <input value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Hero Intro</label>
            <input value={heroIntro} onChange={(e) => setHeroIntro(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">About Us Summary</label>
            <textarea rows={3} value={aboutSummary} onChange={(e) => setAboutSummary(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Footer Note</label>
            <input value={footerNote} onChange={(e) => setFooterNote(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Privacy Policy Text</label>
            <textarea rows={4} value={privacyText} onChange={(e) => setPrivacyText(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Terms &amp; Conditions Text</label>
            <textarea rows={4} value={termsText} onChange={(e) => setTermsText(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <button type="submit" className="rounded-xl bg-[#171717] px-6 py-2.5 text-sm font-bold text-white">
          Save Content
        </button>
      </form>

      {/* YouTube Videos Manager */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="font-extrabold text-[#171717] flex items-center gap-2">
            <Play className="h-4 w-4 text-[#FF0000] fill-current" /> YouTube Videos (Homepage Section)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            यहाँ YouTube वीडियो का लिंक डालें — थंबनेल और डायरेक्ट YouTube लिंक होमपेज पर अपने-आप दिखेगा।
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            value={ytTitle}
            onChange={(e) => setYtTitle(e.target.value)}
            placeholder="Video Title *"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={ytUrl}
            onChange={(e) => setYtUrl(e.target.value)}
            placeholder="https://youtu.be/... or youtube.com/watch?v=..."
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              value={ytCategory}
              onChange={(e) => setYtCategory(e.target.value)}
              placeholder="Category (Optional)"
              className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void handleAddYouTubeVideo()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#FF0000] px-4 py-2 text-sm font-bold text-white shrink-0"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
        </div>

        {ytVideos.length === 0 ? (
          <p className="text-xs text-slate-500">
            अभी कोई अलग वीडियो लिंक नहीं जुड़ा है — होमपेज पर आपका आधिकारिक YouTube चैनल कार्ड दिख रहा है।
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ytVideos.map((vid, idx) => {
              const thumb = getYouTubeThumbnailUrl(vid.url);
              return (
                <div key={`${vid.url}-${idx}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  {thumb ? (
                    <img src={thumb} alt={vid.title} className="h-14 w-24 rounded-lg object-cover shrink-0" />
                  ) : (
                    <div className="flex h-14 w-24 items-center justify-center rounded-lg bg-[#171717] text-[#FF0000] shrink-0">
                      <Play className="h-5 w-5 fill-current" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#171717] truncate">{vid.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{vid.url}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveYouTubeVideo(idx)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg shrink-0"
                    aria-label="Remove video"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Announcements */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-extrabold text-[#171717]">Top Notice Strip / Announcements &amp; Parent Notifications</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            value={newAnnTitle}
            onChange={(e) => setNewAnnTitle(e.target.value)}
            placeholder="Notice Title (e.g. नए बैच की पूछताछ शुरू है...)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={newAnnAudience}
            onChange={(e) => setNewAnnAudience(e.target.value as typeof newAnnAudience)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          >
            <option value="ALL">All (Website + Parents + Students + Teachers)</option>
            <option value="PARENT">Parents Notification Only</option>
            <option value="STUDENT">Students Only</option>
            <option value="TEACHER">Teachers Only</option>
            <option value="PUBLIC">Public Website Only</option>
          </select>
          <input
            value={newAnnMessage}
            onChange={(e) => setNewAnnMessage(e.target.value)}
            placeholder="Detailed Message / Notice (Optional)"
            className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Start Date &amp; Time (Optional)</label>
            <input
              type="datetime-local"
              value={newAnnStartsAt}
              onChange={(e) => setNewAnnStartsAt(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">End Date &amp; Time (Optional)</label>
            <input
              type="datetime-local"
              value={newAnnEndsAt}
              onChange={(e) => setNewAnnEndsAt(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>
        <button type="button" onClick={() => void handleAddAnnouncement()} className="rounded-xl bg-[#F4510B] px-5 py-2 text-sm font-bold text-white cursor-pointer">
          Publish Notice / Announcement
        </button>
        <ul className="space-y-2">
          {announcements.map((a) => {
            const ann = a as AnnouncementItem & { target_audience?: string; starts_at?: string | null; ends_at?: string | null };
            return (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#101C3A]">{a.title}</span>
                    {ann.target_audience && (
                      <span className="rounded-full bg-[#101C3A] px-2 py-0.5 text-[10px] font-bold text-[#FFC928]">
                        {ann.target_audience}
                      </span>
                    )}
                  </div>
                  {a.message && <p className="text-xs text-slate-600 mt-0.5">{a.message}</p>}
                  {(ann.starts_at || ann.ends_at) && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Schedule: {ann.starts_at ? String(ann.starts_at).slice(0, 16) : 'Now'} → {ann.ends_at ? String(ann.ends_at).slice(0, 16) : 'No expiry'}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `*Tech Zen पाठशाला (TZP) — Notice*\n*${a.title}*${a.message ? `\n${a.message}` : ''}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                    }}
                    className="rounded-lg bg-[#16A36A] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                  >
                    WhatsApp
                  </button>
                  <button type="button" onClick={() => void handleDeleteAnnouncement(a.id)} className="text-red-600 hover:bg-red-50 p-1 rounded cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
