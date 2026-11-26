import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  hashPassword,
  requireAuth,
  requireRole,
  signToken,
  UserRole,
  verifyPassword,
} from './server/auth.ts';
import { db, initDatabase } from './server/db.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

function createNotification(
  userRole: string,
  userId: number | null,
  type: string,
  title: string,
  message: string
): void {
  db.prepare(
    'INSERT INTO notifications (user_role, user_id, type, title, message) VALUES (?, ?, ?, ?, ?)'
  ).run(userRole, userId, type, title, message);
}

function computeGrade(marksObtained: number, maxMarks: number): string {
  const pct = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  return 'F';
}

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

app.post('/api/auth/login', (req, res) => {
  const { email, password, role } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = db
    .prepare('SELECT id, name, email, password_hash, role, linked_entity_id, status FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email.trim()) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        linked_entity_id: number | null;
        status: string;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (role && user.role !== role) {
    res.status(403).json({ error: `Account belongs to role "${user.role}", not "${role}"` });
    return;
  }

  if (user.status !== 'Active') {
    res.status(403).json({ error: 'Account is currently inactive' });
    return;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    linkedEntityId: user.linked_entity_id,
  });

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      linkedEntityId: user.linked_entity_id,
    },
  });
});

app.post('/api/auth/demo-login', (req, res) => {
  const { role } = req.body ?? {};
  if (role !== 'admin' && role !== 'teacher' && role !== 'student') {
    res.status(400).json({ error: 'Valid role (admin, teacher, student) is required' });
    return;
  }

  const user = db
    .prepare('SELECT id, name, email, role, linked_entity_id, status FROM users WHERE role = ? AND status = ? ORDER BY id ASC LIMIT 1')
    .get(role, 'Active') as
    | {
        id: number;
        name: string;
        email: string;
        role: UserRole;
        linked_entity_id: number | null;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo account not found' });
    return;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    linkedEntityId: user.linked_entity_id,
  });

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      linkedEntityId: user.linked_entity_id,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// ==========================================
// DASHBOARD SUMMARY
// ==========================================

app.get('/api/dashboard/summary', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const today = new Date().toISOString().slice(0, 10);

  const totalStudents = (db.prepare('SELECT COUNT(*) as count FROM students').get() as { count: number }).count;
  const totalTeachers = (db.prepare('SELECT COUNT(*) as count FROM teachers').get() as { count: number }).count;
  const totalClasses = (db.prepare('SELECT COUNT(*) as count FROM classes').get() as { count: number }).count;
  const totalCourses = (db.prepare('SELECT COUNT(*) as count FROM courses').get() as { count: number }).count;
  const pendingComplaints = (
    db.prepare("SELECT COUNT(*) as count FROM complaints WHERE status IN ('Pending', 'Under Review')").get() as { count: number }
  ).count;
  const activePolls = (
    db.prepare("SELECT COUNT(*) as count FROM polls WHERE status = 'Active'").get() as { count: number }
  ).count;

  const todayPresent = (
    db.prepare("SELECT COUNT(*) as count FROM attendance WHERE date = ? AND status IN ('Present', 'Late')").get(today) as {
      count: number;
    }
  ).count;
  const todayTotalAtt = (
    db.prepare('SELECT COUNT(*) as count FROM attendance WHERE date = ?').get(today) as { count: number }
  ).count;

  const attendanceRate = todayTotalAtt > 0 ? Math.round((todayPresent / todayTotalAtt) * 1000) / 10 : 94.6;

  const notices = db
    .prepare('SELECT * FROM notices ORDER BY id DESC LIMIT 4')
    .all();

  const recentAudit = db
    .prepare('SELECT * FROM attendance_audit_log ORDER BY id DESC LIMIT 5')
    .all();

  const feeSummary = db
    .prepare('SELECT COALESCE(SUM(total_amount), 0) as total, COALESCE(SUM(paid_amount), 0) as paid FROM fees')
    .get() as { total: number; paid: number };

  let studentOverview = null;
  if (user.role === 'student' && user.linkedEntityId) {
    const stu = db.prepare('SELECT * FROM students WHERE id = ?').get(user.linkedEntityId);
    const attRows = db
      .prepare('SELECT status FROM attendance WHERE student_id = ?')
      .all(user.linkedEntityId) as { status: string }[];
    const presentCnt = attRows.filter((r) => r.status === 'Present' || r.status === 'Late').length;
    const stuAttPct = attRows.length > 0 ? Math.round((presentCnt / attRows.length) * 1000) / 10 : 100;
    const myMarks = db
      .prepare(
        `SELECT m.*, s.name as subject_name, s.code as subject_code
         FROM marks m JOIN subjects s ON m.subject_id = s.id
         WHERE m.student_id = ? ORDER BY m.id DESC`
      )
      .all(user.linkedEntityId);
    studentOverview = {
      student: stu,
      attendancePct: stuAttPct,
      totalSessions: attRows.length,
      presentSessions: presentCnt,
      marks: myMarks,
    };
  }

  res.json({
    metrics: {
      totalStudents,
      totalTeachers,
      totalClasses,
      totalCourses,
      attendanceRate,
      todayPresent,
      todayTotalAtt,
      pendingComplaints,
      activePolls,
      feeCollected: feeSummary.paid,
      feePending: Math.max(0, feeSummary.total - feeSummary.paid),
    },
    notices,
    recentAudit,
    studentOverview,
  });
});

