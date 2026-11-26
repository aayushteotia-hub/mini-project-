import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Fingerprint,
  Hash,
  History,
  RefreshCw,
  ScanFace,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
  VideoOff,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest } from '../api';
import { AcademicSession, AttendanceAuditEntry, AttendanceRecord, AuthUser, Student } from '../types';
import { Avatar } from './Avatar';

interface AttendanceHubProps {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type MethodTab = 'face' | 'roll';
type AttStatus = 'Present' | 'Late' | 'Excused' | 'Absent';

export const AttendanceHub: React.FC<AttendanceHubProps> = ({ user, onNotify }) => {
  const isStaff = user.role === 'teacher' || user.role === 'admin';

  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number>(1);
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [methodTab, setMethodTab] = useState<MethodTab>('face');
  const [logSubTab, setLogSubTab] = useState<'records' | 'audit'>('records');

  // Option 1: WebRTC + Demo Face Scanner State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraMode, setCameraMode] = useState<'idle' | 'webrtc' | 'simulated'>('idle');
  const [faceScanError, setFaceScanError] = useState<boolean>(false);
  const [matchedStudent, setMatchedStudent] = useState<Student | null>(null);
  const [confidenceScore, setConfidenceScore] = useState<number>(98.7);
  const [selectedDemoStudentId, setSelectedDemoStudentId] = useState<string>('');

  // Option 2: University Roll Number State
  const [rollQuery, setRollQuery] = useState('UNIV-2024-0842');
  const [rollStudent, setRollStudent] = useState<Student | null>(null);
  const [rollSearchError, setRollSearchError] = useState<string | null>(null);

  // Verification & Duplicate Check State
  const [selectedStatus, setSelectedStatus] = useState<AttStatus>('Present');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSavedMessage, setLastSavedMessage] = useState<string | null>(null);

