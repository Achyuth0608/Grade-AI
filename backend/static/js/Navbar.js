import React from 'react';
import { LogOut, User, FileText, LayoutDashboard } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import htm from 'https://esm.sh/htm';

const html = htm.bind(React.createElement);

export default function Navbar({ user, logout }) {
    const navigate = useNavigate();
    const isDashboard = window.location.pathname.startsWith('/dashboard') || window.location.pathname.startsWith('/evaluation') || window.location.pathname.startsWith('/login');

    if (isDashboard) return null;

    return html`
        <nav className="glass-dark border-b px-8 py-5 fixed top-0 w-full z-50 flex items-center justify-center">
            <div className="w-full flex justify-between items-center" style=${{ maxWidth: '1400px' }}>
                <${Link} to="/" className="flex items-center gap-4 px-2" style=${{ textDecoration: 'none' }}>
                    <div className="w-10 h-10 rounded-xl bg-gradient-primary flex items-center justify-center shadow-2xl">
                        <${FileText} size=${22} className="text-white" />
                    </div>
                    <span className="font-bold text-2xl font-heading tracking-tight" style=${{ color: 'white' }}>
                        Evaluator Pro
                    </span>
                <//>

                <div className="flex items-center gap-6">
                    <${Link} to="/" className="text-sm font-bold text-secondary hover:text-white transition-colors">Documentation<//>
                    <div className="flex items-center gap-4">
                        ${user ? html`
                            <button onClick=${() => { logout(); navigate('/login'); }} className="btn glass px-6 py-3 rounded-xl font-bold text-sm">
                                Sign Out
                            </button>
                        ` : html`
                            <${Link} to="/login" className="btn btn-primary px-8 py-3 rounded-xl font-bold text-sm">
                                Get Started
                            <//>
                        `}
                    </div>
                </div>
            </div>
        </nav>
    `;
}
