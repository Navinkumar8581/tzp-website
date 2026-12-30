import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import type { ImsAuditLogRow } from '../../types';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function ImsAuditLogsPage() {
  const [logs, setLogs] = useState<ImsAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');

  usePageMeta('Security Audit Logs — TZP IMS');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      if (outcomeFilter) params.set('outcome', outcomeFilter);
      const res = await apiRequest<{ logs: ImsAuditLogRow[] }>(
        `/ims/admin/audit-logs?${params.toString()}`
      );
      setLogs(res.data.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, outcomeFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A] flex items-center gap-2">
            <Activity className="h-6 w-6 text-[#F4510B]" />
            Security &amp; Audit Logs
          </h1>
          <p className="text-sm text-slate-600">
            Immutable trail of logins, user creation, permission changes, and record updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-[#101C3A] hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g. create_user, ims_login)..."
          className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-[#F4510B] focus:bg-white focus:outline-none"
        />
        <select
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-[#101C3A]"
        >
          <option value="">All Outcomes</option>
          <option value="success">Success</option>
          <option value="failure">Failure</option>
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading audit logs..." />
          </div>
        ) : logs.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No audit logs found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101C3A]">{log.actor_email ?? 'system'}</p>
                      <p className="text-[11px] text-slate-500">{log.actor_role ?? 'N/A'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#101C3A]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                          log.outcome === 'success'
                            ? 'bg-[#16A36A]/15 text-[#16A36A]'
                            : 'bg-[#DC3545]/15 text-[#DC3545]'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
