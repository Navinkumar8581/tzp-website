import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Flag } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ExamQuestion {
  question_order: number;
  question_id: number;
  question_type: string;
  title: string;
  description: string | null;
  image_url: string | null;
  marks: string;
  options: Array<{ option_label: string; option_text: string }>;
}

export function ImsStudentExamTakePage() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, unknown>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<number, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  usePageMeta('Online Examination — TZP IMS');

  useEffect(() => {
    if (!examId) return;
    apiRequest<{
      attemptId: number;
      remainingSeconds: number;
      exam: { title: string };
      questions: ExamQuestion[];
      savedAnswers: Record<number, { answer: unknown; isMarkedForReview: boolean }>;
    }>(`/ims/portal/student/exams/${examId}/start`, { method: 'POST' })
      .then((res) => {
        setAttemptId(res.data.attemptId);
        setExamTitle(res.data.exam.title);
        setQuestions(res.data.questions);
        setSecondsLeft(res.data.remainingSeconds);

        const ansInit: Record<number, unknown> = {};
        const revInit: Record<number, boolean> = {};
        for (const [qId, val] of Object.entries(res.data.savedAnswers)) {
          ansInit[Number(qId)] = val.answer;
          revInit[Number(qId)] = val.isMarkedForReview;
        }
        setAnswers(ansInit);
        setReviewFlags(revInit);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to start exam'))
      .finally(() => setLoading(false));
  }, [examId]);

  const handleSubmit = useCallback(async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/ims/portal/student/attempts/${attemptId}/submit`, { method: 'POST' });
      navigate('/ims/student', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit exam');
      setSubmitting(false);
    }
  }, [attemptId, submitting, navigate]);

  useEffect(() => {
    if (!attemptId) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attemptId, handleSubmit]);

  const autosave = async (questionId: number, answer: unknown, isMarkedForReview: boolean) => {
    if (!attemptId) return;
    try {
      await apiRequest(`/ims/portal/student/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: JSON.stringify({ questionId, answer, isMarkedForReview }),
      });
    } catch {
      // silent retry on next change
    }
  };

  if (loading) return <LoadingState message="Starting Examination..." />;
  if (error) return <ErrorBanner message={error} />;
  if (questions.length === 0) return <ErrorBanner message="No questions found in this test." />;

  const q = questions[currentIdx];
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#101C3A] p-4 text-white">
        <div>
          <h1 className="text-lg font-extrabold">{examTitle}</h1>
          <p className="text-xs text-slate-300">
            Question {currentIdx + 1} of {questions.length}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFC928] px-3.5 py-2 font-mono text-sm font-extrabold text-[#101C3A]">
            <Clock className="h-4 w-4" />
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              if (window.confirm('Submit your examination now?')) void handleSubmit();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            Submit Test
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono font-bold text-[#F47721]">{q.question_type}</span>
            <span className="font-bold">Marks: {q.marks}</span>
          </div>
          <p className="text-base font-bold text-[#101C3A]">{q.title}</p>
          {q.image_url && <img src={q.image_url} alt="Question" className="max-h-64 rounded-xl border" />}

          {q.options.length > 0 ? (
            <div className="space-y-2">
              {q.options.map((opt) => {
                const selected = answers[q.question_id] === opt.option_label;
                return (
                  <button
                    key={opt.option_label}
                    type="button"
                    onClick={() => {
                      setAnswers({ ...answers, [q.question_id]: opt.option_label });
                      void autosave(q.question_id, opt.option_label, !!reviewFlags[q.question_id]);
                    }}
                    className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#F47721] bg-[#FFF8EB] font-bold text-[#101C3A]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-extrabold mr-2">{opt.option_label}.</span>
                    {opt.option_text}
                  </button>
                );
              })}
            </div>
          ) : (
            <textarea
              rows={4}
              value={String(answers[q.question_id] ?? '')}
              onChange={(e) => setAnswers({ ...answers, [q.question_id]: e.target.value })}
              onBlur={() =>
                void autosave(q.question_id, answers[q.question_id] ?? '', !!reviewFlags[q.question_id])
              }
              placeholder="Type your answer here..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          )}

          <div className="flex flex-wrap justify-between gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                const nextFlag = !reviewFlags[q.question_id];
                setReviewFlags({ ...reviewFlags, [q.question_id]: nextFlag });
                void autosave(q.question_id, answers[q.question_id] ?? null, nextFlag);
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                reviewFlags[q.question_id]
                  ? 'border-[#FFC928] bg-[#FFF8EB] text-[#B45309]'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              Mark for Review
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => i - 1)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentIdx === questions.length - 1}
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Question Palette */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 h-fit">
          <h2 className="text-xs font-extrabold uppercase text-[#101C3A]">Question Palette</h2>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((item, idx) => {
              const isAnswered = answers[item.question_id] !== undefined && answers[item.question_id] !== '';
              const isReview = !!reviewFlags[item.question_id];
              return (
                <button
                  key={item.question_id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`rounded-lg py-2 text-xs font-extrabold cursor-pointer ${
                    idx === currentIdx
                      ? 'ring-2 ring-[#101C3A] bg-[#F47721] text-white'
                      : isReview
                        ? 'bg-[#FFC928] text-[#101C3A]'
                        : isAnswered
                          ? 'bg-[#16A36A] text-white'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
