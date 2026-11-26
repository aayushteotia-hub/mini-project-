import React, { useState } from 'react';
import { GraduationCap, ShieldCheck, BookOpenCheck, UserCheck, Lock, Mail, ArrowRight, AlertCircle } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import { AuthUser, UserRole } from '../types';

interface LoginViewProps {
  onLoginSuccess: (user: AuthUser) => void;
}

const ROLE_OPTIONS: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  icon: React.ReactNode;
}> = [
  {
    role: 'admin',
    title: 'Administrator',
    subtitle: 'Full campus registry, courses, users & notices',
    email: 'admin@usms.edu',
    icon: <ShieldCheck className="w-5 h-5" />,
  },
  {
    role: 'teacher',
    title: 'Teacher / Faculty',
    subtitle: 'Face & Roll attendance, marks, timetable & notices',
    email: 'teacher@usms.edu',
    icon: <BookOpenCheck className="w-5 h-5" />,
  },
  {
    role: 'student',
    title: 'Student',
    subtitle: 'Profile, attendance, grades, complaints & voting',
    email: 'student@usms.edu',
    icon: <UserCheck className="w-5 h-5" />,
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('teacher');
  const [email, setEmail] = useState('teacher@usms.edu');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRoleSelect = (role: UserRole, defaultEmail: string) => {
    setSelectedRole(role);
    setEmail(defaultEmail);
    setError(null);
  };

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, role: selectedRole }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9ff] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Academic Identity Panel */}
        <div className="lg:col-span-5 bg-[#2a14b4] text-white rounded-2xl p-8 flex flex-col justify-between shadow-lg relative overflow-hidden">
          <div className="absolute -right-12 -bottom-12 w-56 h-56 rounded-full bg-amber-400/15 pointer-events-none" />
          <div className="absolute -left-10 top-1/3 w-36 h-36 rounded-full bg-sky-400/15 pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-400 text-[#0b1c30] flex items-center justify-center shadow-sm">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">Academic Portal</p>
                <h1 className="text-lg font-bold leading-tight text-white">University Student Management System</h1>
              </div>
            </div>

            <div className="space-y-3 pt-4">
              <h2 className="text-2xl sm:text-3xl font-bold leading-tight text-balance">
                Unified Campus Operations & Dual-Mode Attendance
              </h2>
              <p className="text-sm text-indigo-100 leading-relaxed">
                Clean role-based dashboards for Administrators, Faculty, and Students featuring WebRTC Face Scanner, University Roll Number verification, Marks, Notices, Complaints, and Voting.
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-8 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
              One-Click Viva Demo Access
            </p>
            <div className="grid grid-cols-1 gap-2">
              {ROLE_OPTIONS.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(item.role)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-left transition-colors cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-amber-300 shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-white truncate">
                        Enter as {item.title}
                      </span>
                      <span className="block text-xs text-indigo-200 truncate">{item.email}</span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Login / Authentication Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm flex flex-col justify-center">
          <div className="mb-6">
            <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider mb-1">
              Login / Authentication
            </p>
            <h2 className="text-2xl font-bold text-[#0b1c30]">Sign in to your role workspace</h2>
            <p className="text-sm text-slate-500 mt-1">
              Select your university role below or use One-Click Viva Demo Access on the left.
            </p>
          </div>

          {/* Role Selector Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-6">
            {ROLE_OPTIONS.map((opt) => {
              const active = selectedRole === opt.role;
              return (
                <button
                  key={opt.role}
                  type="button"
                  onClick={() => handleRoleSelect(opt.role, opt.email)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#4338ca] bg-[#eff4ff] ring-2 ring-[#4338ca]/15'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className={`mb-1.5 ${active ? 'text-[#2a14b4]' : 'text-slate-500'}`}>{opt.icon}</div>
                  <p className={`text-sm font-semibold ${active ? 'text-[#2a14b4]' : 'text-[#0b1c30]'}`}>
                    {opt.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{opt.subtitle}</p>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleManualLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                University Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#f8f9ff] text-sm text-[#0b1c30] focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                  placeholder="name@usms.edu"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-[#f8f9ff] text-sm text-[#0b1c30] focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15"
                  placeholder="Enter your password"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Demo credentials: <span className="font-mono text-slate-700">admin123</span> /{' '}
                <span className="font-mono text-slate-700">teacher123</span> /{' '}
                <span className="font-mono text-slate-700">student123</span>
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-11 rounded-xl bg-[#4338ca] hover:bg-[#2a14b4] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{loading ? 'Signing in...' : `Sign In as ${ROLE_OPTIONS.find((r) => r.role === selectedRole)?.title}`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin(selectedRole)}
                className="h-11 px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Quick Demo Login
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
