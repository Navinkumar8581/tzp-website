import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import { TzpLogo } from '../common/TzpLogo';
import { ErrorBanner, LoadingState, SuccessBanner } from '../common/StateViews';
import type { ImsRole } from '../../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  badge?: string;
}

function getNavForRole(role: ImsRole): NavItem[] {
  if (role === 'ADMIN') {
    return [
      { to: '/ims/admin', label: 'IMS Dashboard', icon: LayoutDashboard, end: true },
      { to: '/ims/admin/attendance', label: 'Attendance', icon: ClipboardCheck, end: true },
      { to: '/ims/admin/attendance/mark', label: 'Mark Attendance', icon: ClipboardCheck },
      { to: '/ims/admin/attendance/teachers', label: 'Teacher Attendance', icon: UserCog },
      { to: '/ims/admin/attendance/reports', label: 'Attendance Reports', icon: FileSpreadsheet },
      { to: '/ims/admin/timetable', label: 'Timetable', icon: Calendar },
      { to: '/ims/admin/fees', label: 'Fee Dashboard', icon: Wallet, end: true },
      { to: '/ims/admin/fees/collect', label: 'Fee Collection', icon: Wallet },
      { to: '/ims/admin/fees/structures', label: 'Fee Structures', icon: FileSpreadsheet },
      { to: '/ims/admin/fees/reports', label: 'Fee Reports', icon: FileSpreadsheet },
      { to: '/ims/admin/question-bank', label: 'Question Bank', icon: BookOpen },
      { to: '/ims/admin/exams', label: 'Tests & Exams', icon: FileSpreadsheet },
      { to: '/ims/admin/results', label: 'Marks & Results', icon: FileSpreadsheet },
      { to: '/ims/admin/analytics', label: 'Performance Analytics', icon: LayoutDashboard },
      { to: '/ims/admin/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
      { to: '/ims/admin/students', label: 'Students', icon: Users },
      { to: '/ims/admin/parents', label: 'Parents', icon: Users },
      { to: '/ims/admin/teachers', label: 'Teachers', icon: GraduationCap },
      { to: '/ims/admin/courses', label: 'Courses & Subjects', icon: BookOpen },
      { to: '/ims/admin/batches', label: 'Batches', icon: ClipboardCheck },
      { to: '/ims/admin/users', label: 'Users & Permissions', icon: UserCog },
      { to: '/ims/admin/audit-logs', label: 'Audit Logs', icon: Activity },
      { to: '/admin/admissions', label: 'Online Enquiries', icon: Users },
      { to: '/admin', label: 'Website CMS', icon: Home, end: true },
    ];
  }
  if (role === 'TEACHER') {
    return [
      { to: '/ims/teacher', label: 'Teacher Dashboard', icon: LayoutDashboard, end: true },
      { to: '/ims/teacher/attendance', label: 'Attendance Overview', icon: ClipboardCheck, end: true },
      { to: '/ims/teacher/attendance/mark', label: 'Mark Attendance', icon: ClipboardCheck },
      { to: '/ims/teacher/attendance/reports', label: 'Attendance Reports', icon: FileSpreadsheet },
      { to: '/ims/teacher/timetable', label: 'My Timetable', icon: Calendar },
      { to: '/ims/teacher/question-bank', label: 'Question Bank', icon: BookOpen },
      { to: '/ims/teacher/exams', label: 'Tests & Evaluation', icon: FileSpreadsheet },
      { to: '/ims/teacher/results', label: 'Marks & Results', icon: FileSpreadsheet },
      { to: '/ims/teacher/analytics', label: 'Performance Analytics', icon: LayoutDashboard },
      { to: '/ims/teacher/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
    ];
  }
  if (role === 'STUDENT') {
    return [
      { to: '/ims/student', label: 'Student Dashboard', icon: LayoutDashboard, end: true },
      { to: '/ims/student?tab=timetable', label: 'Timetable', icon: Calendar, badge: 'Phase 3' },
      { to: '/ims/student?tab=results', label: 'Exam Results', icon: FileSpreadsheet, badge: 'Phase 4' },
      { to: '/ims/student?tab=fees', label: 'Fee Status', icon: Wallet, badge: 'Phase 3' },
    ];
  }
  return [
    { to: '/ims/parent', label: 'Parent Dashboard', icon: LayoutDashboard, end: true },
    { to: '/ims/parent?tab=children', label: 'Linked Children', icon: Users, badge: 'Phase 2' },
    { to: '/ims/parent?tab=fees', label: 'Fee Receipts', icon: Wallet, badge: 'Phase 3' },
  ];
}

export function ImsLayout({ allowedRoles }: { allowedRoles: ImsRole[] }) {
  const { user, checking, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const navigate = useNavigate();

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB]">
        <LoadingState message="Verifying TZP IMS session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const fallback =
      user.role === 'ADMIN'
        ? '/ims/admin'
        : user.role === 'TEACHER'
          ? '/ims/teacher'
          : user.role === 'STUDENT'
            ? '/ims/student'
            : '/ims/parent';
    return <Navigate to={fallback} replace />;
  }

  const navItems = getNavForRole(user.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <>
      <div className="px-5 py-5 border-b border-white/10">
        <TzpLogo dark />
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#FFC928]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FFC928]">
          <Shield className="h-3 w-3" />
          {user.role} PORTAL
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="IMS navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  isActive && !item.badge
                    ? 'bg-[#F4510B] text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#FFC928] shrink-0">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-2.5">
        <div className="text-xs text-slate-300 truncate">
          <p className="font-bold text-white truncate">{user.fullName}</p>
          <p className="truncate text-slate-400">{user.email ?? user.username}</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/"
            className="flex-1 rounded-lg bg-white/10 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-white/20"
          >
            Public Site
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/30 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#101C3A] text-white shrink-0 print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#101C3A] text-white flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FFC928]">
                TZP IMS Menu
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 py-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-[#101C3A] hover:bg-slate-50"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-[#101C3A] truncate">
                Welcome, {user.fullName}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 truncate">
                Tech Zen पाठशाला • Session 2026-27
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPwOpen(true);
                setPwError('');
                setPwSuccess('');
              }}
              title="Change Password"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-[#101C3A] cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#F4510B]" />
              <span className="hidden sm:inline">Change Password</span>
            </button>
            <span className="hidden sm:inline-flex items-center rounded-xl bg-[#101C3A] px-3 py-1.5 text-xs font-extrabold text-[#FFC928]">
              {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {pwOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#101C3A]">Change Password</h2>
              <button type="button" onClick={() => setPwOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            {pwError && <ErrorBanner message={pwError} />}
            {pwSuccess && <SuccessBanner message={pwSuccess} />}
            <form
              onSubmit={async (ev) => {
                ev.preventDefault();
                setPwError('');
                setPwSuccess('');
                if (pwForm.newPassword !== pwForm.confirmPassword) {
                  setPwError('New password and confirm password do not match.');
                  return;
                }
                setPwBusy(true);
                try {
                  await apiRequest('/ims/auth/change-password', {
                    method: 'POST',
                    body: JSON.stringify({
                      currentPassword: pwForm.currentPassword,
                      newPassword: pwForm.newPassword,
                    }),
                  });
                  setPwSuccess('Password updated successfully!');
                  setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                } catch (err) {
                  setPwError(err instanceof Error ? err.message : 'Failed to change password');
                } finally {
                  setPwBusy(false);
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                placeholder="Current Password *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                placeholder="New Password (8+ chars, letters + numbers) *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                placeholder="Confirm New Password *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={pwBusy}
                className="w-full rounded-xl bg-[#F4510B] px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer"
              >
                {pwBusy ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
