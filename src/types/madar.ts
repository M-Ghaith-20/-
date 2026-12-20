export type UserRole = 'super_admin' | 'school_admin' | 'teacher' | 'student' | 'parent';

export type PortalView =
  | 'overview'
  | 'owner'
  | 'school_request'
  | 'members'
  | 'smart_import'
  | 'curriculum'
  | 'schedule'
  | 'weekly_plans'
  | 'eduforms'
  | 'notebooklm'
  | 'ai_center'
  | 'telegram'
  | 'notifications'
  | 'reports'
  | 'permissions'
  | 'student_portal'
  | 'parent_portal';

export interface SchoolTenant {
  id: string;
  name: string;
  type: 'حكومية' | 'أهلية' | 'عالمية';
  stage: string;
  city: string;
  region: string;
  principalName: string;
  principalEmail: string;
  academicYear: string;
  status: 'active' | 'suspended' | 'pending';
  plan: 'أساسية' | 'متقدمة' | 'احترافية' | 'مخصصة';
  aiQuota: number;
  aiUsed: number;
  studentCount: number;
  teacherCount: number;
  classCount: number;
  createdAt: string;
}

export interface SchoolRequestItem {
  id: string;
  schoolName: string;
  schoolType: 'حكومية' | 'أهلية' | 'عالمية';
  stage: string;
  city: string;
  region: string;
  principalName: string;
  contactPhone: string;
  contactEmail: string;
  requesterUid: string;
  status: 'pending' | 'approved' | 'rejected' | 'needs_info';
  notes?: string;
  createdAt: string;
}

export interface SchoolMember {
  id: string;
  schoolId: string;
  fullName: string;
  role: 'teacher' | 'student' | 'parent' | 'admin_staff';
  email: string;
  phone?: string;
  specialty?: string;
  gradeLevel?: string;
  className?: string;
  studentCode?: string;
  subjects?: string[];
  assignedClasses?: string[];
  parentOf?: string[];
  status: 'active' | 'inactive';
  attendanceRate?: number;
  gpa?: number;
  points?: number;
  createdAt: string;
}

export interface ScheduleSlot {
  day: 'الأحد' | 'الاثنين' | 'الثلاثاء' | 'الأربعاء' | 'الخميس';
  period: number;
  time: string;
  subject: string;
  teacherName: string;
  room: string;
  gradeLevel: string;
  className: string;
}

export interface WeeklyPlanDay {
  day: 'الأحد' | 'الاثنين' | 'الثلاثاء' | 'الأربعاء' | 'الخميس';
  lessonTitle: string;
  objectives: string;
  activities: string;
  homework: string;
  notes?: string;
}

export interface WeeklyPlan {
  id: string;
  schoolId: string;
  weekNumber: number;
  weekDateRange: string;
  subject: string;
  gradeLevel: string;
  className: string;
  teacherName: string;
  status: 'draft' | 'pending_review' | 'approved' | 'sent';
  days: WeeklyPlanDay[];
  updatedAt: string;
}

export interface ExamQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'short_answer' | 'math';
  prompt: string;
  options?: string[];
  correctAnswer: string;
  points: number;
  lessonRef?: string;
  difficulty: 'سهل' | 'متوسط' | 'متقدم';
}

export interface EduFormExam {
  id: string;
  schoolId: string;
  title: string;
  description: string;
  subject: string;
  gradeLevel: string;
  className: string;
  unitName: string;
  teacherName: string;
  durationMinutes: number;
  totalScore: number;
  passingScore: number;
  status: 'draft' | 'published' | 'closed' | 'graded';
  dueDate: string;
  questions: ExamQuestion[];
  submissionsCount: number;
  averageScore?: number;
}

export interface TelegramGroup {
  id: string;
  title: string;
  chatId: string;
  type: 'school' | 'class' | 'subject';
  linkedGrade?: string;
  linkedClass?: string;
  linkedSubject?: string;
  autoSendPlans: boolean;
  aiAutoReply: boolean;
  memberCount?: number;
  lastMessageAt?: string;
}

export interface TelegramLog {
  id: string;
  direction: 'outbound' | 'inbound';
  chatTitle: string;
  chatId: string;
  text: string;
  sender?: string;
  status: 'sent' | 'failed' | 'received' | 'replied';
  timestamp: string;
}

export interface AppNotification {
  id: string;
  schoolId: string;
  title: string;
  body: string;
  audience: 'all' | 'admins' | 'teachers' | 'students' | 'parents';
  category: 'exam' | 'plan' | 'telegram' | 'announcement' | 'approval';
  read: boolean;
  createdAt: string;
}

export interface RolePermissionMatrix {
  role: UserRole;
  label: string;
  permissions: {
    manageSchools: boolean;
    approveRequests: boolean;
    manageUsers: boolean;
    smartImport: boolean;
    managePlans: boolean;
    sendTelegramPlans: boolean;
    createExams: boolean;
    gradeExams: boolean;
    viewReports: boolean;
    useAiCenter: boolean;
    managePermissions: boolean;
  };
}

export interface LessonSummaryRecord {
  id: string;
  subject: string;
  gradeLevel: string;
  unitName: string;
  lessonTitle: string;
  overview: string;
  keyPoints: string[];
  definitions: { term: string; meaning: string }[];
  mindMap: { branch: string; items: string[] }[];
  flashcards: { question: string; answer: string }[];
  studyTips: string[];
  sourceNote: string;
  createdAt: string;
}

export interface ActivePersona {
  role: UserRole;
  displayName: string;
  email: string;
  schoolId: string;
  schoolName: string;
  specialty?: string;
  gradeLevel?: string;
  className?: string;
  assignedClasses?: string[];
  subjects?: string[];
  childrenNames?: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  sources?: string[];
  actionTaken?: string;
}
