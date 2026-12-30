import { AlertTriangle, BarChart3, Lightbulb, TrendingDown, TrendingUp } from 'lucide-react';

export interface StudentAnalyticsPayload {
  student: { id: number; student_id: string; full_name: string } | null;
  overview: {
    totalExams: number;
    averagePercentage: number;
    highestPercentage: number;
    lowestPercentage: number;
    passCount: number;
    failCount: number;
    absentCount: number;
    trendStatus: 'improved' | 'declined' | 'stable' | 'insufficient_data';
    trendDelta: number | null;
    attendancePercentage: number | null;
  };
  examHistory: Array<{
    exam_id: number;
    exam_code: string;
    exam_title: string;
    start_date: string;
    total_obtained: number;
    total_max: number;
    percentage: number;
    grade: string;
    result_status: string;
  }>;
  subjectAnalysis: Array<{
    subject_name: string;
    tests_attempted: number;
    average_percentage: number;
    highest_marks: number;
    lowest_marks: number;
    strength: 'Strong' | 'Average' | 'Weak';
  }>;
  topicAnalysis: {
    hasTopicData: boolean;
    message: string | null;
    topics: Array<{
      chapter_name: string;
      topic_name: string | null;
      questions_attempted: number;
      accuracy_percentage: number;
      classification: 'Strong' | 'Needs Revision' | 'Weak';
    }>;
  };
  suggestions: string[];
}

export function StudentPerformanceView({
  title,
  data,
}: {
  title: string;
  data: StudentAnalyticsPayload;
}) {
  const { overview, subjectAnalysis, topicAnalysis, examHistory, suggestions } = data;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#F47721]" />
          {title}
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-[#101C3A]">
          {overview.trendStatus === 'improved' && (
            <>
              <TrendingUp className="h-3.5 w-3.5 text-[#16A36A]" />
              Improved (+{overview.trendDelta}%)
            </>
          )}
          {overview.trendStatus === 'declined' && (
            <>
              <TrendingDown className="h-3.5 w-3.5 text-[#DC3545]" />
              Declined ({overview.trendDelta}%)
            </>
          )}
          {overview.trendStatus === 'stable' && 'Stable Trend'}
          {overview.trendStatus === 'insufficient_data' && 'Trend: Need 2+ Tests'}
        </span>
      </div>

      {overview.totalExams === 0 ? (
        <p className="text-xs text-slate-500 py-4">
          No published examination results available yet for performance analysis.
        </p>
      ) : (
        <>
          {/* Overview KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl bg-[#101C3A]/5 p-3">
              <p className="text-slate-500 font-bold">Exams Attempted</p>
              <p className="text-xl font-extrabold text-[#101C3A]">{overview.totalExams}</p>
            </div>
            <div className="rounded-xl bg-[#F47721]/10 p-3">
              <p className="text-slate-500 font-bold">Average %</p>
              <p className="text-xl font-extrabold text-[#F47721]">{overview.averagePercentage}%</p>
            </div>
            <div className="rounded-xl bg-[#16A36A]/10 p-3">
              <p className="text-slate-500 font-bold">Highest %</p>
              <p className="text-xl font-extrabold text-[#16A36A]">{overview.highestPercentage}%</p>
            </div>
            <div className="rounded-xl bg-[#FFC928]/20 p-3">
              <p className="text-slate-500 font-bold">Pass / Fail</p>
              <p className="text-lg font-extrabold text-[#101C3A]">
                {overview.passCount}P / {overview.failCount}F
              </p>
            </div>
            <div className="rounded-xl bg-slate-100 p-3">
              <p className="text-slate-500 font-bold">Attendance</p>
              <p className="text-xl font-extrabold text-[#101C3A]">
                {overview.attendancePercentage !== null ? `${overview.attendancePercentage}%` : '—'}
              </p>
            </div>
          </div>

          {/* Subject-wise Performance Bars */}
          {subjectAnalysis.length > 0 && (
            <div className="space-y-2.5 text-xs">
              <h3 className="font-extrabold text-[#101C3A]">Subject-wise Performance</h3>
              {subjectAnalysis.map((s) => (
                <div key={s.subject_name} className="space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>
                      {s.subject_name}{' '}
                      <span
                        className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${
                          s.strength === 'Strong'
                            ? 'bg-[#16A36A]/15 text-[#16A36A]'
                            : s.strength === 'Weak'
                              ? 'bg-[#DC3545]/15 text-[#DC3545]'
                              : 'bg-[#FFC928]/25 text-[#B45309]'
                        }`}
                      >
                        {s.strength}
                      </span>
                    </span>
                    <span>
                      {s.average_percentage}% ({s.tests_attempted} test{s.tests_attempted > 1 ? 's' : ''})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        s.strength === 'Strong'
                          ? 'bg-[#16A36A]'
                          : s.strength === 'Weak'
                            ? 'bg-[#DC3545]'
                            : 'bg-[#F47721]'
                      }`}
                      style={{ width: `${Math.min(100, s.average_percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Topic-wise Weakness Detection */}
          <div className="space-y-2 text-xs">
            <h3 className="font-extrabold text-[#101C3A]">Topic &amp; Chapter Analysis</h3>
            {!topicAnalysis.hasTopicData ? (
              <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-500">
                {topicAnalysis.message}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {topicAnalysis.topics.map((t, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <p className="font-bold text-[#101C3A]">
                        {t.chapter_name}
                        {t.topic_name ? ` — ${t.topic_name}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t.questions_attempted} Qs • {t.accuracy_percentage}% accuracy
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        t.classification === 'Strong'
                          ? 'bg-[#16A36A]/15 text-[#16A36A]'
                          : t.classification === 'Weak'
                            ? 'bg-[#DC3545]/15 text-[#DC3545]'
                            : 'bg-[#FFC928]/25 text-[#B45309]'
                      }`}
                    >
                      {t.classification}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Exam Trend History */}
          <div className="space-y-2 text-xs">
            <h3 className="font-extrabold text-[#101C3A]">Recent Examination Trend</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2">Exam</th>
                    <th className="py-2">Date</th>
                    <th className="py-2 text-right">Score</th>
                    <th className="py-2 text-right">%</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {examHistory.map((h) => (
                    <tr key={h.exam_id}>
                      <td className="py-2 font-bold text-[#101C3A]">{h.exam_title}</td>
                      <td className="py-2 font-mono text-slate-500">
                        {String(h.start_date).slice(0, 10)}
                      </td>
                      <td className="py-2 text-right">
                        {h.total_obtained}/{h.total_max}
                      </td>
                      <td className="py-2 text-right font-extrabold text-[#F47721]">{h.percentage}%</td>
                      <td className="py-2 text-right font-bold">{h.result_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Data-Driven Suggestions */}
          {suggestions.length > 0 && (
            <div className="rounded-xl border border-[#FFC928]/60 bg-[#FFF8EB] p-4 space-y-1.5 text-xs">
              <h3 className="font-extrabold text-[#101C3A] flex items-center gap-1.5">
                <Lightbulb className="h-4 w-4 text-[#F47721]" />
                Academic Improvement Suggestions
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {suggestions.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function SupportAlertBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#DC3545]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#DC3545]">
      <AlertTriangle className="h-3 w-3" />
      {count} Need Support
    </span>
  );
}
