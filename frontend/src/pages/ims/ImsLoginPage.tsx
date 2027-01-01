import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import { TzpLogo } from '../../components/common/TzpLogo';
import { ErrorBanner, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';
import type { ImsRole } from '../../types';

function getRoleHomePath(role: ImsRole): string {
  switch (role) {
    case 'ADMIN':
      return '/ims/admin';
    case 'TEACHER':
      return '/ims/teacher';
    case 'STUDENT':
      return '/ims/student';
    case 'PARENT':
      return '/ims/parent';
  }
}

export function ImsLoginPage() {
  const { user, imsLogin } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotForm, setForgotForm] = useState({ identifier: '', phone: '', newPassword: '' });
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotErr, setForgotErr] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);

  usePageMeta('TZP IMS Portal Login');

  useEffect(() => {
    if (user) {
      navigate(getRoleHomePath(user.role), { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await imsLogin(identifier.trim(), password);
      navigate(getRoleHomePath(loggedInUser.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101C3A] flex flex-col justify-center px-4 py-10 relative overflow-hidden">
      {/* Subtle geometric accents */}
      <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-[#F4510B]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-[#FFC928]/10 blur-3xl" />

      <div className="relative mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-300 hover:text-[#FFC928] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Website
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFC928]">
            <ShieldCheck className="h-3.5 w-3.5" />
            TZP IMS v2.0
          </span>
        </div>

        <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-slate-200/80">
          <div className="flex flex-col items-center text-center mb-6">
            <TzpLogo size="lg" />
            <h1 className="mt-4 text-xl sm:text-2xl font-extrabold text-[#101C3A]">
              Institute Management Portal
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Sign in with your Admin, Teacher, Student, or Parent account
            </p>
          </div>

          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="ims-identifier"
                className="block text-xs font-bold uppercase tracking-wider text-[#101C3A] mb-1.5"
              >
                Username or Email
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="ims-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. teacher.rahul or email@example.com"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 py-2.5 text-sm font-medium text-[#101C3A] focus:border-[#F4510B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ims-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#101C3A] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="ims-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-11 py-2.5 text-sm font-medium text-[#101C3A] focus:border-[#F4510B] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#101C3A]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#F4510B] hover:bg-[#D94506] disabled:opacity-60 px-4 py-3 text-sm font-extrabold text-white shadow-md transition-colors cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Sign In to TZP IMS'}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setForgotOpen(true);
                  setForgotErr('');
                  setForgotMsg('');
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Forgot Password? (Teacher / Parent / Student)
              </button>
            </div>
          </form>

          {forgotOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#101C3A]">Reset Password</h2>
                  <button type="button" onClick={() => setForgotOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  Enter your Username/Email and registered Mobile Number to set a new password.
                </p>
                {forgotErr && <ErrorBanner message={forgotErr} />}
                {forgotMsg && <SuccessBanner message={forgotMsg} />}
                <form
                  onSubmit={async (ev) => {
                    ev.preventDefault();
                    setForgotErr('');
                    setForgotMsg('');
                    setForgotBusy(true);
                    try {
                      const res = await apiRequest<{ message: string }>('/ims/auth/forgot-password', {
                        method: 'POST',
                        body: JSON.stringify(forgotForm),
                      });
                      setForgotMsg(res.data.message);
                      setForgotForm({ identifier: '', phone: '', newPassword: '' });
                    } catch (err) {
                      setForgotErr(err instanceof Error ? err.message : 'Password reset failed');
                    } finally {
                      setForgotBusy(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <input
                    required
                    value={forgotForm.identifier}
                    onChange={(e) => setForgotForm({ ...forgotForm, identifier: e.target.value })}
                    placeholder="Username or Email *"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    value={forgotForm.phone}
                    onChange={(e) => setForgotForm({ ...forgotForm, phone: e.target.value })}
                    placeholder="Registered Mobile Number *"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={forgotForm.newPassword}
                    onChange={(e) => setForgotForm({ ...forgotForm, newPassword: e.target.value })}
                    placeholder="New Password (8+ chars, letters + numbers) *"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="w-full rounded-xl bg-[#101C3A] px-4 py-2.5 text-xs font-extrabold text-[#FFC928] cursor-pointer"
                  >
                    {forgotBusy ? 'Resetting...' : 'Reset Password'}
                  </button>
                </form>
              </div>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-500">
            <p>
              Roles supported:{' '}
              <span className="font-bold text-[#101C3A]">Admin • Teacher • Student • Parent</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
