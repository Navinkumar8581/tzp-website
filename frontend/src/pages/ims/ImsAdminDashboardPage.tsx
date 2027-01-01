import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Clock,
  FileSignature,
  GraduationCap,
  Laptop,
  ShieldCheck,
  Upload,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useSite } from '../../context/SiteContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ImsDashboardData {
  metrics: {
    activeUsersByRole: {
      ADMIN: number;
      TEACHER: number;
      STUDENT: number;
      PARENT: number;
    };
    totalActiveUsers: number;
    totalCourses: number;
    publishedCourses: number;
    totalCoachingClasses: number;
    publishedCoachingClasses: number;
    totalAdmissions: number;
    newAdmissions: number;
    pendingAdmissions: number;
    publishedLibraryResources: number;
    activeAnnouncements: number;
  };
  recentAdmissions: Array<{
    id: number;
    application_number: string;
    student_full_name: string;
    selected_program_name: string;
    student_mobile: string;
    status: string;
    created_at: string;
  }>;
  recentAuditLogs: Array<{
    id: number;
    actor_role: string | null;
    actor_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    outcome: 'success' | 'failure';
    created_at: string;
  }>;
}

export function ImsAdminDashboardPage() {
  const [data, setData] = useState<ImsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { refreshSiteData } = useSite();
  const [sigName, setSigName] = useState('Authorized Signature');
  const [sigUrl, setSigUrl] = useState<string | null>(null);
  const [sigSaving, setSigSaving] = useState(false);
  const [sigNotice, setSigNotice] = useState('');

  usePageMeta('IMS Admin Dashboard');

  useEffect(() => {
    Promise.all([
      apiRequest<ImsDashboardData>('/ims/admin/dashboard'),
      apiRequest<{ authorizedSignatureName: string; authorizedSignatureUrl: string | null }>('/ims/admin/signature').catch(() => null),
    ])
      .then(([dashRes, sigRes]) => {
        setData(dashRes.data);
        if (sigRes?.data) {
          setSigName(sigRes.data.authorizedSignatureName || 'Authorized Signature');
          setSigUrl(sigRes.data.authorizedSignatureUrl || null);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load IMS dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading TZP IMS Dashboard..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { metrics, recentAdmissions, recentAuditLogs } = data;

  const kpiCards = [
    {
      label: 'Active IMS Users',
      value: metrics.totalActiveUsers,
      sub: `${metrics.activeUsersByRole.ADMIN} Admin • ${metrics.activeUsersByRole.TEACHER} Teacher`,
      icon: Users,
      to: '/ims/admin/users',
      accent: 'text-[#F4510B] bg-[#F4510B]/10',
    },
    {
      label: 'Teachers',
      value: metrics.activeUsersByRole.TEACHER,
      sub: `${metrics.activeUsersByRole.STUDENT} Students • ${metrics.activeUsersByRole.PARENT} Parents`,
      icon: UserCog,
      to: '/ims/admin/users?role=TEACHER',
      accent: 'text-[#101C3A] bg-[#101C3A]/10',
    },
    {
      label: 'Computer Courses',
      value: metrics.totalCourses,
      sub: `${metrics.publishedCourses} published`,
      icon: Laptop,
      to: '/admin/computer-courses',
      accent: 'text-[#F4510B] bg-[#F4510B]/10',
    },
    {
      label: 'Coaching Classes',
      value: metrics.totalCoachingClasses,
      sub: `${metrics.publishedCoachingClasses} published`,
      icon: GraduationCap,
      to: '/admin/coaching-classes',
      accent: 'text-[#16A36A] bg-[#16A36A]/10',
    },
    {
      label: 'Admission Enquiries',
      value: metrics.totalAdmissions,
      sub: `${metrics.pendingAdmissions} pending review`,
      icon: Clock,
      to: '/admin/admissions',
      accent: 'text-[#D97706] bg-[#FFC928]/20',
    },
    {
      label: 'Library Resources',
      value: metrics.publishedLibraryResources,
      sub: `${metrics.activeAnnouncements} active notices`,
      icon: BookOpen,
      to: '/admin/library',
      accent: 'text-[#101C3A] bg-[#101C3A]/10',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">IMS Admin Dashboard</h1>
          <p className="text-sm text-slate-600">
            Real-time overview of Tech Zen पाठशाला users, courses, admissions, and security logs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/ims/admin/users"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4510B] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors"
          >
            <UserPlus className="h-4 w-4" />
            Add User / Teacher
          </Link>
          <Link
            to="/ims/admin/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] hover:bg-[#192A56] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors"
          >
            <BookOpen className="h-4 w-4 text-[#FFC928]" />
            Reports &amp; Exports
          </Link>
          <Link
            to="/ims/admin/audit-logs"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-[#101C3A] transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-[#F4510B]" />
            Security Audit
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-[#F4510B] transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-[#101C3A]">{card.value}</p>
                  <p className="mt-1 text-xs font-medium text-slate-500">{card.sub}</p>
                </div>
                <div className={`rounded-xl p-2.5 ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Two-Column Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Admissions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-extrabold text-[#101C3A]">
              Recent Admission Enquiries
            </h2>
            <Link
              to="/admin/admissions"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentAdmissions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No admission enquiries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">App No.</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Program</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentAdmissions.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono text-xs font-bold text-[#101C3A]">
                        {a.application_number}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#101C3A]">
                        {a.student_full_name}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 truncate max-w-[140px]">
                        {a.selected_program_name}
                      </td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-[#FFC928]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#101C3A]">
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Audit Logs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-extrabold text-[#101C3A] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#F4510B]" />
              Recent Security &amp; Audit Logs
            </h2>
            <Link
              to="/ims/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline"
            >
              Full Log <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentAuditLogs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No audit events recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {recentAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#101C3A] truncate">
                      {log.action}{' '}
                      <span className="font-normal text-slate-500">({log.entity_type})</span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {log.actor_email ?? 'system'} • {log.actor_role ?? 'N/A'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      log.outcome === 'success'
                        ? 'bg-[#16A36A]/15 text-[#16A36A]'
                        : 'bg-[#DC3545]/15 text-[#DC3545]'
                    }`}
                  >
                    {log.outcome}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Authorized Signature Settings (Used on Report Cards, Receipts, ID Cards & Demand Bills) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
              <FileSignature className="h-5 w-5 text-[#F4510B]" />
              Authorized Signature (Report Cards, Fee Receipts &amp; ID Cards)
            </h2>
            <p className="text-xs text-slate-500">
              Set the official signatory title and upload a signature image to appear on all printed documents.
            </p>
          </div>
          {sigNotice && (
            <span className="text-xs font-bold text-[#16A36A]">{sigNotice}</span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
          <div>
            <label className="block text-xs font-bold text-[#101C3A] mb-1">Signatory Title / Name</label>
            <input
              type="text"
              value={sigName}
              onChange={(e) => setSigName(e.target.value)}
              placeholder="e.g. Director, Tech Zen पाठशाला"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#101C3A] mb-1">Upload Signature Image</label>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold text-[#101C3A] cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-[#F4510B]" />
              Choose PNG / JPG
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setSigSaving(true);
                  setSigNotice('');
                  try {
                    const fd = new FormData();
                    fd.append('signature', file);
                    const res = await apiRequest<{ authorizedSignatureUrl: string }>('/ims/admin/signature/upload', {
                      method: 'POST',
                      body: fd,
                    });
                    setSigUrl(res.data.authorizedSignatureUrl);
                    await refreshSiteData();
                    setSigNotice('Signature image uploaded!');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to upload signature');
                  } finally {
                    setSigSaving(false);
                  }
                }}
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-3">
            {sigUrl ? (
              <img src={sigUrl} alt="Authorized Signature" className="h-12 object-contain border border-slate-200 rounded-lg px-2 py-1 bg-slate-50" />
            ) : (
              <span className="text-[11px] text-slate-400">No signature image</span>
            )}
            <button
              type="button"
              disabled={sigSaving}
              onClick={async () => {
                setSigSaving(true);
                setSigNotice('');
                try {
                  await apiRequest('/ims/admin/signature', {
                    method: 'PUT',
                    body: JSON.stringify({ authorizedSignatureName: sigName, authorizedSignatureUrl: sigUrl }),
                  });
                  await refreshSiteData();
                  setSigNotice('Saved!');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to save signature');
                } finally {
                  setSigSaving(false);
                }
              }}
              className="rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer shrink-0"
            >
              {sigSaving ? 'Saving...' : 'Save Signature'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
