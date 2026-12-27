import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { TzpLogo } from '../../components/common/TzpLogo';
import { ErrorBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminLoginPage() {
  const { admin, login, checking } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  usePageMeta('Admin Login');

  if (!checking && admin) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#171717] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <TzpLogo />
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#171717]/5 px-3 py-1 text-xs font-bold text-[#171717]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F4510B]" />
            Admin-Only Access
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-[#171717]">Admin Login</h1>
          <p className="mt-1 text-xs text-slate-500">
            कोई सार्वजनिक रजिस्ट्रेशन नहीं है। केवल अधिकृत Admin लॉगिन कर सकते हैं।
          </p>
        </div>

        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#171717] mb-1.5">Admin Email</label>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your admin email"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-[#171717] mb-1.5">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {submitting ? 'Signing in...' : 'Sign In to Admin Panel'}
          </button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed">
          पहली बार Admin खाता बनाने के लिए backend में{' '}
          <code className="font-mono font-semibold text-[#171717]">npm run admin:bootstrap</code>{' '}
          चलाएँ। कोई डिफ़ॉल्ट या हार्डकोडेड पासवर्ड मौजूद नहीं है।
        </div>

        <div className="mt-4 text-center">
          <Link to="/" className="text-xs font-semibold text-[#171717] hover:text-[#F4510B]">
            ← Back to Public Website
          </Link>
        </div>
      </div>
    </div>
  );
}
