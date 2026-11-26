import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Plus,
  Receipt,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import {
  AuthUser,
  BehaviorRecord,
  ClassItem,
  Course,
  Department,
  FeeRecord,
  MarkRecord,
  Student,
  Subject,
  Teacher,
  TimetableEntry,
  UserAccount,
  UserRole,
} from '../types';

interface AcademicsViewProps {
  user: AuthUser;
  section: 'marks' | 'performance' | 'timetable' | 'admin-entities' | 'fees';
  initialAdminTab?: 'teachers' | 'courses' | 'departments' | 'classes' | 'subjects' | 'users';
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AcademicsView: React.FC<AcademicsViewProps> = ({
  user,
  section,
  initialAdminTab = 'teachers',
  onNotify,
}) => {
  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'admin' || user.role === 'teacher';

  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [marks, setMarks] = useState<MarkRecord[]>([]);
  const [behavior, setBehavior] = useState<BehaviorRecord[]>([]);
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [adminTab, setAdminTab] = useState<'teachers' | 'courses' | 'departments' | 'classes' | 'subjects' | 'users'>(
    initialAdminTab
  );

  useEffect(() => {
    setAdminTab(initialAdminTab);
  }, [initialAdminTab]);

  // Forms
  const [markForm, setMarkForm] = useState({
    student_id: 1,
    subject_id: 1,
    exam_type: 'Mid-Term',
    marks_obtained: 88,
    max_marks: 100,
    remarks: 'Good performance',
  });

  const [behaviorForm, setBehaviorForm] = useState({
    student_id: 1,
    category: 'Academic Engagement',
    rating: 'Exemplary',
    notes: '',
  });

  const [ttForm, setTtForm] = useState({
    class_id: 1,
    day_of_week: 'Monday',
    start_time: '02:00 PM',
    end_time: '02:50 PM',
    subject_id: 1,
    teacher_id: 1,
    room: 'LH-105',
  });

  const [entityFormOpen, setEntityFormOpen] = useState(false);
  const [entityFields, setEntityFields] = useState<Record<string, string>>({});

  // Fee modals
  const [paymentTarget, setPaymentTarget] = useState<FeeRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('0');
  const [receiptTarget, setReceiptTarget] = useState<FeeRecord | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [stuRes, subRes, tRes, dRes, coRes, clRes, mRes, bRes, ttRes, fRes] = await Promise.all([
        apiRequest<{ students: Student[] }>('/api/students'),
        apiRequest<{ subjects: Subject[] }>('/api/subjects'),
        apiRequest<{ teachers: Teacher[] }>('/api/teachers'),
        apiRequest<{ departments: Department[] }>('/api/departments'),
        apiRequest<{ courses: Course[] }>('/api/courses'),
        apiRequest<{ classes: ClassItem[] }>('/api/classes'),
        apiRequest<{ marks: MarkRecord[] }>('/api/marks'),
        apiRequest<{ records: BehaviorRecord[] }>('/api/behavior'),
        apiRequest<{ timetable: TimetableEntry[] }>('/api/timetable'),
        apiRequest<{ fees: FeeRecord[] }>('/api/fees'),
      ]);
      setStudents(stuRes.students);
      setSubjects(subRes.subjects);
      setTeachers(tRes.teachers);
      setDepartments(dRes.departments);
      setCourses(coRes.courses);
      setClasses(clRes.classes);
      setMarks(mRes.marks);
      setBehavior(bRes.records);
      setTimetable(ttRes.timetable);
      setFees(fRes.fees);

      if (stuRes.students.length > 0) {
        setMarkForm((f) => ({ ...f, student_id: stuRes.students[0].id }));
        setBehaviorForm((f) => ({ ...f, student_id: stuRes.students[0].id }));
      }
      if (subRes.subjects.length > 0) {
        setMarkForm((f) => ({ ...f, subject_id: subRes.subjects[0].id }));
        setTtForm((f) => ({ ...f, subject_id: subRes.subjects[0].id }));
      }

      if (isAdmin) {
        const uRes = await apiRequest<{ users: UserAccount[] }>('/api/users');
        setUsers(uRes.users);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load academic records', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ grade: string }>('/api/marks', {
        method: 'POST',
        body: JSON.stringify(markForm),
      });
      onNotify(`Saved marks (Grade ${res.grade})`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save marks', 'error');
    }
  };

  const handleSaveBehavior = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/behavior', {
        method: 'POST',
        body: JSON.stringify(behaviorForm),
      });
      setBehaviorForm((f) => ({ ...f, notes: '' }));
      onNotify('Performance & behavior evaluation recorded', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save evaluation', 'error');
    }
  };

  const handleAddTimetable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/timetable', {
        method: 'POST',
        body: JSON.stringify(ttForm),
      });
      onNotify('Timetable slot added', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add slot', 'error');
    }
  };

  const handleDeleteTimetable = async (id: number) => {
    await apiRequest(`/api/timetable/${id}`, { method: 'DELETE' });
    onNotify('Timetable slot removed', 'info');
    await loadAll();
  };

  const handleCreateEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const endpointMap = {
        teachers: '/api/teachers',
        courses: '/api/courses',
        departments: '/api/departments',
        classes: '/api/classes',
        subjects: '/api/subjects',
        users: '/api/users',
      };
      await apiRequest(endpointMap[adminTab], {
        method: 'POST',
        body: JSON.stringify(entityFields),
      });
      setEntityFormOpen(false);
      setEntityFields({});
      onNotify(`Created ${adminTab.slice(0, -1)} record`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create record', 'error');
    }
  };

  const handleDeleteEntity = async (tab: typeof adminTab, id: number) => {
    try {
      await apiRequest(`/api/${tab}/${id}`, { method: 'DELETE' });
      onNotify('Record deleted', 'info');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete record', 'error');
    }
  };

  const handlePayFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    try {
      await apiRequest(`/api/fees/${paymentTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(paymentAmount) }),
      });
      onNotify(`Recorded payment of $${paymentAmount} for ${paymentTarget.student_name}`, 'success');
      setPaymentTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Payment failed', 'error');
    }
  };

  const exportFeesCsv = () => {
    const header = ['Roll ID', 'Student Name', 'Category', 'Total', 'Paid', 'Balance', 'Status', 'Due Date'];
    const rows = fees.map((f) => [
      f.roll_number,
      f.student_name,
      f.fee_category,
      String(f.total_amount),
      String(f.paid_amount),
      String(f.total_amount - f.paid_amount),
      f.status,
      f.due_date,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [header, ...rows].map((r) => r.join(',')).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'USMS_Fee_Ledger.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify('Fee ledger CSV downloaded', 'success');
  };

  if (loading) {
    return <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">Loading academic data...</div>;
  }

  // =====================================
  // 1. MARKS & GRADES
  // =====================================
  if (section === 'marks') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Marks & Grades</h1>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Enter or update subject marks; letter grades are calculated automatically.'
              : 'Your subject-wise examination marks and grades.'}
          </p>
        </div>

        {isStaff && (
          <form
            onSubmit={handleSaveMark}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end text-xs"
          >
            <div className="lg:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Student</label>
              <select
                value={markForm.student_id}
                onChange={(e) => setMarkForm({ ...markForm, student_id: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.roll_number})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Subject</label>
              <select
                value={markForm.subject_id}
                onChange={(e) => setMarkForm({ ...markForm, subject_id: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                {subjects.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.name} ({sb.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Exam Type</label>
              <select
                value={markForm.exam_type}
                onChange={(e) => setMarkForm({ ...markForm, exam_type: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                <option value="Mid-Term">Mid-Term</option>
                <option value="End-Term">End-Term</option>
                <option value="Internal Quiz">Internal Quiz</option>
                <option value="Lab Practical">Lab Practical</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Marks (out of 100)</label>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={markForm.marks_obtained}
                onChange={(e) => setMarkForm({ ...markForm, marks_obtained: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff] font-mono"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white font-semibold cursor-pointer"
            >
              Save Marks
            </button>
          </form>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Roll Number</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Exam</th>
                  <th className="px-4 py-3 font-semibold text-right">Score</th>
                  <th className="px-4 py-3 font-semibold text-center">Grade</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {marks.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{m.student_name}</td>
                    <td className="px-4 py-3 font-mono text-[#2a14b4]">{m.roll_number}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {m.subject_name} <span className="text-slate-400">({m.subject_code})</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.exam_type}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                      {m.marks_obtained} / {m.max_marks}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold ${
                          m.grade.startsWith('A')
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : m.grade.startsWith('B')
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {m.grade}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{m.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =====================================
  // 2. BEHAVIOUR & ACADEMIC PERFORMANCE
  // =====================================
  if (section === 'performance') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Behaviour & Academic Performance</h1>
          <p className="text-sm text-slate-500">
            Track GPA standing, conduct scores, and faculty performance observations.
          </p>
        </div>

        {/* Performance Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {students.slice(0, 3).map((s) => (
            <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0b1c30]">{s.name}</h3>
                  <p className="text-xs font-mono text-[#2a14b4]">{s.roll_number}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold tabular-nums">
                  Score: {s.behavior_score}/100
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#4338ca] rounded-full" style={{ width: `${s.behavior_score}%` }} />
              </div>
              <p className="text-xs text-slate-600">{s.behavior_notes}</p>
            </div>
          ))}
        </div>

        {isStaff && (
          <form
            onSubmit={handleSaveBehavior}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-[#0b1c30]">Add Behaviour / Performance Evaluation</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={behaviorForm.student_id}
                onChange={(e) => setBehaviorForm({ ...behaviorForm, student_id: Number(e.target.value) })}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.roll_number})
                  </option>
                ))}
              </select>
              <select
                value={behaviorForm.category}
                onChange={(e) => setBehaviorForm({ ...behaviorForm, category: e.target.value })}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                <option value="Academic Engagement">Academic Engagement</option>
                <option value="Leadership">Leadership</option>
                <option value="Punctuality">Punctuality</option>
                <option value="Lab Conduct">Lab Conduct</option>
              </select>
              <select
                value={behaviorForm.rating}
                onChange={(e) => setBehaviorForm({ ...behaviorForm, rating: e.target.value })}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                <option value="Exemplary">Exemplary (+2)</option>
                <option value="Satisfactory">Satisfactory</option>
                <option value="Needs Attention">Needs Attention (-3)</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                required
                value={behaviorForm.notes}
                onChange={(e) => setBehaviorForm({ ...behaviorForm, notes: e.target.value })}
                placeholder="Write observation notes..."
                className="flex-1 h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              />
              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[#4338ca] text-white font-semibold cursor-pointer"
              >
                Record Evaluation
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
          {behavior.map((b) => (
            <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold text-[#0b1c30]">
                  {b.student_name} <span className="font-mono text-slate-500">({b.roll_number})</span> ·{' '}
                  <span className="text-[#4338ca]">{b.category}</span>
                </p>
                <p className="text-slate-600 mt-0.5">{b.notes}</p>
                <p className="text-slate-400 mt-0.5">
                  Evaluated by {b.teacher_name} · {b.date}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-bold self-start ${
                  b.rating === 'Exemplary'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : b.rating === 'Needs Attention'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                }`}
              >
                {b.rating}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =====================================
  // 3. TIMETABLE
  // =====================================
  if (section === 'timetable') {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Academic Timetable</h1>
          <p className="text-sm text-slate-500">Weekly lecture & laboratory schedule.</p>
        </div>

        {isStaff && (
          <form
            onSubmit={handleAddTimetable}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end text-xs"
          >
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Day</label>
              <select
                value={ttForm.day_of_week}
                onChange={(e) => setTtForm({ ...ttForm, day_of_week: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              >
                {days.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Subject</label>
              <select
                value={ttForm.subject_id}
                onChange={(e) => setTtForm({ ...ttForm, subject_id: Number(e.target.value) })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              >
                {subjects.map((sb) => (
                  <option key={sb.id} value={sb.id}>{sb.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
              <input
                value={ttForm.start_time}
                onChange={(e) => setTtForm({ ...ttForm, start_time: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">End Time</label>
              <input
                value={ttForm.end_time}
                onChange={(e) => setTtForm({ ...ttForm, end_time: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Room</label>
              <input
                value={ttForm.room}
                onChange={(e) => setTtForm({ ...ttForm, room: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-3 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer"
            >
              Add Slot
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {days.map((day) => {
            const entries = timetable.filter((t) => t.day_of_week === day);
            return (
              <div key={day} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-sm text-[#2a14b4] flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-amber-600" />
                    {day}
                  </span>
                  <span className="text-xs text-slate-400">{entries.length} lectures</span>
                </div>
                {entries.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">No scheduled classes.</p>
                ) : (
                  <div className="space-y-2">
                    {entries.map((e) => (
                      <div key={e.id} className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-100 text-xs flex justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#0b1c30]">{e.subject_name}</p>
                          <p className="text-slate-500 mt-0.5">
                            {e.start_time} – {e.end_time} · Room {e.room}
                          </p>
                          <p className="text-[#006591] font-medium mt-0.5">{e.teacher_name}</p>
                        </div>
                        {isStaff && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTimetable(e.id)}
                            className="text-rose-500 hover:text-rose-700 self-start cursor-pointer"
                            aria-label="Remove slot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =====================================
  // 4. FEES & ACCOUNTS HUB (Matching Image_1_c8c71534.png)
  // =====================================
  if (section === 'fees') {
    const totalBilled = fees.reduce((acc, f) => acc + f.total_amount, 0);
    const totalPaid = fees.reduce((acc, f) => acc + f.paid_amount, 0);
    const outstanding = Math.max(0, totalBilled - totalPaid);
    const overdueCount = fees.filter((f) => f.status === 'Overdue').length;
    const pctCollected = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 1000) / 10 : 100;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0b1c30]">Fees & Accounts Hub</h1>
            <p className="text-sm text-slate-500">Tuition tracking, ledger balances, and official receipts</p>
          </div>
          <button
            type="button"
            onClick={exportFeesCsv}
            className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold flex items-center gap-2 cursor-pointer self-start"
          >
            <Download className="w-4 h-4 text-[#4338ca]" />
            <span>Export Fee Ledger (CSV)</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Billed</p>
            <p className="text-2xl font-bold text-[#0b1c30] tabular-nums mt-1">${totalBilled.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase">Collected</p>
            <p className="text-2xl font-bold text-[#005e3f] tabular-nums mt-1">
              ${totalPaid.toLocaleString()} <span className="text-xs font-semibold">{pctCollected}%</span>
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500 uppercase">Outstanding</p>
            <p className="text-2xl font-bold text-[#006591] tabular-nums mt-1">${outstanding.toLocaleString()}</p>
          </div>
          <div className="bg-rose-50 rounded-2xl border border-rose-200 p-4 shadow-xs">
            <p className="text-xs font-semibold text-rose-700 uppercase">Overdue</p>
            <p className="text-2xl font-bold text-rose-900 tabular-nums mt-1">{overdueCount} Accounts</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fees.map((f) => {
            const bal = Math.max(0, f.total_amount - f.paid_amount);
            const pct = f.total_amount > 0 ? Math.round((f.paid_amount / f.total_amount) * 100) : 100;
            return (
              <div key={f.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0b1c30]">{f.student_name}</h3>
                    <p className="text-xs font-mono text-slate-500">{f.roll_number} · Sem {f.semester} Sec {f.section}</p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      f.status === 'Paid'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : f.status === 'Overdue'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {f.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#f8f9ff] text-center text-xs">
                  <div>
                    <span className="text-slate-500 block">Category</span>
                    <span className="font-semibold text-[#0b1c30]">{f.fee_category}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Paid / Total</span>
                    <span className="font-mono font-semibold text-[#0b1c30]">
                      ${f.paid_amount} / ${f.total_amount}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Balance</span>
                    <span className="font-mono font-bold text-[#006591]">${bal}</span>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${f.status === 'Paid' ? 'bg-emerald-600' : f.status === 'Overdue' ? 'bg-rose-600' : 'bg-[#4338ca]'}`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-slate-500">Due: {f.due_date}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setReceiptTarget(f)}
                      className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" /> Receipt
                    </button>
                    {bal > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentTarget(f);
                          setPaymentAmount(String(bal));
                        }}
                        className="h-8 px-3 rounded-lg bg-[#4338ca] hover:bg-[#2a14b4] text-white font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" /> Pay ${bal}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Payment Modal */}
        {paymentTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setPaymentTarget(null)} />
            <form onSubmit={handlePayFee} className="relative z-10 w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-bold text-[#0b1c30]">Record Fee Payment</h3>
                <button type="button" onClick={() => setPaymentTarget(null)} className="text-slate-500 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Student: <strong>{paymentTarget.student_name}</strong> ({paymentTarget.roll_number})
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount ($)</label>
                <input
                  type="number"
                  min={1}
                  max={paymentTarget.total_amount - paymentTarget.paid_amount}
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono font-bold"
                />
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#4338ca] text-white text-sm font-semibold cursor-pointer"
              >
                Confirm Payment
              </button>
            </form>
          </div>
        )}

        {/* Receipt Modal */}
        {receiptTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setReceiptTarget(null)} />
            <div className="relative z-10 w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-2xl text-xs">
              <div className="text-center space-y-1">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="text-base font-bold text-[#0b1c30]">Official Fee Receipt</h3>
                <p className="font-mono text-slate-500">{receiptTarget.receipt_ref}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f8f9ff] space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student</span>
                  <span className="font-bold text-[#0b1c30]">{receiptTarget.student_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Roll Number</span>
                  <span className="font-mono">{receiptTarget.roll_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Fee Category</span>
                  <span className="font-semibold">{receiptTarget.fee_category}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2">
                  <span className="font-bold text-[#0b1c30]">Paid Amount</span>
                  <span className="font-mono font-bold text-emerald-700">${receiptTarget.paid_amount}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================
  // 5. ADMIN ENTITIES MANAGEMENT
  // =====================================
  const tabs: Array<{ id: typeof adminTab; label: string }> = [
    { id: 'teachers', label: 'Teachers' },
    { id: 'courses', label: 'Courses' },
    { id: 'departments', label: 'Departments' },
    { id: 'classes', label: 'Classes' },
    { id: 'subjects', label: 'Subjects' },
    ...(isAdmin ? [{ id: 'users' as const, label: 'User Accounts' }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Academic Registry</h1>
          <p className="text-sm text-slate-500">
            Manage teachers, courses, departments, classes, subjects, and user accounts.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setEntityFields(
                adminTab === 'users'
                  ? { role: 'student' }
                  : adminTab === 'courses'
                    ? { department_id: String(departments[0]?.id || 1) }
                    : adminTab === 'classes'
                      ? { course_id: String(courses[0]?.id || 1), semester: '5', section: 'A' }
                      : adminTab === 'subjects'
                        ? { course_id: String(courses[0]?.id || 1), semester: '5', teacher_id: String(teachers[0]?.id || 1) }
                        : {}
              );
              setEntityFormOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            <span>Add {adminTab.slice(0, -1)}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 bg-[#e5eeff] p-1.5 rounded-xl">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setAdminTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              adminTab === t.id ? 'bg-white text-[#2a14b4] shadow-xs' : 'text-slate-600 hover:text-[#0b1c30]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          {adminTab === 'teachers' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Email</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#2a14b4]">{t.employee_id}</td>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{t.name}</td>
                    <td className="px-4 py-3 text-slate-600">{t.department_name}</td>
                    <td className="px-4 py-3 text-slate-600">{t.designation}</td>
                    <td className="px-4 py-3 text-slate-600">{t.email}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteEntity('teachers', t.id)}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {adminTab === 'departments' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Department Name</th>
                  <th className="px-4 py-3">Head of Dept</th>
                  <th className="px-4 py-3">Building</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono font-bold text-[#2a14b4]">{d.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{d.name}</td>
                    <td className="px-4 py-3 text-slate-600">{d.head_name}</td>
                    <td className="px-4 py-3 text-slate-600">{d.building}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => handleDeleteEntity('departments', d.id)} className="text-rose-600 hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {adminTab === 'courses' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Course Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Semesters</th>
                  <th className="px-4 py-3">Credits</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {courses.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-bold text-[#2a14b4]">{c.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{c.name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.department_name}</td>
                    <td className="px-4 py-3 tabular-nums">{c.duration_semesters}</td>
                    <td className="px-4 py-3 tabular-nums">{c.credits}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => handleDeleteEntity('courses', c.id)} className="text-rose-600 hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {adminTab === 'classes' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Class Name</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Sem / Sec</th>
                  <th className="px-4 py-3">Class Teacher</th>
                  <th className="px-4 py-3">Students</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classes.map((cl) => (
                  <tr key={cl.id}>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{cl.name}</td>
                    <td className="px-4 py-3 text-slate-600">{cl.course_name}</td>
                    <td className="px-4 py-3">Sem {cl.semester} · Sec {cl.section}</td>
                    <td className="px-4 py-3 text-slate-600">{cl.teacher_name}</td>
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">{cl.student_count ?? 0}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => handleDeleteEntity('classes', cl.id)} className="text-rose-600 hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {adminTab === 'subjects' && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Faculty</th>
                  <th className="px-4 py-3">Credits</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((sb) => (
                  <tr key={sb.id}>
                    <td className="px-4 py-3 font-mono font-bold text-[#2a14b4]">{sb.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{sb.name}</td>
                    <td className="px-4 py-3 text-slate-600">{sb.course_name}</td>
                    <td className="px-4 py-3 text-slate-600">{sb.teacher_name}</td>
                    <td className="px-4 py-3 tabular-nums">{sb.credits}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => handleDeleteEntity('subjects', sb.id)} className="text-rose-600 hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {adminTab === 'users' && isAdmin && (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">{u.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 capitalize font-semibold text-[#4338ca]">{u.role}</td>
                    <td className="px-4 py-3 text-emerald-700 font-semibold">{u.status}</td>
                    <td className="px-4 py-3 text-right">
                      {u.id !== user.id && (
                        <button type="button" onClick={() => handleDeleteEntity('users', u.id)} className="text-rose-600 hover:underline cursor-pointer">
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add Entity Modal */}
      {entityFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setEntityFormOpen(false)} />
          <form onSubmit={handleCreateEntity} className="relative z-10 w-full max-w-md bg-white rounded-2xl p-6 space-y-3.5 shadow-2xl text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0b1c30] capitalize">Add {adminTab.slice(0, -1)}</h3>
              <button type="button" onClick={() => setEntityFormOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {adminTab === 'teachers' && (
              <>
                <input required placeholder="Employee ID (e.g. FAC-104)" onChange={(e) => setEntityFields({ ...entityFields, employee_id: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required placeholder="Full Name" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required type="email" placeholder="Email" onChange={(e) => setEntityFields({ ...entityFields, email: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input placeholder="Designation" onChange={(e) => setEntityFields({ ...entityFields, designation: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </>
            )}

            {adminTab === 'departments' && (
              <>
                <input required placeholder="Code (e.g. AI)" onChange={(e) => setEntityFields({ ...entityFields, code: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required placeholder="Department Name" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input placeholder="Head of Department" onChange={(e) => setEntityFields({ ...entityFields, head_name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input placeholder="Building" onChange={(e) => setEntityFields({ ...entityFields, building: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </>
            )}

            {adminTab === 'courses' && (
              <>
                <input required placeholder="Course Code (e.g. BCA)" onChange={(e) => setEntityFields({ ...entityFields, code: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required placeholder="Course Name" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input type="number" placeholder="Semesters (e.g. 6)" onChange={(e) => setEntityFields({ ...entityFields, duration_semesters: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </>
            )}

            {adminTab === 'classes' && (
              <>
                <input required placeholder="Class Name (e.g. B.Tech CSE · Sem 3 - Sec A)" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input type="number" placeholder="Semester" onChange={(e) => setEntityFields({ ...entityFields, semester: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input placeholder="Section (e.g. A)" onChange={(e) => setEntityFields({ ...entityFields, section: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </>
            )}

            {adminTab === 'subjects' && (
              <>
                <input required placeholder="Subject Code (e.g. CS-305)" onChange={(e) => setEntityFields({ ...entityFields, code: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required placeholder="Subject Name" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input type="number" placeholder="Credits" onChange={(e) => setEntityFields({ ...entityFields, credits: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </>
            )}

            {adminTab === 'users' && (
              <>
                <input required placeholder="Full Name" onChange={(e) => setEntityFields({ ...entityFields, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required type="email" placeholder="Email" onChange={(e) => setEntityFields({ ...entityFields, email: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <input required type="password" placeholder="Password" onChange={(e) => setEntityFields({ ...entityFields, password: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                <select
                  value={(entityFields.role as UserRole) || 'student'}
                  onChange={(e) => setEntityFields({ ...entityFields, role: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="admin">Administrator</option>
                  <option value="teacher">Teacher / Faculty</option>
                  <option value="student">Student</option>
                </select>
              </>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEntityFormOpen(false)} className="h-9 px-4 rounded-lg bg-slate-100 font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
