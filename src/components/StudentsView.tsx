import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Phone,
  Plus,
  ScanFace,
  Search,
  Trash2,
  UserCheck,
  AlertTriangle,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { AuthUser, ClassItem, Course, MarkRecord, Student } from '../types';
import { Avatar } from './Avatar';
import { FaceRegistrationModal } from './FaceRegistrationModal';

interface StudentsViewProps {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({ user, onNotify }) => {
  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'admin' || user.role === 'teacher';

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [marks, setMarks] = useState<MarkRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Probation' | 'FacePending'>('All');

  // Modals
  const [viewStudent, setViewStudent] = useState<Student | null>(null);
  const [faceRegStudent, setFaceRegStudent] = useState<Student | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  // Form fields
  const [formState, setFormState] = useState({
    name: '',
    roll_number: '',
    admission_number: '',
    email: '',
    phone: '',
    branch: 'Computer Science & Engineering',
    semester: 5,
    section: 'A',
    class_id: 1,
    course_id: 1,
    guardian_name: '',
    guardian_phone: '',
    status: 'Active',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [stuRes, marksRes, clsRes, crsRes] = await Promise.all([
        apiRequest<{ students: Student[] }>('/api/students'),
        apiRequest<{ marks: MarkRecord[] }>('/api/marks'),
        apiRequest<{ classes: ClassItem[] }>('/api/classes'),
        apiRequest<{ courses: Course[] }>('/api/courses'),
      ]);
      setStudents(stuRes.students);
      setMarks(marksRes.marks);
      setClasses(clsRes.classes);
      setCourses(crsRes.courses);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.roll_number.toLowerCase().includes(q) ||
        s.admission_number.toLowerCase().includes(q) ||
        s.branch.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'All'
          ? true
          : statusFilter === 'FacePending'
            ? s.face_registered === 0
            : s.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [students, searchQuery, statusFilter]);

  const faceRegisteredCount = students.filter((s) => s.face_registered === 1).length;
  const avgAttendance = useMemo(() => {
    const totals = students.reduce((acc, s) => acc + (s.att_total || 0), 0);
    const present = students.reduce((acc, s) => acc + (s.att_present || 0), 0);
    return totals > 0 ? Math.round((present / totals) * 1000) / 10 : 94.8;
  }, [students]);

  const openCreateModal = () => {
    setEditingStudent(null);
    setFormState({
      name: '',
      roll_number: `UNIV-2024-${Math.floor(1000 + Math.random() * 9000)}`,
      admission_number: `ADM-${Math.floor(1000 + Math.random() * 9000)}`,
      email: '',
      phone: '+1 555-0140',
      branch: 'Computer Science & Engineering',
      semester: 5,
      section: 'A',
      class_id: classes[0]?.id || 1,
      course_id: courses[0]?.id || 1,
      guardian_name: '',
      guardian_phone: '+1 555-0141',
      status: 'Active',
    });
    setFormModalOpen(true);
  };

  const openEditModal = (stu: Student) => {
    setEditingStudent(stu);
    setFormState({
      name: stu.name,
      roll_number: stu.roll_number,
      admission_number: stu.admission_number,
      email: stu.email,
      phone: stu.phone,
      branch: stu.branch,
      semester: stu.semester,
      section: stu.section,
      class_id: stu.class_id || 1,
      course_id: stu.course_id || 1,
      guardian_name: stu.guardian_name,
      guardian_phone: stu.guardian_phone,
      status: stu.status,
    });
    setFormModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingStudent) {
        await apiRequest(`/api/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(formState),
        });
        onNotify(`Updated profile for ${formState.name}`, 'success');
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(formState),
        });
        onNotify(`Added student ${formState.name} (${formState.roll_number})`, 'success');
      }
      setFormModalOpen(false);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save student', 'error');
    }
  };

  const handleDeleteStudent = async (stu: Student) => {
    try {
      await apiRequest(`/api/students/${stu.id}`, { method: 'DELETE' });
      onNotify(`Removed student record for ${stu.name}`, 'info');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete student', 'error');
    }
  };

  const handleExportCsv = () => {
    const header = ['Roll Number', 'Admission #', 'Name', 'Branch', 'Semester', 'Section', 'GPA', 'Face Registered', 'Status'];
    const rows = filteredStudents.map((s) => [
      s.roll_number,
      s.admission_number,
      s.name,
      s.branch,
      String(s.semester),
      s.section,
      String(s.gpa),
      s.face_registered ? 'Yes' : 'No',
      s.status,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [header, ...rows].map((r) => r.join(',')).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'USMS_Students_Directory.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify('Exported student directory CSV', 'success');
  };

  const studentMarks = (studentId: number) => marks.filter((m) => m.student_id === studentId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">
            {user.role === 'student' ? 'My Student Profile' : 'Students Directory'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {user.role === 'student'
              ? 'View your academic profile, biometric enrollment status, GPA, and conduct summary.'
              : `${students.length} Enrolled Students · Face Registration & Academic Profiles`}
          </p>
        </div>

        {isStaff && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Student</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Staff Summary Stats */}
      {isStaff && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Daily Avg Attendance</p>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums mt-1">{avgAttendance}%</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Face Templates Synced</p>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums mt-1">
                {faceRegisteredCount} <span className="text-sm font-normal text-slate-500">/ {students.length}</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#eff4ff] text-[#4338ca] flex items-center justify-center">
              <ScanFace className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Pending Face Enrollment</p>
              <p className="text-2xl font-bold text-amber-600 tabular-nums mt-1">
                {students.length - faceRegisteredCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      {isStaff && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, University Roll Number, Admission #..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-sm text-[#0b1c30] focus:outline-none focus:border-[#4338ca]"
            />
          </div>
          <div className="flex items-center gap-1.5 bg-[#e5eeff] p-1 rounded-xl self-start">
            {(['All', 'Active', 'Probation', 'FacePending'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === tab ? 'bg-white text-[#2a14b4] shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab === 'FacePending' ? 'Needs Face Reg' : tab}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Student Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Loading student profiles...
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[#0b1c30]">No matching students found</p>
          <p className="text-xs text-slate-500">Try clearing your search or status filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredStudents.map((stu) => {
            const attTotal = stu.att_total || 0;
            const attPresent = stu.att_present || 0;
            const attPct = attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : 100;

            return (
              <article
                key={stu.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={stu.name} size="md" faceRegistered={Boolean(stu.face_registered)} />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#0b1c30] truncate">{stu.name}</h2>
                      <p className="text-xs text-slate-500 truncate">
                        {stu.branch} · Sem {stu.semester} Sec {stu.section}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                      stu.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {stu.status}
                  </span>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#f8f9ff] border border-slate-100 text-xs">
                  <div>
                    <span className="block text-[11px] text-slate-500 font-medium">University Roll ID</span>
                    <span className="font-mono font-bold text-[#2a14b4]">{stu.roll_number}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500 font-medium">Admission #</span>
                    <span className="font-mono font-semibold text-[#0b1c30]">{stu.admission_number}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500 font-medium">Guardian</span>
                    <span className="font-medium text-[#0b1c30] truncate block">{stu.guardian_name}</span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500 font-medium">Contact</span>
                    <span className="font-medium text-[#006591] flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {stu.phone}
                    </span>
                  </div>
                </div>

                {/* Face Status + Attendance + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-[#0b1c30] tabular-nums">
                      GPA: <strong className="text-[#4338ca]">{stu.gpa.toFixed(1)}</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="font-semibold text-[#0b1c30] tabular-nums">
                      Att: <strong className={attPct < 85 ? 'text-rose-600' : 'text-emerald-700'}>{attPct}%</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    {stu.face_registered ? (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Face Linked
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold">No Face Data</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => setFaceRegStudent(stu)}
                        className="h-8 px-2.5 rounded-lg bg-[#eff4ff] hover:bg-[#dce9ff] text-[#2a14b4] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <ScanFace className="w-3.5 h-3.5" />
                        <span>{stu.face_registered ? 'Update Face' : 'Register Face'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewStudent(stu)}
                      className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Profile</span>
                    </button>
                    {isStaff && (
                      <button
                        type="button"
                        aria-label={`Edit ${stu.name}`}
                        onClick={() => openEditModal(stu)}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Delete ${stu.name}`}
                        onClick={() => handleDeleteStudent(stu)}
                        className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Student Profile Dossier Modal */}
      {viewStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setViewStudent(null)} />
          <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={viewStudent.name} size="lg" faceRegistered={Boolean(viewStudent.face_registered)} />
                <div>
                  <h3 className="text-lg font-bold text-[#0b1c30]">{viewStudent.name}</h3>
                  <p className="text-xs font-mono font-semibold text-[#2a14b4]">
                    {viewStudent.roll_number} · {viewStudent.admission_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewStudent(null)}
                className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#f8f9ff] border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Course & Branch</span>
                  <span className="font-semibold text-[#0b1c30]">{viewStudent.branch}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Semester & Section</span>
                  <span className="font-semibold text-[#0b1c30]">Semester {viewStudent.semester} · Sec {viewStudent.section}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Academic GPA</span>
                  <span className="font-bold text-[#4338ca] tabular-nums">{viewStudent.gpa.toFixed(2)} / 10.0</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Email</span>
                  <span className="font-medium text-[#0b1c30]">{viewStudent.email}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Phone</span>
                  <span className="font-medium text-[#0b1c30]">{viewStudent.phone}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Guardian Contact</span>
                  <span className="font-medium text-[#0b1c30]">{viewStudent.guardian_name} ({viewStudent.guardian_phone})</span>
                </div>
              </div>

              {/* Biometric Status */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Biometric Face Template Status
                </p>
                {viewStudent.face_registered ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Encrypted Template Linked
                    </span>
                    <span className="font-mono text-slate-600">{viewStudent.face_template_hash}</span>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">
                    Not yet registered. Non-biometric University Roll Number attendance is active.
                  </p>
                )}
              </div>

              {/* Marks Summary */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Marks & Grades
                </h4>
                {studentMarks(viewStudent.id).length === 0 ? (
                  <p className="text-xs text-slate-500">No exam marks recorded yet.</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2">Exam</th>
                          <th className="px-3 py-2 text-right">Marks</th>
                          <th className="px-3 py-2 text-right">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentMarks(viewStudent.id).map((m) => (
                          <tr key={m.id}>
                            <td className="px-3 py-2 font-medium text-[#0b1c30]">{m.subject_name}</td>
                            <td className="px-3 py-2 text-slate-600">{m.exam_type}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.marks_obtained} / {m.max_marks}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-[#4338ca]">{m.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Behaviour / Performance */}
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-900">Behaviour & Academic Performance</span>
                  <span className="font-mono font-bold text-amber-800">{viewStudent.behavior_score} / 100</span>
                </div>
                <p className="text-amber-900/80">{viewStudent.behavior_notes}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setFormModalOpen(false)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0b1c30]">
                {editingStudent ? 'Edit Student Record' : 'Add New Student'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-6 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">University Roll Number *</label>
                  <input
                    required
                    disabled={Boolean(editingStudent)}
                    value={formState.roll_number}
                    onChange={(e) => setFormState({ ...formState, roll_number: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Branch</label>
                  <input
                    value={formState.branch}
                    onChange={(e) => setFormState({ ...formState, branch: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Semester</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={formState.semester}
                      onChange={(e) => setFormState({ ...formState, semester: Number(e.target.value) })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Section</label>
                    <input
                      value={formState.section}
                      onChange={(e) => setFormState({ ...formState, section: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Guardian Name</label>
                  <input
                    value={formState.guardian_name}
                    onChange={(e) => setFormState({ ...formState, guardian_name: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Probation">Probation</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="h-9 px-4 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer"
                >
                  Save Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Face Registration Modal */}
      <FaceRegistrationModal
        student={faceRegStudent}
        onClose={() => setFaceRegStudent(null)}
        onSuccess={async (_updated, msg) => {
          setFaceRegStudent(null);
          onNotify(msg, 'success');
          await loadData();
        }}
      />
    </div>
  );
};
