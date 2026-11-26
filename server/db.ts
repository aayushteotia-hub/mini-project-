import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';
import { hashPassword } from './auth.ts';

const dbPath = path.resolve(process.cwd(), 'usms.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      head_name TEXT NOT NULL,
      building TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      duration_semesters INTEGER NOT NULL DEFAULT 8,
      credits INTEGER NOT NULL DEFAULT 160
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      designation TEXT NOT NULL,
      specialization TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
      semester INTEGER NOT NULL,
      section TEXT NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2025-2026',
      class_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
      semester INTEGER NOT NULL,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      credits INTEGER NOT NULL DEFAULT 4
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roll_number TEXT NOT NULL UNIQUE,
      admission_number TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
      branch TEXT NOT NULL,
      semester INTEGER NOT NULL DEFAULT 5,
      section TEXT NOT NULL DEFAULT 'A',
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      gpa REAL NOT NULL DEFAULT 8.5,
      behavior_score INTEGER NOT NULL DEFAULT 92,
      behavior_notes TEXT NOT NULL DEFAULT 'Consistent participation and punctuality.',
      face_registered INTEGER NOT NULL DEFAULT 0,
      face_template_hash TEXT,
      face_registered_at TEXT,
      face_registered_by TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'student')),
      linked_entity_id INTEGER,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      session_label TEXT NOT NULL,
      session_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      room TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      roll_number TEXT NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late', 'Excused')),
      method TEXT NOT NULL CHECK(method IN ('Face Scanner', 'Roll Number')),
      verified_by INTEGER NOT NULL,
      confidence_score REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, session_id)
    );

    CREATE TABLE IF NOT EXISTS attendance_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_id INTEGER,
      student_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      roll_number TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      session_label TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      method TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      exam_type TEXT NOT NULL,
      marks_obtained REAL NOT NULL,
      max_marks REAL NOT NULL DEFAULT 100,
      grade TEXT NOT NULL,
      remarks TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, exam_type)
    );

    CREATE TABLE IF NOT EXISTS behavior_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      teacher_name TEXT NOT NULL,
      category TEXT NOT NULL,
      rating TEXT NOT NULL,
      notes TEXT NOT NULL,
      date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      day_of_week TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      room TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_by_role TEXT NOT NULL,
      target_role TEXT NOT NULL DEFAULT 'All'
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      roll_number TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      response TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      created_by TEXT NOT NULL,
      closes_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS poll_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      votes INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
      UNIQUE(poll_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS help_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      roll_number TEXT NOT NULL,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      teacher_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      reply TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      receiver_id INTEGER NOT NULL,
      receiver_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      fee_category TEXT NOT NULL,
      total_amount REAL NOT NULL,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Partial',
      receipt_ref TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_role TEXT NOT NULL,
      user_id INTEGER,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    seedDatabase();
  }
}

function makeTemplateHash(seed: string): string {
  return 'FTMP_' + crypto.createHash('sha256').update(seed).digest('hex').slice(0, 24).toUpperCase();
}