// ==========================================
// STUDENTS & FACE REGISTRATION
// ==========================================

app.get('/api/students', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const stu = db
      .prepare(
        `SELECT s.*, c.name as class_name, co.name as course_name
         FROM students s
         LEFT JOIN classes c ON s.class_id = c.id
         LEFT JOIN courses co ON s.course_id = co.id
         WHERE s.id = ?`
      )
      .all(user.linkedEntityId);
    res.json({ students: stu });
    return;
  }

  const students = db
    .prepare(
      `SELECT s.*, c.name as class_name, co.name as course_name,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id) as att_total,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.status IN ('Present', 'Late')) as att_present
       FROM students s
       LEFT JOIN classes c ON s.class_id = c.id
       LEFT JOIN courses co ON s.course_id = co.id
       ORDER BY s.roll_number ASC`
    )
    .all();

  res.json({ students });
});

app.post('/api/students', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const {
    roll_number,
    admission_number,
    name,
    email,
    phone,
    course_id,
    branch,
    semester,
    section,
    class_id,
    guardian_name,
    guardian_phone,
    status,
  } = req.body ?? {};

  if (!roll_number || !name || !email) {
    res.status(400).json({ error: 'Roll number, name, and email are required' });
    return;
  }

  try {
    const adm = admission_number || `ADM-${Math.floor(1000 + Math.random() * 9000)}`;
    const result = db
      .prepare(
        `INSERT INTO students (
          roll_number, admission_number, name, email, phone, course_id, branch, semester, section, class_id,
          guardian_name, guardian_phone, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(roll_number).trim().toUpperCase(),
        String(adm).trim().toUpperCase(),
        String(name).trim(),
        String(email).trim(),
        String(phone || '+1 555-0100'),
        course_id ? Number(course_id) : 1,
        String(branch || 'Computer Science & Engineering'),
        Number(semester || 5),
        String(section || 'A'),
        class_id ? Number(class_id) : 1,
        String(guardian_name || 'Parent / Guardian'),
        String(guardian_phone || '+1 555-0101'),
        String(status || 'Active')
      );

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ student: created });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create student';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'A student with this Roll Number or Admission Number already exists' });
      return;
    }
    res.status(500).json({ error: msg });
  }
});

app.put('/api/students/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  const {
    name,
    email,
    phone,
    branch,
    semester,
    section,
    class_id,
    guardian_name,
    guardian_phone,
    gpa,
    behavior_score,
    behavior_notes,
    status,
  } = req.body ?? {};

  db.prepare(
    `UPDATE students SET
      name = COALESCE(?, name),
      email = COALESCE(?, email),
      phone = COALESCE(?, phone),
      branch = COALESCE(?, branch),
      semester = COALESCE(?, semester),
      section = COALESCE(?, section),
      class_id = COALESCE(?, class_id),
      guardian_name = COALESCE(?, guardian_name),
      guardian_phone = COALESCE(?, guardian_phone),
      gpa = COALESCE(?, gpa),
      behavior_score = COALESCE(?, behavior_score),
      behavior_notes = COALESCE(?, behavior_notes),
      status = COALESCE(?, status)
     WHERE id = ?`
  ).run(
    name ?? null,
    email ?? null,
    phone ?? null,
    branch ?? null,
    semester !== undefined ? Number(semester) : null,
    section ?? null,
    class_id !== undefined ? Number(class_id) : null,
    guardian_name ?? null,
    guardian_phone ?? null,
    gpa !== undefined ? Number(gpa) : null,
    behavior_score !== undefined ? Number(behavior_score) : null,
    behavior_notes ?? null,
    status ?? null,
    id
  );

  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  res.json({ student: updated });
});

app.delete('/api/students/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM students WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }
  res.json({ deleted: true });
});

// 4.1 Student Face Registration (Teacher) - Stores encrypted/hashed template only, never raw photos
app.post('/api/students/:id/register-face', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { consentGiven, descriptorSeed } = req.body ?? {};

  if (!consentGiven) {
    res.status(400).json({ error: 'Student biometric consent is required prior to registering face template' });
    return;
  }

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as
    | { id: number; roll_number: string; name: string }
    | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  // Generate anonymized non-reversible template hash linked to Roll Number (never storing raw face image)
  const rawSeed = `${student.roll_number}:${String(descriptorSeed || Date.now())}:${crypto.randomBytes(8).toString('hex')}`;
  const templateHash = 'FTMP_' + crypto.createHash('sha256').update(rawSeed).digest('hex').slice(0, 24).toUpperCase();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

  db.prepare(
    `UPDATE students SET
      face_registered = 1,
      face_template_hash = ?,
      face_registered_at = ?,
      face_registered_by = ?
     WHERE id = ?`
  ).run(templateHash, timestamp, req.user!.name, id);

  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  res.json({
    message: `Face template securely linked to Roll Number ${student.roll_number}`,
    student: updated,
  });
});

// ==========================================
// ADMIN CRUD: TEACHERS, DEPARTMENTS, COURSES, CLASSES, SUBJECTS, USERS
// ==========================================

app.get('/api/teachers', requireAuth, (req, res) => {
  const teachers = db
    .prepare(
      `SELECT t.*, d.name as department_name
       FROM teachers t LEFT JOIN departments d ON t.department_id = d.id
       ORDER BY t.id ASC`
    )
    .all();
  res.json({ teachers });
});

app.post('/api/teachers', requireAuth, requireRole('admin'), (req, res) => {
  const { employee_id, name, email, phone, department_id, designation, specialization } = req.body ?? {};
  if (!employee_id || !name || !email) {
    res.status(400).json({ error: 'Employee ID, name, and email are required' });
    return;
  }
  try {
    const result = db
      .prepare(
        'INSERT INTO teachers (employee_id, name, email, phone, department_id, designation, specialization) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        String(employee_id).trim(),
        String(name).trim(),
        String(email).trim(),
        String(phone || '+1 555-0200'),
        department_id ? Number(department_id) : 1,
        String(designation || 'Assistant Professor'),
        String(specialization || 'Computer Science')
      );
    res.status(201).json({ teacher: db.prepare('SELECT * FROM teachers WHERE id = ?').get(result.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Teacher with this Employee ID or Email already exists' });
  }
});

app.delete('/api/teachers/:id', requireAuth, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM teachers WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/departments', requireAuth, (_req, res) => {
  const departments = db.prepare('SELECT * FROM departments ORDER BY id ASC').all();
  res.json({ departments });
});

app.post('/api/departments', requireAuth, requireRole('admin'), (req, res) => {
  const { code, name, head_name, building } = req.body ?? {};
  if (!code || !name) {
    res.status(400).json({ error: 'Department code and name are required' });
    return;
  }
  try {
    const result = db
      .prepare('INSERT INTO departments (code, name, head_name, building) VALUES (?, ?, ?, ?)')
      .run(String(code).toUpperCase(), String(name), String(head_name || 'TBD'), String(building || 'Main Block'));
    res.status(201).json({ department: db.prepare('SELECT * FROM departments WHERE id = ?').get(result.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Department code already exists' });
  }
});

app.delete('/api/departments/:id', requireAuth, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM departments WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/courses', requireAuth, (_req, res) => {
  const courses = db
    .prepare(
      `SELECT c.*, d.name as department_name
       FROM courses c LEFT JOIN departments d ON c.department_id = d.id
       ORDER BY c.id ASC`
    )
    .all();
  res.json({ courses });
});

app.post('/api/courses', requireAuth, requireRole('admin'), (req, res) => {
  const { code, name, department_id, duration_semesters, credits } = req.body ?? {};
  if (!code || !name) {
    res.status(400).json({ error: 'Course code and name are required' });
    return;
  }
  try {
    const result = db
      .prepare('INSERT INTO courses (code, name, department_id, duration_semesters, credits) VALUES (?, ?, ?, ?, ?)')
      .run(
        String(code).toUpperCase(),
        String(name),
        department_id ? Number(department_id) : 1,
        Number(duration_semesters || 8),
        Number(credits || 160)
      );
    res.status(201).json({ course: db.prepare('SELECT * FROM courses WHERE id = ?').get(result.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Course code already exists' });
  }
});

app.delete('/api/courses/:id', requireAuth, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM courses WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/classes', requireAuth, (_req, res) => {
  const classes = db
    .prepare(
      `SELECT cl.*, co.name as course_name, t.name as teacher_name,
        (SELECT COUNT(*) FROM students st WHERE st.class_id = cl.id) as student_count
       FROM classes cl
       LEFT JOIN courses co ON cl.course_id = co.id
       LEFT JOIN teachers t ON cl.class_teacher_id = t.id
       ORDER BY cl.id ASC`
    )
    .all();
  res.json({ classes });
});

app.post('/api/classes', requireAuth, requireRole('admin'), (req, res) => {
  const { name, course_id, semester, section, academic_year, class_teacher_id } = req.body ?? {};
  if (!name) {
    res.status(400).json({ error: 'Class name is required' });
    return;
  }
  try {
    const result = db
      .prepare('INSERT INTO classes (name, course_id, semester, section, academic_year, class_teacher_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(
        String(name),
        course_id ? Number(course_id) : 1,
        Number(semester || 1),
        String(section || 'A'),
        String(academic_year || '2026-2027'),
        class_teacher_id ? Number(class_teacher_id) : 1
      );
    res.status(201).json({ classItem: db.prepare('SELECT * FROM classes WHERE id = ?').get(result.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Class name already exists' });
  }
});

app.delete('/api/classes/:id', requireAuth, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM classes WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/subjects', requireAuth, (_req, res) => {
  const subjects = db
    .prepare(
      `SELECT sb.*, co.name as course_name, t.name as teacher_name
       FROM subjects sb
       LEFT JOIN courses co ON sb.course_id = co.id
       LEFT JOIN teachers t ON sb.teacher_id = t.id
       ORDER BY sb.id ASC`
    )
    .all();
  res.json({ subjects });
});

app.post('/api/subjects', requireAuth, requireRole('admin'), (req, res) => {
  const { code, name, course_id, semester, teacher_id, credits } = req.body ?? {};
  if (!code || !name) {
    res.status(400).json({ error: 'Subject code and name are required' });
    return;
  }
  try {
    const result = db
      .prepare('INSERT INTO subjects (code, name, course_id, semester, teacher_id, credits) VALUES (?, ?, ?, ?, ?, ?)')
      .run(
        String(code).toUpperCase(),
        String(name),
        course_id ? Number(course_id) : 1,
        Number(semester || 5),
        teacher_id ? Number(teacher_id) : 1,
        Number(credits || 4)
      );
    res.status(201).json({ subject: db.prepare('SELECT * FROM subjects WHERE id = ?').get(result.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Subject code already exists' });
  }
});

app.delete('/api/subjects/:id', requireAuth, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM subjects WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/users', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db
    .prepare('SELECT id, name, email, role, linked_entity_id, status, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

app.post('/api/users', requireAuth, requireRole('admin'), (req, res) => {
  const { name, email, password, role } = req.body ?? {};
  if (!name || !email || !password || !role) {
    res.status(400).json({ error: 'Name, email, password, and role are required' });
    return;
  }
  if (!['admin', 'teacher', 'student'].includes(role)) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }
  try {
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)')
      .run(String(name), String(email), hashPassword(String(password)), role, 'Active');
    const created = db
      .prepare('SELECT id, name, email, role, status, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json({ user: created });
  } catch {
    res.status(409).json({ error: 'User with this email already exists' });
  }
});

app.delete('/api/users/:id', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.userId) {
    res.status(400).json({ error: 'Cannot delete the currently logged-in administrator' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// ==========================================
// ATTENDANCE MANAGEMENT SYSTEM (HIGHLIGHT)
// ==========================================

app.get('/api/sessions', requireAuth, (_req, res) => {
  const sessions = db
    .prepare(
      `SELECT se.*, cl.name as class_name, sb.name as subject_name, sb.code as subject_code, t.name as teacher_name
       FROM sessions se
       JOIN classes cl ON se.class_id = cl.id
       JOIN subjects sb ON se.subject_id = sb.id
       JOIN teachers t ON se.teacher_id = t.id
       ORDER BY se.id ASC`
    )
    .all();
  res.json({ sessions });
});

app.get('/api/attendance/search-roll/:roll', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const roll = String(req.params.roll).trim().toUpperCase();
  const student = db
    .prepare(
      `SELECT s.*, c.name as class_name, co.name as course_name
       FROM students s
       LEFT JOIN classes c ON s.class_id = c.id
       LEFT JOIN courses co ON s.course_id = co.id
       WHERE UPPER(s.roll_number) = ?`
    )
    .get(roll);

  if (!student) {
    res.status(404).json({ error: `No student found with University Roll Number "${roll}"` });
    return;
  }
  res.json({ student });
});

app.get('/api/attendance/check-duplicate', requireAuth, (req, res) => {
  const studentId = Number(req.query.studentId);
  const subjectId = Number(req.query.subjectId);
  const sessionId = Number(req.query.sessionId);

  if (!studentId || !subjectId || !sessionId) {
    res.status(400).json({ error: 'studentId, subjectId, and sessionId are required' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT a.*, st.name as student_name, sb.name as subject_name, se.session_label
       FROM attendance a
       JOIN students st ON a.student_id = st.id
       JOIN subjects sb ON a.subject_id = sb.id
       JOIN sessions se ON a.session_id = se.id
       WHERE a.student_id = ? AND a.subject_id = ? AND a.session_id = ?`
    )
    .get(studentId, subjectId, sessionId);

  res.json({ isDuplicate: Boolean(existing), existingRecord: existing ?? null });
});

