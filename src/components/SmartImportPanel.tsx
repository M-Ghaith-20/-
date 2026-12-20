import React, { useState, useRef } from 'react';
import { Upload, Loader2, CheckCircle2, Trash2, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import { SchoolMember } from '../types/madar';

interface ExtractedRecord {
  fullName: string;
  role: 'teacher' | 'student' | 'parent' | 'admin_staff';
  email?: string;
  phone?: string;
  specialty?: string;
  gradeLevel?: string;
  className?: string;
  studentCode?: string;
  subjects?: string[];
  assignedClasses?: string[];
}

interface SmartImportPanelProps {
  schoolId: string;
  existingMembers: SchoolMember[];
  onApproveImport: (members: SchoolMember[]) => void;
}

export const SmartImportPanel: React.FC<SmartImportPanelProps> = ({
  schoolId,
  existingMembers,
  onApproveImport,
}) => {
  const [targetRole, setTargetRole] = useState<'mixed' | 'teacher' | 'student' | 'parent'>('mixed');
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<ExtractedRecord[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [summary, setSummary] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setLoading(true);
    setError(null);
    setImportedCount(null);
    setRecords([]);
    setWarnings([]);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = () => reject(new Error('تعذر قراءة الملف المرفوع.'));
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/ai/smart-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
          targetRole,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || 'تعذر تحليل الملف.');

      const list: ExtractedRecord[] = Array.isArray(data.records)
        ? data.records.map((r: any) => ({
            fullName: String(r.fullName || '').trim(),
            role: ['teacher', 'student', 'parent'].includes(r.role) ? r.role : 'student',
            email: r.email || '',
            phone: r.phone || '',
            specialty: r.specialty || '',
            gradeLevel: r.gradeLevel || '',
            className: r.className || '',
            studentCode: r.studentCode || '',
            subjects: Array.isArray(r.subjects) ? r.subjects : [],
            assignedClasses: Array.isArray(r.assignedClasses) ? r.assignedClasses : [],
          }))
        : [];

      setRecords(list.filter((r) => r.fullName.length > 0));
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setSummary(data.summary || `تم استخراج ${list.length} سجلاً جاهزاً للمراجعة.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل استخراج البيانات من الملف.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  }

  function updateRecord(idx: number, field: keyof ExtractedRecord, value: string) {
    setRecords((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  }

  function removeRecord(idx: number) {
    setRecords((prev) => prev.filter((_, i) => i !== idx));
  }

  function isDuplicate(name: string): boolean {
    const clean = name.trim().toLowerCase();
    return existingMembers.some((m) => m.fullName.trim().toLowerCase() === clean);
  }

  function approveImport() {
    if (records.length === 0) return;
    const newMembers: SchoolMember[] = records.map((r, idx) => ({
      id: `imp-${Date.now()}-${idx}`,
      schoolId,
      fullName: r.fullName,
      role: r.role,
      email: r.email || `user${Date.now()}${idx}@madar.edu.sa`,
      phone: r.phone,
      specialty: r.specialty,
      gradeLevel: r.gradeLevel,
      className: r.className,
      studentCode: r.studentCode,
      subjects: r.subjects?.length ? r.subjects : r.specialty ? [r.specialty] : [],
      assignedClasses: r.assignedClasses,
      status: 'active',
      attendanceRate: 100,
      createdAt: new Date().toISOString(),
    }));
    onApproveImport(newMembers);
    setImportedCount(newMembers.length);
    setRecords([]);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          الاستيراد الذكي للمعلمين والطلاب (Smart Import)
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          ارفع ملف Excel أو Word أو PDF أو CSV؛ يفحص «مدار الذكي» كامل الملف ويستخرج البيانات تلقائياً ويكشف التكرارات لتراجعها وتعتمدها قبل إنشاء الحسابات.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 ml-2">نوع السجلات في الملف:</span>
          {[
            { id: 'mixed', label: 'مختلط (معلمون وطلاب)' },
            { id: 'teacher', label: 'معلمون فقط' },
            { id: 'student', label: 'طلاب فقط' },
            { id: 'parent', label: 'أولياء أمور فقط' },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setTargetRole(opt.id as any)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                targetRole === opt.id
                  ? 'bg-[#0a2540] text-white border-[#0a2540]'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.docx,.pdf,.txt"
          onChange={handleFileSelect}
          className="hidden"
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className="w-full py-10 px-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-[#008b9a] transition-colors flex flex-col items-center justify-center gap-3 text-center"
        >
          {loading ? (
            <Loader2 className="w-8 h-8 text-violet-700 animate-spin" />
          ) : (
            <FileSpreadsheet className="w-9 h-9 text-[#008b9a]" />
          )}
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {loading ? `جاري فحص واستخراج البيانات من ${fileName}...` : 'اضغط لاختيار ملف Excel أو Word أو PDF أو CSV'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              لن يتم إنشاء أي حساب أو تعديل سجلات قبل مراجعتك واعتمادك الصريح.
            </div>
          </div>
          {!loading && (
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008b9a] text-white text-xs font-semibold">
              <Upload className="w-4 h-4" />
              رفع ملف للاستخراج الذكي
            </span>
          )}
        </button>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {importedCount !== null && (
          <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            تم اعتماد وإضافة {importedCount} حساباً بنجاح إلى دليل المدرسة.
          </div>
        )}
      </div>

      {/* Review Table */}
      {records.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                جدول المراجعة قبل الاعتماد ({records.length} سجل)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{summary}</p>
            </div>
            <button
              onClick={approveImport}
              className="px-5 py-2.5 rounded-lg bg-[#0a2540] hover:bg-[#133b63] text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              اعتماد وإضافة الكل ({records.length})
            </button>
          </div>

          {warnings.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                تنبيهات جودة البيانات:
              </div>
              {warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-right text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">الاسم الكامل</th>
                  <th className="py-2.5 px-2 font-semibold">الدور</th>
                  <th className="py-2.5 px-2 font-semibold">البريد الإلكتروني</th>
                  <th className="py-2.5 px-2 font-semibold">التخصص / الصف</th>
                  <th className="py-2.5 px-2 font-semibold">الفصل</th>
                  <th className="py-2.5 px-2 font-semibold">حالة الفحص</th>
                  <th className="py-2.5 px-2 font-semibold">إزالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r, idx) => {
                  const dup = isDuplicate(r.fullName);
                  return (
                    <tr key={idx}>
                      <td className="py-2 px-2">
                        <input
                          value={r.fullName}
                          onChange={(e) => updateRecord(idx, 'fullName', e.target.value)}
                          className="w-44 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={r.role}
                          onChange={(e) => updateRecord(idx, 'role', e.target.value)}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-900 dark:text-white"
                        >
                          <option value="student">طالب</option>
                          <option value="teacher">معلم</option>
                          <option value="parent">ولي أمر</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={r.email || ''}
                          onChange={(e) => updateRecord(idx, 'email', e.target.value)}
                          className="w-44 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={r.role === 'teacher' ? r.specialty || '' : r.gradeLevel || ''}
                          onChange={(e) =>
                            updateRecord(idx, r.role === 'teacher' ? 'specialty' : 'gradeLevel', e.target.value)
                          }
                          className="w-32 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          value={r.className || ''}
                          onChange={(e) => updateRecord(idx, 'className', e.target.value)}
                          className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap font-semibold">
                        {dup ? (
                          <span className="text-amber-600">مكرر محتمل</span>
                        ) : (
                          <span className="text-emerald-600">جاهز</span>
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <button
                          onClick={() => removeRecord(idx)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label="حذف السجل"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
