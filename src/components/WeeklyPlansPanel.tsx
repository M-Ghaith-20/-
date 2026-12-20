import React, { useState } from 'react';
import { Send, Sparkles, CheckCircle2, Loader2, Printer } from 'lucide-react';
import { ActivePersona, WeeklyPlan } from '../types/madar';
import { DEFAULT_SAUDI_GRADES } from '../data/saudiCurriculum';

interface WeeklyPlansPanelProps {
  plans: WeeklyPlan[];
  persona: ActivePersona;
  onAddPlan: (plan: WeeklyPlan) => void;
  onApprovePlan: (planId: string) => void;
  onBroadcastPlans: () => Promise<void>;
  sendingPlans: boolean;
}

export const WeeklyPlansPanel: React.FC<WeeklyPlansPanelProps> = ({
  plans,
  persona,
  onAddPlan,
  onApprovePlan,
  onBroadcastPlans,
  sendingPlans,
}) => {
  const canSendTelegram = persona.role === 'school_admin' || persona.role === 'super_admin';
  const canCreate = persona.role === 'teacher' || persona.role === 'school_admin' || persona.role === 'super_admin';

  const [subject, setSubject] = useState(persona.specialty || 'الرياضيات');
  const [gradeLevel, setGradeLevel] = useState(persona.gradeLevel || 'الثالث المتوسط');
  const [className, setClassName] = useState(persona.assignedClasses?.[0] || persona.className || '3/أ');
  const [weekNumber, setWeekNumber] = useState(13);
  const [focusTopic, setFocusTopic] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visiblePlans =
    persona.role === 'student'
      ? plans.filter((p) => (!persona.className || p.className === persona.className))
      : persona.role === 'teacher' && persona.specialty
      ? plans.filter((p) => p.subject === persona.specialty)
      : plans;

  async function generatePlanWithAi() {
    setGenerating(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/generate-weekly-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          gradeLevel,
          className,
          weekNumber,
          focusTopic,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر توليد الخطة.');
      const newPlan: WeeklyPlan = {
        id: `plan-${Date.now()}`,
        schoolId: persona.schoolId === 'platform' ? 'sch-madar-01' : persona.schoolId,
        weekNumber,
        weekDateRange: `الأسبوع الدراسي ${weekNumber}`,
        subject,
        gradeLevel,
        className,
        teacherName: persona.displayName,
        status: canSendTelegram ? 'approved' : 'pending_review',
        days: Array.isArray(data.days) ? data.days : [],
        updatedAt: new Date().toISOString(),
      };
      onAddPlan(newPlan);
      setFocusTopic('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل توليد الخطة الأسبوعية.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            الخطط الأسبوعية وإرسالها عبر تيليجرام
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            إعداد واعتماد الخطط الأسبوعية لجميع المواد، مع إمكانية إرسالها بضغطة زر إلى مجموعات تيليجرام الرسمية للمدرسة.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            طباعة / PDF
          </button>
          {canSendTelegram && (
            <button
              onClick={onBroadcastPlans}
              disabled={sendingPlans}
              className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              {sendingPlans ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 rotate-180" />}
              إرسال الخطط الأسبوعية
            </button>
          )}
        </div>
      </div>

      {/* AI Plan Generator */}
      {canCreate && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 no-print">
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-700 dark:text-violet-400" />
            توليد خطة أسبوعية ذكية وفق المنهج السعودي
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={persona.role === 'teacher' && Boolean(persona.specialty)}
              placeholder="المادة"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-75"
            />
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {DEFAULT_SAUDI_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="الفصل (مثل 3/أ)"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={1}
              max={40}
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              placeholder="رقم الأسبوع"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
            />
            <button
              onClick={generatePlanWithAi}
              disabled={generating}
              className="rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 inline-flex items-center justify-center gap-2"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              توليد الخطة
            </button>
          </div>
          <input
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value)}
            placeholder="الوحدة أو موضوعات الأسبوع المستهدفة (اختياري)..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Plans List */}
      <div className="space-y-5">
        {visiblePlans.map((plan) => (
          <div
            key={plan.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {plan.subject} — {plan.gradeLevel} ({plan.className})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  الأسبوع {plan.weekNumber} · {plan.teacherName} ·{' '}
                  {plan.status === 'sent'
                    ? 'تم الإرسال عبر تيليجرام'
                    : plan.status === 'approved'
                    ? 'معتمدة وجاهزة للإرسال'
                    : 'بانتظار اعتماد المدير'}
                </p>
              </div>
              {canSendTelegram && plan.status === 'pending_review' && (
                <button
                  onClick={() => onApprovePlan(plan.id)}
                  className="px-4 py-2 rounded-lg bg-[#0a2540] hover:bg-[#133b63] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  اعتماد الخطة
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-right bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-4 font-semibold w-24">اليوم</th>
                    <th className="py-2.5 px-4 font-semibold">الدرس</th>
                    <th className="py-2.5 px-4 font-semibold">الأهداف التعليمية</th>
                    <th className="py-2.5 px-4 font-semibold">الأنشطة</th>
                    <th className="py-2.5 px-4 font-semibold">الواجب المنزلي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plan.days.map((d, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-bold text-[#0a2540] dark:text-teal-300 whitespace-nowrap">
                        {d.day}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{d.lessonTitle}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{d.objectives}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{d.activities}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200 font-medium">{d.homework}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
