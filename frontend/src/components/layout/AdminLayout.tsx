import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  Phone,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { TzpLogo } from '../common/TzpLogo';
import { LoadingState } from '../common/StateViews';

const ADMIN_NAV = [
  { to: '/ims/admin', label: 'IMS Portal', icon: LayoutDashboard, end: true },
  { to: '/admin', label: 'CMS Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/admissions', label: 'Admissions', icon: Users },
  { to: '/admin/computer-courses', label: 'Computer Courses', icon: Laptop },
  { to: '/admin/coaching-classes', label: 'Coaching Classes', icon: GraduationCap },
  { to: '/admin/gallery', label: 'Gallery', icon: ImageIcon },
  { to: '/admin/library', label: 'Library', icon: BookOpen },
  { to: '/admin/content', label: 'Website Content', icon: FileText },
  { to: '/admin/contact', label: 'Contact Settings', icon: Phone },
  { to: '/admin/activity-logs', label: 'Activity Logs', icon: Activity },
  { to: '/admin/settings', label: 'Admin Settings', icon: Settings },
];

export function AdminLayout() {
  const { admin, checking, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingState message="Admin सत्र की जाँच हो रही है..." />
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#171717] text-white shrink-0">
        <div className="px-5 py-5 border-b border-white/10">
          <TzpLogo dark />
          <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-[#FFC928]">
            Admin Panel Only
          </p>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Admin navigation">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#F4510B] text-white'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2">
          <div className="text-xs text-slate-300 truncate">
            <p className="font-bold text-white truncate">{admin.name}</p>
            <p className="truncate">{admin.email}</p>
          </div>
          <div className="flex gap-2">
            <Link
              to="/"
              className="flex-1 rounded-lg bg-white/10 px-3 py-2 text-center text-xs font-semibold hover:bg-white/20"
            >
              Public Site
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/30"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#171717] text-white flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <TzpLogo dark compact />
              <span className="font-extrabold text-sm">TZP Admin</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                        isActive ? 'bg-[#F4510B] text-white' : 'text-slate-200 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-500/20 py-2.5 text-sm font-bold text-red-100"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-[#171717]"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-extrabold text-[#171717]">
              Tech Zen पाठशाला — Admin Control
            </span>
          </div>
          <Link
            to="/"
            className="text-xs sm:text-sm font-semibold text-[#F4510B] hover:text-[#171717]"
          >
            View Public Site →
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
