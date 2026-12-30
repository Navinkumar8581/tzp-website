import { useCallback, useEffect, useState } from 'react';
import { Download, Lightbulb, Printer } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import {
  StudentAnalyticsPayload,
  StudentPerformanceView,
  SupportAlertBadge,
} from '../../components/ims/StudentPerformanceView';
import { usePageMeta } from '../../hooks/usePageMeta';

interface BatchAnalyticsData {
  batch: { id: number; batch_code: string; name: string; course_name: string };
  summary: {
    studentsEvaluated: number;
    classAverage: number;
    highestPercentage: number;
    lowestPercentage: number;
    passCount: number;
    failCount: number;
  };
  subjectAverages: Array<{ subject_name: string; average_percentage: string; entries_count: number }>;
  supportStudents: Array<{
    student_db_id: number;
    student_code: string;
    full_name: string;
    avg_percentage: string;
    fail_count: number;
  }>;
  allStudents: Array<{
    student_db_id: number;
    student_code: string;
    full_name: string;
    exams_count: number;
    avg_percentage: string;
    fail_count: number;
  }>;
  topicStats: Array<{
    chapter_name: string;
    topic_name: string | null;
    attempts: number;
    accuracy_percentage: string;
  }>;
  recommendations: string[];
}

export function ImsAnalyticsPage() {
  const [batches, setBatches] = useState<Array<{ id: number; name: string; course_name: string }>>([]);
  const [batchId, setBatchId] = useState('');
  const [batchData, setBatchData] = useState<BatchAnalyticsData | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [studentData, setStudentData] = useState<StudentAnalyticsPayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Performance Analytics — TZP IMS');

  useEffect(() => {
    apiRequest<{ batches: Array<{ id: number; name: string; course_name: string }> }>('/ims/batches')
      .then((res) => {
        setBatches(res.data.batches);
        if (res.data.batches.length > 0) {
          setBatchId(String(res.data.batches[0].id));
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load batches');
        setLoading(false);
      });
  }, []);

  const loadBatchAnalytics = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError('');
    setSelectedStudentId(null);
    setStudentData(null);
    try {
      const res = await apiRequest<BatchAnalyticsData>(`/ims/analytics/batch/${batchId}`);
      setBatchData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batch analytics');
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    void loadBatchAnalytics();
  }, [loadBatchAnalytics]);

  const loadStudentAnalytics = async (sid: number) => {
    setSelectedStudentId(sid);
    try {
      const res = await apiRequest<StudentAnalyticsPayload>(`/ims/analytics/student/${sid}`);
      setStudentData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student analytics');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">
            Performance Analytics &amp; Academic Insights
          </h1>
          <p className="text-sm text-slate-600">
            Class averages, subject &amp; topic weaknesses, student support alerts, and progress trends.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {batchId && (
            <a
              href={`/api/v1/ims/analytics/export/excel?batchId=${batchId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Report
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <select
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          className="w-full sm:w-96 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold"
        >
          <option value="">Select Batch</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.course_name})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState message="Analyzing batch performance..." />
      ) : batchData ? (
        <div className="space-y-6">
          {/* Batch KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-slate-500 font-bold">Students Evaluated</p>
              <p className="text-2xl font-extrabold text-[#101C3A]">{batchData.summary.studentsEvaluated}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-slate-500 font-bold">Class Average</p>
              <p className="text-2xl font-extrabold text-[#F47721]">{batchData.summary.classAverage}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-slate-500 font-bold">Highest %</p>
              <p className="text-2xl font-extrabold text-[#16A36A]">{batchData.summary.highestPercentage}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-slate-500 font-bold">Lowest %</p>
              <p className="text-2xl font-extrabold text-[#DC3545]">{batchData.summary.lowestPercentage}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-slate-500 font-bold">Pass / Fail</p>
              <p className="text-xl font-extrabold text-[#101C3A]">
                {batchData.summary.passCount}P / {batchData.summary.failCount}F
              </p>
            </div>
          </div>

          {/* Recommendations */}
          {batchData.recommendations.length > 0 && (
            <div className="rounded-2xl border border-[#FFC928] bg-[#FFF8EB] p-4 space-y-1.5 text-xs">
              <h2 className="font-extrabold text-[#101C3A] flex items-center gap-1.5">
                <Lightbulb className="h-4 w-4 text-[#F47721]" />
                Teaching Recommendations
              </h2>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {batchData.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Student List + Support Badge */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#101C3A]">
                Batch Student Performance (Click to Inspect)
              </h2>
              <SupportAlertBadge count={batchData.supportStudents.length} />
            </div>
            {batchData.allStudents.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No examination results recorded for this batch yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2">Student</th>
                      <th className="py-2 text-center">Exams</th>
                      <th className="py-2 text-right">Average %</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {batchData.allStudents.map((st) => (
                      <tr
                        key={st.student_db_id}
                        className={selectedStudentId === st.student_db_id ? 'bg-[#FFF8EB]' : ''}
                      >
                        <td className="py-2.5 font-bold text-[#101C3A]">
                          {st.full_name}{' '}
                          <span className="font-mono text-slate-400">({st.student_code})</span>
                        </td>
                        <td className="py-2.5 text-center">{st.exams_count}</td>
                        <td className="py-2.5 text-right font-extrabold text-[#F47721]">
                          {st.avg_percentage}%
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void loadStudentAnalytics(st.student_db_id)}
                            className="rounded-lg bg-[#101C3A] px-2.5 py-1 font-bold text-[#FFC928] cursor-pointer"
                          >
                            Analyze
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {studentData && studentData.student && (
            <StudentPerformanceView
              title={`Individual Analysis — ${studentData.student.full_name} (${studentData.student.student_id})`}
              data={studentData}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
