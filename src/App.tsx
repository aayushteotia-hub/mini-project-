import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquareWarning,
  ScanFace,
  ShieldAlert,
  UserCheck,
  UserCog,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './api';
import { AcademicsView } from './components/AcademicsView';
import { AttendanceHub } from './components/AttendanceHub';
import { Avatar } from './components/Avatar';
import { CampusHubView } from './components/CampusHubView';
import { DashboardHome } from './components/DashboardHome';
import { LoginView } from './components/LoginView';
import { StudentsView } from './components/StudentsView';
import { AuthUser, NotificationItem } from './types';

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  adminSubTab?: 'teachers' | 'courses' | 'departments' | 'classes' | 'subjects' | 'users';
}

function getNavItems(role: AuthUser['role']): NavItem[] {
  if (role === 'admin') {
    return [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
      { id: 'admin-teachers', label: 'Teachers', icon: <UserCheck className="w-4 h-4" />, adminSubTab: 'teachers' },
      { id: 'admin-courses', label: 'Courses', icon: <BookOpen className="w-4 h-4" />, adminSubTab: 'courses' },
      { id: 'admin-departments', label: 'Departments', icon: <Building2 className="w-4 h-4" />, adminSubTab: 'departments' },
      { id: 'admin-classes', label: 'Classes', icon: <Layers className="w-4 h-4" />, adminSubTab: 'classes' },
      { id: 'admin-subjects', label: 'Subjects', icon: <Award className="w-4 h-4" />, adminSubTab: 'subjects' },
      { id: 'admin-users', label: 'User Accounts', icon: <UserCog className="w-4 h-4" />, adminSubTab: 'users' },
      { id: 'attendance', label: 'Attendance', icon: <ScanFace className="w-4 h-4" /> },
      { id: 'fees', label: 'Fees & Accounts', icon: <Wallet className="w-4 h-4" /> },
      { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" /> },
      { id: 'complaints', label: 'Complaints', icon: <MessageSquareWarning className="w-4 h-4" /> },
      { id: 'voting', label: 'Voting', icon: <Vote className="w-4 h-4" /> },
    ];
  }

  if (role === 'teacher') {
    return [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'students', label: 'Student Information', icon: <Users className="w-4 h-4" /> },
      { id: 'attendance', label: 'Attendance', icon: <ScanFace className="w-4 h-4" /> },
      { id: 'marks', label: 'Marks / Grades', icon: <Award className="w-4 h-4" /> },
      { id: 'performance', label: 'Behaviour / Performance', icon: <ClipboardCheck className="w-4 h-4" /> },
      { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-4 h-4" /> },
      { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" /> },
      { id: 'complaints', label: 'Complaints', icon: <MessageSquareWarning className="w-4 h-4" /> },
      { id: 'voting', label: 'Voting', icon: <Vote className="w-4 h-4" /> },
      { id: 'communication', label: 'Help & Chat', icon: <MessageCircle className="w-4 h-4" /> },
    ];
  }

  return [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'students', label: 'My Profile', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'attendance', label: 'Attendance', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'marks', label: 'Marks & Grades', icon: <Award className="w-4 h-4" /> },
    { id: 'performance', label: 'Performance', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'timetable', label: 'Timetable', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'complaints', label: 'Complaints', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'voting', label: 'Voting', icon: <Vote className="w-4 h-4" /> },
    { id: 'communication', label: 'Help & Chat', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'fees', label: 'Fees', icon: <Wallet className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
  ];
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setUnreadCount(res.notifications.filter((n) => n.is_read === 0).length);
    } catch {
      // ignore background poll error
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setActiveTab('dashboard');
    setDrawerOpen(false);
  };

  if (!user) {
    return (
      <LoginView
        onLoginSuccess={(loggedUser) => {
          setUser(loggedUser);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  const navItems = getNavItems(user.role);
  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  const handleSelectNav = (id: string) => {
    setActiveTab(id);
    setDrawerOpen(false);
  };

  const renderContent = () => {
    if (activeTab === 'dashboard') {
      return <DashboardHome user={user} onNavigate={handleSelectNav} />;
    }
    if (activeTab === 'students') {
      return <StudentsView user={user} onNotify={notify} />;
    }
    if (activeTab === 'attendance') {
      return <AttendanceHub user={user} onNotify={notify} />;
    }
    if (activeTab === 'marks' || activeTab === 'performance' || activeTab === 'timetable' || activeTab === 'fees') {
      return <AcademicsView user={user} section={activeTab} onNotify={notify} />;
    }
    if (activeTab.startsWith('admin-') && activeNav.adminSubTab) {
      return (
        <AcademicsView
          user={user}
          section="admin-entities"
          initialAdminTab={activeNav.adminSubTab}
          onNotify={notify}
        />
      );
    }
    if (
      activeTab === 'notices' ||
      activeTab === 'complaints' ||
      activeTab === 'voting' ||
      activeTab === 'communication' ||
      activeTab === 'notifications'
    ) {
      return (
        <CampusHubView
          user={user}
          section={activeTab}
          onNotify={notify}
          onRefreshNotifications={refreshNotifications}
        />
      );
    }
    return <DashboardHome user={user} onNavigate={handleSelectNav} />;
  };

  return (
    <div className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] flex flex-col lg:flex-row">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm bg-[#0b1c30] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium">
          {toast.type === 'error' ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-[#2a14b4] text-amber-300 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold text-[#0b1c30] truncate">USMS Portal</span>
            <span className="block text-[11px] font-medium text-amber-700 capitalize">{user.role} Console</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#eff4ff] text-[#2a14b4]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0b1c30]'
                }`}
              >
                <span className={active ? 'text-[#4338ca]' : 'text-slate-400'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <Avatar name={user.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0b1c30] truncate">{user.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out / Switch Role</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-white h-full flex flex-col shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#2a14b4] text-amber-300 flex items-center justify-center">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span className="font-bold text-sm text-[#0b1c30]">USMS Portal</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      active ? 'bg-[#eff4ff] text-[#2a14b4]' : 'text-slate-600'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-10 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-700 truncate">
                University Student Management System
              </p>
              <h2 className="text-sm font-bold text-[#0b1c30] truncate">{activeNav.label}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectNav('notifications')}
              aria-label="Notifications"
              className="relative w-10 h-10 rounded-xl bg-[#f8f9ff] hover:bg-[#eff4ff] border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ba1a1a] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <Avatar name={user.name} size="sm" />
              <div className="text-xs">
                <p className="font-bold text-[#0b1c30] leading-tight">{user.name}</p>
                <p className="text-[11px] text-slate-500 capitalize">{user.role}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {renderContent()}
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 flex items-center justify-around px-2">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
            { id: 'attendance', label: 'Attendance', icon: <ScanFace className="w-5 h-5" /> },
            { id: 'students', label: 'Students', icon: <Users className="w-5 h-5" /> },
            { id: 'notices', label: 'Notices', icon: <Megaphone className="w-5 h-5" /> },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectNav(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-[#2a14b4]' : 'text-slate-500'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-semibold text-slate-500 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
