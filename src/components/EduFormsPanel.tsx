import React, { useState } from 'react';
import {
  Sparkles,
  Play,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  BarChart3,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ActivePersona, EduFormExam, ExamQuestion } from '../types/madar';
import { SAUDI_CURRICULUM_CATALOG } from '../data/saudiCurriculum';

interface EduFormsPanelProps {
  exams: EduFormExam[];
  persona: ActivePersona;
  onAddExam: (exam: EduFormExam) => void;
  onPublishExam: (examId: string) => void;
  onSubmitAttempt: (examId: string, score: number, total: number) => void;
}

export const EduFormsPanel: React.FC<EduFormsPanelProps> = ({
  exams,
  persona,
  onAddExam,
  onPublishExam,
  onSubmitAttempt,
}) => {
  const canCreate = persona.role === 'teacher' || persona.role === 'school_admin' || persona.role === 'super_admin';
  const [selectedSubjectId, setSelectedSubjectId] = useState(SAUDI_CURRICULUM_CATALOG[0].id);
  const subjectObj = SAUDI_CURRICULUM_CATALOG.find((s) => s.id === selectedSubjectId) || SAUDI_CURRICULUM_CATALOG[0];
  const [unitIdx, setUnitIdx] = useState(0);
  const [questionCount, setQuestionCount] = useState(4);
  const [difficulty, setDifficulty] = useState<'سهل' | 'متوسط' | 'متقدم'>('متوسط');
  const [generating, setGenerating] = useState(false);
  const [draftExam, setDraftExam] = useState<EduFormExam | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Student Exam Runner state
  const [takingExam, setTakingExam] = useState<EduFormExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  const visibleExams =
    persona.role === 'student'
      ? exams.filter((e) => e.status === 'published' && (!persona.className || e.className === persona.className))
      : persona.role === 'teacher' && persona.specialty
      ? exams.filter((e) => e.subject === persona.specialty)
      : exams;

  async function generateAiExam() {
    setGenerating(true);
    setError(null);
    const unit = subjectObj.units[unitIdx] || subjectObj.units[0];
    try {
      const resp = await fetch('/api/ai/generate-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subjectObj.name,
          gradeLevel: subjectObj.gradeLevel,
          unitName: unit.title,
          lessonTitles: unit.lessons.map((l) => l.title),
          count: questionCount,
          difficulty,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر توليد الاختبار.');
      const questions: ExamQuestion[] = (data.questions || []).map((q: any, i: number) => ({
        id: `gq-${Date.now()}-${i}`,
        type: q.type === 'true_false' ? 'true_false' : 'mcq',
        prompt: q.prompt,
        options: q.options || ['صح', 'خطأ'],
        correctAnswer: q.correctAnswer,
        points: Number(q.points) || 2.5,
        lessonRef: q.lessonRef || unit.title,
        difficulty: q.difficulty || difficulty,
      }));
      const totalScore = questions.reduce((acc, q) => acc + q.points, 0);
      setDraftExam({
        id: `exam-${Date.now()}`,
        schoolId: persona.schoolId === 'platform' ? 'sch-madar-01' : persona.schoolId,
        title: data.title || `اختبار ${subjectObj.name}: ${unit.title}`,
        description: data.description || 'اختبار إلكتروني مولد بالذكاء الاصطناعي للمراجعة قبل النشر.',
        subject: subjectObj.name,
        gradeLevel: subjectObj.gradeLevel,
        className: persona.assignedClasses?.[0] || '3/أ',
        unitName: unit.title,
        teacherName: persona.displayName,
        durationMinutes: Math.max(10, questions.length * 4),
        totalScore,
        passingScore: Math.round(totalScore * 0.6),
        status: 'draft',
        dueDate: '2026-12-30',
        questions,
        submissionsCount: 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل توليد أسئلة الاختبار.');
    } finally {
      setGenerating(false);
    }
  }

  function approveAndSaveDraft() {
    if (!draftExam) return;
    onAddExam({ ...draftExam, status: 'published' });
    setDraftExam(null);
  }

  function submitStudentExam() {
    if (!takingExam) return;
    let score = 0;
    for (const q of takingExam.questions) {
      if ((answers[q.id] || '').trim() === q.correctAnswer.trim()) {
        score += q.points;
      }
    }
    setResult({ score, total: takingExam.totalScore });
    onSubmitAttempt(takingExam.id, score, takingExam.totalScore);
  }

  const chartData = visibleExams.map((e) => ({
    name: e.subject + ' (' + e.className + ')',
    متوسط: e.averageScore ?? 0,
    الدرجة: e.totalScore,
  }));

  if (takingExam) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs text-[#008b9a] font-semibold">
              EduForms · {takingExam.subject} · {takingExam.gradeLevel} ({takingExam.className})
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">{takingExam.title}</h3>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-4 h-4" />
              {takingExam.durationMinutes} دقيقة
            </span>
            <span>·</span>
            <span>الدرجة: {takingExam.totalScore}</span>
          </div>
        </div>

        {result ? (
          <div className="py-10 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h4 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              نتيجتك: {result.score} من {result.total}
            </h4>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {result.score >= takingExam.passingScore
                ? 'أداء ممتاز! تم رصد الدرجة آلياً في سجلك الدراسي.'
                : 'يمكنك مراجعة ملخص الدرس في NotebookLM لتحسين مستواك.'}
            </p>
            <button
              onClick={() => {
                setTakingExam(null);
                setAnswers({});
                setResult(null);
              }}
              className="px-6 py-2.5 rounded-lg bg-[#0a2540] text-white text-sm font-semibold"
            >
              العودة لقائمة الاختبارات
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {takingExam.questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {idx + 1}. {q.prompt}
                  </p>
                  <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {q.points} درجات
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(q.options || []).map((opt) => {
                    const checked = answers[q.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`text-right px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${
                          checked
                            ? 'bg-[#008b9a] text-white border-[#008b9a] font-semibold'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#008b9a]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                onClick={() => {
                  setTakingExam(null);
                  setAnswers({});
                }}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300"
              >
                إلغاء والرجوع
              </button>
              <button
                onClick={submitStudentExam}
                className="px-6 py-2.5 rounded-lg bg-[#0a2540] hover:bg-[#133b63] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4 rotate-180" />
                تسليم الإجابات والتصحيح الآلي
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          نظام الاختبارات الإلكترونية (EduForms)
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          منظومة اختبارات داخلية بالكامل مرتبطة بوحدات المنهج السعودي، تدعم التوليد الذكي ومراجعة المعلم قبل النشر والتصحيح الآلي الفوري.
        </p>
      </div>

      {/* AI Exam Generator */}
      {canCreate && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-700 dark:text-violet-400" />
            مولّد الاختبارات الذكي (مرتبط بالمنهج السعودي)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                setUnitIdx(0);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {SAUDI_CURRICULUM_CATALOG.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.gradeLevel}
                </option>
              ))}
            </select>
            <select
              value={unitIdx}
              onChange={(e) => setUnitIdx(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {subjectObj.units.map((u, idx) => (
                <option key={u.id} value={idx}>
                  {u.title}
                </option>
              ))}
            </select>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="سهل">صعوبة: سهل</option>
              <option value="متوسط">صعوبة: متوسط</option>
              <option value="متقدم">صعوبة: متقدم</option>
            </select>
            <button
              onClick={generateAiExam}
              disabled={generating}
              className="rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 inline-flex items-center justify-center gap-2"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              توليد مسودة ({questionCount} أسئلة)
            </button>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <label className="font-semibold">عدد الأسئلة:</label>
            <input
              type="range"
              min={2}
              max={10}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="accent-violet-700"
            />
            <span className="tabular-nums font-bold text-slate-700 dark:text-slate-300">{questionCount}</span>
          </div>
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Teacher Review Draft */}
      {draftExam && (
        <div className="bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-violet-700 dark:text-violet-400">
                مسودة بانتظار مراجعة واعتماد المعلم (لا تُنشر تلقائياً)
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{draftExam.title}</h4>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setDraftExam(null)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                إلغاء المسودة
              </button>
              <button
                onClick={approveAndSaveDraft}
                className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                اعتماد ونشر للطلاب
              </button>
            </div>
          </div>
          <div className="space-y-2.5">
            {draftExam.questions.map((q, i) => (
              <div key={q.id} className="bg-white dark:bg-slate-900 rounded-lg p-3 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {i + 1}. {q.prompt}
                </div>
                <div className="text-slate-500">
                  الإجابة المعتمدة: <span className="font-bold text-emerald-700 dark:text-emerald-400">{q.correctAnswer}</span> · {q.lessonRef} · {q.points} درجات
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Exams List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleExams.map((exam) => (
          <div
            key={exam.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {exam.subject} · {exam.gradeLevel} ({exam.className}) · {exam.status === 'published' ? 'منشور' : 'مسودة'}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{exam.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{exam.description}</p>
              <div className="text-xs text-slate-500 tabular-nums pt-1">
                {exam.questions.length} أسئلة · {exam.durationMinutes} دقيقة · {exam.totalScore} درجات · آخر موعد {exam.dueDate}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-500 tabular-nums">
                التسليمات: {exam.submissionsCount} {exam.averageScore !== undefined ? `· المتوسط ${exam.averageScore}/${exam.totalScore}` : ''}
              </span>
              {persona.role === 'student' || exam.status === 'published' ? (
                <button
                  onClick={() => {
                    setTakingExam(exam);
                    setAnswers({});
                    setResult(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0a2540] hover:bg-[#133b63] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {persona.role === 'student' ? 'بدء الاختبار' : 'معاينة وأداء'}
                </button>
              ) : (
                <button
                  onClick={() => onPublishExam(exam.id)}
                  className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold"
                >
                  نشر الاختبار
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Analytics Chart */}
      {canCreate && chartData.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#008b9a]" />
            متوسط درجات الاختبارات مقارنة بالدرجة النهائية
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="متوسط" fill="#008b9a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="الدرجة" fill="#0a2540" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
