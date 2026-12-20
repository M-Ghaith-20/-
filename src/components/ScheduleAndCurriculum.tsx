import React, { useState } from 'react';
import { CalendarDays, BookOpen, Printer, Clock } from 'lucide-react';
import {
  SAUDI_STAGES,
  SAUDI_CURRICULUM_CATALOG,
  SAUDI_ACADEMIC_CALENDAR_1447_1448,
} from '../data/saudiCurriculum';
import { ActivePersona, ScheduleSlot } from '../types/madar';

const DAYS: ScheduleSlot['day'][] = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

export const SchedulePanel: React.FC<{
  schedule: ScheduleSlot[];
  persona: ActivePersona;
}> = ({ schedule, persona }) => {
  const [selectedClass, setSelectedClass] = useState(
    persona.className || persona.assignedClasses?.[0] || '3/أ'
  );

  const filteredSlots =
    persona.role === 'teacher'
      ? schedule.filter((s) => s.teacherName.includes('محمد') || s.subject === persona.specialty)
      : schedule.filter((s) => s.className === selectedClass);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            الجدول المدرسي الأسبوعي
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {persona.role === 'student'
              ? `جدول حصصك المعتمد للصف ${persona.gradeLevel || ''} - فصل ${persona.className || '3/أ'}`
              : persona.role === 'teacher'
              ? `جدول حصصك في مادة ${persona.specialty || ''} للفصول المسندة إليك`
              : 'إدارة وعرض جداول الحصص المدرسية بدون تعارض.'}
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          {persona.role !== 'student' && persona.role !== 'teacher' && (
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <option value="3/أ">الثالث المتوسط - 3/أ</option>
              <option value="3/ب">الثالث المتوسط - 3/ب</option>
            </select>
          )}
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            طباعة الجدول
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full min-w-[780px] text-xs">
          <thead>
            <tr className="bg-[#0a2540] text-white text-right">
              <th className="py-3 px-4 font-bold w-28">اليوم / الحصة</th>
              {[1, 2, 3, 4, 5, 6].map((p) => (
                <th key={p} className="py-3 px-3 font-semibold text-center tabular-nums">
                  الحصة {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {DAYS.map((day) => (
              <tr key={day}>
                <td className="py-3.5 px-4 font-bold text-[#0a2540] dark:text-teal-300 bg-slate-50 dark:bg-slate-800/50 whitespace-nowrap">
                  {day}
                </td>
                {[1, 2, 3, 4, 5, 6].map((period) => {
                  const slot = filteredSlots.find((s) => s.day === day && s.period === period);
                  return (
                    <td key={period} className="p-2.5 text-center align-top border-r border-slate-100 dark:border-slate-800">
                      {slot ? (
                        <div className="space-y-1 text-right p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          <div className="font-bold text-slate-900 dark:text-white">{slot.subject}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {persona.role === 'teacher' ? `فصل ${slot.className}` : slot.teacherName}
                          </div>
                          <div className="text-[10px] text-[#008b9a] font-medium flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {slot.time} · {slot.room}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const CurriculumPanel: React.FC<{
  onOpenNotebookForLesson: (lessonTitle: string) => void;
}> = ({ onOpenNotebookForLesson }) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'stages' | 'calendar'>('catalog');
  const [selectedSubjectId, setSelectedSubjectId] = useState(SAUDI_CURRICULUM_CATALOG[0].id);
  const selectedSubject =
    SAUDI_CURRICULUM_CATALOG.find((s) => s.id === selectedSubjectId) || SAUDI_CURRICULUM_CATALOG[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            مكتبة المناهج السعودية والتقويم الدراسي
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            بيانات المراحل الابتدائية والمتوسطة والثانوية (نظام المسارات)، والوحدات والدروس الرسمية للعام 1447-1448هـ.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          <button
            onClick={() => setActiveTab('catalog')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'catalog'
                ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            الوحدات والدروس
          </button>
          <button
            onClick={() => setActiveTab('stages')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'stages'
                ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            المواد حسب المرحلة
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'calendar'
                ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            التقويم 1447-1448هـ
          </button>
        </div>
      </div>

      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            {SAUDI_CURRICULUM_CATALOG.map((subj) => (
              <button
                key={subj.id}
                onClick={() => setSelectedSubjectId(subj.id)}
                className={`w-full text-right p-4 rounded-xl border transition-colors ${
                  selectedSubjectId === subj.id
                    ? 'bg-[#0a2540] text-white border-[#0a2540]'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 hover:border-[#008b9a]'
                }`}
              >
                <div className="font-bold text-sm">{subj.name}</div>
                <div className={`text-xs mt-1 ${selectedSubjectId === subj.id ? 'text-teal-300' : 'text-slate-500'}`}>
                  {subj.gradeLevel} · {subj.stage}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedSubject.name} — {selectedSubject.gradeLevel}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {selectedSubject.source} · {selectedSubject.edition} · {selectedSubject.weeklyPeriods} حصص أسبوعياً
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-5">
                {selectedSubject.units.map((unit) => (
                  <div key={unit.id} className="space-y-2.5">
                    <div className="text-sm font-bold text-[#008b9a]">
                      {unit.title} · {unit.term}
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      {unit.lessons.map((lesson) => (
                        <div
                          key={lesson.id}
                          className="p-3.5 bg-slate-50/60 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-[#0a2540] dark:text-teal-400 shrink-0" />
                              {lesson.title}
                            </div>
                            <p className="text-xs text-slate-500">
                              الأهداف: {lesson.objectives.join(' · ')}
                              {lesson.pages ? ` · ${lesson.pages}` : ''}
                            </p>
                          </div>
                          <button
                            onClick={() => onOpenNotebookForLesson(lesson.title)}
                            className="text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            تلخيص NotebookLM
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'stages' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {SAUDI_STAGES.map((stage) => (
            <div
              key={stage.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <h3 className="text-base font-bold text-[#0a2540] dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
                {stage.name}
              </h3>
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#008b9a]">الصفوف والمسارات</div>
                <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  {stage.grades.map((g) => (
                    <li key={g}>• {g}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-[#008b9a]">المواد الدراسية المعتمدة</div>
                <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  {stage.subjects.map((sub) => (
                    <li key={sub}>• {sub}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {SAUDI_ACADEMIC_CALENDAR_1447_1448.map((ev) => (
            <div key={ev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <CalendarDays className="w-5 h-5 text-[#008b9a] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{ev.title}</div>
                  <p className="text-xs text-slate-500 mt-0.5">{ev.description}</p>
                </div>
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300 tabular-nums shrink-0 text-right sm:text-left">
                <div className="font-semibold">{ev.hijriDate}</div>
                <div className="text-slate-500">{ev.gregorianDate}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
