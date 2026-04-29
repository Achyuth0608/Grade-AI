import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
    LayoutGrid, BookOpen, FileText, ClipboardCheck, History, UserCircle,
    Plus, Upload, User, Loader2, CheckCircle2, Award,
    Trash2, ChevronLeft, ChevronRight, AlertCircle, Clock, RefreshCw,
    Building2, Mail, GraduationCap, Save, Key, LogOut, Download, BarChart2, PieChart, Eye,
    Sun, Moon, Camera
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import htm from 'https://esm.sh/htm';
import { Bar, Pie } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

const html = htm.bind(React.createElement);
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

// ── Grading scale (max 100) ────────────────────────────────────────────────
export const getGrade = (totalMarks, maxMarks = 100) => {
    const pct = (totalMarks / maxMarks) * 100;
    if (pct >= 90) return { grade: 'S', label: 'Outstanding', color: '#f59e0b',  bg: 'rgba(245,158,11,0.15)'  };
    if (pct >= 80) return { grade: 'A', label: 'Excellent',   color: '#10b981',  bg: 'rgba(16,185,129,0.15)'  };
    if (pct >= 70) return { grade: 'B', label: 'Good',        color: '#3b82f6',  bg: 'rgba(59,130,246,0.15)'  };
    if (pct >= 60) return { grade: 'C', label: 'Average',     color: '#6366f1',  bg: 'rgba(99,102,241,0.15)'  };
    if (pct >= 50) return { grade: 'D', label: 'Below Avg',   color: '#f97316',  bg: 'rgba(249,115,22,0.15)'  };
    if (pct >= 40) return { grade: 'E', label: 'Poor',        color: '#f43f5e',  bg: 'rgba(244,63,94,0.15)'   };
    return              { grade: 'F', label: 'Fail',          color: '#ef4444',  bg: 'rgba(239,68,68,0.15)'   };
};

const StatusBadge = ({ status }) => {
    const map = {
        completed:  { cls: 'badge-success',    icon: CheckCircle2, label: 'Ready'      },
        processing: { cls: 'badge-processing', icon: RefreshCw,    label: 'Processing' },
        pending:    { cls: 'badge-pending',     icon: Clock,        label: 'Pending'    },
        failed:     { cls: 'badge-failed',      icon: AlertCircle,  label: 'Failed'     },
    };
    const s = map[status] || map.pending;
    return html`<span className=${'badge ' + s.cls}><${s.icon} size=${10} className=${status === 'processing' ? 'animate-spin' : ''} /> ${s.label}</span>`;
};

// Shared two-column page wrapper — keeps left/right panels visually consistent
const PageShell = ({ title, subtitle, left, right }) => html`
    <${motion.div}
        initial=${{ opacity: 0, y: 8 }} animate=${{ opacity: 1, y: 0 }} exit=${{ opacity: 0 }}
        className="flex flex-col gap-6 h-full"
    >
        <div>
            <h1 className="text-xl font-bold mb-0.5">${title}</h1>
            <p className="text-sm text-secondary">${subtitle}</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 flex-1 items-start">
            <div className="lg:col-span-1 flex flex-col gap-4">${left}</div>
            <div className="lg:col-span-2 flex flex-col gap-4">${right}</div>
        </div>
    <//>
`;

// ── Shared UI components (module-level so React identity is stable across re-renders) ──

const StatCard = ({ label, value, icon: Icon, color }) => html`
    <div className="stat-card">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
             style=${{ background: color + '20', color }}>
            <${Icon} size=${18} />
        </div>
        <div className="min-w-0">
            <p className="text-xs font-medium mb-0.5 text-secondary truncate">${label}</p>
            <p className="text-xl font-bold font-heading">${value}</p>
        </div>
    </div>
`;

const EmptyState = ({ icon: Icon, title, desc, action }) => html`
    <div className="flex flex-col items-center justify-center py-14 text-center">
        <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
             style=${{ background: 'rgba(99,102,241,0.1)', color: 'var(--accent)' }}>
            <${Icon} size=${22} />
        </div>
        <p className="font-semibold text-sm mb-1">${title}</p>
        <p className="text-xs text-secondary mb-4 max-w-xs">${desc}</p>
        ${action || null}
    </div>
`;

const SectionCard = ({ title, action, children, noPad }) => html`
    <div className="glass overflow-hidden">
        ${title && html`
            <div className="flex items-center justify-between px-5 py-3.5 border-b" style=${{ borderColor: 'var(--border)' }}>
                <p className="text-sm font-semibold">${title}</p>
                ${action || null}
            </div>
        `}
        <div className=${noPad ? '' : 'p-5'}>${children}</div>
    </div>
`;

const FormField = ({ label, icon: Icon, children }) => html`
    <div>
        <label className="label">${label}</label>
        <div className="input-wrap">
            ${Icon && html`<${Icon} size=${15} className="input-icon" />`}
            ${children}
        </div>
    </div>
`;