  // Filters for Attendance Log
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState<'All' | AttStatus>('All');

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null,
    [sessions, selectedSessionId]
  );

  const registeredStudents = useMemo(
    () => students.filter((s) => s.face_registered === 1),
    [students]
  );

  const loadData = async () => {
    setLoading(true);
    try {
      const [sesRes, attRes, auditRes] = await Promise.all([
        apiRequest<{ sessions: AcademicSession[] }>('/api/sessions'),
        apiRequest<{ records: AttendanceRecord[] }>('/api/attendance'),
        apiRequest<{ logs: AttendanceAuditEntry[] }>('/api/attendance/audit-log'),
      ]);
      setSessions(sesRes.sessions);
      if (sesRes.sessions.length > 0 && !sesRes.sessions.some((s) => s.id === selectedSessionId)) {
        setSelectedSessionId(sesRes.sessions[0].id);
      }
      setRecords(attRes.records);
      setAuditLogs(auditRes.logs);

      if (isStaff) {
        const stuRes = await apiRequest<{ students: Student[] }>('/api/students');
        setStudents(stuRes.students);
        const firstReg = stuRes.students.find((s) => s.face_registered === 1);
        if (firstReg && !selectedDemoStudentId) {
          setSelectedDemoStudentId(String(firstReg.id));
        }
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load attendance data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-check duplicate whenever candidate or session changes
  const activeCandidate = methodTab === 'face' ? matchedStudent : rollStudent;

  useEffect(() => {
    async function checkDup() {
      if (!activeCandidate || !activeSession) {
        setDuplicateWarning(null);
        return;
      }
      try {
        const res = await apiRequest<{
          isDuplicate: boolean;
          existingRecord: { status: string; time: string } | null;
        }>(
          `/api/attendance/check-duplicate?studentId=${activeCandidate.id}&subjectId=${activeSession.subject_id}&sessionId=${activeSession.id}`
        );
        if (res.isDuplicate && res.existingRecord) {
          setDuplicateWarning(
            `Duplicate blocked: ${activeCandidate.name} (${activeCandidate.roll_number}) is already marked ${res.existingRecord.status} for ${activeSession.subject_name} · ${activeSession.session_label} at ${res.existingRecord.time}.`
          );
        } else {
          setDuplicateWarning(null);
        }
      } catch {
        setDuplicateWarning(null);
      }
    }
    checkDup();
  }, [activeCandidate, activeSession]);

  const startScanner = async () => {
    setFaceScanError(false);
    setMatchedStudent(null);
    setScannerActive(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraMode('simulated');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraMode('webrtc');
    } catch {
      setCameraMode('simulated');
    }
  };

  const stopScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerActive(false);
    setCameraMode('idle');
  };

  const runDemoFaceDetection = (simulateFailure = false) => {
    setLastSavedMessage(null);
    if (!scannerActive) {
      startScanner();
    }
    if (simulateFailure) {
      setMatchedStudent(null);
      setFaceScanError(true);
      return;
    }
    const target =
      registeredStudents.find((s) => String(s.id) === selectedDemoStudentId) || registeredStudents[0];
    if (!target) {
      setFaceScanError(true);
      return;
    }
    setFaceScanError(false);
    setMatchedStudent(target);
    setConfidenceScore(Number((97.4 + Math.random() * 2.2).toFixed(1)));
    setSelectedStatus('Present');
  };

  const handleSearchRoll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setRollSearchError(null);
    setLastSavedMessage(null);
    if (!rollQuery.trim()) return;
    try {
      const res = await apiRequest<{ student: Student }>(
        `/api/attendance/search-roll/${encodeURIComponent(rollQuery.trim())}`
      );
      setRollStudent(res.student);
      setSelectedStatus('Present');
    } catch (err) {
      setRollStudent(null);
      setRollSearchError(err instanceof Error ? err.message : 'Student not found');
    }
  };

  const handleConfirmAttendance = async () => {
    if (!activeCandidate || !activeSession) return;
    setSubmitting(true);
    setLastSavedMessage(null);
    try {
      const res = await apiRequest<{ message: string; record: AttendanceRecord }>('/api/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeCandidate.id,
          subjectId: activeSession.subject_id,
          sessionId: activeSession.id,
          status: selectedStatus,
          method: methodTab === 'face' ? 'Face Scanner' : 'Roll Number',
          confirmed: true,
          confidenceScore: methodTab === 'face' ? confidenceScore : null,
        }),
      });
      setLastSavedMessage(
        `${res.message} — ${activeCandidate.name} (${activeCandidate.roll_number}) · ${activeSession.subject_name} ${activeSession.session_label}`
      );
      onNotify(res.message, 'success');
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not mark attendance';
      if (msg.toLowerCase().includes('duplicate')) {
        setDuplicateWarning(msg);
      }
      onNotify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateRecordStatus = async (recordId: number, newStatus: AttStatus) => {
    try {
      await apiRequest(`/api/attendance/${recordId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, reason: 'Updated by faculty from Attendance Hub' }),
      });
      onNotify(`Attendance updated to ${newStatus} (Audit log recorded)`, 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const sessionRecords = useMemo(() => {
    if (user.role === 'student') return records;
    return activeSession ? records.filter((r) => r.session_id === activeSession.id) : records;
  }, [records, activeSession, user.role]);

  const filteredRecords = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return sessionRecords.filter((r) => {
      const matchesSearch =
        !q ||
        r.student_name.toLowerCase().includes(q) ||
        r.roll_number.toLowerCase().includes(q) ||
        r.subject_name.toLowerCase().includes(q);
      const matchesStatus = logStatusFilter === 'All' || r.status === logStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [sessionRecords, logSearch, logStatusFilter]);

  const presentCount = sessionRecords.filter((r) => r.status === 'Present').length;
  const lateCount = sessionRecords.filter((r) => r.status === 'Late').length;
  const absentCount = sessionRecords.filter((r) => r.status === 'Absent').length;
  const totalEnrolled = user.role === 'student' ? sessionRecords.length : Math.max(students.length, sessionRecords.length);
  const attRate =
    totalEnrolled > 0 ? Math.round(((presentCount + lateCount) / totalEnrolled) * 1000) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Success Banner */}
      {lastSavedMessage && (
        <div className="p-4 rounded-2xl bg-[#005e3f] text-white flex items-start justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">Attendance Marked Successfully</p>
              <p className="text-xs text-emerald-100 mt-0.5">{lastSavedMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSavedMessage(null)}
            className="text-xs px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards matching screenshot layout */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-[#eff4ff] text-[#4338ca] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">{user.role === 'student' ? 'Total Lectures' : 'Total Enrolled'}</p>
            <p className="text-xl font-bold text-[#0b1c30] tabular-nums">{totalEnrolled}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Present</p>
            <p className="text-xl font-bold text-[#0b1c30] tabular-nums">{presentCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Absent / Late</p>
            <p className="text-xl font-bold text-[#0b1c30] tabular-nums">
              {absentCount} <span className="text-xs font-normal text-slate-500">/ {lateCount} Late</span>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Attendance Rate</p>
            <p className="text-xl font-bold text-[#006591] tabular-nums">{attRate}%</p>
          </div>
        </div>
      </div>

      {/* Staff Attendance Marking Workspace */}
      {isStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Session Selector + Dual Method Interface */}
          <div className="lg:col-span-7 space-y-4">
            {/* Active Session Selector Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#006591]">
                    Live Academic Session
                  </span>
                  <h2 className="text-base font-bold text-[#0b1c30]">Select Subject & Lecture Session</h2>
                </div>
                <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full self-start">
                  Teacher Confirmation Required
                </span>
              </div>

              <select
                aria-label="Select Academic Session"
                value={selectedSessionId}
                onChange={(e) => {
                  setSelectedSessionId(Number(e.target.value));
                  setLastSavedMessage(null);
                }}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#f8f9ff] text-sm font-semibold text-[#0b1c30] focus:outline-none focus:border-[#4338ca]"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subject_name} ({s.subject_code}) · {s.session_label} · {s.class_name} ({s.start_time})
                  </option>
                ))}
              </select>

              {activeSession && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                  <span>Faculty: <strong className="text-[#0b1c30]">{activeSession.teacher_name}</strong></span>
                  <span>·</span>
                  <span>Room: <strong className="text-[#0b1c30]">{activeSession.room}</strong></span>
                  <span>·</span>
                  <span>Time: <strong className="text-[#4338ca]">{activeSession.start_time} – {activeSession.end_time}</strong></span>
                </div>
              )}
            </div>

            {/* Dual Attendance Method Switcher */}
            <div className="bg-[#e5eeff] p-1.5 rounded-xl grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMethodTab('face');
                  setFaceScanError(false);
                }}
                className={`h-10 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  methodTab === 'face'
                    ? 'bg-white text-[#2a14b4] shadow-xs'
                    : 'text-slate-600 hover:text-[#0b1c30]'
                }`}
              >
                <ScanFace className="w-4 h-4" />
                <span>Option 1: Face Scanner</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMethodTab('roll');
                  stopScanner();
                }}
                className={`h-10 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  methodTab === 'roll'
                    ? 'bg-white text-[#2a14b4] shadow-xs'
                    : 'text-slate-600 hover:text-[#0b1c30]'
                }`}
              >
                <Hash className="w-4 h-4" />
                <span>Option 2: Roll Number</span>
              </button>
            </div>

            {/* Option 1: Face Scanner Viewport */}
            {methodTab === 'face' ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
                <div className="relative aspect-16/10 w-full rounded-2xl bg-[#0f172a] overflow-hidden flex flex-col justify-between p-4">
                  {cameraMode === 'webrtc' ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="absolute inset-0 w-full h-full object-cover opacity-80"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#0b1c30] via-[#1e293b] to-[#1e1b4b]" />
                  )}

                  {scannerActive && !faceScanError && (
                    <div className="absolute inset-x-0 top-4 h-0.5 bg-sky-400 shadow-[0_0_12px_#38bdf8] animate-scanline" />
                  )}

                  {/* Top Camera Telemetry */}
                  <div className="relative z-10 flex items-center justify-between text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-slate-900/80 text-white font-semibold flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          scannerActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      {scannerActive
                        ? cameraMode === 'webrtc'
                          ? 'WEBRTC CAMERA ACTIVE'
                          : 'DEMO CAMERA ACTIVE'
                        : 'CAMERA STANDBY'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#4338ca]/90 text-white font-mono">
                      Face Vector Engine
                    </span>
                  </div>

                  {/* Center Biometric Reticle */}
                  <div className="relative z-10 flex-1 flex items-center justify-center py-2">
                    <div className="relative w-44 h-44 rounded-xl flex items-center justify-center">
                      <div className="absolute top-0 left-0 w-5 h-5 border-t-4 border-l-4 border-sky-400 rounded-tl-lg" />
                      <div className="absolute top-0 right-0 w-5 h-5 border-t-4 border-r-4 border-sky-400 rounded-tr-lg" />
                      <div className="absolute bottom-0 left-0 w-5 h-5 border-b-4 border-l-4 border-sky-400 rounded-bl-lg" />
                      <div className="absolute bottom-0 right-0 w-5 h-5 border-b-4 border-r-4 border-sky-400 rounded-br-lg" />

                      <div
                        className={`w-32 h-36 rounded-full border-2 border-dashed flex flex-col items-center justify-center ${
                          faceScanError
                            ? 'border-rose-400 bg-rose-500/15'
                            : matchedStudent
                              ? 'border-emerald-400 bg-emerald-500/10'
                              : 'border-sky-400/70'
                        }`}
                      >
                        <ScanFace
                          className={`w-9 h-9 ${
                            faceScanError
                              ? 'text-rose-300'
                              : matchedStudent
                                ? 'text-emerald-300'
                                : 'text-sky-300/70'
                          }`}
                        />
                      </div>

                      {matchedStudent && !faceScanError && (
                        <div className="absolute -bottom-2 px-3 py-0.5 rounded-full bg-slate-900/90 text-emerald-300 text-xs font-bold shadow-md">
                          Target Locked: {confidenceScore}%
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Match Status */}
                  <div className="relative z-10 bg-slate-900/85 backdrop-blur-md rounded-xl p-2.5 flex items-center justify-between text-xs text-white">
                    <span className="font-mono text-sky-200 truncate">
                      {matchedStudent
                        ? `Template: ${matchedStudent.face_template_hash || 'MATCHED'}`
                        : 'Select registered student & scan to verify'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/10 font-semibold shrink-0">
                      {registeredStudents.length} Registered
                    </span>
                  </div>
                </div>

                {/* Face Not Recognized Error Card (Rule 8: Never auto-marks absent) */}
                {faceScanError && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                    <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                      <ShieldAlert className="w-5 h-5 text-rose-600" />
                      <span>Face Not Recognized.</span>
                    </div>
                    <p className="text-xs text-rose-700">
                      Student was NOT marked absent automatically. Choose a recovery option below:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => runDemoFaceDetection(false)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 text-xs font-semibold hover:bg-rose-100 cursor-pointer flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Try Scanning Again</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMethodTab('roll');
                          stopScanner();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#4338ca] text-white text-xs font-semibold hover:bg-[#2a14b4] cursor-pointer flex items-center gap-1.5"
                      >
                        <Hash className="w-3.5 h-3.5" />
                        <span>Use University Roll Number</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Scanner Controls + Demo Match Target Selector */}
                <div className="p-3.5 rounded-xl bg-[#f8f9ff] border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <label htmlFor="demo-face-target" className="text-xs font-semibold text-slate-600 shrink-0">
                      Registered Face Target:
                    </label>
                    <select
                      id="demo-face-target"
                      value={selectedDemoStudentId}
                      onChange={(e) => setSelectedDemoStudentId(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0b1c30]"
                    >
                      {registeredStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.roll_number}) — Registered
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => runDemoFaceDetection(false)}
                      className="h-9 px-3 rounded-lg bg-[#4338ca] hover:bg-[#2a14b4] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Detect & Identify</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopScanner}
                      className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <VideoOff className="w-3.5 h-3.5" />
                      <span>Stop Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runDemoFaceDetection(true)}
                      className="h-9 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Test Unrecognized</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMethodTab('roll');
                        stopScanner();
                      }}
                      className="h-9 px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Hash className="w-3.5 h-3.5" />
                      <span>Use Roll No.</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Option 2: University Roll Number Manual Search */
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#0b1c30]">University Roll Number Entry</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Non-biometric attendance workflow: Enter Roll Number → Search Student → Verify → Save.
                  </p>
                </div>

                <form onSubmit={handleSearchRoll} className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rollQuery}
                      onChange={(e) => setRollQuery(e.target.value)}
                      placeholder="Enter Roll Number (e.g. UNIV-2024-0842)"
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#f8f9ff] font-mono text-sm text-[#0b1c30] focus:outline-none focus:bg-white focus:border-[#4338ca]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    <Search className="w-4 h-4" />
                    <span>Search Student</span>
                  </button>
                </form>

                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">Quick Roll Lookup:</p>
                  <div className="flex flex-wrap gap-2">
                    {students.slice(0, 5).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setRollQuery(s.roll_number);
                          setRollStudent(s);
                          setRollSearchError(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#eff4ff] hover:bg-[#dce9ff] text-[#2a14b4] font-mono text-xs font-semibold cursor-pointer"
                      >
                        {s.roll_number} ({s.name.split(' ')[0]})
                      </button>
                    ))}
                  </div>
                </div>

                {rollSearchError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{rollSearchError}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Candidate Verification & Confirmation Card */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#005e3f]" />
                  <h3 className="text-base font-bold text-[#0b1c30]">Teacher Verification Card</h3>
                </div>
                {activeCandidate && methodTab === 'face' && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold tabular-nums">
                    {confidenceScore}% Match
                  </span>
                )}
              </div>

              {activeCandidate && activeSession ? (
                <>
                  {/* Student Profile Preview */}
                  <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#eff4ff] border border-indigo-100">
                    <Avatar
                      name={activeCandidate.name}
                      size="lg"
                      faceRegistered={Boolean(activeCandidate.face_registered)}
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="text-base font-bold text-[#0b1c30] truncate">{activeCandidate.name}</h4>
                      <p className="text-xs font-mono font-bold text-[#2a14b4]">{activeCandidate.roll_number}</p>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        {activeCandidate.branch} · Sem {activeCandidate.semester} Sec {activeCandidate.section}
                      </p>
                    </div>
                  </div>

                  {/* Verification Fields Table (Section 4.2 & 4.3) */}
                  <div className="divide-y divide-slate-100 text-xs border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2.5 flex justify-between bg-white">
                      <span className="text-slate-500">Subject</span>
                      <span className="font-semibold text-[#0b1c30]">{activeSession.subject_name} ({activeSession.subject_code})</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between bg-slate-50/60">
                      <span className="text-slate-500">Class Session</span>
                      <span className="font-semibold text-[#0b1c30]">{activeSession.session_label}</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between bg-white">
                      <span className="text-slate-500">Date & Time</span>
                      <span className="font-mono font-medium text-[#0b1c30]">
                        {new Date().toISOString().slice(0, 10)} · {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between bg-slate-50/60">
                      <span className="text-slate-500">Verifying Teacher</span>
                      <span className="font-semibold text-[#0b1c30]">{user.name}</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between bg-white">
                      <span className="text-slate-500">Attendance Method</span>
                      <span className="font-semibold text-[#006591]">
                        {methodTab === 'face' ? 'Face Scanner' : 'University Roll Number'}
                      </span>
                    </div>
                  </div>

                  {/* Duplicate Prevention Check */}
                  {duplicateWarning ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Duplicate Attendance Blocked</p>
                        <p className="mt-0.5 leading-relaxed">{duplicateWarning}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                      <Fingerprint className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Duplicate Check Passed</p>
                        <p className="mt-0.5">
                          No existing record for {activeCandidate.name} in {activeSession.subject_name} ({activeSession.session_label}).
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Attendance Status Selector */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1.5">Attendance Status</p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['Present', 'Late', 'Excused', 'Absent'] as AttStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setSelectedStatus(st)}
                          className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            selectedStatus === st
                              ? st === 'Present'
                                ? 'bg-[#005e3f] text-white'
                                : st === 'Late'
                                  ? 'bg-amber-500 text-white'
                                  : st === 'Absent'
                                    ? 'bg-[#ba1a1a] text-white'
                                    : 'bg-[#006591] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Confirm Button */}
                  <button
                    type="button"
                    disabled={submitting || Boolean(duplicateWarning)}
                    onClick={handleConfirmAttendance}
                    className="w-full h-11 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Saving Attendance...'
                        : duplicateWarning
                          ? 'Duplicate Blocked (Already Recorded)'
                          : 'Confirm Student & Mark Attendance'}
                    </span>
                  </button>
                </>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#eff4ff] text-[#4338ca] mx-auto flex items-center justify-center">
                    <ScanFace className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-[#0b1c30]">Awaiting Student Identification</p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    {methodTab === 'face'
                      ? 'Click "Detect & Identify" on the Face Scanner to preview a registered student before confirming.'
                      : 'Enter a University Roll Number and click "Search Student" to verify identity.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attendance Records & Audit Log */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setLogSubTab('records')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                logSubTab === 'records' ? 'bg-white text-[#2a14b4] shadow-xs' : 'text-slate-600'
              }`}
            >
              {user.role === 'student' ? 'My Attendance Records' : 'Session Attendance Log'} ({sessionRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setLogSubTab('audit')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                logSubTab === 'audit' ? 'bg-white text-[#2a14b4] shadow-xs' : 'text-slate-600'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit Log ({auditLogs.length})</span>
            </button>
          </div>

          {logSubTab === 'records' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter name, roll, subject..."
                  className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-[#f8f9ff] text-xs focus:outline-none focus:bg-white"
                />
              </div>
              <select
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value as 'All' | AttStatus)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="All">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Excused">Excused</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading attendance records...</div>
        ) : logSubTab === 'records' ? (
          filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No attendance records match the current filter.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Roll Number</th>
                    <th className="px-4 py-3 font-semibold">Subject · Session</th>
                    <th className="px-4 py-3 font-semibold">Date & Time</th>
                    <th className="px-4 py-3 font-semibold">Method</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    {isStaff && <th className="px-4 py-3 font-semibold text-right">Update</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-[#0b1c30]">{rec.student_name}</td>
                      <td className="px-4 py-3 font-mono text-[#2a14b4]">{rec.roll_number}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {rec.subject_name} · <span className="text-slate-500">{rec.session_label}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                        {rec.date} · {rec.time}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            rec.method === 'Face Scanner'
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {rec.method}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold ${
                            rec.status === 'Present'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rec.status === 'Late'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : rec.status === 'Absent'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      {isStaff && (
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Change status for ${rec.student_name}`}
                            value={rec.status}
                            onChange={(e) => handleUpdateRecordStatus(rec.id, e.target.value as AttStatus)}
                            className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                          >
                            <option value="Present">Present</option>
                            <option value="Late">Late</option>
                            <option value="Excused">Excused</option>
                            <option value="Absent">Absent</option>
                          </select>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8f9ff] text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Subject · Session</th>
                  <th className="px-4 py-3 font-semibold">Change</th>
                  <th className="px-4 py-3 font-semibold">Verified By</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">{log.timestamp}</td>
                    <td className="px-4 py-3 font-semibold text-[#0b1c30]">
                      {log.student_name} <span className="font-mono text-slate-500">({log.roll_number})</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {log.subject_name} · {log.session_label}
                    </td>
                    <td className="px-4 py-3">
                      {log.previous_status ? `${log.previous_status} → ` : ''}
                      <strong className="text-[#005e3f]">{log.new_status}</strong>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{log.changed_by}</td>
                    <td className="px-4 py-3 text-slate-500">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
