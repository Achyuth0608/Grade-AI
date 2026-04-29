import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { User, Lock, GraduationCap, ArrowRight, Loader2, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import htm from 'https://esm.sh/htm';

const html = htm.bind(React.createElement);

export default function Auth({ setAuthUser }) {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            const endpoint = isLogin ? '/auth/login' : '/auth/register';
            const { data } = await axios.post(endpoint, { username, password });

            if (isLogin) {
                localStorage.setItem('token', data.access_token);
                localStorage.setItem('user', JSON.stringify({ username: data.username, id: data.id }));
                setAuthUser({ username: data.username, id: data.id });
                navigate('/dashboard');
            } else {
                setSuccess('Account created successfully! Please sign in.');
                setIsLogin(true);
                setUsername('');
                setPassword('');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const switchMode = () => {
        setIsLogin(!isLogin);
        setError('');
        setSuccess('');
        setUsername('');
        setPassword('');
    };

    return html`
        <div style=${{ minHeight: '100vh', background: 'var(--bg)', display: 'flex' }}>

            <!-- Left panel -->
            <div style=${{
                width: '420px', flexShrink: 0,
                background: 'linear-gradient(160deg, #1e1b4b 0%, #0f172a 60%, #0c1226 100%)',
                borderRight: '1px solid var(--border)',
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                padding: '48px 40px'
            }} className="hidden lg:flex">
                <div className="flex items-center gap-3">
                    <div style=${{ background: 'var(--accent)', borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <${GraduationCap} size=${18} className="text-white" />
                    </div>
                    <span style=${{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.1rem', color: 'white' }}>GradeAI</span>
                </div>

                <div>
                    <div style=${{ fontSize: '1.75rem', fontFamily: 'Outfit, sans-serif', fontWeight: 800, color: 'white', lineHeight: 1.25, marginBottom: '16px' }}>
                        AI-powered exam<br/>evaluation for modern<br/>educators.
                    </div>
                    <p style=${{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.7 }}>
                        Upload answer keys, grade student papers instantly, and get detailed AI-generated feedback — all in one place.
                    </p>
                </div>

                <div style=${{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    ${[
                        { icon: '📄', text: 'Upload PDF or image answer keys' },
                        { icon: '🤖', text: 'AI grades papers in seconds' },
                        { icon: '📊', text: 'Track performance with analytics' },
                    ].map(item => html`
                        <div key=${item.text} style=${{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <span style=${{ fontSize: '1rem' }}>${item.icon}</span>
                            <span style=${{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>${item.text}</span>
                        </div>
                    `)}
                </div>
            </div>

            <!-- Right panel (form) -->
            <div style=${{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 24px' }}>
                <${motion.div}
                    initial=${{ opacity: 0, y: 16 }}
                    animate=${{ opacity: 1, y: 0 }}
                    transition=${{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    style=${{ width: '100%', maxWidth: '400px' }}
                >
                    <!-- Header -->
                    <div style=${{ marginBottom: '32px' }}>
                        <div className="flex items-center gap-2.5 mb-6 lg:hidden">
                            <div style=${{ background: 'var(--accent)', borderRadius: '8px', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <${GraduationCap} size=${15} className="text-white" />
                            </div>
                            <span style=${{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, color: 'white' }}>GradeAI</span>
                        </div>
                        <h1 style=${{ fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1.625rem', color: 'white', marginBottom: '6px' }}>
                            ${isLogin ? 'Welcome back' : 'Create your account'}
                        </h1>
                        <p style=${{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                            ${isLogin ? 'Sign in to continue to your workspace.' : 'Get started — it only takes a few seconds.'}
                        </p>
                    </div>

                    <!-- Success / Error messages -->
                    <${AnimatePresence}>
                        ${(error || success) && html`
                            <${motion.div}
                                initial=${{ opacity: 0, height: 0, marginBottom: 0 }}
                                animate=${{ opacity: 1, height: 'auto', marginBottom: '20px' }}
                                exit=${{ opacity: 0, height: 0, marginBottom: 0 }}
                                style=${{
                                    display: 'flex', alignItems: 'center', gap: '10px',
                                    padding: '12px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 500,
                                    background: error ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)',
                                    border: error ? '1px solid rgba(239,68,68,0.2)' : '1px solid rgba(16,185,129,0.2)',
                                    color: error ? 'var(--red)' : 'var(--green)',
                                }}
                            >
                                ${error
                                    ? html`<${AlertCircle} size=${14} style=${{ flexShrink: 0 }} />`
                                    : html`<${CheckCircle2} size=${14} style=${{ flexShrink: 0 }} />`
                                }
                                ${error || success}
                            <//>
                        `}
                    <//>

                    <!-- Form -->
                    <form onSubmit=${handleSubmit} style=${{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                        <!-- Username -->
                        <div>
                            <label style=${{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                                Username
                            </label>
                            <div style=${{ position: 'relative' }}>
                                <${User} size=${15} style=${{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                <input
                                    type="text"
                                    placeholder="Enter your username"
                                    className="input-field"
                                    style=${{ paddingLeft: '36px', height: '44px' }}
                                    value=${username}
                                    onChange=${e => setUsername(e.target.value)}
                                    required
                                    autoFocus
                                />
                            </div>
                        </div>

                        <!-- Password -->
                        <div>
                            <label style=${{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                                Password
                            </label>
                            <div style=${{ position: 'relative' }}>
                                <${Lock} size=${15} style=${{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                <input
                                    type=${showPassword ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    className="input-field"
                                    style=${{ paddingLeft: '36px', paddingRight: '40px', height: '44px' }}
                                    value=${password}
                                    onChange=${e => setPassword(e.target.value)}
                                    required
                                />
                                <button
                                    type="button"
                                    onClick=${() => setShowPassword(s => !s)}
                                    style=${{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}
                                >
                                    ${showPassword ? html`<${EyeOff} size=${15} />` : html`<${Eye} size=${15} />`}
                                </button>
                            </div>
                        </div>

                        <!-- Submit -->
                        <button
                            type="submit"
                            disabled=${loading}
                            className="btn btn-primary"
                            style=${{ height: '44px', fontSize: '0.875rem', fontWeight: 600, marginTop: '4px', borderRadius: '10px' }}
                        >
                            ${loading
                                ? html`<${Loader2} size=${16} className="animate-spin" />`
                                : html`
                                    <span style=${{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        ${isLogin ? 'Sign In' : 'Create Account'}
                                        <${ArrowRight} size=${15} />
                                    </span>
                                `
                            }
                        </button>
                    </form>

                    <!-- Switch mode -->
                    <div style=${{ marginTop: '24px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        ${isLogin ? "Don't have an account?" : 'Already have an account?'}
                        ${' '}
                        <button
                            type="button"
                            onClick=${switchMode}
                            style=${{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent)', fontWeight: 600, fontSize: '0.8rem' }}
                        >
                            ${isLogin ? 'Create one' : 'Sign in'}
                        </button>
                    </div>

                <//>
            </div>
        </div>
    `;
}