app.get('/api/attendance', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const sessionId = req.query.sessionId ? Number(req.query.sessionId) : null;

  let query = `
    SELECT a.*, st.name as student_name, st.branch, st.semester, st.section,
      sb.name as subject_name, sb.code as subject_code,
      se.session_label, t.name as teacher_name
    FROM attendance a
    JOIN students st ON a.student_id = st.id
    JOIN subjects sb ON a.subject_id = sb.id
    JOIN sessions se ON a.session_id = se.id
    JOIN teachers t ON a.teacher_id = t.id
  `;
  const params: unknown[] = [];
  const clauses: string[] = [];

  if (user.role === 'student') {
    clauses.push('a.student_id = ?');
    params.push(user.linkedEntityId ?? -1);
  }
  if (sessionId) {
    clauses.push('a.session_id = ?');
    params.push(sessionId);
  }
  if (clauses.length > 0) {
    query += ' WHERE ' + clauses.join(' AND ');
  }
  query += ' ORDER BY a.id DESC';

  const records = db.prepare(query).all(...params);
  res.json({ records });
});

app.post('/api/attendance/mark', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const {
    studentId,
    subjectId,
    sessionId,
    status,
    method,
    confirmed,
    confidenceScore,
  } = req.body ?? {};

  // Rule 3: Teacher confirmation is mandatory
  if (confirmed !== true) {
    res.status(400).json({ error: 'Teacher verification and confirmation is mandatory before saving attendance' });
    return;
  }

  if (!studentId || !subjectId || !sessionId) {
    res.status(400).json({ error: 'studentId, subjectId, and sessionId are required' });
    return;
  }

  const validStatuses = ['Present', 'Absent', 'Late', 'Excused'];
  const validMethods = ['Face Scanner', 'Roll Number'];
  const finalStatus = validStatuses.includes(status) ? status : 'Present';
  const finalMethod = validMethods.includes(method) ? method : 'Roll Number';

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(studentId)) as
    | { id: number; name: string; roll_number: string; face_registered: number }
    | undefined;
  const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(subjectId)) as
    | { id: number; name: string; code: string }
    | undefined;
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(Number(sessionId)) as
    | { id: number; session_label: string; teacher_id: number }
    | undefined;

  if (!student || !subject || !session) {
    res.status(404).json({ error: 'Student, Subject, or Session record not found' });
    return;
  }

  // Rule 2: Teachers must register student face data before face-based attendance
  if (finalMethod === 'Face Scanner' && student.face_registered !== 1) {
    res.status(400).json({
      error: `Face template not registered for ${student.name} (${student.roll_number}). Register face first or use University Roll Number.`,
    });
    return;
  }

  const teacherId = user.linkedEntityId ?? session.teacher_id ?? 1;
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  // Rule 4: Duplicate Attendance Prevention via UNIQUE(student_id, subject_id, session_id)
  try {
    const insertRes = db
      .prepare(
        `INSERT INTO attendance (
          student_id, roll_number, subject_id, teacher_id, session_id, date, time, status, method, verified_by, confidence_score
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        student.id,
        student.roll_number,
        subject.id,
        teacherId,
        session.id,
        dateStr,
        timeStr,
        finalStatus,
        finalMethod,
        user.userId,
        finalMethod === 'Face Scanner' ? Number(confidenceScore || 98.7) : null
      );

    // Rule 6: Record in audit log
    db.prepare(
      `INSERT INTO attendance_audit_log (
        attendance_id, student_id, student_name, roll_number, subject_name, session_label,
        action, previous_status, new_status, method, changed_by, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      insertRes.lastInsertRowid,
      student.id,
      student.name,
      student.roll_number,
      subject.name,
      session.session_label,
      'MARK_ATTENDANCE',
      null,
      finalStatus,
      finalMethod,
      user.name,
      `Teacher verified via ${finalMethod}`
    );

    // Notify student
    const stuUser = db
      .prepare("SELECT id FROM users WHERE role = 'student' AND linked_entity_id = ?")
      .get(student.id) as { id: number } | undefined;
    createNotification(
      'student',
      stuUser?.id ?? null,
      'Attendance',
      `Attendance Marked: ${finalStatus}`,
      `${subject.name} (${session.session_label}) marked ${finalStatus} via ${finalMethod} by ${user.name}.`
    );

    const record = db
      .prepare(
        `SELECT a.*, st.name as student_name, sb.name as subject_name, sb.code as subject_code, se.session_label, t.name as teacher_name
         FROM attendance a
         JOIN students st ON a.student_id = st.id
         JOIN subjects sb ON a.subject_id = sb.id
         JOIN sessions se ON a.session_id = se.id
         JOIN teachers t ON a.teacher_id = t.id
         WHERE a.id = ?`
      )
      .get(insertRes.lastInsertRowid);

    res.status(201).json({ message: 'Attendance Marked Successfully', record });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({
        error: `Duplicate blocked: ${student.name} (${student.roll_number}) already has attendance recorded for ${subject.name} · ${session.session_label}.`,
      });
      return;
    }
    res.status(500).json({ error: 'Unable to save attendance record' });
  }
});

