import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  HelpCircle,
  Megaphone,
  MessageCircle,
  MessageSquareWarning,
  Plus,
  Send,
  Trash2,
  Vote,
} from 'lucide-react';
import { apiRequest } from '../api';
import { AuthUser, ChatMessage, Complaint, HelpRequest, Notice, NotificationItem, Poll, Teacher } from '../types';

interface CampusHubViewProps {
  user: AuthUser;
  section: 'notices' | 'complaints' | 'voting' | 'communication' | 'notifications';
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefreshNotifications: () => void;
}

export const CampusHubView: React.FC<CampusHubViewProps> = ({
  user,
  section,
  onNotify,
  onRefreshNotifications,
}) => {
  const isStaff = user.role === 'admin' || user.role === 'teacher';

  const [notices, setNotices] = useState<Notice[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Notice Form
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    description: '',
    category: 'Exam Notice',
  });

  // Complaint Form
  const [complaintForm, setComplaintForm] = useState({
    category: 'Academic',
    subject: '',
    description: '',
  });
  const [reviewDraft, setReviewDraft] = useState<Record<number, { status: string; response: string }>>({});

  // Poll Form
  const [pollForm, setPollForm] = useState({
    title: '',
    description: '',
    category: 'Academic',
    option1: '',
    option2: '',
    option3: '',
  });

  // Help Request & Chat
  const [helpForm, setHelpForm] = useState({ teacher_id: 1, subject: '', message: '' });
  const [helpReplyDraft, setHelpReplyDraft] = useState<Record<number, string>>({});
  const [chatText, setChatText] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [nRes, cRes, pRes, hRes, mRes, tRes, notRes] = await Promise.all([
        apiRequest<{ notices: Notice[] }>('/api/notices'),
        apiRequest<{ complaints: Complaint[] }>('/api/complaints'),
        apiRequest<{ polls: Poll[] }>('/api/polls'),
        apiRequest<{ helpRequests: HelpRequest[] }>('/api/help-requests'),
        apiRequest<{ messages: ChatMessage[] }>('/api/messages'),
        apiRequest<{ teachers: Teacher[] }>('/api/teachers'),
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setNotices(nRes.notices);
      setComplaints(cRes.complaints);
      setPolls(pRes.polls);
      setHelpRequests(hRes.helpRequests);
      setMessages(mRes.messages);
      setTeachers(tRes.teachers);
      setNotifications(notRes.notifications);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load campus feed', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/notices', {
        method: 'POST',
        body: JSON.stringify(noticeForm),
      });
      setNoticeForm({ title: '', description: '', category: 'Exam Notice' });
      onNotify('Notice published and students notified', 'success');
      await loadData();
      onRefreshNotifications();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to post notice', 'error');
    }
  };

  const handleDeleteNotice = async (id: number) => {
    await apiRequest(`/api/notices/${id}`, { method: 'DELETE' });
    onNotify('Notice deleted', 'info');
    await loadData();
  };

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/complaints', {
        method: 'POST',
        body: JSON.stringify(complaintForm),
      });
      setComplaintForm({ category: 'Academic', subject: '', description: '' });
      onNotify('Complaint submitted for Faculty/Admin review', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit complaint', 'error');
    }
  };

  const handleReviewComplaint = async (c: Complaint) => {
    const draft = reviewDraft[c.id] || { status: c.status, response: c.response };
    try {
      await apiRequest(`/api/complaints/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify(draft),
      });
      onNotify(`Complaint updated to ${draft.status}`, 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update complaint', 'error');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [pollForm.option1, pollForm.option2, pollForm.option3].filter((o) => o.trim().length > 0);
    if (options.length < 2) {
      onNotify('Provide at least 2 poll options', 'error');
      return;
    }
    try {
      await apiRequest('/api/polls', {
        method: 'POST',
        body: JSON.stringify({
          title: pollForm.title,
          description: pollForm.description,
          category: pollForm.category,
          options,
        }),
      });
      setPollForm({ title: '', description: '', category: 'Academic', option1: '', option2: '', option3: '' });
      onNotify('Poll launched', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create poll', 'error');
    }
  };

  const handleVote = async (pollId: number, optionId: number) => {
    try {
      await apiRequest(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      onNotify('Your vote has been recorded', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Vote failed', 'error');
    }
  };

  const handleSubmitHelpRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/help-requests', {
        method: 'POST',
        body: JSON.stringify(helpForm),
      });
      setHelpForm({ teacher_id: teachers[0]?.id || 1, subject: '', message: '' });
      onNotify('Help request sent to faculty', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send help request', 'error');
    }
  };

  const handleReplyHelp = async (id: number) => {
    const reply = helpReplyDraft[id] || '';
    if (!reply.trim()) return;
    try {
      await apiRequest(`/api/help-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ reply, status: 'Responded' }),
      });
      onNotify('Response sent to student', 'success');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to respond', 'error');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ message: chatText }),
      });
      setChatText('');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    await loadData();
    onRefreshNotifications();
    onNotify('All notifications marked read', 'success');
  };

  if (loading) {
    return <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">Loading...</div>;
  }

  // =====================================
  // 1. NOTICES / ANNOUNCEMENTS
  // =====================================
  if (section === 'notices') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Notices & Announcements</h1>
          <p className="text-sm text-slate-500">Exam schedules, class notices, holidays, and university updates.</p>
        </div>

        {isStaff && (
          <form onSubmit={handleCreateNotice} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#0b1c30] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#4338ca]" /> Publish New Notice
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                placeholder="Notice Title"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              />
              <select
                value={noticeForm.category}
                onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                <option value="Exam Notice">Exam Notice</option>
                <option value="Class Notice">Class Notice</option>
                <option value="Holiday Notice">Holiday Notice</option>
                <option value="Assignment Notice">Assignment Notice</option>
                <option value="University Announcement">University Announcement</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <textarea
                required
                rows={2}
                value={noticeForm.description}
                onChange={(e) => setNoticeForm({ ...noticeForm, description: e.target.value })}
                placeholder="Write notice details..."
                className="flex-1 p-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              />
              <button type="submit" className="h-10 px-5 rounded-xl bg-[#4338ca] text-white font-semibold self-end cursor-pointer">
                Publish Notice
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notices.map((n) => (
            <div key={n.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
                  {n.category}
                </span>
                {isStaff && (
                  <button type="button" onClick={() => handleDeleteNotice(n.id)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <h3 className="text-base font-bold text-[#0b1c30]">{n.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{n.description}</p>
              <p className="text-[11px] text-slate-400 pt-1">
                Posted by <strong className="text-slate-600">{n.created_by}</strong> · {n.date}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =====================================
  // 2. COMPLAINTS SYSTEM
  // =====================================
  if (section === 'complaints') {
    const statuses = ['Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected'];
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Complaints & Resolution</h1>
          <p className="text-sm text-slate-500">
            Student → Submit Complaint → Faculty / Admin Review & Status Tracking.
          </p>
        </div>

        {user.role === 'student' && (
          <form onSubmit={handleCreateComplaint} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#0b1c30] flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-[#4338ca]" /> Submit a New Complaint
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={complaintForm.category}
                onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value })}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              >
                {['Academic', 'Attendance', 'Infrastructure', 'Faculty', 'Examination', 'Technical', 'Other'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                required
                value={complaintForm.subject}
                onChange={(e) => setComplaintForm({ ...complaintForm, subject: e.target.value })}
                placeholder="Complaint Subject"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <textarea
                required
                rows={2}
                value={complaintForm.description}
                onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                placeholder="Describe the issue clearly..."
                className="flex-1 p-3 rounded-xl border border-slate-200 bg-[#f8f9ff]"
              />
              <button type="submit" className="h-10 px-5 rounded-xl bg-[#4338ca] text-white font-semibold self-end cursor-pointer">
                Submit Complaint
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3.5">
          {complaints.map((c) => {
            const draft = reviewDraft[c.id] || { status: c.status, response: c.response };
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#eff4ff] text-[#2a14b4] font-semibold">{c.category}</span>
                      <span className="font-mono text-slate-500">{c.roll_number}</span>
                      <span className="text-slate-600 font-medium">{c.student_name}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0b1c30] mt-1">{c.subject}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold ${
                      c.status === 'Resolved'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : c.status === 'Rejected'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>

                <p className="text-slate-600 leading-relaxed">{c.description}</p>

                {c.response && (
                  <div className="p-3 rounded-xl bg-[#f8f9ff] border border-indigo-100 text-slate-700">
                    <strong className="text-[#2a14b4]">Review Response ({c.reviewed_by || 'Staff'}):</strong> {c.response}
                  </div>
                )}

                {isStaff && (
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setReviewDraft({ ...reviewDraft, [c.id]: { ...draft, status: e.target.value } })
                      }
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {statuses.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <input
                      value={draft.response}
                      onChange={(e) =>
                        setReviewDraft({ ...reviewDraft, [c.id]: { ...draft, response: e.target.value } })
                      }
                      placeholder="Write official review response..."
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
                    />
                    <button
                      type="button"
                      onClick={() => handleReviewComplaint(c)}
                      className="h-9 px-4 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer"
                    >
                      Update Status
                    </button>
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
  // 3. VOTING / CAMPUS POLLS
  // =====================================
  if (section === 'voting') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">University Voting & Polls</h1>
          <p className="text-sm text-slate-500">Vote on academic scheduling, tech fest themes, and campus decisions.</p>
        </div>

        {isStaff && (
          <form onSubmit={handleCreatePoll} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#0b1c30] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#4338ca]" /> Create New Poll
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={pollForm.title}
                onChange={(e) => setPollForm({ ...pollForm, title: e.target.value })}
                placeholder="Poll Question / Title"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
              <input
                value={pollForm.description}
                onChange={(e) => setPollForm({ ...pollForm, description: e.target.value })}
                placeholder="Short description"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
              <input
                required
                value={pollForm.option1}
                onChange={(e) => setPollForm({ ...pollForm, option1: e.target.value })}
                placeholder="Option 1 *"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
              <input
                required
                value={pollForm.option2}
                onChange={(e) => setPollForm({ ...pollForm, option2: e.target.value })}
                placeholder="Option 2 *"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
              <input
                value={pollForm.option3}
                onChange={(e) => setPollForm({ ...pollForm, option3: e.target.value })}
                placeholder="Option 3 (optional)"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
              />
              <button type="submit" className="h-9 px-4 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer">
                Launch Poll
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {polls.map((poll) => {
            const totalVotes = poll.options.reduce((acc, o) => acc + o.votes, 0);
            return (
              <div key={poll.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      {poll.category}
                    </span>
                    <span className="text-slate-400 font-mono tabular-nums">{totalVotes} votes</span>
                  </div>
                  <h3 className="text-base font-bold text-[#0b1c30] flex items-center gap-2">
                    <Vote className="w-4 h-4 text-[#4338ca]" /> {poll.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">{poll.description}</p>
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                    const isMine = poll.userVotedOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(poll.userVotedOptionId)}
                        onClick={() => handleVote(poll.id, opt.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-all relative overflow-hidden cursor-pointer disabled:cursor-default ${
                          isMine
                            ? 'border-[#4338ca] bg-[#eff4ff]'
                            : 'border-slate-200 hover:border-indigo-300 bg-white'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-[#4338ca]/10 pointer-events-none"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0b1c30]">
                            {opt.label} {isMine && <strong className="text-[#2a14b4]">(Your Vote)</strong>}
                          </span>
                          <span className="font-mono font-bold text-slate-600 tabular-nums">
                            {pct}% ({opt.votes})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =====================================
  // 4. COMMUNICATION & HELP REQUESTS
  // =====================================
  if (section === 'communication') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Student Communication & Help Requests</h1>
          <p className="text-sm text-slate-500">Direct messaging with faculty and structured academic help tickets.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Help Requests */}
          <div className="lg:col-span-7 space-y-4">
            {user.role === 'student' && (
              <form onSubmit={handleSubmitHelpRequest} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[#0b1c30] flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#4338ca]" /> Ask Faculty for Academic Help
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={helpForm.teacher_id}
                    onChange={(e) => setHelpForm({ ...helpForm, teacher_id: Number(e.target.value) })}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <input
                    required
                    value={helpForm.subject}
                    onChange={(e) => setHelpForm({ ...helpForm, subject: e.target.value })}
                    placeholder="Topic / Subject"
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    required
                    value={helpForm.message}
                    onChange={(e) => setHelpForm({ ...helpForm, message: e.target.value })}
                    placeholder="Write your question..."
                    className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
                  />
                  <button type="submit" className="h-9 px-4 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer">
                    Send Request
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {helpRequests.map((h) => (
                <div key={h.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#0b1c30]">{h.subject}</h4>
                      <p className="text-slate-500">
                        From {h.student_name} ({h.roll_number}) → {h.teacher_name}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        h.status === 'Responded'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {h.status}
                    </span>
                  </div>
                  <p className="text-slate-700">{h.message}</p>
                  {h.reply && (
                    <div className="p-2.5 rounded-xl bg-[#eff4ff] text-[#0b1c30]">
                      <strong className="text-[#2a14b4]">Faculty Reply:</strong> {h.reply}
                    </div>
                  )}
                  {isStaff && !h.reply && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={helpReplyDraft[h.id] || ''}
                        onChange={(e) => setHelpReplyDraft({ ...helpReplyDraft, [h.id]: e.target.value })}
                        placeholder="Write reply..."
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplyHelp(h.id)}
                        className="h-9 px-3.5 rounded-lg bg-[#4338ca] text-white font-semibold cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Direct Chat */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col h-[460px]">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#4338ca]" />
              <h3 className="text-sm font-bold text-[#0b1c30]">Faculty–Student Chat</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <span className="text-[11px] text-slate-400 mb-0.5">
                      {m.sender_name} ({m.sender_role})
                    </span>
                    <div
                      className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs ${
                        mine
                          ? 'bg-[#4338ca] text-white rounded-br-xs'
                          : 'bg-[#eff4ff] text-[#0b1c30] rounded-bl-xs'
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleSendChat} className="p-3 border-t border-slate-100 flex gap-2">
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 bg-[#f8f9ff] text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#4338ca] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // =====================================
  // 5. NOTIFICATIONS
  // =====================================
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0b1c30]">Notifications</h1>
          <p className="text-sm text-slate-500">
            Alerts for notices, attendance, complaint updates, help requests, chat, and voting.
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAllRead}
          className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCheck className="w-4 h-4 text-emerald-600" />
          <span>Mark all read</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">You are all caught up.</div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-3 ${
                n.is_read ? 'bg-white' : 'bg-[#eff4ff]/60'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#2a14b4]">{n.type}</span>
                    {!n.is_read && <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">NEW</span>}
                  </div>
                  <p className="text-sm font-semibold text-[#0b1c30] mt-0.5">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-400 shrink-0">{n.created_at}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