function seedDatabase(): void {
  const today = new Date().toISOString().slice(0, 10);

  // Departments
  const insertDept = db.prepare('INSERT INTO departments (code, name, head_name, building) VALUES (?, ?, ?, ?)');
  const cseDept = insertDept.run('CSE', 'Computer Science & Engineering', 'Dr. Marcus Hughes', 'Turing Block A').lastInsertRowid;
  const mathDept = insertDept.run('MATH', 'Applied Mathematics', 'Dr. Priya Sharma', 'Euler Science Wing').lastInsertRowid;
  const phyDept = insertDept.run('PHY', 'Physics & Electronics', 'Prof. Alan Vance', 'Newton Lab Center').lastInsertRowid;

  // Courses
  const insertCourse = db.prepare('INSERT INTO courses (code, name, department_id, duration_semesters, credits) VALUES (?, ?, ?, ?, ?)');
  const btechCse = insertCourse.run('BTECH-CSE', 'B.Tech Computer Science & Engineering', cseDept, 8, 160).lastInsertRowid;
  const bscMath = insertCourse.run('BSC-MATH', 'B.Sc Honours Mathematics', mathDept, 6, 120).lastInsertRowid;
  const btechEce = insertCourse.run('BTECH-ECE', 'B.Tech Electronics & Communication', phyDept, 8, 160).lastInsertRowid;

  // Teachers
  const insertTeacher = db.prepare('INSERT INTO teachers (employee_id, name, email, phone, department_id, designation, specialization, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const t1 = insertTeacher.run('FAC-101', 'Dr. Marcus Hughes', 'teacher@usms.edu', '+1 555-0201', cseDept, 'Associate Professor', 'Algorithms & Applied Mathematics', 'Active').lastInsertRowid;
  const t2 = insertTeacher.run('FAC-102', 'Prof. Alan Vance', 'alan.vance@usms.edu', '+1 555-0202', phyDept, 'Senior Lecturer', 'Quantum & Applied Physics', 'Active').lastInsertRowid;
  const t3 = insertTeacher.run('FAC-103', 'Dr. Priya Sharma', 'priya.sharma@usms.edu', '+1 555-0203', mathDept, 'Professor & HoD', 'Linear Algebra & Calculus', 'Active').lastInsertRowid;

  // Classes
  const insertClass = db.prepare('INSERT INTO classes (name, course_id, semester, section, academic_year, class_teacher_id) VALUES (?, ?, ?, ?, ?, ?)');
  const clsCseA = insertClass.run('B.Tech CSE · Sem 5 - Sec A', btechCse, 5, 'A', '2026-2027', t1).lastInsertRowid;
  const clsCseB = insertClass.run('B.Tech CSE · Sem 5 - Sec B', btechCse, 5, 'B', '2026-2027', t3).lastInsertRowid;
  const clsMathA = insertClass.run('B.Sc Math · Sem 3 - Sec A', bscMath, 3, 'A', '2026-2027', t2).lastInsertRowid;

  // Subjects
  const insertSubject = db.prepare('INSERT INTO subjects (code, name, course_id, semester, teacher_id, credits) VALUES (?, ?, ?, ?, ?, ?)');
  const subMath = insertSubject.run('MATH-301', 'Mathematics', btechCse, 5, t1, 4).lastInsertRowid;
  const subPhy = insertSubject.run('PHY-201', 'Physics', btechCse, 5, t2, 4).lastInsertRowid;
  const subDsa = insertSubject.run('CS-302', 'Data Structures & Algorithms', btechCse, 5, t1, 4).lastInsertRowid;
  const subOs = insertSubject.run('CS-304', 'Operating Systems', btechCse, 5, t3, 3).lastInsertRowid;

  // Students
  const insertStudent = db.prepare(`
    INSERT INTO students (
      roll_number, admission_number, name, email, phone, course_id, branch, semester, section, class_id,
      guardian_name, guardian_phone, gpa, behavior_score, behavior_notes,
      face_registered, face_template_hash, face_registered_at, face_registered_by, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const s1 = insertStudent.run(
    'UNIV-2024-0842', 'ADM-8790', 'Aayush Teotia', 'student@usms.edu', '+1 555-0143',
    btechCse, 'Computer Science & Engineering', 5, 'A', clsCseA,
    'Rajesh Teotia', '+1 555-0190', 9.2, 96, 'Active in lab projects and peer tutoring.',
    1, makeTemplateHash('UNIV-2024-0842-AAYUSH'), `${today} 09:00:00`, 'Dr. Marcus Hughes', 'Active'
  ).lastInsertRowid;

  const s2 = insertStudent.run(
    'UNIV-2024-0819', 'ADM-8742', 'Sophia Chen', 'sophia.chen@usms.edu', '+1 555-0177',
    btechCse, 'Computer Science & Engineering', 5, 'A', clsCseA,
    'Wei Chen', '+1 555-0178', 9.5, 98, 'Top ranker in Mathematics and CS-302.',
    1, makeTemplateHash('UNIV-2024-0819-SOPHIA'), `${today} 09:05:00`, 'Dr. Marcus Hughes', 'Active'
  ).lastInsertRowid;

  const s3 = insertStudent.run(
    'UNIV-2024-0912', 'ADM-8821', 'Ethan Rodriguez', 'ethan.r@usms.edu', '+1 555-0192',
    btechCse, 'Computer Science & Engineering', 5, 'A', clsCseA,
    'Carmen Rodriguez', '+1 555-0193', 8.7, 91, 'Consistent lab attendance.',
    1, makeTemplateHash('UNIV-2024-0912-ETHAN'), `${today} 09:10:00`, 'Dr. Marcus Hughes', 'Active'
  ).lastInsertRowid;

  const s4 = insertStudent.run(
    'UNIV-2024-0799', 'ADM-8630', 'Liam O\'Connor', 'liam.o@usms.edu', '+1 555-0188',
    btechCse, 'Computer Science & Engineering', 5, 'A', clsCseA,
    'Sean O\'Connor', '+1 555-0189', 7.4, 78, 'Needs improvement in morning punctuality.',
    0, null, null, null, 'Probation'
  ).lastInsertRowid;

  const s5 = insertStudent.run(
    'UNIV-2024-0843', 'ADM-8795', 'Maya Lin', 'maya.lin@usms.edu', '+1 555-0155',
    btechCse, 'Computer Science & Engineering', 5, 'B', clsCseB,
    'Lin Wei', '+1 555-0156', 8.9, 94, 'Strong analytical problem solving.',
    1, makeTemplateHash('UNIV-2024-0843-MAYA'), `${today} 09:12:00`, 'Dr. Marcus Hughes', 'Active'
  ).lastInsertRowid;

  const s6 = insertStudent.run(
    'UNIV-2024-0850', 'ADM-8801', 'Chloe Bennett', 'chloe.b@usms.edu', '+1 555-0166',
    btechEce, 'Electronics & Communication', 3, 'A', clsMathA,
    'Mark Bennett', '+1 555-0167', 8.1, 86, 'Participating in robotics club.',
    0, null, null, null, 'Active'
  ).lastInsertRowid;

  // Users
  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, linked_entity_id, status) VALUES (?, ?, ?, ?, ?, ?)');
  const adminPass = hashPassword('admin123');
  const teacherPass = hashPassword('teacher123');
  const studentPass = hashPassword('student123');

  const uAdmin = insertUser.run('Principal Sarah Jenkins', 'admin@usms.edu', adminPass, 'admin', null, 'Active').lastInsertRowid;
  const uTeacher = insertUser.run('Dr. Marcus Hughes', 'teacher@usms.edu', teacherPass, 'teacher', t1, 'Active').lastInsertRowid;
  const uStudent = insertUser.run('Aayush Teotia', 'student@usms.edu', studentPass, 'student', s1, 'Active').lastInsertRowid;
  insertUser.run('Prof. Alan Vance', 'alan.vance@usms.edu', teacherPass, 'teacher', t2, 'Active');
  insertUser.run('Sophia Chen', 'sophia.chen@usms.edu', studentPass, 'student', s2, 'Active');

  // Sessions
  const insertSession = db.prepare('INSERT INTO sessions (class_id, subject_id, teacher_id, session_label, session_date, start_time, end_time, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const sesMath1 = insertSession.run(clsCseA, subMath, t1, 'Lecture 1', today, '09:00 AM', '09:50 AM', 'LH-104').lastInsertRowid;
  const sesPhy1 = insertSession.run(clsCseA, subPhy, t2, 'Lecture 1', today, '10:00 AM', '10:50 AM', 'Lab-201').lastInsertRowid;
  const sesDsa1 = insertSession.run(clsCseA, subDsa, t1, 'Lecture 2', today, '11:15 AM', '12:05 PM', 'LH-104').lastInsertRowid;
  insertSession.run(clsCseB, subOs, t3, 'Lecture 1', today, '02:00 PM', '02:50 PM', 'LH-202');

  // Seed initial Attendance records (leaving Aayush Teotia unmarked in Mathematics Lecture 1 so teacher can demo!)
  const insertAttendance = db.prepare(`
    INSERT INTO attendance (student_id, roll_number, subject_id, teacher_id, session_id, date, time, status, method, verified_by, confidence_score)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAudit = db.prepare(`
    INSERT INTO attendance_audit_log (attendance_id, student_id, student_name, roll_number, subject_name, session_label, action, previous_status, new_status, method, changed_by, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const att1 = insertAttendance.run(s2, 'UNIV-2024-0819', subMath, t1, sesMath1, today, '09:04 AM', 'Present', 'Face Scanner', t1, 99.1).lastInsertRowid;
  insertAudit.run(att1, s2, 'Sophia Chen', 'UNIV-2024-0819', 'Mathematics', 'Lecture 1', 'CREATE', null, 'Present', 'Face Scanner', 'Dr. Marcus Hughes', 'Biometric face scan verified by teacher');

  const att2 = insertAttendance.run(s3, 'UNIV-2024-0912', subMath, t1, sesMath1, today, '09:06 AM', 'Present', 'Face Scanner', t1, 98.7).lastInsertRowid;
  insertAudit.run(att2, s3, 'Ethan Rodriguez', 'UNIV-2024-0912', 'Mathematics', 'Lecture 1', 'CREATE', null, 'Present', 'Face Scanner', 'Dr. Marcus Hughes', 'Biometric face scan verified by teacher');

  const att3 = insertAttendance.run(s4, 'UNIV-2024-0799', subMath, t1, sesMath1, today, '09:14 AM', 'Late', 'Roll Number', t1, null).lastInsertRowid;
  insertAudit.run(att3, s4, 'Liam O\'Connor', 'UNIV-2024-0799', 'Mathematics', 'Lecture 1', 'CREATE', null, 'Late', 'Roll Number', 'Dr. Marcus Hughes', 'Manual roll number verification (non-biometric)');

  const att4 = insertAttendance.run(s1, 'UNIV-2024-0842', subDsa, t1, sesDsa1, today, '11:17 AM', 'Present', 'Face Scanner', t1, 99.4).lastInsertRowid;
  insertAudit.run(att4, s1, 'Aayush Teotia', 'UNIV-2024-0842', 'Data Structures & Algorithms', 'Lecture 2', 'CREATE', null, 'Present', 'Face Scanner', 'Dr. Marcus Hughes', 'Biometric face scan verified by teacher');

  const att5 = insertAttendance.run(s1, 'UNIV-2024-0842', subPhy, t2, sesPhy1, today, '10:02 AM', 'Present', 'Roll Number', t2, null).lastInsertRowid;
  insertAudit.run(att5, s1, 'Aayush Teotia', 'UNIV-2024-0842', 'Physics', 'Lecture 1', 'CREATE', null, 'Present', 'Roll Number', 'Prof. Alan Vance', 'Manual roll number check-in');

  // Marks
  const insertMarks = db.prepare('INSERT INTO marks (student_id, subject_id, exam_type, marks_obtained, max_marks, grade, remarks, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  insertMarks.run(s1, subMath, 'Mid-Term', 92, 100, 'A+', 'Excellent analytical rigor', 'Dr. Marcus Hughes');
  insertMarks.run(s1, subPhy, 'Mid-Term', 86, 100, 'A', 'Strong lab execution', 'Prof. Alan Vance');
  insertMarks.run(s1, subDsa, 'Mid-Term', 95, 100, 'A+', 'Optimal complexity solutions', 'Dr. Marcus Hughes');
  insertMarks.run(s1, subOs, 'Mid-Term', 84, 100, 'A', 'Good concurrency understanding', 'Dr. Priya Sharma');
  insertMarks.run(s2, subMath, 'Mid-Term', 97, 100, 'A+', 'Top score in cohort', 'Dr. Marcus Hughes');
  insertMarks.run(s3, subMath, 'Mid-Term', 85, 100, 'A', 'Solid progress', 'Dr. Marcus Hughes');
  insertMarks.run(s4, subMath, 'Mid-Term', 68, 100, 'B', 'Needs revision on eigen-values', 'Dr. Marcus Hughes');

  // Behavior Records
  const insertBehavior = db.prepare('INSERT INTO behavior_records (student_id, teacher_name, category, rating, notes, date) VALUES (?, ?, ?, ?, ?, ?)');
  insertBehavior.run(s1, 'Dr. Marcus Hughes', 'Academic Engagement', 'Exemplary', 'Led the peer coding workshop for Semester 5.', today);
  insertBehavior.run(s2, 'Dr. Marcus Hughes', 'Leadership', 'Exemplary', 'Coordinated Mathematics problem-solving club.', today);
  insertBehavior.run(s4, 'Dr. Marcus Hughes', 'Punctuality', 'Needs Attention', 'Arrived 14 minutes late to two morning lectures.', today);

  // Timetable
  const insertTimetable = db.prepare('INSERT INTO timetable (class_id, day_of_week, start_time, end_time, subject_id, teacher_id, room) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertTimetable.run(clsCseA, 'Monday', '09:00 AM', '09:50 AM', subMath, t1, 'LH-104');
  insertTimetable.run(clsCseA, 'Monday', '10:00 AM', '10:50 AM', subPhy, t2, 'Lab-201');
  insertTimetable.run(clsCseA, 'Tuesday', '11:15 AM', '12:05 PM', subDsa, t1, 'LH-104');
  insertTimetable.run(clsCseA, 'Wednesday', '09:00 AM', '09:50 AM', subOs, t3, 'LH-202');
  insertTimetable.run(clsCseA, 'Thursday', '09:00 AM', '09:50 AM', subMath, t1, 'LH-104');
  insertTimetable.run(clsCseA, 'Friday', '10:00 AM', '10:50 AM', subDsa, t1, 'Lab-102');

  // Notices
  const insertNotice = db.prepare('INSERT INTO notices (title, description, category, date, created_by, created_by_role, target_role) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertNotice.run('Mid-Term Physics Practical Schedule', 'All Semester 5 CSE students must report to Lab-201 15 minutes prior to their allotted slot with lab records.', 'Exam Notice', today, 'Prof. Alan Vance', 'teacher', 'All');
  insertNotice.run('Biometric Face Enrollment Drive', 'Students without registered face templates can visit their class coordinator or use the non-biometric Roll Number check-in.', 'Class Notice', today, 'Dr. Marcus Hughes', 'teacher', 'student');
  insertNotice.run('Annual University Convocation & Founder Day', 'Campus remains open for cultural rehearsals; afternoon classes on Friday will conclude at 1:30 PM.', 'University Announcement', today, 'Principal Sarah Jenkins', 'admin', 'All');

  // Complaints
  const insertComplaint = db.prepare('INSERT INTO complaints (student_id, student_name, roll_number, category, subject, description, status, response, reviewed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertComplaint.run(s1, 'Aayush Teotia', 'UNIV-2024-0842', 'Infrastructure', 'Projector calibration in LH-104', 'The HDMI port and projector focus in Lecture Hall 104 flicker during morning sessions.', 'Under Review', 'IT maintenance scheduled for Thursday afternoon.', 'Principal Sarah Jenkins');
  insertComplaint.run(s4, 'Liam O\'Connor', 'UNIV-2024-0799', 'Attendance', 'Late transit bus delay on Oct 17', 'Campus shuttle Route 3 arrived 15 minutes late due to road maintenance.', 'Pending', '', '');

  // Polls / Voting
  const insertPoll = db.prepare('INSERT INTO polls (title, description, category, created_by, closes_at, status) VALUES (?, ?, ?, ?, ?, ?)');
  const p1 = insertPoll.run('Preferred Slot for Extra DSA Revision Lab', 'Vote for the most convenient 2-hour revision lab window prior to end-semester exams.', 'Academic', 'Dr. Marcus Hughes', '2026-12-05', 'Active').lastInsertRowid;
  const p2 = insertPoll.run('Annual Tech Fest Theme Selection', 'Student council poll to choose the flagship theme for Spring Tech Symposium.', 'Campus Life', 'Principal Sarah Jenkins', '2026-12-10', 'Active').lastInsertRowid;

  const insertOption = db.prepare('INSERT INTO poll_options (poll_id, label, votes) VALUES (?, ?, ?)');
  insertOption.run(p1, 'Wednesday 3:00 PM - 5:00 PM', 18);
  insertOption.run(p1, 'Saturday 10:00 AM - 12:00 PM', 24);
  insertOption.run(p1, 'Friday 2:00 PM - 4:00 PM', 9);

  insertOption.run(p2, 'AI & Sustainable Cities', 42);
  insertOption.run(p2, 'Robotics & Autonomous Systems', 31);
  insertOption.run(p2, 'Cybersecurity & Privacy', 19);

  // Help Requests
  const insertHelp = db.prepare('INSERT INTO help_requests (student_id, student_name, roll_number, teacher_id, teacher_name, subject, message, reply, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertHelp.run(s1, 'Aayush Teotia', 'UNIV-2024-0842', t1, 'Dr. Marcus Hughes', 'Mathematics · Eigenvalue Proof Clarification', 'Could you share the solved example from Lecture 1 slide 14 regarding diagonalization?', 'Uploaded the annotated PDF notes to the class portal; happy to review after lecture.', 'Responded');
  insertHelp.run(s3, 'Ethan Rodriguez', 'UNIV-2024-0912', t1, 'Dr. Marcus Hughes', 'Face Registration Consent Query', 'Can I update my registered face template after wearing new prescription glasses?', '', 'Open');

  // Chat Messages
  const insertChat = db.prepare('INSERT INTO chat_messages (sender_id, sender_name, sender_role, receiver_id, receiver_name, message) VALUES (?, ?, ?, ?, ?, ?)');
  insertChat.run(uStudent, 'Aayush Teotia', 'student', uTeacher, 'Dr. Marcus Hughes', 'Good morning Professor, I submitted the Data Structures lab assignment on time.');
  insertChat.run(uTeacher, 'Dr. Marcus Hughes', 'teacher', uStudent, 'Aayush Teotia', 'Received Aayush! Great work on the balanced tree implementation.');

  // Fees
  const insertFee = db.prepare('INSERT INTO fees (student_id, fee_category, total_amount, paid_amount, due_date, status, receipt_ref) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertFee.run(s1, 'Semester 5 Tuition & Lab', 1800, 1200, '2026-12-15', 'Partial', 'REC-842-SEM5');
  insertFee.run(s2, 'Semester 5 Tuition & Lab', 1800, 1800, '2026-11-01', 'Paid', 'REC-819-SEM5');
  insertFee.run(s3, 'Semester 5 Tuition & Lab', 1800, 1800, '2026-11-01', 'Paid', 'REC-912-SEM5');
  insertFee.run(s4, 'Annual Technology Fee', 450, 0, '2026-10-15', 'Overdue', 'REC-799-TECH');

  // Notifications
  const insertNotif = db.prepare('INSERT INTO notifications (user_role, user_id, type, title, message) VALUES (?, ?, ?, ?, ?)');
  insertNotif.run('student', uStudent, 'Attendance', 'Attendance Marked Present', 'Marked Present in Data Structures (Lecture 2) via Face Scanner.');
  insertNotif.run('student', uStudent, 'Help Request Response', 'Dr. Marcus Hughes replied', 'Your help request on Eigenvalue Proof Clarification has a new response.');
  insertNotif.run('student', uStudent, 'Complaint Status', 'Complaint Under Review', 'Projector calibration in LH-104 is now Under Review.');
  insertNotif.run('student', uStudent, 'New Notice', 'Mid-Term Physics Practical Schedule', 'Check Lab-201 schedule posted by Prof. Alan Vance.');
  insertNotif.run('teacher', uTeacher, 'New Chat Message', 'Message from Aayush Teotia', 'Aayush sent a note regarding Data Structures lab assignment.');
  insertNotif.run('teacher', uTeacher, 'Voting', 'Active Poll: DSA Revision Lab', '51 students have voted so far.');
  insertNotif.run('admin', uAdmin, 'Complaint Status', 'New Pending Complaint', 'Liam O\'Connor submitted an attendance shuttle delay complaint.');
}