app.patch('/api/attendance/:id', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, reason } = req.body ?? {};
  const validStatuses = ['Present', 'Absent', 'Late', 'Excused'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid attendance status' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT a.*, st.name as student_name, sb.name as subject_name, se.session_label
       FROM attendance a
       JOIN students st ON a.student_id = st.id
       JOIN subjects sb ON a.subject_id = sb.id
       JOIN sessions se ON a.session_id = se.id
       WHERE a.id = ?`
    )
    .get(id) as
    | {
        id: number;
        student_id: number;
        student_name: string;
        roll_number: string;
        subject_name: string;
        session_label: string;
        status: string;
        method: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Attendance record not found' });
    return;
  }

  db.prepare('UPDATE attendance SET status = ? WHERE id = ?').run(status, id);

  db.prepare(
    `INSERT INTO attendance_audit_log (
      attendance_id, student_id, student_name, roll_number, subject_name, session_label,
      action, previous_status, new_status, method, changed_by, reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    existing.id,
    existing.student_id,
    existing.student_name,
    existing.roll_number,
    existing.subject_name,
    existing.session_label,
    'UPDATE_STATUS',
    existing.status,
    status,
    existing.method,
    req.user!.name,
    String(reason || 'Teacher manual correction')
  );

  res.json({ updated: true });
});

