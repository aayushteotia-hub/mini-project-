import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  MessageSquareWarning,
  ScanFace,
  Users,
  Vote,
} from 'lucide-react';
import { apiRequest } from '../api';
import { AuthUser, DashboardSummary } from '../types';

interface DashboardHomeProps {
  user: AuthUser;
  onNavigate: (tab: string) => void;
}

const WEEKLY_ATTENDANCE = [
  { day: 'Mon', pct: 95 },
  { day: 'Tue', pct: 94 },
  { day: 'Wed', pct: 96 },
  { day: 'Thu', pct: 93 },
  { day: 'Fri', pct: 91 },
  { day: 'Today', pct: 95, highlight: true },
];

export const DashboardHome: React.FC<DashboardHomeProps> = ({ user, onNavigate }) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<DashboardSummary>('/api/dashboard/summary')
      .then(setSummary)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !summary) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  }

  const { metrics, notices, recentAudit, studentOverview } = summary;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 mb-1">
            <span className="uppercase tracking-wider">Academic Year 2026–2027</span>
            <span>·</span>
            <span className="text-[#006591] capitalize">{user.role} Workspace</span>
          </div>
          <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">
            Welcome back, {user.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {user.role === 'admin'
              ? 'Monitor campus enrollment, attendance pulse, notices, and pending complaints.'
              : user.role === 'teacher'
                ? 'Launch Face Scanner or Roll Number attendance, grade exams, and guide your students.'
                : 'Review your attendance records, marks, timetable, notices, and campus polls.'}
          </p>
        </div>

        {(user.role === 'teacher' || user.role === 'admin') && (
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="h-10 px-4 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <ScanFace className="w-4 h-4 text-amber-300" />
              <span>Open Attendance Hub</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0b1c30] text-xs font-semibold cursor-pointer"
            >
              Student Directory
            </button>
          </div>
        )}
      </div>

      {/* Role-Specific Hero Action Card */}
      {user.role === 'teacher' && (
        <div className="bg-gradient-to-r from-[#2a14b4] to-[#4338ca] text-white rounded-2xl p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <ScanFace className="w-4 h-4" /> Dual-Mode Attendance System
            </span>
            <h2 className="text-xl font-bold leading-snug">
              Mark Lecture Attendance with Face Scanner or University Roll Number
            </h2>
            <p className="text-sm text-indigo-100">
              Teacher confirmation is required before saving, and duplicate attendance per subject & session is automatically blocked.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="h-10 px-4 rounded-xl bg-white text-[#2a14b4] hover:bg-amber-50 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <ScanFace className="w-4 h-4" />
              <span>Launch Face Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
            >
              Register Student Face
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      {user.role === 'student' && studentOverview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{studentOverview.attendancePct}%</p>
              <p className="text-xs font-medium text-slate-500">
                My Attendance ({studentOverview.presentSessions}/{studentOverview.totalSessions} sessions)
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-[#eff4ff] text-[#4338ca] flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">
                {studentOverview.student?.gpa.toFixed(2) ?? '9.20'}
              </p>
              <p className="text-xs font-medium text-slate-500">Current CGPA (Out of 10)</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Vote className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.activePolls}</p>
              <p className="text-xs font-medium text-slate-500">Active Campus Polls</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <p className="text-lg font-bold text-[#0b1c30]">
                {studentOverview.student?.face_registered ? 'Registered' : 'Not Linked'}
              </p>
              <p className="text-xs font-medium text-slate-500">Biometric Face Template</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-[#eff4ff] text-[#4338ca] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-emerald-700">Active</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.totalStudents}</p>
              <p className="text-xs font-medium text-slate-500">Total Students</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-sky-50 text-[#006591] flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-[#006591]">Faculty</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.totalTeachers}</p>
              <p className="text-xs font-medium text-slate-500">Total Teachers</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-indigo-50 text-[#2a14b4] flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-slate-500">{metrics.totalCourses} Courses</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.totalClasses}</p>
              <p className="text-xs font-medium text-slate-500">Total Classes</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-emerald-700">Today</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.attendanceRate}%</p>
              <p className="text-xs font-medium text-slate-500">Today's Attendance</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <MessageSquareWarning className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-amber-700">{metrics.activePolls} Polls</span>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#0b1c30] tabular-nums">{metrics.pendingComplaints}</p>
              <p className="text-xs font-medium text-slate-500">Pending Complaints</p>
            </div>
          </div>
        </div>
      )}

      {/* Middle Row: Attendance Pulse Chart + Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Attendance Pulse */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0b1c30]">Attendance Pulse</h3>
              <p className="text-xs text-slate-500">Weekly campus presence consistency</p>
            </div>
            <span className="text-xs font-bold text-[#006591] bg-[#eff4ff] px-2.5 py-1 rounded-full">
              Avg: 94.3%
            </span>
          </div>

          <div className="flex items-end justify-between gap-3 h-40 pt-4 px-2">
            {WEEKLY_ATTENDANCE.map((item) => (
              <div key={item.day} className="flex-1 flex flex-col items-center h-full justify-end">
                <span className="text-[11px] font-semibold text-slate-600 tabular-nums mb-1">{item.pct}%</span>
                <div
                  className={`w-full max-w-[36px] rounded-t-lg transition-colors ${
                    item.highlight ? 'bg-[#4338ca]' : 'bg-[#dbeafe] hover:bg-[#93c5fd]'
                  }`}
                  style={{ height: `${item.pct}%` }}
                />
                <span
                  className={`text-xs mt-2 ${
                    item.highlight ? 'font-bold text-[#2a14b4]' : 'text-slate-500 font-medium'
                  }`}
                >
                  {item.day}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Latest Notices */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#0b1c30]">Latest Campus Notices</h3>
              <p className="text-xs text-slate-500">Announcements from Faculty & Administration</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notices')}
              className="text-xs font-semibold text-[#4338ca] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {notices.map((n) => (
              <div key={n.id} className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-100 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#0b1c30] truncate">{n.title}</h4>
                  <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                    {n.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{n.description}</p>
                <p className="text-[11px] text-slate-400">
                  {n.created_by} · {n.date}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Attendance Activity / Audit Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0b1c30]">Recent Attendance Activity</h3>
            <p className="text-xs text-slate-500">Teacher-verified attendance & audit trail</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="text-xs font-semibold text-[#4338ca] hover:underline cursor-pointer"
          >
            Go to Attendance
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {recentAudit.map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#eff4ff] text-[#4338ca] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-[#0b1c30] truncate">
                    {item.student_name} <span className="font-mono text-slate-500">({item.roll_number})</span> —{' '}
                    <span className="text-[#005e3f]">{item.new_status}</span>
                  </p>
                  <p className="text-slate-500 truncate">
                    {item.subject_name} · {item.session_label} · {item.method} · Verified by {item.changed_by}
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">{item.timestamp}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
