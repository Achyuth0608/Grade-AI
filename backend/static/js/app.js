import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import htm from 'https://esm.sh/htm';

import Navbar from './Navbar.js';
import Auth from './Auth.js';
import Dashboard from './Dashboard.js';
import EvaluationResult from './EvaluationResult.js';

const html = htm.bind(React.createElement);

// Global axios 401 interceptor — redirects to login on expired token
axios.interceptors.response.use(
    res => res,
    err => {
        if (err.response?.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('activeTab');
            window.location.href = '/login';
        }
        return Promise.reject(err);
    }
);

const App = () => {
    const [user, setUser]       = useState(null);
    const [theme, setTheme]     = useState(() => localStorage.getItem('theme') || 'dark');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const savedUser = localStorage.getItem('user');
        if (savedUser) setUser(JSON.parse(savedUser));
        setLoading(false);
    }, []);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('activeTab');
        setUser(null);
    };

    const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

    if (loading) return html`
        <div style=${{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
            <div style=${{ width: '32px', height: '32px', border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        </div>
    `;

    return html`
        <${BrowserRouter}>
            <${Navbar} user=${user} logout=${logout} />
            <${Routes}>
                <${Route} path="/login"      element=${user ? html`<${Navigate} to="/dashboard" />` : html`<${Auth} setAuthUser=${setUser} />`} />
                <${Route} path="/dashboard"  element=${user ? html`<${Dashboard} user=${user} logout=${logout} theme=${theme} toggleTheme=${toggleTheme} />` : html`<${Navigate} to="/login" />`} />
                <${Route} path="/evaluation/:id" element=${user ? html`<${EvaluationResult} />` : html`<${Navigate} to="/login" />`} />
                <${Route} path="/"           element=${html`<${Navigate} to=${user ? "/dashboard" : "/login"} />`} />
            <//>
        <//>
    `;
};

const root = createRoot(document.getElementById('root'));
root.render(html`<${App} />`);
