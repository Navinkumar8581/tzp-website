import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { useSite } from '../../context/SiteContext';
import type { ContactSettings } from '../../types';
import { ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminContactPage() {
  const { refreshSiteData } = useSite();
  const [form, setForm] = useState<ContactSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  usePageMeta('Contact Settings');

  useEffect(() => {
    apiRequest<ContactSettings>('/admin/contact-settings')
      .then((res) => setForm(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Load failed'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError('');
    setSuccess('');
    try {
      await apiRequest('/admin/contact-settings', {
        method: 'PUT',
        body: JSON.stringify({
          institute_name: form.institute_name,
          short_name: form.short_name,
          director_name: form.director_name,
          institute_type: form.institute_type,
          phone_number: form.phone_number,
          whatsapp_number: form.whatsapp_number,
          email: form.email,
          address: form.address,
          google_maps_link: form.google_maps_link,
          google_maps_embed_url: form.google_maps_embed_url || null,
          social_links: form.social_links || {},
        }),
      });
      await refreshSiteData();
      setSuccess('Contact settings अपडेट हो गईं।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  if (loading) return <LoadingState />;
  if (!form) return <ErrorBanner message={error || 'Contact settings उपलब्ध नहीं हैं।'} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#171717]">Contact Settings</h1>
      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold mb-1">Institute Name</label>
            <input required value={form.institute_name} onChange={(e) => setForm({ ...form, institute_name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Director Name</label>
            <input required value={form.director_name} onChange={(e) => setForm({ ...form, director_name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Phone Number</label>
            <input required value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">WhatsApp Number</label>
            <input required value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Email</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Address</label>
            <textarea rows={2} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Google Maps Share Link</label>
            <input required type="url" value={form.google_maps_link} onChange={(e) => setForm({ ...form, google_maps_link: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Google Maps Embed URL (Optional — https://www.google.com/maps/embed...)</label>
            <input type="url" value={form.google_maps_embed_url || ''} onChange={(e) => setForm({ ...form, google_maps_embed_url: e.target.value })} placeholder="केवल वैध embed URL डालें" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <button type="submit" className="rounded-xl bg-[#F4510B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#D94506]">
          Save Contact Settings
        </button>
      </form>
    </div>
  );
}
