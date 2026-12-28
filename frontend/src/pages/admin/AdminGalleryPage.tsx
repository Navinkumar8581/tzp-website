import { useEffect, useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { GALLERY_CATEGORIES, formatBytes } from '../../services/constants';
import type { GalleryCategory, GalleryItem } from '../../types';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminGalleryPage() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('Institute');
  const [altText, setAltText] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  usePageMeta('Manage Gallery');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<GalleryItem[]>('/admin/gallery');
      setItems(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gallery load failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!file) {
      setError('Please select an image file (JPG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be 5 MB or less.');
      return;
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('Please enter a title (minimum 2 characters).');
      return;
    }
    const cleanAlt = altText.trim() || cleanTitle;

    setUploading(true);

    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', cleanTitle);
    fd.append('caption', caption.trim());
    fd.append('category', category);
    fd.append('alt_text', cleanAlt);
    fd.append('status', status);

    try {
      await apiRequest('/admin/gallery', { method: 'POST', body: fd });
      setSuccess('Gallery image uploaded successfully to Backblaze B2!');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTitle('');
      setCaption('');
      setAltText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const toggleStatus = async (item: GalleryItem) => {
    const next = item.status === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/admin/gallery/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: item.title,
          caption: item.caption,
          category: item.category,
          alt_text: item.alt_text,
          sort_order: item.sort_order ?? 0,
          status: next,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('क्या आप इस फ़ोटो को स्थायी रूप से हटाना चाहते हैं?')) return;
    try {
      await apiRequest(`/admin/gallery/${id}`, { method: 'DELETE' });
      setSuccess('फ़ोटो हटा दी गई।');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Gallery Management</h1>
        <p className="text-sm text-slate-600">फ़ोटो Backblaze B2 (या dev में local storage) में और metadata MySQL में सुरक्षित रहता है।</p>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      <form noValidate onSubmit={(e) => void handleUpload(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-extrabold text-[#171717]">Upload Gallery Image</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="tzp-gallery-file" className="block text-xs font-bold mb-1">
              Image File (JPG/PNG/WebP/GIF, max 5MB) *
            </label>
            <input
              id="tzp-gallery-file"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const selected = e.target.files?.[0] || null;
                setFile(selected);
                if (selected) {
                  setError('');
                  if (!title.trim()) {
                    const base = selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
                    if (base) setTitle(base.slice(0, 80));
                  }
                }
              }}
              className="sr-only"
            />
            <label
              htmlFor="tzp-gallery-file"
              className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-[#F4510B] bg-[#FFF8EB] px-4 py-3 text-sm font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white transition-colors cursor-pointer select-none"
            >
              <Upload className="h-4 w-4 shrink-0" />
              {file ? 'Change Photo' : 'Choose Photo from Gallery'}
            </label>
            {file && (
              <p className="mt-1.5 text-xs font-semibold text-emerald-700 break-all">
                Selected: {file.name} ({formatBytes(file.size)})
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GalleryCategory)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {GALLERY_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Computer Lab Batch" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Alt Text (Optional — defaults to Title)</label>
            <input value={altText} onChange={(e) => setAltText(e.target.value)} placeholder="Short image description" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Caption (Optional)</label>
            <input value={caption} onChange={(e) => setCaption(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Visibility</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'published')} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>
        {error && <ErrorBanner message={error} />}
        {success && <SuccessBanner message={success} />}
        <button type="submit" disabled={uploading} className="tzp-cta-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer w-full sm:w-auto">
          <Upload className="h-4 w-4" />
          {uploading ? 'Uploading...' : 'Upload Image'}
        </button>
      </form>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="कोई गैलरी आइटम नहीं" description="ऊपर दिए गए फ़ॉर्म से पहली तस्वीर अपलोड करें।" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <img src={item.url} alt={item.alt_text} className="h-44 w-full object-cover" />
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-[#F4510B]">{item.category}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${item.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                    {item.status}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-[#171717] truncate">{item.title}</h3>
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => void toggleStatus(item)} className="flex-1 rounded-lg border border-slate-300 py-1.5 text-xs font-bold hover:bg-slate-50">
                    {item.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" onClick={() => void handleDelete(item.id)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