const GradesTable = ({ rows, limit, navigate }) => {
    const data = limit ? rows.slice(0, limit) : rows;
    return html`
        <table className="w-full text-left text-sm">
            <thead>
                <tr className="text-xs font-semibold text-secondary border-b"
                    style=${{ borderColor: 'var(--border)', background: 'rgba(255,255,255,0.02)' }}>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Answer Key</th>
                    <th className="px-5 py-3 text-center">Score</th>
                    <th className="px-5 py-3 text-center">Grade</th>
                    <th className="px-5 py-3 text-right">Date</th>
                    <th className="px-5 py-3"></th>
                </tr>
            </thead>
            <tbody>
                ${data.map(item => {
                    const g = getGrade(item.total_marks, item.max_marks);
                    return html`
                        <tr key=${item.id} className="table-row">
                            <td className="px-5 py-3">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                                         style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
                                        ${item.student_name.charAt(0).toUpperCase()}
                                    </div>
                                    <span className="font-medium">${item.student_name}</span>
                                </div>
                            </td>
                            <td className="px-5 py-3 text-secondary text-xs">${item.answer_key_title}</td>
                            <td className="px-5 py-3 text-center font-bold text-sm">
                                ${item.total_marks}<span className="text-secondary font-normal text-xs">/${item.max_marks}</span>
                            </td>
                            <td className="px-5 py-3 text-center">
                                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-sm font-black"
                                      style=${{ background: g.bg, color: g.color }}>
                                    ${g.grade}
                                </span>
                            </td>
                            <td className="px-5 py-3 text-right text-xs text-secondary">
                                ${new Date(item.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3 text-right flex items-center justify-end gap-2">
                                ${item.student_file_name && html`
                                    <a href=${'/api/files/' + item.student_file_name + '?token=' + localStorage.getItem('token')}
                                       target="_blank"
                                       className="btn btn-ghost text-xs px-3 py-1.5 border"
                                       style=${{ borderColor: 'var(--border)' }}
                                       title="View answer sheet">
                                        <${Eye} size=${13} /> Paper
                                    </a>
                                `}
                                <button onClick=${() => navigate('/evaluation/' + item.id)}
                                        className="btn btn-ghost text-xs px-3 py-1.5 border"
                                        style=${{ borderColor: 'var(--border)' }}>
                                    Result
                                </button>
                            </td>
                        </tr>
                    `;
                })}
            </tbody>
        </table>
    `;
};

export default function Dashboard({ user, logout, theme, toggleTheme }) {
    const [history,    setHistory]    = useState([]);
    const [subjects,   setSubjects]   = useState([]);
    const [answerKeys, setAnswerKeys] = useState([]);
    const [profile,    setProfile]    = useState({ display_name: '', email: '', institution: '', username: '', member_since: '' });
    const [loading,    setLoading]    = useState(true);
    const [activeTab,  setActiveTab]  = useState(() => localStorage.getItem('activeTab') || 'overview');
    const [sidebarOpen, setSidebarOpen] = useState(true);

    // Confirm dialog + overlay spinner
    const [confirmState,  setConfirmState]  = useState(null); // { message, resolve }
    const [overlayMsg,    setOverlayMsg]    = useState('');

    // Profile photo
    const [photoUrl,      setPhotoUrl]      = useState(null);
    const [photoUploading, setPhotoUploading] = useState(false);
    const photoRef = useRef();

    // Subject form
    const [subjectName,   setSubjectName]   = useState('');
    const [savingSubject, setSavingSubject] = useState(false);

    // Answer key upload
    const [akTitle,      setAkTitle]      = useState('');
    const [akSubjectId,  setAkSubjectId]  = useState('');
    const [akFile,       setAkFile]       = useState(null);
    const [uploadingAk,  setUploadingAk]  = useState(false);
    const [akError,      setAkError]      = useState('');

    // Grade paper
    const [studentName,   setStudentName]   = useState('');
    const [selectedAkId,  setSelectedAkId]  = useState('');
    const [paperFile,     setPaperFile]     = useState(null);
    const [grading,       setGrading]       = useState(false);
    const [gradingStatus, setGradingStatus] = useState('');
    const [gradeError,    setGradeError]    = useState('');

    // Profile
    const [profileForm,   setProfileForm]   = useState({ display_name: '', email: '', institution: '' });
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileMsg,    setProfileMsg]    = useState('');

    // Reports
    const [selectedReportSubject, setSelectedReportSubject] = useState('');
    const [reportAnalytics, setReportAnalytics] = useState(null);
    const [loadingReport, setLoadingReport] = useState(false);

    useEffect(() => {
        const fetchAnalytics = async () => {
            if (!selectedReportSubject) { setReportAnalytics(null); return; }
            setLoadingReport(true);
            try {
                const { data } = await axios.get(`/api/reports/subject/${selectedReportSubject}/analytics`, { headers: authHeader() });
                setReportAnalytics(data);
            } catch (e) {
                console.error(e);
            } finally {
                setLoadingReport(false);
            }
        };
        fetchAnalytics();
    }, [selectedReportSubject]);

    const downloadAkCsv = async (akId, title) => {
        try {
            const response = await axios.get(`/api/reports/answer-key/${akId}/export`, {
                headers: authHeader(),
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `results_${title.replace(/\\s+/g, '_')}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) {
            console.error('Download failed', e);
        }
    };

    const akFileRef    = useRef();
    const paperFileRef = useRef();
    const navigate     = useNavigate();

    // ── Helpers ─────────────────────────────────────────────────────────────────

    const showConfirm = (message) => new Promise(resolve => setConfirmState({ message, resolve }));

    const loadPhoto = async () => {
        try {
            const resp = await axios.get('/auth/profile/photo', { headers: authHeader(), responseType: 'blob' });
            setPhotoUrl(URL.createObjectURL(resp.data));
        } catch { setPhotoUrl(null); }
    };

    // ── Fetch ──────────────────────────────────────────────────────────────────

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [h, s, a, p] = await Promise.all([
                axios.get('/api/history',     { headers: authHeader() }),
                axios.get('/api/subjects',    { headers: authHeader() }),
                axios.get('/api/answer-keys', { headers: authHeader() }),
                axios.get('/auth/profile',    { headers: authHeader() }),
            ]);
            setHistory(h.data);
            setSubjects(s.data);
            setAnswerKeys(a.data);
            setProfile(p.data);
            setProfileForm({ display_name: p.data.display_name, email: p.data.email, institution: p.data.institution });
            if (p.data.photo_url) loadPhoto();
        } catch (e) {
            console.error('Fetch error:', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchAll(); }, []);

    // ── Subjects ───────────────────────────────────────────────────────────────

    const addSubject = async (e) => {
        e.preventDefault();
        const name = subjectName.trim();
        if (!name) return;
        setSavingSubject(true);
        try {
            const { data } = await axios.post('/api/subjects', { name }, { headers: authHeader() });
            setSubjects(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
            setSubjectName('');
        } catch (e) { console.error(e); }
        finally { setSavingSubject(false); }
    };

    const removeSubject = async (id, name) => {
        const ok = await showConfirm(`Delete subject "${name}"? Its answer keys will be unlinked.`);
        if (!ok) return;
        setOverlayMsg('Deleting subject…');
        try {
            await axios.delete(`/api/subjects/${id}`, { headers: authHeader() });
            setSubjects(prev => prev.filter(s => s.id !== id));
        } catch (e) { console.error(e); }
        finally { setOverlayMsg(''); }
    };

    // ── Answer keys ────────────────────────────────────────────────────────────

    const uploadAnswerKey = async (e) => {
        e.preventDefault();
        if (!akFile || !akTitle) return;
        setUploadingAk(true); setAkError(''); setOverlayMsg('Uploading answer key…');
        const form = new FormData();
        form.append('file', akFile);
        form.append('title', akTitle);
        if (akSubjectId) form.append('subject_id', akSubjectId);
        try {
            await axios.post('/api/upload/answer-key', form, {
                headers: { ...authHeader(), 'Content-Type': 'multipart/form-data' }
            });
            setAkTitle(''); setAkSubjectId(''); setAkFile(null);
            if (akFileRef.current) akFileRef.current.value = '';
            const [a, h] = await Promise.all([
                axios.get('/api/answer-keys', { headers: authHeader() }),
                axios.get('/api/history',     { headers: authHeader() }),
            ]);
            setAnswerKeys(a.data); setHistory(h.data);
        } catch (e) {
            setAkError(e.response?.data?.error || 'Upload failed.');
        } finally { setUploadingAk(false); setOverlayMsg(''); }
    };

    // ── Grade paper ────────────────────────────────────────────────────────────

    const gradePaper = async (e) => {
        e.preventDefault();
        if (!paperFile || !studentName || !selectedAkId) return;
        setGrading(true); setGradeError(''); setGradingStatus('Uploading answer sheet…'); setOverlayMsg('Uploading answer sheet…');
        try {
            const form = new FormData();
            form.append('file', paperFile);
            form.append('student_name', studentName);
            const { data: upload } = await axios.post('/api/upload/student-paper', form, {
                headers: { ...authHeader(), 'Content-Type': 'multipart/form-data' }
            });

            setGradingStatus('Extracting text from answer sheet…'); setOverlayMsg('Extracting text from answer sheet…');
            let status = 'pending';
            for (let i = 0; i < 30; i++) {
                await new Promise(r => setTimeout(r, 2000));
                const { data: s } = await axios.get(`/api/student-papers/${upload.id}/status`, { headers: authHeader() });
                status = s.status;
                if (status === 'completed' || status === 'failed') break;
            }
            if (status !== 'completed') { setGradeError('Text extraction failed or timed out.'); return; }

            setGradingStatus('Grading against answer key…'); setOverlayMsg('Grading against answer key…');
            const { data: result } = await axios.post('/api/evaluate', {
                student_paper_id: upload.id,
                answer_key_id: selectedAkId,
                max_marks: 100
            }, { headers: authHeader() });

            navigate(`/evaluation/${result.id}`);
        } catch (e) {
            setGradeError(e.response?.data?.error || 'Grading failed.');
        } finally { setGrading(false); setGradingStatus(''); setOverlayMsg(''); }
    };

    // ── Profile ────────────────────────────────────────────────────────────────

    const saveProfile = async (e) => {
        e.preventDefault();
        setSavingProfile(true); setProfileMsg('');
        try {
            await axios.put('/auth/profile', profileForm, { headers: authHeader() });
            setProfile(prev => ({ ...prev, ...profileForm }));
            setProfileMsg('saved');
            setTimeout(() => setProfileMsg(''), 3000);
        } catch (e) { setProfileMsg('error'); }
        finally { setSavingProfile(false); }
    };

    // ── Stats ──────────────────────────────────────────────────────────────────

    const stats = React.useMemo(() => {
        if (!history.length) return { avg: '—', passRate: '—', total: 0, keys: 0 };
        const sum = history.reduce((a, c) => a + (c.total_marks || 0), 0);
        const max = history.reduce((a, c) => a + (c.max_marks || 100), 0);
        const passed = history.filter(h => (h.total_marks / (h.max_marks || 100)) >= 0.4).length;
        return {
            avg: ((sum / max) * 100).toFixed(1) + '%',
            passRate: ((passed / history.length) * 100).toFixed(0) + '%',
            total: history.length,
            keys: answerKeys.filter(k => k.status === 'completed').length,
        };
    }, [history, answerKeys]);

    const barData = React.useMemo(() => {
        const r = [0, 0, 0, 0];
        history.forEach(h => {
            const p = (h.total_marks / (h.max_marks || 100)) * 100;
            if (p < 40) r[0]++; else if (p < 60) r[1]++; else if (p < 80) r[2]++; else r[3]++;
        });
        return {
            labels: ['0–40', '40–60', '60–80', '80–100'],
            datasets: [{ label: 'Students', data: r,
                backgroundColor: ['rgba(239,68,68,.25)','rgba(249,115,22,.25)','rgba(59,130,246,.25)','rgba(16,185,129,.25)'],
                borderColor: ['#ef4444','#f97316','#3b82f6','#10b981'],
                borderWidth: 1.5, borderRadius: 6 }]
        };
    }, [history]);

    const pieData = React.useMemo(() => {
        const passed = history.filter(h => (h.total_marks / (h.max_marks || 100)) >= 0.4).length;
        return {
            labels: ['Passed', 'Failed'],
            datasets: [{ data: [passed, history.length - passed],
                backgroundColor: ['rgba(16,185,129,.25)','rgba(239,68,68,.25)'],
                borderColor: ['#10b981','#ef4444'], borderWidth: 1.5 }]
        };
    }, [history]);

    // ── Nav ────────────────────────────────────────────────────────────────────

    const NAV = [
        { id: 'overview',    icon: LayoutGrid,   label: 'Overview'    },
        { id: 'subjects',    icon: BookOpen,     label: 'Subjects'    },
        { id: 'answer-keys', icon: FileText,     label: 'Answer Keys' },
        { id: 'grade',       icon: ClipboardCheck, label: 'Grade Paper' },
        { id: 'grades',      icon: History,      label: 'All Grades'  },
        { id: 'reports',     icon: BarChart2,    label: 'Reports'     },
        { id: 'profile',     icon: UserCircle,   label: 'Profile'     },
    ];

    // ── Render ─────────────────────────────────────────────────────────────────

    return html`
        <div className="dashboard-container">

            <!-- Fullscreen loading overlay -->
            ${overlayMsg && html`
                <div className="fixed inset-0 z-[9998] flex items-center justify-center"
                     style=${{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }}>
                    <div className="glass p-6 flex flex-col items-center gap-3 min-w-[160px]">
                        <${Loader2} size=${28} className="animate-spin" style=${{ color: 'var(--accent)' }} />
                        <p className="text-sm font-medium">${overlayMsg}</p>
                    </div>
                </div>
            `}

            <!-- Confirmation dialog -->
            ${confirmState && html`
                <div className="fixed inset-0 z-[9999] flex items-center justify-center"
                     style=${{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}>
                    <${motion.div}
                        initial=${{ opacity: 0, scale: 0.95 }}
                        animate=${{ opacity: 1, scale: 1 }}
                        className="glass p-6 max-w-sm w-full mx-4 flex flex-col gap-4">
                        <p className="font-semibold text-sm">${confirmState.message}</p>
                        <div className="flex gap-3 justify-end">
                            <button onClick=${() => { confirmState.resolve(false); setConfirmState(null); }}
                                    className="btn btn-ghost px-4 py-2 border"
                                    style=${{ borderColor: 'var(--border)' }}>
                                Cancel
                            </button>
                            <button onClick=${() => { confirmState.resolve(true); setConfirmState(null); }}
                                    className="btn px-4 py-2"
                                    style=${{ background: 'var(--red)', color: 'white' }}>
                                Confirm
                            </button>
                        </div>
                    <//>
                </div>
            `}

            <!-- Sidebar -->
            <${motion.aside}
                animate=${{ width: sidebarOpen ? '220px' : '64px' }}
                className="sidebar z-50"
                style=${{ overflow: 'hidden' }}
            >
                <div className="flex items-center justify-between p-4 border-b"
                     style=${{ borderColor: 'var(--border)', minHeight: '60px' }}>
                    ${sidebarOpen && html`
                        <div className="flex items-center gap-2.5 overflow-hidden">
                            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                                 style=${{ background: 'var(--accent)' }}>
                                <${GraduationCap} size=${14} className="text-white" />
                            </div>
                            <span className="font-bold text-sm font-heading whitespace-nowrap">GradeAI</span>
                        </div>
                    `}
                    <button onClick=${() => setSidebarOpen(o => !o)}
                            className="btn btn-ghost w-8 h-8 p-0 rounded-lg flex-shrink-0 ml-auto">
                        ${sidebarOpen ? html`<${ChevronLeft} size=${16} />` : html`<${ChevronRight} size=${16} />`}
                    </button>
                </div>

                <nav className="flex flex-col gap-1 p-3 flex-1">
                    ${NAV.map(item => html`
                        <button key=${item.id}
                                onClick=${() => { setActiveTab(item.id); localStorage.setItem('activeTab', item.id); }}
                                className=${'nav-item w-full text-left' + (activeTab === item.id ? ' active' : '')}
                                title=${!sidebarOpen ? item.label : ''}>
                            <${item.icon} size=${17} className="flex-shrink-0" />
                            ${sidebarOpen && html`<span className="whitespace-nowrap">${item.label}</span>`}
                        </button>
                    `)}
                </nav>

                <div className="p-3 border-t flex flex-col gap-1" style=${{ borderColor: 'var(--border)' }}>
                    <button onClick=${toggleTheme}
                            className="nav-item w-full text-left"
                            title=${!sidebarOpen ? (theme === 'dark' ? 'Light Mode' : 'Dark Mode') : ''}>
                        ${theme === 'dark'
                            ? html`<${Sun} size=${17} className="flex-shrink-0" />`
                            : html`<${Moon} size=${17} className="flex-shrink-0" />`}
                        ${sidebarOpen && html`<span className="whitespace-nowrap">${theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>`}
                    </button>
                    <button onClick=${logout}
                            className="nav-item w-full text-left"
                            style=${{ color: 'var(--red)' }}
                            title=${!sidebarOpen ? 'Sign Out' : ''}>
                        <${LogOut} size=${17} className="flex-shrink-0" />
                        ${sidebarOpen && html`<span className="whitespace-nowrap">Sign Out</span>`}
                    </button>
                </div>
            <//>

            <!-- Main -->
            <main className="main-content overflow-auto">
                <${AnimatePresence} mode="wait">

                    <!-- ── OVERVIEW ── -->
                    ${activeTab === 'overview' && html`
                        <${motion.div} key="overview"
                            initial=${{ opacity: 0, y: 8 }} animate=${{ opacity: 1, y: 0 }} exit=${{ opacity: 0 }}
                            className="flex flex-col gap-6">

                            <div>
                                <h1 className="text-xl font-bold mb-0.5">Overview</h1>
                                <p className="text-sm text-secondary">${history.length} graded submission${history.length !== 1 ? 's' : ''}</p>
                            </div>

                            ${history.length === 0 && html`
                                <div className="glass p-5" style=${{ borderColor: 'rgba(99,102,241,0.25)', background: 'rgba(99,102,241,0.05)' }}>
                                    <p className="text-sm font-bold mb-3" style=${{ color: 'var(--accent)' }}>👋 Getting Started — follow these 3 steps</p>
                                    <ol className="flex flex-col gap-2 text-xs text-secondary">
                                        <li className="flex items-start gap-2"><span className="font-bold text-white">1.</span> Go to <b className="text-white">Subjects</b> and create a subject (e.g. "Mathematics")</li>
                                        <li className="flex items-start gap-2"><span className="font-bold text-white">2.</span> Go to <b className="text-white">Answer Keys</b> and upload your teacher answer key (PDF or image)</li>
                                        <li className="flex items-start gap-2"><span className="font-bold text-white">3.</span> Go to <b className="text-white">Grade Paper</b> and upload a student's answer sheet to get an AI grade</li>
                                    </ol>
                                </div>
                            `}

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                <${StatCard} label="Total Grades"  value=${stats.total}    icon=${History}      color="var(--accent)" />
                                <${StatCard} label="Average Score" value=${stats.avg}      icon=${Award}        color="var(--violet)" />
                                <${StatCard} label="Pass Rate"     value=${stats.passRate} icon=${CheckCircle2} color="var(--green)"  />
                                <${StatCard} label="Answer Keys"   value=${stats.keys}     icon=${FileText}     color="var(--blue)"   />
                            </div>

                            ${history.length === 0
                                ? html`
                                    <div className="glass">
                                        <${EmptyState} icon=${ClipboardCheck}
                                            title="No grades yet"
                                            desc="Upload an answer key, then grade a student paper to see results here."
                                            action=${html`
                                                <div className="flex gap-2">
                                                    <button onClick=${() => setActiveTab('answer-keys')} className="btn btn-primary px-4 py-2">
                                                        <${FileText} size=${14} /> Add Answer Key
                                                    </button>
                                                    <button onClick=${() => setActiveTab('grade')} className="btn btn-ghost px-4 py-2 border"
                                                            style=${{ borderColor: 'var(--border)' }}>
                                                        <${ClipboardCheck} size=${14} /> Grade Paper
                                                    </button>
                                                </div>
                                            `} />
                                    </div>
                                `
                                : html`
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                        <div className="lg:col-span-2 glass p-5">
                                            <p className="text-sm font-semibold mb-4">Score Distribution</p>
                                            <div style=${{ height: '220px' }}>
                                                <${Bar} data=${barData} options=${{
                                                    maintainAspectRatio: false,
                                                    plugins: { legend: { display: false } },
                                                    scales: {
                                                        y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: 'var(--text-muted)', font: { size: 11 } } },
                                                        x: { grid: { display: false }, ticks: { color: 'var(--text-muted)', font: { size: 11 } } }
                                                    }
                                                }} />
                                            </div>
                                        </div>
                                        <div className="glass p-5">
                                            <p className="text-sm font-semibold mb-4">Pass / Fail</p>
                                            <div style=${{ height: '220px' }}>
                                                <${Pie} data=${pieData} options=${{
                                                    maintainAspectRatio: false,
                                                    plugins: { legend: { position: 'bottom', labels: { color: 'var(--text-secondary)', padding: 12, font: { size: 11 } } } }
                                                }} />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="glass overflow-hidden">
                                        <div className="flex items-center justify-between px-5 py-4 border-b" style=${{ borderColor: 'var(--border)' }}>
                                            <p className="text-sm font-semibold">Recent Grades</p>
                                            <button onClick=${() => setActiveTab('grades')} className="btn btn-ghost text-xs px-3 py-1.5">
                                                View all <${ChevronRight} size=${13} />
                                            </button>
                                        </div>
                                        <${GradesTable} rows=${history} limit=${8} navigate=${navigate} />
                                    </div>
                                `
                            }
                        <//>
                    `}

                    <!-- ── SUBJECTS ── -->
                    ${activeTab === 'subjects' && html`
                        <${PageShell} key="subjects"
                            title="Subjects"
                            subtitle="Organise your answer keys by subject. Create a subject first before uploading answer keys."
                            left=${html`
                                <${SectionCard} title="Add Subject">
                                    <form onSubmit=${addSubject} className="flex flex-col gap-3">
                                        <${FormField} label="Subject Name" icon=${BookOpen}>
                                            <input type="text" placeholder="e.g. Mathematics, Physics"
                                                   className="input-field"
                                                   value=${subjectName}
                                                   onChange=${e => setSubjectName(e.target.value)} />
                                        <//>
                                        <button type="submit"
                                                disabled=${savingSubject || !subjectName.trim()}
                                                className="btn btn-primary py-2 w-full justify-center">
                                            ${savingSubject
                                                ? html`<${Loader2} size=${14} className="animate-spin" /> Adding…`
                                                : html`<${Plus} size=${14} /> Add Subject`}
                                        </button>
                                    </form>
                                <//>

                                <${SectionCard} title="Summary">
                                    <div className="flex flex-col gap-3">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-secondary">Subjects</span>
                                            <span className="font-bold">${subjects.length}</span>
                                        </div>
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-secondary">Total answer keys</span>
                                            <span className="font-bold">${answerKeys.length}</span>
                                        </div>
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-secondary">Without subject</span>
                                            <span className="font-bold">${answerKeys.filter(k => !k.subject_id).length}</span>
                                        </div>
                                    </div>
                                <//>
                                <div className="glass p-4 text-xs text-secondary" style=${{ borderColor: 'rgba(99,102,241,0.2)', background: 'rgba(99,102,241,0.04)' }}>
                                    <p className="font-semibold text-white mb-1.5">💡 Tip</p>
                                    <p>Subjects help you group answer keys. For example, create "Mathematics" then upload all maths exam answer keys under it.</p>
                                </div>
                            `}
                            right=${html`
                                <${SectionCard} title="All Subjects" noPad=${true}>
                                    ${subjects.length === 0
                                        ? html`<${EmptyState} icon=${BookOpen}
                                                    title="No subjects yet"
                                                    desc="Add your first subject using the form." />`
                                        : html`
                                            <table className="w-full text-left text-sm">
                                                <thead>
                                                    <tr className="text-xs font-semibold text-secondary border-b"
                                                        style=${{ borderColor: 'var(--border)', background: 'rgba(255,255,255,0.02)' }}>
                                                        <th className="px-5 py-3">Name</th>
                                                        <th className="px-5 py-3 text-center">Answer Keys</th>
                                                        <th className="px-5 py-3 text-center">Ready Keys</th>
                                                        <th className="px-5 py-3"></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    ${subjects.map(s => {
                                                        const keys  = answerKeys.filter(k => k.subject_id === s.id);
                                                        const ready = keys.filter(k => k.status === 'completed').length;
                                                        return html`
                                                            <tr key=${s.id} className="table-row">
                                                                <td className="px-5 py-3">
                                                                    <div className="flex items-center gap-2.5">
                                                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold"
                                                                             style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
                                                                            ${s.name.charAt(0).toUpperCase()}
                                                                        </div>
                                                                        <span className="font-medium">${s.name}</span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-5 py-3 text-center text-sm font-semibold">${keys.length}</td>
                                                                <td className="px-5 py-3 text-center">
                                                                    <span className="badge badge-success">${ready} ready</span>
                                                                </td>
                                                                <td className="px-5 py-3 text-right">
                                                                    <button onClick=${() => removeSubject(s.id, s.name)}
                                                                            className="btn btn-danger w-8 h-8 p-0 rounded-lg"
                                                                            title="Delete">
                                                                        <${Trash2} size=${13} />
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        `;
                                                    })}
                                                </tbody>
                                            </table>
                                        `
                                    }
                                <//>
                            `}
                        />
                    `}

                    <!-- ── ANSWER KEYS ── -->
                    ${activeTab === 'answer-keys' && html`
                        <${PageShell} key="answer-keys"
                            title="Answer Keys"
                            subtitle="Upload your teacher's reference answer sheet. The AI will use it to grade student papers."
                            left=${html`
                                <${SectionCard} title="Upload New">
                                    <form onSubmit=${uploadAnswerKey} className="flex flex-col gap-3">
                                        <${FormField} label="Subject (optional)" icon=${BookOpen}>
                                            <select className="input-field"
                                                    value=${akSubjectId}
                                                    onChange=${e => setAkSubjectId(e.target.value)}>
                                                <option value="">No subject</option>
                                                ${subjects.map(s => html`<option key=${s.id} value=${s.id}>${s.name}</option>`)}
                                            </select>
                                        <//>

                                        <${FormField} label="Title" icon=${FileText}>
                                            <input type="text" placeholder="e.g. Midterm – Section A"
                                                   className="input-field"
                                                   value=${akTitle}
                                                   onChange=${e => setAkTitle(e.target.value)}
                                                   required />
                                        <//>

                                        <div>
                                            <label className="label">File</label>
                                            <div className="drop-zone" onClick=${() => akFileRef.current.click()}>
                                                <${Upload} size=${20} className="mx-auto mb-1.5 text-secondary" />
                                                <p className="text-xs font-medium">
                                                    ${akFile ? akFile.name : 'Click to upload PDF or image'}
                                                </p>
                                                <p className="text-[11px] text-secondary mt-0.5">PDF, JPG, PNG</p>
                                                <input type="file" ref=${akFileRef} className="hidden" accept=".pdf,image/*"
                                                       onChange=${e => setAkFile(e.target.files[0])} />
                                            </div>
                                        </div>

                                        ${akError && html`
                                            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                                                 style=${{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>
                                                <${AlertCircle} size=${13} /> ${akError}
                                            </div>
                                        `}

                                        <button type="submit"
                                                disabled=${uploadingAk || !akTitle || !akFile}
                                                className="btn btn-primary py-2 w-full justify-center">
                                            ${uploadingAk
                                                ? html`<${Loader2} size=${14} className="animate-spin" /> Uploading…`
                                                : html`<${Upload} size=${14} /> Upload & Process`}
                                        </button>
                                    </form>
                                <//>
                                <div className="glass p-4 text-xs text-secondary" style=${{ borderColor: 'rgba(99,102,241,0.2)', background: 'rgba(99,102,241,0.04)' }}>
                                    <p className="font-semibold text-white mb-1.5">💡 How it works</p>
                                    <ol className="flex flex-col gap-1.5">
                                        <li><b className="text-white">1.</b> Upload your answer key PDF or image</li>
                                        <li><b className="text-white">2.</b> Wait for status to show <b className="text-white">Ready</b> (AI processes it in background)</li>
                                        <li><b className="text-white">3.</b> Once ready, go to <b className="text-white">Grade Paper</b> to use it</li>
                                    </ol>
                                </div>
                            `}
                            right=${html`
                                <${SectionCard} title="All Answer Keys"
                                    action=${html`
                                        <button onClick=${fetchAll} className="btn btn-ghost text-xs px-2 py-1.5">
                                            <${RefreshCw} size=${13} /> Refresh
                                        </button>
                                    `}
                                    noPad=${true}>
                                    ${answerKeys.length === 0
                                        ? html`<${EmptyState} icon=${FileText} title="No answer keys yet" desc="Upload your first answer key using the form." />`
                                        : html`
                                            <table className="w-full text-left text-sm">
                                                <thead>
                                                    <tr className="text-xs font-semibold text-secondary border-b"
                                                        style=${{ borderColor: 'var(--border)', background: 'rgba(255,255,255,0.02)' }}>
                                                        <th className="px-5 py-3">Title</th>
                                                        <th className="px-5 py-3">Subject</th>
                                                        <th className="px-5 py-3">Status</th>
                                                        <th className="px-5 py-3 text-right">Uploaded</th>
                                                        <th className="px-5 py-3"></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    ${answerKeys.map(ak => html`
                                                        <tr key=${ak.id} className="table-row">
                                                            <td className="px-5 py-3 font-medium">${ak.title}</td>
                                                            <td className="px-5 py-3 text-xs text-secondary">
                                                                ${ak.subject_name || html`<span style=${{ opacity: 0.4 }}>—</span>`}
                                                            </td>
                                                            <td className="px-5 py-3">
                                                                <${StatusBadge} status=${ak.status} />
                                                            </td>
                                                            <td className="px-5 py-3 text-right text-xs text-secondary">
                                                                ${new Date(ak.created_at).toLocaleDateString()}
                                                            </td>
                                                            <td className="px-5 py-3 text-right flex items-center justify-end gap-2">
                                                                ${ak.file_name && html`
                                                                    <a href=${'/api/files/' + ak.file_name + '?token=' + localStorage.getItem('token')}
                                                                       target="_blank"
                                                                       className="btn btn-ghost w-8 h-8 p-0 rounded-lg border"
                                                                       style=${{ borderColor: 'var(--border)' }}
                                                                       title="View file">
                                                                        <${Eye} size=${13} />
                                                                    </a>
                                                                `}
                                                                <button onClick=${async () => {
                                                                    const ok = await showConfirm('Delete "' + ak.title + '" and all its embeddings? This cannot be undone.');
                                                                    if (!ok) return;
                                                                    setOverlayMsg('Deleting answer key…');
                                                                    try {
                                                                        await axios.delete('/api/answer-keys/' + ak.id, { headers: authHeader() });
                                                                        setAnswerKeys(prev => prev.filter(k => k.id !== ak.id));
                                                                    } catch(e) { console.error(e); }
                                                                    finally { setOverlayMsg(''); }
                                                                }} className="btn btn-danger w-8 h-8 p-0 rounded-lg" title="Delete">
                                                                    <${Trash2} size=${13} />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    `)}
                                                </tbody>
                                            </table>
                                        `
                                    }
                                <//>
                            `}
                        />
                    `}

                    <!-- ── GRADE PAPER ── -->
                    ${activeTab === 'grade' && html`
                        <${PageShell} key="grade"
                            title="Grade Paper"
                            subtitle="Upload a scanned answer sheet and grade it against an answer key."
                            left=${html`
                                <${SectionCard} title="New Grading">
                                    <form onSubmit=${gradePaper} className="flex flex-col gap-3">
                                        <${FormField} label="Student Name" icon=${User}>
                                            <input type="text" placeholder="Full name"
                                                   className="input-field"
                                                   value=${studentName}
                                                   onChange=${e => setStudentName(e.target.value)}
                                                   required />
                                        <//>

                                        <${FormField} label="Answer Key" icon=${FileText}>
                                            <select className="input-field"
                                                    value=${selectedAkId}
                                                    onChange=${e => setSelectedAkId(e.target.value)}
                                                    required>
                                                <option value="">Select answer key</option>
                                                ${answerKeys.filter(ak => ak.status === 'completed').map(ak => html`
                                                    <option key=${ak.id} value=${ak.id}>
                                                        ${ak.subject_name ? '[' + ak.subject_name + '] ' : ''}${ak.title}
                                                    </option>
                                                `)}
                                            </select>
                                        <//>
                                        ${answerKeys.filter(ak => ak.status === 'completed').length === 0 && html`
                                            <p className="text-xs text-secondary -mt-1">
                                                No ready answer keys.
                                                <button type="button" onClick=${() => setActiveTab('answer-keys')}
                                                        className="text-indigo-400 hover:underline ml-1">Upload one first.</button>
                                            </p>
                                        `}

                                        <div>
                                            <label className="label">Answer Sheet</label>
                                            <div className="drop-zone" onClick=${() => paperFileRef.current.click()}>
                                                <${Upload} size=${20} className="mx-auto mb-1.5 text-secondary" />
                                                <p className="text-xs font-medium">
                                                    ${paperFile ? paperFile.name : 'Click to upload scanned sheet'}
                                                </p>
                                                <p className="text-[11px] text-secondary mt-0.5">PDF, JPG, PNG</p>
                                                <input type="file" ref=${paperFileRef} className="hidden" accept=".pdf,image/*"
                                                       onChange=${e => setPaperFile(e.target.files[0])} />
                                            </div>
                                        </div>

                                        ${gradeError && html`
                                            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                                                 style=${{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>
                                                <${AlertCircle} size=${13} /> ${gradeError}
                                            </div>
                                        `}
                                        ${grading && gradingStatus && html`
                                            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                                                 style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
                                                <${Loader2} size=${13} className="animate-spin flex-shrink-0" /> ${gradingStatus}
                                            </div>
                                        `}

                                        <button type="submit"
                                                disabled=${grading || !studentName || !selectedAkId || !paperFile}
                                                className="btn btn-primary py-2 w-full justify-center">
                                            ${grading
                                                ? html`<${Loader2} size=${14} className="animate-spin" /> Grading…`
                                                : html`<${ClipboardCheck} size=${14} /> Grade Paper`}
                                        </button>
                                    </form>
                                <//>
                            `}
                            right=${html`
                                <${SectionCard} title="Recent Grades"
                                    action=${html`
                                        <button onClick=${() => setActiveTab('grades')} className="btn btn-ghost text-xs px-3 py-1.5">
                                            View all <${ChevronRight} size=${13} />
                                        </button>
                                    `}
                                    noPad=${true}>
                                    ${history.length === 0
                                        ? html`<${EmptyState} icon=${History} title="No grades yet" desc="Your graded papers will appear here." />`
                                        : html`<${GradesTable} rows=${history} limit=${5} navigate=${navigate} />`
                                    }
                                <//>

                                <div className="glass p-5">
                                    <p className="text-sm font-semibold mb-3">How it works</p>
                                    <ol className="flex flex-col gap-2.5 text-xs text-secondary">
                                        <li className="flex items-start gap-2.5">
                                            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5"
                                                  style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>1</span>
                                            Upload the scanned answer sheet (PDF or photo).
                                        </li>
                                        <li className="flex items-start gap-2.5">
                                            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5"
                                                  style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>2</span>
                                            Gemini extracts the text from the scan automatically.
                                        </li>
                                        <li className="flex items-start gap-2.5">
                                            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5"
                                                  style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>3</span>
                                            Each answer is matched against the selected answer key using semantic search.
                                        </li>
                                        <li className="flex items-start gap-2.5">
                                            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5"
                                                  style=${{ background: 'var(--accent-light)', color: 'var(--accent)' }}>4</span>
                                            You receive a detailed report with marks and feedback per question.
                                        </li>
                                    </ol>
                                </div>
                            `}
                        />
                    `}

                    <!-- ── ALL GRADES ── -->
                    ${activeTab === 'grades' && html`
                        <${motion.div} key="grades"
                            initial=${{ opacity: 0, y: 8 }} animate=${{ opacity: 1, y: 0 }} exit=${{ opacity: 0 }}
                            className="flex flex-col gap-6">
                            <div>
                                <h1 className="text-xl font-bold mb-0.5">All Grades</h1>
                                <p className="text-sm text-secondary">${history.length} total submission${history.length !== 1 ? 's' : ''}</p>
                            </div>
                            <div className="glass overflow-hidden">
                                ${history.length === 0
                                    ? html`<${EmptyState} icon=${History} title="No grades yet"
                                                desc="Grade a student paper to see it here."
                                                action=${html`
                                                    <button onClick=${() => setActiveTab('grade')} className="btn btn-primary px-4 py-2">
                                                        <${ClipboardCheck} size=${14} /> Grade Paper
                                                    </button>
                                                `} />`
                                    : html`<${GradesTable} rows=${history} navigate=${navigate} />`
                                }
                            </div>
                        <//>
                    `}

                    <!-- ── REPORTS ── -->
                    ${activeTab === 'reports' && html`
                        <${PageShell} key="reports"
                            title="Reports & Analytics"
                            subtitle="View class performance by subject and export results as CSV for your records."
                            left=${html`
                                <${SectionCard} title="Select Subject">
                                    <div className="flex flex-col gap-3">
                                        <${FormField} label="Subject" icon=${BookOpen}>
                                            <select className="input-field"
                                                    value=${selectedReportSubject}
                                                    onChange=${e => setSelectedReportSubject(e.target.value)}>
                                                <option value="">Select a subject...</option>
                                                ${subjects.map(s => html`<option key=${s.id} value=${s.id}>${s.name}</option>`)}
                                            </select>
                                        <//>
                                    </div>
                                <//>

                                <div className="glass p-4 text-xs text-secondary" style=${{ borderColor: 'rgba(99,102,241,0.2)', background: 'rgba(99,102,241,0.04)' }}>
                                    <p className="font-semibold text-white mb-1.5">💡 Tip</p>
                                    <p>Select a subject to see average scores and pass rates. You can also download a <b className="text-white">CSV</b> of all student results per answer key.</p>
                                </div>

                                ${reportAnalytics && reportAnalytics.total_evaluations > 0 && html`
                                    <div className="grid gap-3">
                                        <${StatCard} label="Total Evaluations" value=${reportAnalytics.total_evaluations} icon=${History} color="var(--blue)" />
                                        <${StatCard} label="Average Score" value=${reportAnalytics.average_score.toFixed(1) + '%'} icon=${Award} color="var(--violet)" />
                                        <${StatCard} label="Pass Rate" value=${reportAnalytics.pass_rate.toFixed(0) + '%'} icon=${CheckCircle2} color="var(--green)" />
                                    </div>
                                `}
                            `}
                            right=${html`
                                ${loadingReport ? html`
                                    <div className="flex items-center justify-center p-10 glass"><${Loader2} size=${24} className="animate-spin text-accent" /></div>
                                ` : reportAnalytics ? html`
                                    <${SectionCard} title=${"Subject Analytics: " + reportAnalytics.subject_name} noPad=${true}>
                                        ${reportAnalytics.answer_keys_stats.length === 0 ? html`
                                            <${EmptyState} icon=${BarChart2} title="No analytics available" desc="There are no evaluations for this subject yet." />
                                        ` : html`
                                            <table className="w-full text-left text-sm">
                                                <thead>
                                                    <tr className="text-xs font-semibold text-secondary border-b"
                                                        style=${{ borderColor: 'var(--border)', background: 'rgba(255,255,255,0.02)' }}>
                                                        <th className="px-5 py-3">Answer Key</th>
                                                        <th className="px-5 py-3 text-center">Evaluations</th>
                                                        <th className="px-5 py-3 text-center">Avg Score</th>
                                                        <th className="px-5 py-3 text-right">Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    ${reportAnalytics.answer_keys_stats.map(stat => html`
                                                        <tr key=${stat.answer_key_id} className="table-row">
                                                            <td className="px-5 py-3 font-medium">${stat.title}</td>
                                                            <td className="px-5 py-3 text-center font-semibold">${stat.evaluations_count}</td>
                                                            <td className="px-5 py-3 text-center">
                                                                <span className="badge" style=${{ 
                                                                    background: stat.average_score >= 60 ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', 
                                                                    color: stat.average_score >= 60 ? 'var(--green)' : 'var(--red)' 
                                                                }}>
                                                                    ${stat.average_score.toFixed(1)}%
                                                                </span>
                                                            </td>
                                                            <td className="px-5 py-3 text-right">
                                                                <button onClick=${() => downloadAkCsv(stat.answer_key_id, stat.title)}
                                                                        disabled=${stat.evaluations_count === 0}
                                                                        className="btn btn-ghost text-xs px-3 py-1.5 border flex items-center justify-center ml-auto"
                                                                        style=${{ borderColor: 'var(--border)', opacity: stat.evaluations_count === 0 ? 0.5 : 1 }}>
                                                                    <${Download} size=${12} className="mr-1.5" /> CSV
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    `)}
                                                </tbody>
                                            </table>
                                        `}
                                    <//>
                                ` : html`
                                    <${EmptyState} icon=${BarChart2} title="Select a subject" desc="Choose a subject from the left panel to view its analytics and download reports." />
                                `}
                            `}
                        />
                    `}

                    <!-- ── PROFILE ── -->
                    ${activeTab === 'profile' && html`
                        <${PageShell} key="profile"
                            title="Profile"
                            subtitle="Manage your account details."
                            left=${html`
                                <${SectionCard} title="Edit Details">
                                    <form onSubmit=${saveProfile} className="flex flex-col gap-3">
                                        <${FormField} label="Display Name" icon=${User}>
                                            <input type="text" placeholder="Your full name"
                                                   className="input-field"
                                                   value=${profileForm.display_name}
                                                   onChange=${e => setProfileForm(p => ({ ...p, display_name: e.target.value }))} />
                                        <//>
                                        <${FormField} label="Email" icon=${Mail}>
                                            <input type="email" placeholder="you@school.edu"
                                                   className="input-field"
                                                   value=${profileForm.email}
                                                   onChange=${e => setProfileForm(p => ({ ...p, email: e.target.value }))} />
                                        <//>
                                        <${FormField} label="Institution" icon=${Building2}>
                                            <input type="text" placeholder="School or university name"
                                                   className="input-field"
                                                   value=${profileForm.institution}
                                                   onChange=${e => setProfileForm(p => ({ ...p, institution: e.target.value }))} />
                                        <//>

                                        ${profileMsg === 'saved' && html`
                                            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                                                 style=${{ background: 'rgba(16,185,129,0.1)', color: 'var(--green)' }}>
                                                <${CheckCircle2} size=${13} /> Profile saved.
                                            </div>
                                        `}
                                        ${profileMsg === 'error' && html`
                                            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
                                                 style=${{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>
                                                <${AlertCircle} size=${13} /> Save failed. Try again.
                                            </div>
                                        `}

                                        <button type="submit"
                                                disabled=${savingProfile}
                                                className="btn btn-primary py-2 w-full justify-center">
                                            ${savingProfile
                                                ? html`<${Loader2} size=${14} className="animate-spin" /> Saving…`
                                                : html`<${Save} size=${14} /> Save Changes`}
                                        </button>
                                    </form>
                                <//>
                            `}
                            right=${html`
                                <${SectionCard} title="Account">
                                    <div className="flex flex-col gap-4">
                                        <div className="flex items-center gap-4 pb-4 border-b" style=${{ borderColor: 'var(--border)' }}>
                                            <div className="relative flex-shrink-0">
                                                ${photoUrl
                                                    ? html`<img src=${photoUrl} className="w-14 h-14 rounded-2xl object-cover" />`
                                                    : html`
                                                        <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-black"
                                                             style=${{ background: 'var(--accent)', color: 'white' }}>
                                                            ${(profile.display_name || user?.username || '?').charAt(0).toUpperCase()}
                                                        </div>
                                                    `
                                                }
                                                <button onClick=${() => photoRef.current?.click()}
                                                        disabled=${photoUploading}
                                                        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center border-2"
                                                        style=${{ background: 'var(--accent)', color: 'white', borderColor: 'var(--bg)', cursor: 'pointer' }}
                                                        title="Change photo">
                                                    ${photoUploading
                                                        ? html`<${Loader2} size=${9} className="animate-spin" />`
                                                        : html`<${Camera} size=${9} />`
                                                    }
                                                </button>
                                                <input type="file" ref=${photoRef} className="hidden" accept="image/*"
                                                       onChange=${async (e) => {
                                                           const file = e.target.files[0];
                                                           if (!file) return;
                                                           setPhotoUploading(true);
                                                           const form = new FormData();
                                                           form.append('photo', file);
                                                           try {
                                                               await axios.post('/auth/profile/photo', form, {
                                                                   headers: { ...authHeader(), 'Content-Type': 'multipart/form-data' }
                                                               });
                                                               await loadPhoto();
                                                           } catch(err) { console.error(err); }
                                                           finally { setPhotoUploading(false); if(photoRef.current) photoRef.current.value=''; }
                                                       }} />
                                            </div>
                                            <div>
                                                <p className="font-bold text-base">${profile.display_name || user?.username}</p>
                                                <p className="text-xs text-secondary">${profile.institution || 'No institution set'}</p>
                                                <p className="text-xs text-secondary">${profile.email || 'No email set'}</p>
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2.5 text-sm">
                                            <div className="flex items-center justify-between">
                                                <span className="flex items-center gap-2 text-secondary">
                                                    <${Key} size=${13} /> Username
                                                </span>
                                                <span className="font-medium font-mono text-xs">${profile.username}</span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="flex items-center gap-2 text-secondary">
                                                    <${History} size=${13} /> Member since
                                                </span>
                                                <span className="font-medium text-xs">
                                                    ${profile.member_since ? new Date(profile.member_since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                <//>

                                <${SectionCard} title="Your Stats">
                                    <div className="grid grid-cols-3 gap-4">
                                        <div className="text-center">
                                            <p className="text-2xl font-bold font-heading">${history.length}</p>
                                            <p className="text-xs text-secondary mt-0.5">Grades</p>
                                        </div>
                                        <div className="text-center">
                                            <p className="text-2xl font-bold font-heading">${answerKeys.filter(k => k.status === 'completed').length}</p>
                                            <p className="text-xs text-secondary mt-0.5">Answer Keys</p>
                                        </div>
                                        <div className="text-center">
                                            <p className="text-2xl font-bold font-heading">${subjects.length}</p>
                                            <p className="text-xs text-secondary mt-0.5">Subjects</p>
                                        </div>
                                    </div>
                                <//>

                            `}
                        />
                    `}

                <//>
            </main>
        </div>
    `;
}
