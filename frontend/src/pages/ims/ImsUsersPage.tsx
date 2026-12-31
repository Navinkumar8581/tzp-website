import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../services/apiClient';
import type { ImsRole, ImsUserRow, UserPermissionMatrixItem } from '../../types';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const ROLE_BADGE: Record<ImsRole, string> = {
  ADMIN: 'bg-[#101C3A] text-[#FFC928]',
  TEACHER: 'bg-[#F4510B]/15 text-[#F4510B]',
  STUDENT: 'bg-[#16A36A]/15 text-[#16A36A]',
  PARENT: 'bg-[#FFC928]/25 text-[#101C3A]',
};

export function ImsUsersPage() {
  const [users, setUsers] = useState<ImsUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('active_or_inactive');
  const [search, setSearch] = useState('');

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createForm, setCreateForm] = useState({
    username: '',
    fullName: '',
    role: 'TEACHER' as ImsRole,
    email: '',
    phone: '',
    password: '',
    mustChangePassword: true,
  });

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<ImsUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // Permission Matrix Modal
  const [permTarget, setPermTarget] = useState<ImsUserRow | null>(null);
  const [permMatrix, setPermMatrix] = useState<UserPermissionMatrixItem[]>([]);
  const [permLoading, setPermLoading] = useState(false);
  const [permSaving, setPermSaving] = useState(false);

  usePageMeta('Users & Permissions — TZP IMS');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<{ users: ImsUserRow[] }>(
        `/ims/admin/users?${params.toString()}`
      );
      setUsers(res.data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    setError('');
    try {
      await apiRequest('/ims/admin/users', {
        method: 'POST',
        body: JSON.stringify(createForm),
      });
      setShowCreate(false);
      setCreateForm({
        username: '',
        fullName: '',
        role: 'TEACHER',
        email: '',
        phone: '',
        password: '',
        mustChangePassword: true,
      });
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        const fieldMsgs = Object.entries(err.details)
          .map(([k, msgs]) => `${k}: ${(msgs ?? []).join(', ')}`)
          .filter(Boolean)
          .join(' | ');
        setCreateError(fieldMsgs || err.message);
      } else {
        setCreateError(err instanceof Error ? err.message : 'Failed to create user');
      }
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (u: ImsUserRow) => {
    setError('');
    try {
      await apiRequest(`/ims/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: u.is_active !== 1 }),
      });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status');
    }
  };

  const softDelete = async (u: ImsUserRow) => {
    setError('');
    try {
      await apiRequest(`/ims/admin/users/${u.id}`, { method: 'DELETE' });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    }
  };

  const restoreUser = async (u: ImsUserRow) => {
    setError('');
    try {
      await apiRequest(`/ims/admin/users/${u.id}/restore`, { method: 'POST' });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore user');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setError('');
    try {
      await apiRequest(`/ims/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword, mustChangePassword: true }),
      });
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setResetting(false);
    }
  };

  const openPermissions = async (u: ImsUserRow) => {
    setPermTarget(u);
    setPermLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ matrix: UserPermissionMatrixItem[] }>(
        `/ims/admin/users/${u.id}/permissions`
      );
      setPermMatrix(res.data.matrix);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load permissions');
    } finally {
      setPermLoading(false);
    }
  };

  const togglePermissionItem = (permKey: string) => {
    setPermMatrix((prev) =>
      prev.map((item) => {
        if (item.permKey !== permKey) return item;
        const nextEffective = !item.effectiveGranted;
        const nextOverride = nextEffective === item.defaultGranted ? null : nextEffective;
        return {
          ...item,
          overrideGranted: nextOverride,
          effectiveGranted: nextEffective,
        };
      })
    );
  };

  const savePermissions = async () => {
    if (!permTarget) return;
    setPermSaving(true);
    setError('');
    try {
      const overrides = permMatrix.map((item) => ({
        permissionKey: item.permKey,
        granted: item.overrideGranted,
      }));
      const res = await apiRequest<{ matrix: UserPermissionMatrixItem[] }>(
        `/ims/admin/users/${permTarget.id}/permissions`,
        {
          method: 'PUT',
          body: JSON.stringify({ overrides }),
        }
      );
      setPermMatrix(res.data.matrix);
      setPermTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save permissions');
    } finally {
      setPermSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Users &amp; Permissions</h1>
          <p className="text-sm text-slate-600">
            Manage Admin, Teacher, Student, and Parent accounts and fine-grained teacher permissions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F4510B] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          Create User
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, username, email, phone..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-[#F4510B] focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-[#101C3A] focus:border-[#F4510B] focus:outline-none"
        >
          <option value="">All Roles</option>
          <option value="ADMIN">ADMIN</option>
          <option value="TEACHER">TEACHER</option>
          <option value="STUDENT">STUDENT</option>
          <option value="PARENT">PARENT</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-[#101C3A] focus:border-[#F4510B] focus:outline-none"
        >
          <option value="active_or_inactive">Active &amp; Inactive</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
          <option value="deleted">Deleted (Recoverable)</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading users..." />
          </div>
        ) : users.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No users match the selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{u.full_name}</p>
                      <p className="font-mono text-xs text-slate-500">@{u.username}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${ROLE_BADGE[u.role]}`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{u.email ?? '—'}</p>
                      <p>{u.phone ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      {u.deleted_at ? (
                        <span className="rounded-full bg-[#DC3545]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#DC3545]">
                          Deleted
                        </span>
                      ) : u.is_active === 1 ? (
                        <span className="rounded-full bg-[#16A36A]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#16A36A]">
                          Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!u.deleted_at ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void openPermissions(u)}
                              title="Manage Permissions"
                              className="rounded-lg border border-slate-200 p-1.5 text-[#101C3A] hover:border-[#F4510B] hover:text-[#F4510B] cursor-pointer"
                            >
                              <Shield className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetTarget(u)}
                              title="Reset Password"
                              className="rounded-lg border border-slate-200 p-1.5 text-[#101C3A] hover:border-[#F4510B] hover:text-[#F4510B] cursor-pointer"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleActive(u)}
                              title={u.is_active === 1 ? 'Deactivate' : 'Activate'}
                              className="rounded-lg border border-slate-200 p-1.5 text-[#101C3A] hover:border-[#F4510B] cursor-pointer"
                            >
                              {u.is_active === 1 ? (
                                <UserX className="h-4 w-4 text-amber-600" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-[#16A36A]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void softDelete(u)}
                              title="Move to Deleted"
                              className="rounded-lg border border-slate-200 p-1.5 text-[#DC3545] hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void restoreUser(u)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-2.5 py-1 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create User Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Create IMS User</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              {createError && <ErrorBanner message={createError} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Role *</label>
                  <select
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, role: e.target.value as ImsRole })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="TEACHER">TEACHER</option>
                    <option value="STUDENT">STUDENT</option>
                    <option value="PARENT">PARENT</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Username *</label>
                  <input
                    required
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    placeholder="e.g. teacher.amit"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Full Name *</label>
                <input
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Email</label>
                  <input
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="Optional email"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Phone</label>
                  <input
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="10-digit mobile"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  Initial Password * (min 8 chars, letters + numbers)
                </label>
                <input
                  type="password"
                  required
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-[#F4510B] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-[#101C3A]">
              Reset Password — {resetTarget.full_name}
            </h2>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  New Password (min 8 chars, letters + numbers)
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-xl bg-[#F4510B] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {resetting ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permission Matrix Modal */}
      {permTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#101C3A]">
                  Permissions — {permTarget.full_name} ({permTarget.role})
                </h2>
                <p className="text-xs text-slate-500">
                  Toggle individual permissions. Changes take effect immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPermTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-2">
              {permLoading ? (
                <LoadingState message="Loading permission matrix..." />
              ) : (
                permMatrix.map((item) => (
                  <label
                    key={item.permKey}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-2.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#101C3A]">
                        {item.label}{' '}
                        <span className="text-[11px] font-semibold text-slate-400">
                          [{item.moduleName}]
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{item.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={item.effectiveGranted}
                      disabled={permTarget.role === 'ADMIN'}
                      onChange={() => togglePermissionItem(item.permKey)}
                      className="h-4 w-4 accent-[#F4510B]"
                    />
                  </label>
                ))
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setPermTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600"
              >
                Close
              </button>
              {permTarget.role !== 'ADMIN' && (
                <button
                  type="button"
                  disabled={permSaving}
                  onClick={() => void savePermissions()}
                  className="rounded-xl bg-[#F4510B] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer"
                >
                  {permSaving ? 'Saving...' : 'Save Permissions'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
