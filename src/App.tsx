import React, { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  LayoutDashboard,
  Building2,
  Users,
  Upload,
  BookOpen,
  Calendar,
  ClipboardList,
  FileCheck2,
  NotebookPen,
  Bot,
  Send,
  Bell,
  ShieldCheck,
  FilePlus2,
  Sun,
  Moon,
  Menu,
  X,
  LogIn,
  LogOut,
  CheckCircle2,
  Clock,
  GraduationCap,
  Award,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  DEMO_SCHOOLS,
  INITIAL_SCHOOL_REQUESTS,
  INITIAL_MEMBERS,
  INITIAL_SCHEDULE,
  INITIAL_WEEKLY_PLANS,
  INITIAL_EXAMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PERMISSIONS,
  ROLE_PERSONAS,
} from './data/seedData';
import {
  PortalView,
  SchoolTenant,
  SchoolRequestItem,
  SchoolMember,
  WeeklyPlan,
  EduFormExam,
  AppNotification,
  RolePermissionMatrix,
  LessonSummaryRecord,
  UserRole,
} from './types/madar';
import { MadarAiPanel } from './components/MadarAiDrawer';
import { NotebookLmStudio } from './components/NotebookLmStudio';
import { TelegramPanel } from './components/TelegramPanel';
import { EduFormsPanel } from './components/EduFormsPanel';
import { SmartImportPanel } from './components/SmartImportPanel';
import { WeeklyPlansPanel } from './components/WeeklyPlansPanel';
import { SchedulePanel, CurriculumPanel } from './components/ScheduleAndCurriculum';
import {
  PlatformOwnerPanel,
  SchoolRequestForm,
  MembersPanel,
  PermissionsAndNotificationsPanel,
} from './components/AdminPortals';

const LOGO_URL = '/assets/aistudio/file_0000000040048207a71e27a78f32bb46_8a304117.png';

const STORAGE_KEY = 'madar_platform_state_v1';

const ATTENDANCE_TREND = [
  { week: 'الأسبوع 8', حضور: 93, تحصيل: 81 },
  { week: 'الأسبوع 9', حضور: 94, تحصيل: 83 },
  { week: 'الأسبوع 10', حضور: 95, تحصيل: 85 },
  { week: 'الأسبوع 11', حضور: 94, تحصيل: 86 },
  { week: 'الأسبوع 12', حضور: 96, تحصيل: 89 },
];