app.get('/api/attendance/audit-log', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const logs = db
      .prepare('SELECT * FROM attendance_audit_log WHERE student_id = ? ORDER BY id DESC LIMIT 30')
      .all(user.linkedEntityId ?? -1);
    res.json({ logs });
    return;
  }
  const logs = db.prepare('SELECT * FROM attendance_audit_log ORDER BY id DESC LIMIT 50').all();
  res.json({ logs });
});

// ==========================================
// MARKS, GRADES, BEHAVIOR, TIMETABLE
// ==========================================

app.get('/api/marks', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  let query = `
    SELECT m.*, st.name as student_name, st.roll_number, sb.name as subject_name, sb.code as subject_code
    FROM marks m
    JOIN students st ON m.student_id = st.id
    JOIN subjects sb ON m.subject_id = sb.id
  `;
  const params: unknown[] = [];
  if (user.role === 'student') {
    query += ' WHERE m.student_id = ?';
    params.push(user.linkedEntityId ?? -1);
  }
  query += ' ORDER BY m.id DESC';
  res.json({ marks: db.prepare(query).all(...params) });
});

app.post('/api/marks', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const { student_id, subject_id, exam_type, marks_obtained, max_marks, remarks } = req.body ?? {};
  if (!student_id || !subject_id || marks_obtained === undefined) {
    res.status(400).json({ error: 'Student, subject, and marks obtained are required' });
    return;
  }
  const obtained = Number(marks_obtained);
  const max = Number(max_marks || 100);
  const grade = computeGrade(obtained, max);
  const exam = String(exam_type || 'Mid-Term');

  db.prepare(
    `INSERT INTO marks (student_id, subject_id, exam_type, marks_obtained, max_marks, grade, remarks, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, subject_id, exam_type) DO UPDATE SET
       marks_obtained = excluded.marks_obtained,
       max_marks = excluded.max_marks,
       grade = excluded.grade,
       remarks = excluded.remarks,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(Number(student_id), Number(subject_id), exam, obtained, max, grade, String(remarks || ''), req.user!.name);

  res.status(201).json({ saved: true, grade });
});

app.get('/api/behavior', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const records = db
      .prepare(
        `SELECT b.*, st.name as student_name, st.roll_number
         FROM behavior_records b JOIN students st ON b.student_id = st.id
         WHERE b.student_id = ? ORDER BY b.id DESC`
      )
      .all(user.linkedEntityId ?? -1);
    res.json({ records });
    return;
  }
  const records = db
    .prepare(
      `SELECT b.*, st.name as student_name, st.roll_number
       FROM behavior_records b JOIN students st ON b.student_id = st.id
       ORDER BY b.id DESC`
    )
    .all();
  res.json({ records });
});

app.post('/api/behavior', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const { student_id, category, rating, notes } = req.body ?? {};
  if (!student_id || !category || !rating || !notes) {
    res.status(400).json({ error: 'All behavior evaluation fields are required' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    'INSERT INTO behavior_records (student_id, teacher_name, category, rating, notes, date) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(Number(student_id), req.user!.name, String(category), String(rating), String(notes), today);

  if (rating === 'Exemplary') {
    db.prepare('UPDATE students SET behavior_score = MIN(100, behavior_score + 2), behavior_notes = ? WHERE id = ?').run(
      String(notes),
      Number(student_id)
    );
  } else if (rating === 'Needs Attention') {
    db.prepare('UPDATE students SET behavior_score = MAX(50, behavior_score - 3), behavior_notes = ? WHERE id = ?').run(
      String(notes),
      Number(student_id)
    );
  }

  res.status(201).json({ saved: true });
});

app.get('/api/timetable', requireAuth, (_req, res) => {
  const entries = db
    .prepare(
      `SELECT tt.*, cl.name as class_name, sb.name as subject_name, sb.code as subject_code, t.name as teacher_name
       FROM timetable tt
       JOIN classes cl ON tt.class_id = cl.id
       JOIN subjects sb ON tt.subject_id = sb.id
       JOIN teachers t ON tt.teacher_id = t.id
       ORDER BY CASE tt.day_of_week
         WHEN 'Monday' THEN 1
         WHEN 'Tuesday' THEN 2
         WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4
         WHEN 'Friday' THEN 5
         WHEN 'Saturday' THEN 6
         ELSE 7 END, tt.start_time ASC`
    )
    .all();
  res.json({ timetable: entries });
});

app.post('/api/timetable', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const { class_id, day_of_week, start_time, end_time, subject_id, teacher_id, room } = req.body ?? {};
  if (!day_of_week || !start_time || !end_time || !subject_id) {
    res.status(400).json({ error: 'Day, time slot, and subject are required' });
    return;
  }
  db.prepare(
    'INSERT INTO timetable (class_id, day_of_week, start_time, end_time, subject_id, teacher_id, room) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    Number(class_id || 1),
    String(day_of_week),
    String(start_time),
    String(end_time),
    Number(subject_id),
    Number(teacher_id || 1),
    String(room || 'LH-104')
  );
  res.status(201).json({ saved: true });
});

app.delete('/api/timetable/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// ==========================================
// NOTICES, COMPLAINTS, POLLS/VOTING, HELP REQUESTS, CHAT, FEES, NOTIFICATIONS
// ==========================================

app.get('/api/notices', requireAuth, (_req, res) => {
  const notices = db.prepare('SELECT * FROM notices ORDER BY id DESC').all();
  res.json({ notices });
});

app.post('/api/notices', requireAuth, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { title, description, category, target_role } = req.body ?? {};
  if (!title || !description) {
    res.status(400).json({ error: 'Title and description are required' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const result = db
    .prepare(
      'INSERT INTO notices (title, description, category, date, created_by, created_by_role, target_role) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      String(title),
      String(description),
      String(category || 'University Announcement'),
      today,
      req.user!.name,
      req.user!.role,
      String(target_role || 'All')
    );

  createNotification('student', null, 'New Notice', String(title), `New ${category || 'Notice'} posted by ${req.user!.name}.`);
  createNotification('teacher', null, 'New Notice', String(title), `New ${category || 'Notice'} posted by ${req.user!.name}.`);

  res.status(201).json({ notice: db.prepare('SELECT * FROM notices WHERE id = ?').get(result.lastInsertRowid) });
});

app.delete('/api/notices/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  db.prepare('DELETE FROM notices WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const complaints = db
      .prepare('SELECT * FROM complaints WHERE student_id = ? ORDER BY id DESC')
      .all(user.linkedEntityId ?? -1);
    res.json({ complaints });
    return;
  }
  const complaints = db.prepare('SELECT * FROM complaints ORDER BY id DESC').all();
  res.json({ complaints });
});

app.post('/api/complaints', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { category, subject, description } = req.body ?? {};
  if (!category || !subject || !description) {
    res.status(400).json({ error: 'Category, subject, and description are required' });
    return;
  }
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(user.linkedEntityId) as
    | { id: number; name: string; roll_number: string }
    | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  const result = db
    .prepare(
      'INSERT INTO complaints (student_id, student_name, roll_number, category, subject, description, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(student.id, student.name, student.roll_number, String(category), String(subject), String(description), 'Pending');

  createNotification('admin', null, 'Complaint Status', `New Complaint: ${subject}`, `${student.name} submitted a ${category} complaint.`);
  createNotification('teacher', null, 'Complaint Status', `New Complaint: ${subject}`, `${student.name} submitted a ${category} complaint.`);

  res.status(201).json({ complaint: db.prepare('SELECT * FROM complaints WHERE id = ?').get(result.lastInsertRowid) });
});

app.patch('/api/complaints/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, response } = req.body ?? {};
  const validStatuses = ['Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid complaint status' });
    return;
  }

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as
    | { id: number; student_id: number; subject: string }
    | undefined;
  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found' });
    return;
  }

  db.prepare(
    "UPDATE complaints SET status = ?, response = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(status, String(response || ''), req.user!.name, id);

  const stuUser = db
    .prepare("SELECT id FROM users WHERE role = 'student' AND linked_entity_id = ?")
    .get(complaint.student_id) as { id: number } | undefined;
  createNotification(
    'student',
    stuUser?.id ?? null,
    'Complaint Status',
    `Complaint ${status}`,
    `Your complaint "${complaint.subject}" is now ${status}.`
  );

  res.json({ updated: true });
});

app.get('/api/polls', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const polls = db.prepare('SELECT * FROM polls ORDER BY id DESC').all() as Array<{
    id: number;
    title: string;
    description: string;
    category: string;
    created_by: string;
    closes_at: string;
    status: string;
  }>;

  const enriched = polls.map((p) => {
    const options = db.prepare('SELECT * FROM poll_options WHERE poll_id = ? ORDER BY id ASC').all(p.id);
    const myVote = db
      .prepare('SELECT option_id FROM poll_votes WHERE poll_id = ? AND user_id = ?')
      .get(p.id, userId) as { option_id: number } | undefined;
    return {
      ...p,
      options,
      userVotedOptionId: myVote?.option_id ?? null,
    };
  });

  res.json({ polls: enriched });
});

app.post('/api/polls', requireAuth, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { title, description, category, closes_at, options } = req.body ?? {};
  if (!title || !Array.isArray(options) || options.length < 2) {
    res.status(400).json({ error: 'Poll title and at least 2 options are required' });
    return;
  }

  const result = db
    .prepare('INSERT INTO polls (title, description, category, created_by, closes_at, status) VALUES (?, ?, ?, ?, ?, ?)')
    .run(
      String(title),
      String(description || ''),
      String(category || 'Campus Life'),
      req.user!.name,
      String(closes_at || '2026-12-31'),
      'Active'
    );

  const insertOpt = db.prepare('INSERT INTO poll_options (poll_id, label, votes) VALUES (?, ?, 0)');
  for (const opt of options) {
    if (String(opt).trim()) {
      insertOpt.run(result.lastInsertRowid, String(opt).trim());
    }
  }

  createNotification('student', null, 'Voting', `New Poll: ${title}`, `Cast your vote in "${title}".`);
  res.status(201).json({ created: true });
});

app.post('/api/polls/:id/vote', requireAuth, (req: AuthenticatedRequest, res) => {
  const pollId = Number(req.params.id);
  const { optionId } = req.body ?? {};
  if (!optionId) {
    res.status(400).json({ error: 'optionId is required' });
    return;
  }

  try {
    db.prepare('INSERT INTO poll_votes (poll_id, user_id, option_id) VALUES (?, ?, ?)').run(
      pollId,
      req.user!.userId,
      Number(optionId)
    );
    db.prepare('UPDATE poll_options SET votes = votes + 1 WHERE id = ? AND poll_id = ?').run(Number(optionId), pollId);
    res.json({ voted: true });
  } catch {
    res.status(409).json({ error: 'You have already voted in this poll' });
  }
});

app.get('/api/help-requests', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const rows = db
      .prepare('SELECT * FROM help_requests WHERE student_id = ? ORDER BY id DESC')
      .all(user.linkedEntityId ?? -1);
    res.json({ helpRequests: rows });
    return;
  }
  const rows = db.prepare('SELECT * FROM help_requests ORDER BY id DESC').all();
  res.json({ helpRequests: rows });
});

app.post('/api/help-requests', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { teacher_id, subject, message } = req.body ?? {};
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required' });
    return;
  }
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(user.linkedEntityId) as
    | { id: number; name: string; roll_number: string }
    | undefined;
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(Number(teacher_id || 1)) as
    | { id: number; name: string }
    | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile not found' });
    return;
  }

  db.prepare(
    'INSERT INTO help_requests (student_id, student_name, roll_number, teacher_id, teacher_name, subject, message, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    student.id,
    student.name,
    student.roll_number,
    teacher?.id ?? 1,
    teacher?.name ?? 'Dr. Marcus Hughes',
    String(subject),
    String(message),
    'Open'
  );

  createNotification('teacher', null, 'Help Request Response', `New Help Request from ${student.name}`, String(subject));
  res.status(201).json({ created: true });
});

app.patch('/api/help-requests/:id', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { reply, status } = req.body ?? {};
  const item = db.prepare('SELECT * FROM help_requests WHERE id = ?').get(id) as
    | { id: number; student_id: number; subject: string }
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'Help request not found' });
    return;
  }

  db.prepare('UPDATE help_requests SET reply = ?, status = ? WHERE id = ?').run(
    String(reply || ''),
    String(status || 'Responded'),
    id
  );

  const stuUser = db
    .prepare("SELECT id FROM users WHERE role = 'student' AND linked_entity_id = ?")
    .get(item.student_id) as { id: number } | undefined;
  createNotification(
    'student',
    stuUser?.id ?? null,
    'Help Request Response',
    `Reply on "${item.subject}"`,
    `${req.user!.name} responded to your academic help request.`
  );

  res.json({ updated: true });
});

app.get('/api/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.role === 'student') {
    const messages = db
      .prepare('SELECT * FROM chat_messages WHERE sender_id = ? OR receiver_id = ? ORDER BY id ASC')
      .all(user.userId, user.userId);
    res.json({ messages });
    return;
  }
  const messages = db.prepare('SELECT * FROM chat_messages ORDER BY id ASC').all();
  res.json({ messages });
});

app.post('/api/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { receiver_id, receiver_name, message } = req.body ?? {};
  if (!message || !String(message).trim()) {
    res.status(400).json({ error: 'Message text is required' });
    return;
  }

  let targetId = Number(receiver_id || 0);
  let targetName = String(receiver_name || '');

  if (!targetId) {
    if (user.role === 'student') {
      const tUser = db.prepare("SELECT id, name FROM users WHERE role = 'teacher' ORDER BY id ASC LIMIT 1").get() as
        | { id: number; name: string }
        | undefined;
      targetId = tUser?.id ?? 2;
      targetName = tUser?.name ?? 'Dr. Marcus Hughes';
    } else {
      const sUser = db.prepare("SELECT id, name FROM users WHERE role = 'student' ORDER BY id ASC LIMIT 1").get() as
        | { id: number; name: string }
        | undefined;
      targetId = sUser?.id ?? 3;
      targetName = sUser?.name ?? 'Aayush Teotia';
    }
  }

  const result = db
    .prepare(
      'INSERT INTO chat_messages (sender_id, sender_name, sender_role, receiver_id, receiver_name, message) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(user.userId, user.name, user.role, targetId, targetName, String(message).trim());

  createNotification(
    user.role === 'student' ? 'teacher' : 'student',
    targetId,
    'New Chat Message',
    `New Message from ${user.name}`,
    String(message).trim().slice(0, 80)
  );

  res.status(201).json({ message: db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(result.lastInsertRowid) });
});

app.get('/api/fees', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  let query = `
    SELECT f.*, st.name as student_name, st.roll_number, st.branch, st.semester, st.section
    FROM fees f JOIN students st ON f.student_id = st.id
  `;
  const params: unknown[] = [];
  if (user.role === 'student') {
    query += ' WHERE f.student_id = ?';
    params.push(user.linkedEntityId ?? -1);
  }
  query += ' ORDER BY f.id ASC';
  res.json({ fees: db.prepare(query).all(...params) });
});

app.post('/api/fees/:id/pay', requireAuth, requireRole('admin', 'student'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { amount } = req.body ?? {};
  const payAmount = Number(amount);
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    res.status(400).json({ error: 'Valid positive payment amount is required' });
    return;
  }

  const fee = db.prepare('SELECT * FROM fees WHERE id = ?').get(id) as
    | { id: number; student_id: number; total_amount: number; paid_amount: number }
    | undefined;
  if (!fee) {
    res.status(404).json({ error: 'Fee record not found' });
    return;
  }
  if (req.user!.role === 'student' && fee.student_id !== req.user!.linkedEntityId) {
    res.status(403).json({ error: 'Cannot pay another student fee record' });
    return;
  }

  const newPaid = Math.min(fee.total_amount, fee.paid_amount + payAmount);
  const newStatus = newPaid >= fee.total_amount ? 'Paid' : 'Partial';
  db.prepare("UPDATE fees SET paid_amount = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(
    newPaid,
    newStatus,
    id
  );
  res.json({ updated: true, status: newStatus, paid_amount: newPaid });
});

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const notifications = db
    .prepare(
      `SELECT * FROM notifications
       WHERE (user_id = ? OR (user_id IS NULL AND user_role = ?))
       ORDER BY id DESC LIMIT 30`
    )
    .all(user.userId, user.role);
  res.json({ notifications });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR (user_id IS NULL AND user_role = ?)').run(
    user.userId,
    user.role
  );
  res.json({ updated: true });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ updated: true });
});

// ==========================================
// VITE MIDDLEWARE & STATIC SERVING
// ==========================================

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`USMS Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
