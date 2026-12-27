import { useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminSettingsPage() {
  const { admin } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  usePageMeta('Admin Settings');

  const handleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword !== confirmPassword) {
      setError('नया पासवर्ड और कन्फ़र्म पासवर्ड मेल नहीं खाते।');
      return;
    }
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setSuccess('पासवर्ड सफलतापूर्वक बदल दिया गया।');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    }
  };

  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="text-2xl font-extrabold text-[#171717]">Admin Account Settings</h1>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <p><strong>Name:</strong> {admin?.name}</p>
        <p className="mt-1"><strong>Email:</strong> {admin?.email}</p>
        <p className="mt-1"><strong>Role:</strong> {admin?.role}</p>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      <form onSubmit={(e) => void handleChange(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-extrabold text-[#171717]">Change Password</h2>
        <div>
          <label className="block text-xs font-bold mb-1">Current Password</label>
          <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">New Password (min 10 chars, letters + numbers)</label>
          <input type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">Confirm New Password</label>
          <input type="password" required minLength={10} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-xl bg-[#171717] px-6 py-2.5 text-sm font-bold text-white">
          Update Password
        </button>
      </form>
    </div>
  );
}