export default function App() {
  const [dark, setDark] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [activeView, setActiveView] = useState<PortalView>('overview');
  const [activeRole, setActiveRole] = useState<UserRole>('school_admin');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sendingPlans, setSendingPlans] = useState(false);

  // Core multi-tenant state
  const [schools, setSchools] = useState<SchoolTenant[]>(DEMO_SCHOOLS);
  const [requests, setRequests] = useState<SchoolRequestItem[]>(INITIAL_SCHOOL_REQUESTS);
  const [members, setMembers] = useState<SchoolMember[]>(INITIAL_MEMBERS);
  const [plans, setPlans] = useState<WeeklyPlan[]>(INITIAL_WEEKLY_PLANS);
  const [exams, setExams] = useState<EduFormExam[]>(INITIAL_EXAMS);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [permissions, setPermissions] = useState<RolePermissionMatrix[]>(INITIAL_PERMISSIONS);
  const [savedSummaries, setSavedSummaries] = useState<LessonSummaryRecord[]>([]);

  // Restore saved local state on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.schools)) setSchools(parsed.schools);
        if (Array.isArray(parsed.requests)) setRequests(parsed.requests);
        if (Array.isArray(parsed.members)) setMembers(parsed.members);
        if (Array.isArray(parsed.plans)) setPlans(parsed.plans);
        if (Array.isArray(parsed.exams)) setExams(parsed.exams);
        if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
        if (Array.isArray(parsed.permissions)) setPermissions(parsed.permissions);
        if (Array.isArray(parsed.savedSummaries)) setSavedSummaries(parsed.savedSummaries);
      }
    } catch {
      // ignore corrupted local storage
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          schools,
          requests,
          members,
          plans,
          exams,
          notifications,
          permissions,
          savedSummaries,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [schools, requests, members, plans, exams, notifications, permissions, savedSummaries]);

  // Firebase Auth listener + connection verification
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Dual-theme toggle
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  function showToast(text: string, type: 'ok' | 'err' = 'ok') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  }

  const persona = useMemo(() => {
    const base = ROLE_PERSONAS.find((p) => p.role === activeRole) || ROLE_PERSONAS[1];
    if (firebaseUser && activeRole === 'super_admin' && firebaseUser.email) {
      return { ...base, displayName: firebaseUser.displayName || base.displayName, email: firebaseUser.email };
    }
    return base;
  }, [activeRole, firebaseUser]);

  const activeSchool = schools[0];
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  // Build strict role-scoped database context for "مدار الذكي"
  const contextSummary = useMemo(() => {
    if (persona.role === 'teacher') {
      const teacherPlans = plans.filter((p) => p.subject === persona.specialty);
      const teacherExams = exams.filter((e) => e.subject === persona.specialty);
      const teacherSlots = INITIAL_SCHEDULE.filter((s) => s.subject === persona.specialty);
      const classStudents = members.filter(
        (m) => m.role === 'student' && (persona.assignedClasses || []).includes(m.className || '')
      );
      return [
        `المدرسة: ${persona.schoolName}`,
        `المادة المسموح بها للمعلم فقط: ${persona.specialty}`,
        `الفصول المعيّنة للمعلم فقط: ${(persona.assignedClasses || []).join('، ')}`,
        `طلاب فصوله (${classStudents.length}): ${classStudents.map((s) => `${s.fullName} (فصل ${s.className} - حضور ${s.attendanceRate}% - معدل ${s.gpa}%)`).join(' | ')}`,
        `حصصه في الجدول: ${teacherSlots.map((s) => `${s.day} الحصة ${s.period} فصل ${s.className}`).join('، ')}`,
        `خططه الأسبوعية: ${teacherPlans.map((p) => `أسبوع ${p.weekNumber} فصل ${p.className} (${p.status})`).join('، ')}`,
        `اختباراته: ${teacherExams.map((e) => `${e.title} - متوسط ${e.averageScore ?? 'غير محدد'}/${e.totalScore}`).join('، ')}`,
      ].join('\n');
    }

    if (persona.role === 'student') {
      const studentSlots = INITIAL_SCHEDULE.filter((s) => s.className === (persona.className || '3/أ'));
      const studentExams = exams.filter(
        (e) => e.status === 'published' && e.className === (persona.className || '3/أ')
      );
      const studentPlans = plans.filter((p) => p.className === (persona.className || '3/أ'));
      const studentRec = members.find((m) => m.role === 'student' && m.fullName === persona.displayName);
      return [
        `اسم الطالب: ${persona.displayName} | الصف: ${persona.gradeLevel} | الفصل: ${persona.className}`,
        `المعدل: ${studentRec?.gpa ?? 96.5}% | الحضور: ${studentRec?.attendanceRate ?? 97}% | النقاط: ${studentRec?.points ?? 1240}`,
        `الجدول اليومي (الأحد): ${studentSlots.filter((s) => s.day === 'الأحد').map((s) => `ح${s.period} ${s.subject}`).join('، ')}`,
        `الاختبارات المتاحة: ${studentExams.map((e) => `${e.title} (${e.subject} - موعد ${e.dueDate})`).join(' | ')}`,
        `دروس الأسبوع الحالي: ${studentPlans.map((p) => `${p.subject}: ${p.days.map((d) => d.lessonTitle).slice(0, 3).join('، ')}`).join(' | ')}`,
      ].join('\n');
    }

    if (persona.role === 'parent') {
      const child = members.find((m) => m.role === 'student' && m.fullName === 'راشد بن خالد السبيعي');
      return [
        `ولي الأمر: ${persona.displayName}`,
        `الابن المرتبط: ${child?.fullName || 'راشد بن خالد السبيعي'} | الصف الثالث المتوسط 3/أ`,
        `الحضور: ${child?.attendanceRate ?? 97}% | المعدل: ${child?.gpa ?? 96.5}% | النقاط: ${child?.points ?? 1240}`,
        `الاختبارات القادمة: ${exams.filter((e) => e.status === 'published').map((e) => `${e.title} (${e.dueDate})`).join('، ')}`,
      ].join('\n');
    }

    if (persona.role === 'super_admin') {
      return [
        `إجمالي المدارس المسجلة: ${schools.length}`,
        `المدارس: ${schools.map((s) => `${s.name} (${s.city} - ${s.plan} - ${s.studentCount} طالب - ذكاء ${s.aiUsed}/${s.aiQuota})`).join(' | ')}`,
        `طلبات الإنشاء المعلقة: ${requests.filter((r) => r.status === 'pending').map((r) => `${r.schoolName} (${r.principalName})`).join('، ') || 'لا يوجد'}`,
      ].join('\n');
    }

    // school_admin full school database context
    const students = members.filter((m) => m.role === 'student');
    const teachers = members.filter((m) => m.role === 'teacher');
    const atRisk = students.filter((s) => (s.gpa ?? 100) < 75 || (s.attendanceRate ?? 100) < 88);
    return [
      `المدرسة: ${activeSchool.name} (${activeSchool.city})`,
      `المعلمون المسجلون (${teachers.length}): ${teachers.map((t) => `${t.fullName} - ${t.specialty}`).join('، ')}`,
      `الطلاب المسجلون (${students.length}): متوسط الحضور 95%`,
      `الطلاب المتعثرون/يحتاجون متابعة: ${atRisk.map((s) => `${s.fullName} (معدل ${s.gpa}%، حضور ${s.attendanceRate}%)`).join('، ') || 'لا يوجد'}`,
      `الخطط الأسبوعية: ${plans.map((p) => `${p.subject} ${p.className} (${p.status})`).join('، ')}`,
      `الاختبارات المنشورة: ${exams.map((e) => `${e.title} - متوسط ${e.averageScore ?? '-'}`).join('، ')}`,
    ].join('\n');
  }, [persona, schools, requests, members, plans, exams, activeSchool]);

  const telegramStatsSummary = `إحصائيات ${activeSchool.name}:\nالطلاب: ${activeSchool.studentCount}\nالمعلمون: ${activeSchool.teacherCount}\nالخطط المعتمدة: ${plans.filter((p) => p.status === 'approved' || p.status === 'sent').length}\nالاختبارات النشطة: ${exams.filter((e) => e.status === 'published').length}`;
  const telegramScheduleSummary = `الأحد (فصل 3/أ): ${INITIAL_SCHEDULE.filter((s) => s.day === 'الأحد' && s.className === '3/أ').map((s) => `الحصة ${s.period}: ${s.subject}`).join('\n')}`;

  async function broadcastWeeklyPlansToTelegram(chatIds?: string[]) {
    const approved = plans.filter((p) => p.status === 'approved' || p.status === 'sent');
    if (approved.length === 0) {
      showToast('لا توجد خطط أسبوعية معتمدة للإرسال حالياً.', 'err');
      return;
    }

    const formattedMessage = [
      `الخطط الأسبوعية — ${activeSchool.name}`,
      `الأسبوع الدراسي الحالي (1447-1448هـ)`,
      '────────────────────',
      ...approved.map(
        (p) =>
          `\n${p.subject} | ${p.gradeLevel} (${p.className})\nالمعلم: ${p.teacherName}\n` +
          p.days.map((d) => `• ${d.day}: ${d.lessonTitle} (الواجب: ${d.homework})`).join('\n')
      ),
    ].join('\n');

    setSendingPlans(true);
    try {
      const resp = await fetch('/api/telegram/send-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: activeSchool.id,
          chatIds,
          formattedMessage,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'تعذر إرسال الخطط.');
      }
      setPlans((prev) =>
        prev.map((p) => (p.status === 'approved' ? { ...p, status: 'sent' } : p))
      );
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          schoolId: activeSchool.id,
          title: 'تم إرسال الخطط الأسبوعية عبر تيليجرام',
          body: `أُرسلت ${approved.length} خطة معتمدة إلى ${data.sentCount} مجموعة في تيليجرام.`,
          audience: 'all',
          category: 'telegram',
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      showToast(`تم إرسال الخطط الأسبوعية بنجاح إلى ${data.sentCount} مجموعة في تيليجرام.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الاتصال ببوت تيليجرام.', 'err');
      setActiveView('telegram');
    } finally {
      setSendingPlans(false);
    }
  }

  function handleApproveRequest(reqId: string) {
    const req = requests.find((r) => r.id === reqId);
    if (!req) return;
    setRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, status: 'approved' } : r)));
    const newSchool: SchoolTenant = {
      id: `sch-${Date.now()}`,
      name: req.schoolName,
      type: req.schoolType,
      stage: req.stage,
      city: req.city,
      region: req.region,
      principalName: req.principalName,
      principalEmail: req.contactEmail,
      academicYear: '1447-1448هـ',
      status: 'active',
      plan: 'متقدمة',
      aiQuota: 5000,
      aiUsed: 0,
      studentCount: 0,
      teacherCount: 1,
      classCount: 10,
      createdAt: new Date().toISOString(),
    };
    setSchools((prev) => [newSchool, ...prev]);
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        schoolId: newSchool.id,
        title: `تم اعتماد مدرسة ${req.schoolName}`,
        body: `تم إنشاء المساحة المستقلة وتفعيل حساب المدير ${req.principalName}.`,
        audience: 'admins',
        category: 'approval',
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    showToast(`تم اعتماد ${req.schoolName} وتفعيل حساب المدير بنجاح.`);
  }

  const navItems: { id: PortalView; label: string; icon: React.ComponentType<{ className?: string }>; roles?: UserRole[] }[] = [
    { id: 'overview', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'ai_center', label: 'مدار الذكي', icon: Bot },
    { id: 'schedule', label: 'الجدول المدرسي', icon: Calendar },
    { id: 'curriculum', label: 'المناهج السعودية', icon: BookOpen },
    { id: 'notebooklm', label: 'ملخصات NotebookLM', icon: NotebookPen },
    { id: 'eduforms', label: 'اختبارات EduForms', icon: FileCheck2 },
    { id: 'weekly_plans', label: 'الخطط الأسبوعية', icon: ClipboardList },
    { id: 'telegram', label: 'بوت تيليجرام', icon: Send, roles: ['super_admin', 'school_admin', 'teacher'] },
    { id: 'members', label: 'المعلمون والطلاب', icon: Users, roles: ['super_admin', 'school_admin'] },
    { id: 'smart_import', label: 'الاستيراد الذكي', icon: Upload, roles: ['super_admin', 'school_admin'] },
    { id: 'owner', label: 'بوابة مالك المنصة', icon: Building2, roles: ['super_admin'] },
    { id: 'school_request', label: 'طلب إنشاء مدرسة', icon: FilePlus2 },
    { id: 'permissions', label: 'الصلاحيات (RBAC)', icon: ShieldCheck, roles: ['super_admin', 'school_admin'] },
    { id: 'notifications', label: 'الإشعارات الفورية', icon: Bell },
  ];

  const visibleNav = navItems.filter((item) => !item.roles || item.roles.includes(activeRole));

  const studentTodaySlots = INITIAL_SCHEDULE.filter((s) => s.day === 'الأحد' && s.className === '3/أ');
  const studentRecord = members.find((m) => m.role === 'student' && m.fullName === 'راشد بن خالد السبيعي');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 sticky top-0 h-screen no-print">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <img
            src={LOGO_URL}
            alt="منصة مدار التعليمية"
            className="h-14 w-auto object-contain rounded-lg bg-white p-1"
            referrerPolicy="no-referrer"
          />
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? item.id === 'ai_center'
                      ? 'bg-violet-700 text-white'
                      : 'bg-[#0a2540] text-white dark:bg-[#008b9a]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'notifications' && unreadNotifs > 0 && (
                  <span className="mr-auto text-[11px] font-bold tabular-nums opacity-90">
                    {unreadNotifs}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-xs space-y-2">
          <div className="px-2 text-slate-500 dark:text-slate-400">
            <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{persona.displayName}</div>
            <div className="truncate mt-0.5">{persona.schoolName}</div>
          </div>
          {authReady && (
            firebaseUser ? (
              <button
                onClick={() => signOutUser()}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                تسجيل الخروج
              </button>
            ) : (
              <button
                onClick={async () => {
                  try {
                    await signInWithGoogle();
                    showToast('تم تسجيل الدخول بحساب Google بنجاح.');
                  } catch {
                    showToast('تم إلغاء تسجيل الدخول.', 'err');
                  }
                }}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-[#008b9a] hover:bg-[#007380] text-white font-semibold"
              >
                <LogIn className="w-3.5 h-3.5" />
                دخول بحساب Google
              </button>
            )
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="p-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <img src={LOGO_URL} alt="منصة مدار التعليمية" className="h-10 w-auto bg-white rounded p-0.5" referrerPolicy="no-referrer" />
              <button onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeView === item.id
                        ? 'bg-[#0a2540] text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-base text-[#0a2540] dark:text-white truncate whitespace-nowrap">
              منصة مدار التعليمية
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Active Persona Role Switcher */}
            <select
              value={activeRole}
              onChange={(e) => {
                setActiveRole(e.target.value as UserRole);
                setActiveView('overview');
              }}
              aria-label="تبديل البوابة"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#008b9a]"
            >
              <option value="super_admin">مالك المنصة</option>
              <option value="school_admin">مدير المدرسة</option>
              <option value="teacher">معلم رياضيات (3/أ، 3/ب)</option>
              <option value="student">طالب (الثالث المتوسط 3/أ)</option>
              <option value="parent">ولي أمر</option>
            </select>

            <button
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="تبديل الوضع الداكن"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setAiDrawerOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Bot className="w-4 h-4" />
              مدار الذكي
            </button>
          </div>
        </header>

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-5 left-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white bg-[#0a2540] border border-teal-500/40 flex items-center gap-2">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${toast.type === 'err' ? 'text-red-400' : 'text-teal-400'}`} />
            <span>{toast.text}</span>
          </div>
        )}

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {activeView === 'overview' && (
            <div className="space-y-6">
              {/* Role-Aware Hero Banner */}
              <div className="rounded-xl bg-[#0a2540] text-white p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs text-teal-300 font-medium">
                    العام الدراسي 1447-1448هـ · {persona.schoolName}
                  </div>
                  <h2 className="text-2xl lg:text-3xl font-extrabold leading-snug">
                    مرحباً، {persona.displayName}
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {activeRole === 'student'
                      ? `بوابة الطالب — الصف ${persona.gradeLevel} (${persona.className}). جدولك اليومي واختباراتك وملخصات دروسك كلها في مكان واحد.`
                      : activeRole === 'teacher'
                      ? `بوابة المعلم — تخصص ${persona.specialty} · الفصول المسندة: ${persona.assignedClasses?.join('، ')}. «مدار الذكي» مقيّد تلقائياً بنطاق موادك وفصولك.`
                      : activeRole === 'parent'
                      ? 'بوابة ولي الأمر — متابعة شاملة لحضور الأبناء ومعدلاتهم وخططهم الأسبوعية واختباراتهم القادمة.'
                      : activeRole === 'super_admin'
                      ? 'لوحة الإدارة العليا لمنصة مدار التعليمية متعددة المدارس — مراجعة طلبات المدارس الجديدة ومؤشرات الاستخدام.'
                      : 'لوحة مدير المدرسة التنفيذية — إدارة المعلمين والطلاب، الاستيراد الذكي للملفات، وإرسال الخطط الأسبوعية عبر بوت تيليجرام.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {(activeRole === 'school_admin' || activeRole === 'super_admin') && (
                    <button
                      onClick={() => broadcastWeeklyPlansToTelegram()}
                      disabled={sendingPlans}
                      className="px-4 py-2.5 rounded-lg bg-[#008b9a] hover:bg-[#007380] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Send className="w-4 h-4 rotate-180" />
                      {sendingPlans ? 'جاري الإرسال...' : 'إرسال الخطط الأسبوعية'}
                    </button>
                  )}
                  <button
                    onClick={() => setActiveView('ai_center')}
                    className="px-4 py-2.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Bot className="w-4 h-4" />
                    تحدث مع مدار الذكي
                  </button>
                </div>
              </div>

              {/* STUDENT PORTAL HOME */}
              {activeRole === 'student' ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'المعدل التراكمي', value: `${studentRecord?.gpa ?? 96.5}%`, icon: TrendingUp },
                      { label: 'نسبة الحضور', value: `${studentRecord?.attendanceRate ?? 97}%`, icon: CheckCircle2 },
                      { label: 'نقاط التميز', value: studentRecord?.points ?? 1240, icon: Award },
                      { label: 'الاختبارات المتاحة', value: exams.filter((e) => e.status === 'published').length, icon: GraduationCap },
                    ].map((card) => {
                      const Icon = card.icon;
                      return (
                        <div key={card.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>{card.label}</span>
                            <Icon className="w-4 h-4 text-[#008b9a]" />
                          </div>
                          <div className="text-2xl font-extrabold text-[#0a2540] dark:text-white mt-2 tabular-nums">
                            {card.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                          جدولي المدرسي اليوم (الأحد · 3/أ)
                        </h3>
                        <button
                          onClick={() => setActiveView('schedule')}
                          className="text-xs font-semibold text-[#008b9a] hover:underline"
                        >
                          الجدول الأسبوعي الكامل
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {studentTodaySlots.map((slot) => (
                          <div key={slot.period} className="py-3 flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-3">
                              <span className="w-7 h-7 rounded-lg bg-[#0a2540] text-white flex items-center justify-center font-bold tabular-nums">
                                {slot.period}
                              </span>
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">{slot.subject}</div>
                                <div className="text-slate-500">{slot.teacherName} · {slot.room}</div>
                              </div>
                            </div>
                            <span className="text-slate-500 inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5" />
                              {slot.time}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-4">
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white">اختباراتي المتاحة</h3>
                        {exams.filter((e) => e.status === 'published').map((e) => (
                          <div key={e.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{e.title}</div>
                              <div className="text-slate-500 mt-0.5">{e.subject} · {e.durationMinutes} دقيقة</div>
                            </div>
                            <button
                              onClick={() => setActiveView('eduforms')}
                              className="px-3 py-1.5 rounded-lg bg-[#0a2540] text-white font-semibold shrink-0"
                            >
                              ابدأ
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        onClick={() => setActiveView('notebooklm')}
                        className="w-full text-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-violet-600 rounded-xl p-5 transition-colors space-y-1.5"
                      >
                        <div className="text-xs font-bold text-violet-700 dark:text-violet-400">NotebookLM</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          لخّص أي درس كخريطة ذهنية وصدّره PNG
                        </div>
                        <div className="text-xs text-slate-500">
                          مع بطاقات مراجعة تفاعلية وقراءة صوتية عربية.
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* ADMIN / TEACHER / OWNER / PARENT OVERVIEW */
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: activeRole === 'super_admin' ? 'المدارس المفعّلة' : activeRole === 'teacher' ? 'فصولي المسندة' : 'الطلاب المسجلون',
                        value:
                          activeRole === 'super_admin'
                            ? schools.length
                            : activeRole === 'teacher'
                            ? persona.assignedClasses?.length ?? 2
                            : activeSchool.studentCount,
                      },
                      {
                        label: activeRole === 'super_admin' ? 'طلبات قيد المراجعة' : 'المعلمون',
                        value:
                          activeRole === 'super_admin'
                            ? requests.filter((r) => r.status === 'pending').length
                            : activeSchool.teacherCount,
                      },
                      {
                        label: 'الخطط الأسبوعية المعتمدة',
                        value: plans.filter((p) => p.status === 'approved' || p.status === 'sent').length,
                      },
                      {
                        label: 'اختبارات EduForms المنشورة',
                        value: exams.filter((e) => e.status === 'published').length,
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                      >
                        <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                        <div className="text-2xl font-extrabold text-[#0a2540] dark:text-white mt-2 tabular-nums">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-4">
                        مؤشر الحضور والتحصيل الدراسي الأسبوعي
                      </h3>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={ATTENDANCE_TREND}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                            <YAxis domain={[60, 100]} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Area type="monotone" dataKey="حضور" stroke="#008b9a" fill="#008b9a" fillOpacity={0.14} strokeWidth={2} />
                            <Area type="monotone" dataKey="تحصيل" stroke="#6d28d9" fill="#6d28d9" fillOpacity={0.12} strokeWidth={2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">وصول سريع للأدوات</h3>
                      {[
                        { label: 'شرح وتلخيص درس (NotebookLM → PNG)', view: 'notebooklm' as PortalView },
                        { label: 'إنشاء اختبار إلكتروني (EduForms)', view: 'eduforms' as PortalView },
                        { label: 'ربط بوت تيليجرام ومزامنة المجموعات', view: 'telegram' as PortalView },
                        { label: 'استيراد معلمين وطلاب (Excel/Word/PDF)', view: 'smart_import' as PortalView },
                        { label: 'مكتبة المناهج والتقويم السعودي', view: 'curriculum' as PortalView },
                      ].map((q) => (
                        <button
                          key={q.view}
                          onClick={() => setActiveView(q.view)}
                          className="w-full text-right px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeView === 'ai_center' && (
            <MadarAiPanel persona={persona} contextSummary={contextSummary} />
          )}

          {activeView === 'notebooklm' && (
            <NotebookLmStudio
              savedSummaries={savedSummaries}
              onSaveSummary={(s) => setSavedSummaries((prev) => [s, ...prev.slice(0, 19)])}
            />
          )}

          {activeView === 'telegram' && (
            <TelegramPanel
              schoolId={activeSchool.id}
              schoolName={activeSchool.name}
              statsSummary={telegramStatsSummary}
              plans={plans}
              scheduleSummary={telegramScheduleSummary}
              onBroadcastPlans={broadcastWeeklyPlansToTelegram}
              sendingPlans={sendingPlans}
            />
          )}

          {activeView === 'eduforms' && (
            <EduFormsPanel
              exams={exams}
              persona={persona}
              onAddExam={(exam) => {
                setExams((prev) => [exam, ...prev]);
                showToast('تم اعتماد ونشر الاختبار في بوابة الطلاب.');
              }}
              onPublishExam={(id) => {
                setExams((prev) => prev.map((e) => (e.id === id ? { ...e, status: 'published' } : e)));
                showToast('تم نشر الاختبار.');
              }}
              onSubmitAttempt={(id, score) => {
                setExams((prev) =>
                  prev.map((e) => {
                    if (e.id !== id) return e;
                    const count = e.submissionsCount + 1;
                    const avg = Number((((e.averageScore ?? score) * e.submissionsCount + score) / count).toFixed(1));
                    return { ...e, submissionsCount: count, averageScore: avg };
                  })
                );
                showToast('تم تصحيح الاختبار آلياً ورصد درجتك بنجاح.');
              }}
            />
          )}

          {activeView === 'weekly_plans' && (
            <WeeklyPlansPanel
              plans={plans}
              persona={persona}
              onAddPlan={(p) => {
                setPlans((prev) => [p, ...prev]);
                showToast('تم حفظ الخطة الأسبوعية بنجاح.');
              }}
              onApprovePlan={(id) => {
                setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'approved' } : p)));
                showToast('تم اعتماد الخطة الأسبوعية وأصبحت جاهزة للإرسال عبر تيليجرام.');
              }}
              onBroadcastPlans={() => broadcastWeeklyPlansToTelegram()}
              sendingPlans={sendingPlans}
            />
          )}

          {activeView === 'smart_import' && (
            <SmartImportPanel
              schoolId={activeSchool.id}
              existingMembers={members}
              onApproveImport={(newMembers) => {
                setMembers((prev) => [...newMembers, ...prev]);
                showToast(`تم اعتماد واستيراد ${newMembers.length} حساباً بنجاح.`);
              }}
            />
          )}

          {activeView === 'schedule' && (
            <SchedulePanel schedule={INITIAL_SCHEDULE} persona={persona} />
          )}

          {activeView === 'curriculum' && (
            <CurriculumPanel onOpenNotebookForLesson={() => setActiveView('notebooklm')} />
          )}

          {activeView === 'owner' && (
            <PlatformOwnerPanel
              schools={schools}
              requests={requests}
              onApproveRequest={handleApproveRequest}
              onRejectRequest={(id) => {
                setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'rejected' } : r)));
                showToast('تم رفض الطلب.');
              }}
              onToggleSchoolStatus={(id) => {
                setSchools((prev) =>
                  prev.map((s) =>
                    s.id === id ? { ...s, status: s.status === 'active' ? 'suspended' : 'active' } : s
                  )
                );
                showToast('تم تحديث حالة المدرسة.');
              }}
            />
          )}

          {activeView === 'school_request' && (
            <SchoolRequestForm
              onSubmitRequest={(req) => {
                setRequests((prev) => [
                  {
                    ...req,
                    id: `req-${Date.now()}`,
                    status: 'pending',
                    createdAt: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                showToast('تم إرسال طلب إنشاء المدرسة لمالك المنصة.');
              }}
            />
          )}

          {activeView === 'members' && (
            <MembersPanel
              members={members}
              schoolId={activeSchool.id}
              onAddMember={(m) => {
                setMembers((prev) => [m, ...prev]);
                showToast('تمت إضافة الحساب بنجاح.');
              }}
            />
          )}

          {activeView === 'permissions' && (
            <PermissionsAndNotificationsPanel
              mode="permissions"
              permissions={permissions}
              onTogglePermission={(role, key) => {
                setPermissions((prev) =>
                  prev.map((p) =>
                    p.role === role ? { ...p, permissions: { ...p.permissions, [key]: !p.permissions[key] } } : p
                  )
                );
              }}
              notifications={notifications}
              onSendNotification={() => {}}
              onMarkAllRead={() => {}}
            />
          )}

          {activeView === 'notifications' && (
            <PermissionsAndNotificationsPanel
              mode="notifications"
              permissions={permissions}
              onTogglePermission={() => {}}
              notifications={notifications}
              onSendNotification={(title, body, audience) => {
                setNotifications((prev) => [
                  {
                    id: `notif-${Date.now()}`,
                    schoolId: activeSchool.id,
                    title,
                    body,
                    audience,
                    category: 'announcement',
                    read: false,
                    createdAt: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                showToast('تم إرسال الإشعار الفوري بنجاح.');
              }}
              onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
            />
          )}
        </main>
      </div>

      {/* Global Slide-over «مدار الذكي» Drawer */}
      {aiDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div className="flex-1 bg-black/35" onClick={() => setAiDrawerOpen(false)} />
          <div className="w-full max-w-md h-full shadow-2xl">
            <MadarAiPanel
              persona={persona}
              contextSummary={contextSummary}
              compact
              onClose={() => setAiDrawerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
