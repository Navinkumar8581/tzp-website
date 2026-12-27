import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  HardDrive,
  Image as ImageIcon,
  Laptop,
  Users,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import type { AdmissionRecord } from '../../types';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface DashboardData {
  metrics: {
    total_courses: number;
    published_courses: number;
    total_coaching_classes: number;
    published_gallery_items: number;
    published_library_resources: number;
    total_admissions: number;
    pending_admissions: number;
    new_admissions: number;
  };
  recentAdmissions: AdmissionRecord[];
  storage: {
    configuredDriver: string;
    activeDriver: string;
    b2Configured: boolean;
    bucketName: string | null;
  };
}

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Admin Dashboard');

  useEffect(() => {
    apiRequest<DashboardData>('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Dashboard load failed'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="डैशबोर्ड लोड हो रहा है..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { metrics, recentAdmissions, storage } = data;

  const cards = [
    { label: 'Computer Courses', value: metrics.total_courses, icon: Laptop, to: '/admin/computer-courses', color: 'text-[#F4510B]' },
    { label: 'Coaching Classes', value: metrics.total_coaching_classes, icon: GraduationCap, to: '/admin/coaching-classes', color: 'text-[#F4510B]' },
    { label: 'Published Gallery', value: metrics.published_gallery_items, icon: ImageIcon, to: '/admin/gallery', color: 'text-purple-600' },
    { label: 'Library Resources', value: metrics.published_library_resources, icon: BookOpen, to: '/admin/library', color: 'text-emerald-600' },
    { label: 'Total Admissions', value: metrics.total_admissions, icon: Users, to: '/admin/admissions', color: 'text-[#171717]' },
    { label: 'New / Pending', value: metrics.pending_admissions, icon: Clock, to: '/admin/admissions', color: 'text-amber-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Admin Dashboard</h1>
          <p className="text-sm text-slate-600">Tech Zen पाठशाला की सभी सामग्री और प्रवेश आवेदनों का सारांश।</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold">
          <HardDrive className="h-4 w-4 text-[#F4510B]" />
          Storage:{' '}
          <span className={storage.b2Configured ? 'text-emerald-700' : 'text-amber-700'}>
            {storage.b2Configured ? `Backblaze B2 (${storage.bucketName})` : 'Local Dev Mode (B2 Pending)'}
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-[#F4510B] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-[#171717]">{card.value}</p>
            </Link>
          );
        })}
      </div>

      {/* Recent Admissions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-extrabold text-[#171717]">Recent Admission Applications</h2>
          <Link
            to="/admin/admissions"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#F4510B] hover:underline"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentAdmissions.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">अभी कोई आवेदन प्राप्त नहीं हुआ है।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">App No.</th>
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Program</th>
                  <th className="py-2.5 pr-4">Mobile</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAdmissions.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-bold text-[#171717]">
                      {a.application_number}
                    </td>
                    <td className="py-3 pr-4 font-semibold">{a.student_full_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{a.selected_program_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{a.student_mobile}</td>
                    <td className="py-3">
                      <span className="rounded-full bg-[#171717]/5 px-2.5 py-1 text-xs font-bold text-[#171717]">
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

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/admin/gallery"
          className="rounded-xl bg-[#171717] px-4 py-3 text-center text-sm font-bold text-white hover:bg-[#262626]"
        >
          + Upload Gallery Photo
        </Link>
        <Link
          to="/admin/library"
          className="rounded-xl bg-[#F4510B] px-4 py-3 text-center text-sm font-bold text-white hover:bg-[#D94506]"
        >
          + Upload Library PDF/PPT
        </Link>
        <Link
          to="/admin/computer-courses"
          className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-bold text-[#171717] hover:bg-slate-50"
        >
          Manage Computer Courses
        </Link>
        <Link
          to="/admin/content"
          className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-bold text-[#171717] hover:bg-slate-50"
        >
          Edit Hero / Logo / Content
        </Link>
      </div>
    </div>
  );
}
