import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Plus,
  Download,
  Bell,
  ShieldCheck,
  Building2,
  Search,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  SchoolTenant,
  SchoolRequestItem,
  SchoolMember,
  AppNotification,
  RolePermissionMatrix,
} from '../types/madar';

export const PlatformOwnerPanel: React.FC<{
  schools: SchoolTenant[];
  requests: SchoolRequestItem[];
  onApproveRequest: (reqId: string) => void;
  onRejectRequest: (reqId: string) => void;
  onToggleSchoolStatus: (schoolId: string) => void;
}> = ({ schools, requests, onApproveRequest, onRejectRequest, onToggleSchoolStatus }) => {
  const totalStudents = schools.reduce((acc, s) => acc + s.studentCount, 0);
  const totalTeachers = schools.reduce((acc, s) => acc + s.teacherCount, 0);
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const usageData = schools.map((s) => ({
    name: s.city,
    طلاب: s.studentCount,
    استهلاك_الذكاء: Math.round(s.aiUsed / 10),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          بوابة مالك المنصة (Super Admin)
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          إدارة المدارس المستقلة، قبول طلبات إنشاء حسابات المديرين، مراقبة الباقات واستهلاك الذكاء الاصطناعي.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'المدارس المفعّلة', value: schools.filter((s) => s.status === 'active').length },
          { label: 'طلبات بانتظار الاعتماد', value: pendingCount },
          { label: 'إجمالي الطلاب', value: totalStudents },
          { label: 'إجمالي المعلمين', value: totalTeachers },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-2xl font-extrabold text-[#0a2540] dark:text-white mt-1 tabular-nums">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* School Creation Requests */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">
          طلبات إنشاء المدارس وحسابات المديرين
        </h3>
        {requests.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">لا توجد طلبات حالية.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {requests.map((req) => (
              <div
                key={req.id}
                className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="font-bold text-sm text-slate-900 dark:text-white">{req.schoolName}</div>
                  <div className="text-xs text-slate-500">
                    {req.principalName} · {req.schoolType} · {req.stage} · {req.city} ({req.region})
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {req.contactEmail} · {req.contactPhone} · الحالة:{' '}
                    {req.status === 'pending'
                      ? 'بانتظار المراجعة'
                      : req.status === 'approved'
                      ? 'معتمد ومفعّل'
                      : req.status === 'rejected'
                      ? 'مرفوض'
                      : 'بحاجة لاستكمال بيانات'}
                  </div>
                  {req.notes && <p className="text-xs text-slate-600 dark:text-slate-400">{req.notes}</p>}
                </div>
                {req.status === 'pending' || req.status === 'needs_info' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onApproveRequest(req.id)}
                      className="px-4 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      قبول وتفعيل المدرسة
                    </button>
                    <button
                      onClick={() => onRejectRequest(req.id)}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-4 h-4" />
                      رفض
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Schools Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 overflow-x-auto">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">المدارس المسجلة (مساحات معزولة)</h3>
        <table className="w-full min-w-[680px] text-xs">
          <thead>
            <tr className="text-right text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <th className="py-2.5 px-2 font-semibold">المدرسة</th>
              <th className="py-2.5 px-2 font-semibold">المدير</th>
              <th className="py-2.5 px-2 font-semibold">المدينة</th>
              <th className="py-2.5 px-2 font-semibold">الباقة</th>
              <th className="py-2.5 px-2 font-semibold">الطلاب / المعلمون</th>
              <th className="py-2.5 px-2 font-semibold">استهلاك الذكاء</th>
              <th className="py-2.5 px-2 font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {schools.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-2 font-bold text-slate-900 dark:text-white">{s.name}</td>
                <td className="py-3 px-2">{s.principalName}</td>
                <td className="py-3 px-2">{s.city}</td>
                <td className="py-3 px-2">{s.plan}</td>
                <td className="py-3 px-2 tabular-nums">
                  {s.studentCount} / {s.teacherCount}
                </td>
                <td className="py-3 px-2 tabular-nums">
                  {s.aiUsed} / {s.aiQuota}
                </td>
                <td className="py-3 px-2">
                  <button
                    onClick={() => onToggleSchoolStatus(s.id)}
                    className={`font-semibold hover:underline ${
                      s.status === 'active' ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {s.status === 'active' ? 'تعطيل مؤقت' : 'تفعيل'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
          مقارنة عدد الطلاب واستخدام الذكاء الاصطناعي حسب المدن
        </h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={usageData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="طلاب" fill="#0a2540" radius={[4, 4, 0, 0]} />
              <Bar dataKey="استهلاك_الذكاء" fill="#6d28d9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export const SchoolRequestForm: React.FC<{
  onSubmitRequest: (req: Omit<SchoolRequestItem, 'id' | 'status' | 'createdAt'>) => void;
}> = ({ onSubmitRequest }) => {
  const [schoolName, setSchoolName] = useState('');
  const [schoolType, setSchoolType] = useState<'حكومية' | 'أهلية' | 'عالمية'>('أهلية');
  const [stage, setStage] = useState('المرحلة المتوسطة');
  const [city, setCity] = useState('الرياض');
  const [region, setRegion] = useState('منطقة الرياض');
  const [principalName, setPrincipalName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [sent, setSent] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolName.trim() || !principalName.trim() || !contactEmail.trim()) return;
    onSubmitRequest({
      schoolName: schoolName.trim(),
      schoolType,
      stage,
      city,
      region,
      principalName: principalName.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      requesterUid: 'req-user',
      notes: notes.trim(),
    });
    setSent(true);
    setSchoolName('');
    setNotes('');
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[#008b9a]" />
          طلب إنشاء مدرسة جديدة وتفعيل حساب المدير
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          يُرسل الطلب مباشرة إلى لوحة مالك منصة مدار التعليمية؛ وعند الاعتماد تُنشأ مساحة مستقلة تماماً للمدرسة ويُفعّل حساب المدير.
        </p>
      </div>

      {sent && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-5 h-5" />
          تم إرسال طلب إنشاء المدرسة بنجاح! يمكنك مراجعته واعتماده الآن من «بوابة مالك المنصة».
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">اسم المدرسة *</label>
            <input
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="مثال: مدارس الإبداع الأهلية"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">نوع المدرسة</label>
            <select
              value={schoolType}
              onChange={(e) => setSchoolType(e.target.value as any)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="حكومية">حكومية</option>
              <option value="أهلية">أهلية</option>
              <option value="عالمية">عالمية</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">المرحلة الدراسية</label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option>المرحلة الابتدائية</option>
              <option>المرحلة المتوسطة</option>
              <option>المرحلة الثانوية (نظام المسارات)</option>
              <option>مجمع تعليمي متكامل</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">المدينة</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">المنطقة الإدارية</label>
            <input
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">اسم مدير المدرسة *</label>
            <input
              required
              value={principalName}
              onChange={(e) => setPrincipalName(e.target.value)}
              placeholder="الاسم الثلاثي"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">البريد الإلكتروني الرسمي *</label>
            <input
              required
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">رقم التواصل</label>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">ملاحظات إضافية</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="عدد الفصول المتوقع، الاحتياج لتكامل تيليجرام..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 rounded-lg bg-[#0a2540] hover:bg-[#133b63] text-white text-sm font-semibold"
        >
          إرسال طلب إنشاء المدرسة
        </button>
      </form>
    </div>
  );
};

export const MembersPanel: React.FC<{
  members: SchoolMember[];
  schoolId: string;
  onAddMember: (member: SchoolMember) => void;
}> = ({ members, schoolId, onAddMember }) => {
  const [roleFilter, setRoleFilter] = useState<'all' | 'teacher' | 'student' | 'parent'>('all');
  const [search, setSearch] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'teacher' | 'student' | 'parent'>('student');
  const [email, setEmail] = useState('');
  const [extra, setExtra] = useState('');
  const [className, setClassName] = useState('3/أ');

  const filtered = members.filter((m) => {
    if (roleFilter !== 'all' && m.role !== roleFilter) return false;
    if (search.trim() && !m.fullName.includes(search.trim()) && !(m.specialty || '').includes(search.trim())) {
      return false;
    }
    return true;
  });

  function exportCsv() {
    const header = 'الاسم,الدور,البريد,التخصص_أو_الصف,الفصل,الحضور,المعدل\n';
    const rows = filtered
      .map((m) => `${m.fullName},${m.role},${m.email},${m.specialty || m.gradeLevel || ''},${m.className || ''},${m.attendanceRate ?? ''},${m.gpa ?? ''}`)
      .join('\n');
    const blob = new Blob(['\ufeff' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'madar-members.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    onAddMember({
      id: `mem-${Date.now()}`,
      schoolId,
      fullName: fullName.trim(),
      role,
      email: email.trim() || `u${Date.now()}@madar.edu.sa`,
      specialty: role === 'teacher' ? extra.trim() || 'الرياضيات' : undefined,
      subjects: role === 'teacher' ? [extra.trim() || 'الرياضيات'] : undefined,
      assignedClasses: role === 'teacher' ? [className] : undefined,
      gradeLevel: role === 'student' ? extra.trim() || 'الثالث المتوسط' : undefined,
      className: role === 'student' ? className : undefined,
      status: 'active',
      attendanceRate: 100,
      createdAt: new Date().toISOString(),
    });
    setFullName('');
    setEmail('');
    setExtra('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            إدارة المعلمين والطلاب وأولياء الأمور
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            يعتمد «مدار الذكي» مباشرة على التخصصات والفصول المسندة هنا لضمان نطاق الإجابات لكل مستخدم.
          </p>
        </div>
        <button
          onClick={exportCsv}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0"
        >
          <Download className="w-4 h-4" />
          تصدير CSV
        </button>
      </div>

      <form
        onSubmit={handleQuickAdd}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
      >
        <input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="الاسم الكامل *"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as any)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="student">طالب</option>
          <option value="teacher">معلم</option>
          <option value="parent">ولي أمر</option>
        </select>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="البريد الإلكتروني"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <input
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
          placeholder={role === 'teacher' ? 'التخصص (مثل الرياضيات)' : 'الصف (مثل الثالث المتوسط)'}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <input
          value={className}
          onChange={(e) => setClassName(e.target.value)}
          placeholder="الفصل (3/أ)"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold px-4 py-2 inline-flex items-center justify-center gap-1"
        >
          <Plus className="w-4 h-4" />
          إضافة حساب
        </button>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'teacher', label: 'المعلمون' },
              { id: 'student', label: 'الطلاب' },
              { id: 'parent', label: 'أولياء الأمور' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setRoleFilter(t.id as any)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  roleFilter === t.id
                    ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو التخصص..."
              className="w-full sm:w-64 pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-right text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2.5 px-2 font-semibold">الاسم الكامل</th>
                <th className="py-2.5 px-2 font-semibold">الدور</th>
                <th className="py-2.5 px-2 font-semibold">التخصص / الصف</th>
                <th className="py-2.5 px-2 font-semibold">الفصول</th>
                <th className="py-2.5 px-2 font-semibold">الحضور</th>
                <th className="py-2.5 px-2 font-semibold">المعدل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-2 font-semibold text-slate-900 dark:text-white">
                    <div>{m.fullName}</div>
                    <div className="text-[11px] font-normal text-slate-500">{m.email}</div>
                  </td>
                  <td className="py-3 px-2">
                    {m.role === 'teacher' ? 'معلم' : m.role === 'student' ? 'طالب' : m.role === 'parent' ? 'ولي أمر' : 'إداري'}
                  </td>
                  <td className="py-3 px-2">{m.specialty || m.gradeLevel || m.parentOf?.join('، ') || '-'}</td>
                  <td className="py-3 px-2">{m.assignedClasses?.join('، ') || m.className || '-'}</td>
                  <td className="py-3 px-2 tabular-nums">{m.attendanceRate !== undefined ? `${m.attendanceRate}%` : '-'}</td>
                  <td className="py-3 px-2 tabular-nums">{m.gpa !== undefined ? `${m.gpa}%` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const PermissionsAndNotificationsPanel: React.FC<{
  mode: 'permissions' | 'notifications';
  permissions: RolePermissionMatrix[];
  onTogglePermission: (role: RolePermissionMatrix['role'], key: keyof RolePermissionMatrix['permissions']) => void;
  notifications: AppNotification[];
  onSendNotification: (title: string, body: string, audience: AppNotification['audience']) => void;
  onMarkAllRead: () => void;
}> = ({
  mode,
  permissions,
  onTogglePermission,
  notifications,
  onSendNotification,
  onMarkAllRead,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AppNotification['audience']>('all');

  const permLabels: Record<keyof RolePermissionMatrix['permissions'], string> = {
    manageSchools: 'إدارة المدارس',
    approveRequests: 'اعتماد طلبات المدارس',
    manageUsers: 'إدارة المستخدمين',
    smartImport: 'الاستيراد الذكي',
    managePlans: 'الخطط الأسبوعية',
    sendTelegramPlans: 'إرسال الخطط لتيليجرام',
    createExams: 'إنشاء الاختبارات',
    gradeExams: 'التصحيح واعتماد النتائج',
    viewReports: 'التقارير والتحليلات',
    useAiCenter: 'استخدام مدار الذكي',
    managePermissions: 'إدارة الصلاحيات',
  };

  if (mode === 'permissions') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#008b9a]" />
            لوحة تحكم الصلاحيات والأدوار (RBAC)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            تحكّم دقيق في صلاحيات كل دور داخل المدرسة مع فرض العزل الكامل للبيانات على الخادم وقاعدة البيانات.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="bg-[#0a2540] text-white text-right">
                <th className="py-3 px-4 font-bold">الصلاحية</th>
                {permissions.map((p) => (
                  <th key={p.role} className="py-3 px-3 text-center font-semibold">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(Object.keys(permLabels) as (keyof RolePermissionMatrix['permissions'])[]).map((permKey) => (
                <tr key={permKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    {permLabels[permKey]}
                  </td>
                  {permissions.map((roleRow) => (
                    <td key={roleRow.role} className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={roleRow.permissions[permKey]}
                        disabled={roleRow.role === 'super_admin'}
                        onChange={() => onTogglePermission(roleRow.role, permKey)}
                        className="w-4 h-4 accent-[#008b9a] rounded cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#008b9a]" />
            مركز الإشعارات الفورية والتعاميم
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            أرسل إشعارات فورية لجميع منسوبي المدرسة أو لفئة محددة (معلمين، طلاب، أولياء أمور).
          </p>
        </div>
        <button
          onClick={onMarkAllRead}
          className="text-xs font-semibold text-[#008b9a] hover:underline shrink-0"
        >
          تحديد الكل كمقروء
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !body.trim()) return;
          onSendNotification(title.trim(), body.trim(), audience);
          setTitle('');
          setBody('');
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان الإشعار..."
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
          />
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as any)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            <option value="all">الجميع</option>
            <option value="teachers">المعلمون فقط</option>
            <option value="students">الطلاب فقط</option>
            <option value="parents">أولياء الأمور فقط</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="نص الإشعار الفوري..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="px-5 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white text-xs font-semibold"
        >
          إرسال الإشعار الآن
        </button>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {notifications.map((n) => (
          <div key={n.id} className={`p-4 ${n.read ? 'opacity-70' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {new Date(n.createdAt).toLocaleDateString('ar-SA')}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{n.body}</p>
            <div className="text-[11px] text-[#008b9a] mt-1.5">
              الموجّه إلى: {n.audience === 'all' ? 'الجميع' : n.audience === 'teachers' ? 'المعلمون' : n.audience === 'students' ? 'الطلاب' : n.audience === 'parents' ? 'أولياء الأمور' : 'الإدارة'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
