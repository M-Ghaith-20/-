import React, { useState, useRef } from 'react';
import { toPng } from 'html-to-image';
import { Download, Loader2, Volume2, BookOpen, Sparkles, CheckCircle2, RotateCcw } from 'lucide-react';
import { SAUDI_CURRICULUM_CATALOG } from '../data/saudiCurriculum';
import { LessonSummaryRecord } from '../types/madar';

interface NotebookLmStudioProps {
  onSaveSummary?: (summary: LessonSummaryRecord) => void;
  savedSummaries: LessonSummaryRecord[];
}

export const NotebookLmStudio: React.FC<NotebookLmStudioProps> = ({
  onSaveSummary,
  savedSummaries,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState(SAUDI_CURRICULUM_CATALOG[0].id);
  const selectedSubject =
    SAUDI_CURRICULUM_CATALOG.find((s) => s.id === selectedSubjectId) || SAUDI_CURRICULUM_CATALOG[0];

  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const selectedUnit = selectedSubject.units[selectedUnitIdx] || selectedSubject.units[0];

  const [lessonTitle, setLessonTitle] = useState(
    selectedUnit?.lessons[0]?.title || '6-1 ضرب وحيدات الحد'
  );
  const [extraNotes, setExtraNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSummary, setActiveSummary] = useState<LessonSummaryRecord | null>(
    savedSummaries[0] || {
      id: 'sample-nb-1',
      subject: 'الرياضيات',
      gradeLevel: 'الثالث المتوسط',
      unitName: 'الفصل السادس: كثيرات الحدود',
      lessonTitle: '6-1 ضرب وحيدات الحد',
      overview:
        'يتناول الدرس مفهوم وحيدة الحد وقواعد ضرب العبارات الأسية وتبسيطها بدقة عبر ثلاث خصائص رئيسة: ضرب القوى، وقوة القوة، وقوة حاصل الضرب.',
      keyPoints: [
        'وحيدة الحد تكون عدداً أو متغيراً أو حاصل ضرب عدد في متغير واحد أو أكثر بأسس صحيحة غير سالبة.',
        'عند ضرب قوى لها الأساس نفسه: نجمع الأسس (س^أ × س^ب = س^(أ+ب)).',
        'عند إيجاد قوة القوة: نضرب الأسس ((س^أ)^ب = س^(أ×ب)).',
        'قوة حاصل الضرب توزّع الأس على كل عامل داخل القوس.',
      ],
      definitions: [
        { term: 'وحيدة الحد', meaning: 'ثابت أو متغير أو حاصل ضرب ثابت في متغير بأس غير سالب.' },
        { term: 'الثابت', meaning: 'وحيدة حد تمثل عدداً حقيقياً فقط بدون متغير.' },
      ],
      mindMap: [
        { branch: 'ضرب القوى', items: ['نفس الأساس', 'اجمع الأسس', 'مثال: س² × س³ = س⁵'] },
        { branch: 'قوة القوة', items: ['أس فوق أس', 'اضرب الأسس', 'مثال: (س²)³ = س⁶'] },
        { branch: 'قوة حاصل الضرب', items: ['وزّع الأس', 'اضرب المعاملات', 'مثال: (2س)³ = 8س³'] },
      ],
      flashcards: [
        { question: 'ما ناتج (3س²) × (4س⁵)؟', answer: '12س⁷ (نضرب المعاملات ونجمع الأسس).' },
        { question: 'هل العبارة 5/س تعد وحيدة حد؟', answer: 'لا، لأن المتغير يقع في المقام.' },
      ],
      studyTips: [
        'تحقق دائماً من تساوي الأساس قبل جمع الأسس.',
        'لا تنسَ رفع المعامل العددي للقوة المطلوبة عند إيجاد قوة حاصل الضرب.',
      ],
      sourceNote: 'ملخص تعليمي مرتبط بعناوين المنهج السعودي الرسمي - بوابة عين التعليمية.',
      createdAt: new Date().toISOString(),
    }
  );
  const [flippedCardIdx, setFlippedCardIdx] = useState<number | null>(null);
  const posterRef = useRef<HTMLDivElement>(null);

  function handleSubjectChange(id: string) {
    setSelectedSubjectId(id);
    const subj = SAUDI_CURRICULUM_CATALOG.find((s) => s.id === id);
    setSelectedUnitIdx(0);
    if (subj?.units[0]?.lessons[0]) {
      setLessonTitle(subj.units[0].lessons[0].title);
    }
  }

  async function generateSummary() {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/notebooklm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: selectedSubject.name,
          gradeLevel: selectedSubject.gradeLevel,
          unitName: selectedUnit?.title || '',
          lessonTitle,
          extraNotes,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر توليد الملخص.');
      const record: LessonSummaryRecord = {
        id: `nb-${Date.now()}`,
        subject: data.subject || selectedSubject.name,
        gradeLevel: data.gradeLevel || selectedSubject.gradeLevel,
        unitName: data.unitName || selectedUnit?.title || '',
        lessonTitle: data.lessonTitle || lessonTitle,
        overview: data.overview || '',
        keyPoints: data.keyPoints || [],
        definitions: data.definitions || [],
        mindMap: data.mindMap || [],
        flashcards: data.flashcards || [],
        studyTips: data.studyTips || [],
        sourceNote: data.sourceNote || '',
        createdAt: new Date().toISOString(),
      };
      setActiveSummary(record);
      onSaveSummary?.(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء توليد الملخص.');
    } finally {
      setLoading(false);
    }
  }

  async function exportToPng() {
    if (!posterRef.current || !activeSummary) return;
    setExporting(true);
    setError(null);
    try {
      const dataUrl = await toPng(posterRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
      });
      const link = document.createElement('a');
      link.download = `ملخص-${activeSummary.lessonTitle.replace(/\s+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setError('تعذر تصدير الصورة PNG. يرجى المحاولة مرة أخرى.');
    } finally {
      setExporting(false);
    }
  }

  async function narrateSummary() {
    if (!activeSummary || speaking) return;
    setSpeaking(true);
    setError(null);
    try {
      const script = `${activeSummary.lessonTitle}. ${activeSummary.overview}. أهم النقاط: ${activeSummary.keyPoints.join('، ')}.`;
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: script }),
      });
      const data = (await resp.json()) as { audioBase64?: string; error?: string };
      if (!resp.ok || !data.audioBase64) throw new Error(data.error || 'تعذر تشغيل الشرح الصوتي.');
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل الشرح الصوتي.');
      setSpeaking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            استوديو شرح وتلخيص الدروس (NotebookLM)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            حوّل أي درس من المنهج السعودي إلى ملخص بصري وخريطة ذهنية وبطاقات مراجعة قابلة للتصدير كصورة PNG عالية الدقة.
          </p>
        </div>
        {activeSummary && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={narrateSummary}
              disabled={speaking}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4 text-violet-700 dark:text-violet-400" />
              {speaking ? 'جاري القراءة...' : 'استماع للشرح'}
            </button>
            <button
              onClick={exportToPng}
              disabled={exporting}
              className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              تصدير كصورة PNG
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              المادة والصف الدراسي
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {SAUDI_CURRICULUM_CATALOG.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.gradeLevel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              الوحدة / الفصل
            </label>
            <select
              value={selectedUnitIdx}
              onChange={(e) => {
                const idx = Number(e.target.value);
                setSelectedUnitIdx(idx);
                if (selectedSubject.units[idx]?.lessons[0]) {
                  setLessonTitle(selectedSubject.units[idx].lessons[0].title);
                }
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {selectedSubject.units.map((u, idx) => (
                <option key={u.id} value={idx}>
                  {u.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              عنوان الدرس
            </label>
            <input
              type="text"
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={extraNotes}
            onChange={(e) => setExtraNotes(e.target.value)}
            placeholder="أضف نصاً من الكتاب أو ملاحظات المعلم لتخصيص الملخص (اختياري)..."
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
          />
          <button
            onClick={generateSummary}
            disabled={loading || !lessonTitle.trim()}
            className="px-5 py-2.5 rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            توليد ملخص وخريطة ذهنية
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Exportable PNG Poster Canvas */}
      {activeSummary && (
        <div
          ref={posterRef}
          className="bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden"
        >
          {/* Poster Header */}
          <div className="bg-[#0a2540] text-white px-7 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs text-teal-300 font-medium">
                منصة مدار التعليمية · ملخص NotebookLM · {activeSummary.subject} · {activeSummary.gradeLevel}
              </div>
              <h3 className="text-2xl font-extrabold leading-tight">{activeSummary.lessonTitle}</h3>
              <p className="text-xs text-slate-300">{activeSummary.unitName}</p>
            </div>
            <img
              src="/assets/aistudio/file_0000000040048207a71e27a78f32bb46_8a304117.png"
              alt="شعار منصة مدار التعليمية"
              className="h-14 w-auto bg-white rounded-lg p-1.5 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="p-7 space-y-6">
            {/* Overview */}
            <div className="bg-slate-50 rounded-xl p-5 border border-slate-200">
              <div className="text-xs font-bold text-[#008b9a] mb-1.5 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                النظرة العامة للدرس
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">{activeSummary.overview}</p>
            </div>

            {/* Key points & Definitions */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="font-bold text-sm text-[#0a2540] pb-2 border-b border-slate-200">
                  أهم الأفكار والنقاط الرئيسة
                </h4>
                <ul className="space-y-2.5">
                  {activeSummary.keyPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-[#008b9a] shrink-0 mt-1" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3">
                <h4 className="font-bold text-sm text-[#0a2540] pb-2 border-b border-slate-200">
                  المصطلحات والتعريفات الأساسية
                </h4>
                <div className="space-y-2.5">
                  {activeSummary.definitions.map((def, i) => (
                    <div key={i} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-xs font-bold text-[#0a2540]">{def.term}</div>
                      <div className="text-xs text-slate-600 mt-1 leading-relaxed">{def.meaning}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Mind Map */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm text-[#0a2540] pb-2 border-b border-slate-200">
                الخريطة الذهنية للدرس
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {activeSummary.mindMap.map((branch, idx) => (
                  <div key={idx} className="rounded-xl p-4 bg-slate-50 border border-slate-200">
                    <div className="text-xs font-extrabold text-[#008b9a] mb-2">
                      {idx + 1}. {branch.branch}
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {branch.items.map((item, j) => (
                        <li key={j} className="leading-relaxed">
                          • {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Study tips */}
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-4">
              <div className="text-xs font-bold text-violet-900 mb-2">نصائح سريعة للاستذكار والإتقان</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-violet-800">
                {activeSummary.studyTips.map((tip, i) => (
                  <div key={i}>• {tip}</div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-3 border-t border-slate-200">
              <span>{activeSummary.sourceNote}</span>
              <span>منصة مدار التعليمية · المنهج السعودي 1447-1448هـ</span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Flashcards */}
      {activeSummary && activeSummary.flashcards.length > 0 && (
        <div className="space-y-3">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
            بطاقات المراجعة التفاعلية (اضغط لإظهار الإجابة)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSummary.flashcards.map((fc, idx) => {
              const flipped = flippedCardIdx === idx;
              return (
                <button
                  key={idx}
                  onClick={() => setFlippedCardIdx(flipped ? null : idx)}
                  className={`text-right p-5 rounded-xl border transition-colors ${
                    flipped
                      ? 'bg-[#0a2540] text-white border-[#0a2540]'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 hover:border-[#008b9a]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2 opacity-75">
                    <span>{flipped ? 'الإجابة' : 'سؤال للمراجعة'}</span>
                    <RotateCcw className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-sm font-semibold leading-relaxed">
                    {flipped ? fc.answer : fc.question}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
