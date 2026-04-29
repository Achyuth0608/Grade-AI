import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, Download, CheckCircle2, MessageSquare, AlertCircle, BarChart3, Loader2, Award, Printer } from 'lucide-react';
import { motion } from 'framer-motion';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import htm from 'https://esm.sh/htm';
import { getGrade } from '/static/js/Dashboard.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

const html = htm.bind(React.createElement);

export default function EvaluationResult() {
    const { id } = useParams();
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchResult = async () => {
            try {
                const token = localStorage.getItem('token');
                const { data } = await axios.get(`/api/results/${id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setResult(data);
            } catch (err) {
                console.error('Fetch result error:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchResult();
    }, [id]);

    if (loading) return html`
        <div className="h-screen flex flex-col items-center justify-center bg-dark">
            <${Loader2} className="w-12 h-12 text-primary animate-spin mb-4" />
            <p className="text-white/40">Analyzing evaluation data...</p>
        </div>
    `;

    if (!result) return html`
        <div className="h-screen flex flex-col items-center justify-center bg-dark">
            <${AlertCircle} className="w-12 h-12 text-accent mb-4" />
            <p className="text-white/40">Result not found.</p>
        </div>
    `;

    const grade = getGrade(result.total_marks, result.max_marks);

    const chartData = {
        labels: result.results.map((r, i) => `Q${i + 1}`),
        datasets: [
            {
                label: 'Marks Awarded',
                data: result.results.map(r => r.marks_awarded),
                backgroundColor: 'rgba(99, 102, 241, 0.4)',
                borderColor: '#6366f1',
                borderWidth: 2,
                borderRadius: 8,
            },
        ],
    };

    const doughnutData = {
        labels: ['Scored', 'Remaining'],
        datasets: [
            {
                data: [result.total_marks, result.max_marks - result.total_marks],
                backgroundColor: ['var(--accent-primary)', 'rgba(255, 255, 255, 0.03)'],
                borderColor: ['rgba(99, 102, 241, 0.5)', 'transparent'],
                borderWidth: 0,
                cutout: '85%',
            },
        ],
    };

    return html`
        <div className="pt-20 pb-12 px-6 max-w-6xl mx-auto min-h-screen">
            <header className="flex justify-between items-center mb-10">
                <${Link} to="/dashboard" className="btn glass px-5 py-2.5 rounded-xl hover:text-white transition-all group" style=${{ background: 'none', border: '1px solid var(--border-color)' }}>
                    <${ChevronLeft} size=${18} />
                    <span className="font-bold text-sm">Back to Analytics</span>
                <//>
                <div className="flex gap-3">
                    <button onClick=${() => window.print()}
                            className="btn glass px-5 py-2.5 rounded-xl font-bold text-secondary hover:text-white text-sm" style=${{ background: 'none' }}>
                        <${Printer} size=${16} /> Print
                    </button>
                    <button onClick=${() => {
                                const token = localStorage.getItem('token');
                                window.open(`/api/results/${id}/download?token=${token}`, '_blank');
                            }}
                            className="btn btn-primary px-6 py-2.5 rounded-xl font-bold text-sm">
                        <${Download} size=${16} /> Export PDF
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
                <div className="lg:col-span-5">
                    <${motion.div} initial=${{ opacity: 0, x: -20 }} animate=${{ opacity: 1, x: 0 }} className="glass p-8 h-full flex flex-col items-center justify-center text-center">
                        <div className="relative w-48 h-48 mb-6">
                            <${Doughnut} data=${doughnutData} options=${{plugins: {legend: {display: false}}, maintainAspectRatio: false }} />
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-4xl font-black font-heading" style=${{ color: grade.color }}>
                                    ${result.total_marks.toFixed(1)}
                                </span>
                                <span className="text-[10px] text-secondary font-black uppercase tracking-widest mt-1">/ ${result.max_marks}</span>
                            </div>
                        </div>

                        <!-- Grade Badge -->
                        <div className="flex items-center gap-3 mb-3">
                            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl font-black"
                                 style=${{ background: grade.bg, color: grade.color }}>
                                ${grade.grade}
                            </div>
                            <div className="text-left">
                                <p className="text-xs text-secondary uppercase tracking-widest font-bold">Grade</p>
                                <p className="text-base font-bold" style=${{ color: grade.color }}>${grade.label}</p>
                            </div>
                        </div>

                        <h2 className="text-xl font-bold mb-5 font-heading tracking-tight">${result.student_name}</h2>

                        <div className="grid grid-cols-3 gap-3 w-full">
                            <div className="p-3 rounded-xl glass bg-white/[0.02] text-center">
                                <span className="block text-[9px] text-secondary uppercase font-black tracking-widest mb-1">Score</span>
                                <span className="text-lg font-bold font-heading text-white">${(result.total_marks/result.max_marks*100).toFixed(1)}%</span>
                            </div>
                            <div className="p-3 rounded-xl glass bg-white/[0.02] text-center">
                                <span className="block text-[9px] text-secondary uppercase font-black tracking-widest mb-1">Questions</span>
                                <span className="text-lg font-bold font-heading text-white">${result.results.length}</span>
                            </div>
                            <div className="p-3 rounded-xl glass bg-white/[0.02] text-center">
                                <span className="block text-[9px] text-secondary uppercase font-black tracking-widest mb-1">Status</span>
                                <span className="text-lg font-bold font-heading" style=${{ color: grade.color }}>${grade.grade === 'F' ? 'Fail' : 'Pass'}</span>
                            </div>
                        </div>
                    <//>
                </div>

                <div className="lg:col-span-7">
                    <${motion.div} initial=${{ opacity: 0, y: 20 }} animate=${{ opacity: 1, y: 0 }} className="glass p-8 h-full">
                        <h3 className="text-lg font-bold font-heading mb-8 flex items-center gap-3">
                            <${BarChart3} size=${20} className="text-accent-primary" /> Visual Breakdown
                        </h3>
                        <div className="h-[280px]">
                            <${Bar} data=${chartData} options=${{
                                responsive: true,
                                maintainAspectRatio: false,
                                scales: {
                                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.02)'}, ticks: { color: 'var(--text-secondary)', font: { size: 10 }}},
                                    x: { grid: { display: false }, ticks: { color: 'var(--text-secondary)', font: { size: 10 }}}
                                },
                                plugins: { legend: { display: false }}
                            }} />
                        </div>
                    <//>
                </div>
            </div>

            <div className="flex items-center gap-3 mb-8 px-2">
                <div className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center text-violet-400">
                    <${MessageSquare} size=${18} />
                </div>
                <h3 className="text-xl font-bold font-heading">AI Insight Engine</h3>
            </div>

            <div className="space-y-6">
                ${result.results.map((r, i) => html`
                    <${motion.div} 
                        initial=${{ opacity: 0, y: 10 }}
                        whileInView=${{ opacity: 1, y: 0 }}
                        viewport=${{ once: true }}
                        key=${i} 
                        className="glass p-7 relative overflow-hidden"
                    >
                         <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                            <div className="lg:col-span-4">
                                <div className="flex items-center gap-3 mb-6">
                                    <span className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center font-black text-sm font-heading">0${i+1}</span>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-3xl font-black font-heading text-gradient-vibgyor">${r.marks_awarded}</span>
                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-widest">Points</span>
                                    </div>
                                </div>
                                <h4 className="text-[9px] font-black uppercase tracking-widest text-secondary mb-3">Original Response</h4>
                                <div className="p-4 rounded-xl glass italic text-sm text-secondary leading-relaxed border-l-2 border-accent-primary bg-white/[0.01]">
                                   "${r.student_answer}"
                                </div>
                            </div>
                            <div className="lg:col-span-8 flex flex-col gap-6">
                                <div className="glass p-6 rounded-xl bg-white/[0.02]" style=${{ borderColor: 'rgba(16, 185, 129, 0.08)' }}>
                                    <div className="flex items-center gap-2 mb-4">
                                        <div className="p-1.5 rounded-lg bg-green-500/10 text-green-400">
                                            <${CheckCircle2} size=${16} />
                                        </div>
                                        <h4 className="font-bold uppercase text-[10px] tracking-widest text-white">Evaluation Synthesis</h4>
                                    </div>
                                    <p className="text-base leading-relaxed font-medium">
                                        ${r.feedback}
                                    </p>
                                </div>
                                <div className="px-6">
                                    <div className="flex items-center gap-2 mb-3">
                                        <div className="p-1.5 rounded-lg bg-orange-500/10 text-orange-400">
                                            <${AlertCircle} size=${16} />
                                        </div>
                                        <h4 className="font-bold uppercase text-[10px] tracking-widest text-secondary text-white/40">Grading Logic</h4>
                                    </div>
                                    <p className="text-xs text-secondary/80 leading-relaxed max-w-2xl">
                                        ${r.reasoning}
                                    </p>
                                </div>
                            </div>
                         </div>
                    <//>
                `)}
            </div>
        </div>
    `;
}
