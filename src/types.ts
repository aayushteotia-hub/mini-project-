export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  linkedEntityId: number | null;
}

export interface Student {
  id: number;
  roll_number: string;
  admission_number: string;
  name: string;
  email: string;
  phone: string;
  course_id: number;
  course_name?: string;
  class_name?: string;
  branch: string;
  semester: number;
  section: string;
  class_id: number;
  guardian_name: string;
  guardian_phone: string;
  gpa: number;
  behavior_score: number;
  behavior_notes: string;
  face_registered: number;
  face_template_hash: string | null;
  face_registered_at: string | null;
  face_registered_by: string | null;
  status: string;
  att_total?: number;
  att_present?: number;
}

export interface Teacher {
  id: number;
  employee_id: string;
  name: string;
  email: string;
  phone: string;
  department_id: number;
  department_name?: string;
  designation: string;
  specialization: string;
  status: string;
}

export interface Department {
  id: number;
  code: string;
  name: string;
  head_name: string;
  building: string;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  department_id: number;
  department_name?: string;
  duration_semesters: number;
  credits: number;
}

export interface ClassItem {
  id: number;
  name: string;
  course_id: number;
  course_name?: string;
  semester: number;
  section: string;
  academic_year: string;
  class_teacher_id: number;
  teacher_name?: string;
  student_count?: number;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  course_id: number;
  course_name?: string;
  semester: number;
  teacher_id: number;
  teacher_name?: string;
  credits: number;
}

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: string;
  created_at: string;
}

export interface AcademicSession {
  id: number;
  class_id: number;
  class_name: string;
  subject_id: number;
  subject_name: string;
  subject_code: string;
  teacher_id: number;
  teacher_name: string;
  session_label: string;
  session_date: string;
  start_time: string;
  end_time: string;
  room: string;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  branch?: string;
  semester?: number;
  section?: string;
  subject_id: number;
  subject_name: string;
  subject_code: string;
  teacher_id: number;
  teacher_name: string;
  session_id: number;
  session_label: string;
  date: string;
  time: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  method: 'Face Scanner' | 'Roll Number';
  verified_by: number;
  confidence_score: number | null;
}

export interface AttendanceAuditEntry {
  id: number;
  attendance_id: number | null;
  student_id: number;
  student_name: string;
  roll_number: string;
  subject_name: string;
  session_label: string;
  action: string;
  previous_status: string | null;
  new_status: string;
  method: string;
  changed_by: string;
  reason: string;
  timestamp: string;
}

export interface MarkRecord {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  subject_id: number;
  subject_name: string;
  subject_code: string;
  exam_type: string;
  marks_obtained: number;
  max_marks: number;
  grade: string;
  remarks: string;
  updated_by: string;
  updated_at: string;
}

export interface BehaviorRecord {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  teacher_name: string;
  category: string;
  rating: string;
  notes: string;
  date: string;
}

export interface TimetableEntry {
  id: number;
  class_id: number;
  class_name: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  subject_id: number;
  subject_name: string;
  subject_code: string;
  teacher_id: number;
  teacher_name: string;
  room: string;
}

export interface Notice {
  id: number;
  title: string;
  description: string;
  category: string;
  date: string;
  created_by: string;
  created_by_role: string;
  target_role: string;
}

export interface Complaint {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  category: string;
  subject: string;
  description: string;
  status: 'Pending' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected';
  response: string;
  reviewed_by: string;
  created_at: string;
  updated_at: string;
}

export interface PollOption {
  id: number;
  poll_id: number;
  label: string;
  votes: number;
}

export interface Poll {
  id: number;
  title: string;
  description: string;
  category: string;
  created_by: string;
  closes_at: string;
  status: string;
  options: PollOption[];
  userVotedOptionId: number | null;
}

export interface HelpRequest {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  teacher_id: number;
  teacher_name: string;
  subject: string;
  message: string;
  reply: string;
  status: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_role: string;
  receiver_id: number;
  receiver_name: string;
  message: string;
  created_at: string;
}

export interface FeeRecord {
  id: number;
  student_id: number;
  student_name: string;
  roll_number: string;
  branch: string;
  semester: number;
  section: string;
  fee_category: string;
  total_amount: number;
  paid_amount: number;
  due_date: string;
  status: 'Paid' | 'Partial' | 'Overdue';
  receipt_ref: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  user_role: string;
  user_id: number | null;
  type: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface DashboardSummary {
  metrics: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number;
    totalCourses: number;
    attendanceRate: number;
    todayPresent: number;
    todayTotalAtt: number;
    pendingComplaints: number;
    activePolls: number;
    feeCollected: number;
    feePending: number;
  };
  notices: Notice[];
  recentAudit: AttendanceAuditEntry[];
  studentOverview: {
    student: Student;
    attendancePct: number;
    totalSessions: number;
    presentSessions: number;
    marks: MarkRecord[];
  } | null;
}
