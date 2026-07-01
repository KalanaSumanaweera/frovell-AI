'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        // If user is already authenticated, redirect to dashboard
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
                router.push('/dashboard');
            }
        });
    }, [router]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { data, error: authError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (authError) {
                setError(authError.message === 'Invalid login credentials'
                    ? 'Incorrect email or password. Please try again.'
                    : authError.message);
            } else if (data.session) {
                router.push('/dashboard');
            }
        } catch (err) {
            setError('An unexpected error occurred. Let\'s try that again.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex flex-col bg-[var(--bg)] text-[var(--text-1)] select-none">
            {/* Top Navigation / Header */}
            <header className="w-full flex items-center justify-between px-6 py-4 border-b border-[var(--border)] backdrop-blur-md bg-[var(--glass)] z-10">
                <div className="flex items-center gap-2">
                    <span className="font-sans text-[10px] tracking-[0.20em] text-[var(--accent)] font-semibold">
                        Frovell
                    </span>
                    <span className="text-[var(--text-3)] text-xs font-light">|</span>
                    <span className="font-serif text-sm tracking-wide font-normal italic text-[var(--text-2)]">
                        Admin Portal
                    </span>
                </div>
                <ThemeToggle />
            </header>

            {/* Main Content Area */}
            <main className="flex-1 w-full flex items-center justify-center p-4 relative overflow-hidden">
                {/* Glow accent in background */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[var(--accent-dim)] rounded-full blur-[140px] opacity-10 pointer-events-none" />

                <div className="w-full max-w-[420px] premium-card p-8 z-10 animate-fade-up">
                    {/* Brand Logo Heading */}
                    <div className="text-center mb-8">
                        <h1 className="font-serif text-4xl mb-2 italic tracking-wide text-[var(--text-1)]">
                            Frovell
                        </h1>
                        <p className="font-sans text-[10px] uppercase tracking-[0.2em] text-[var(--accent)] font-medium">
                            Bot Administration
                        </p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-6">
                        {error && (
                            <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide leading-relaxed">
                                {error}
                            </div>
                        )}

                        <div className="space-y-2">
                            <label
                                htmlFor="email"
                                className="block font-sans text-[10px] uppercase tracking-[0.14em] text-[var(--text-3)] font-semibold"
                            >
                                Email Address
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full px-4 py-3 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition duration-300 font-sans text-sm"
                                placeholder="admin@frovell.lk"
                            />
                        </div>

                        <div className="space-y-2">
                            <label
                                htmlFor="password"
                                className="block font-sans text-[10px] uppercase tracking-[0.14em] text-[var(--text-3)] font-semibold"
                            >
                                Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full px-4 py-3 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition duration-300 font-sans text-sm"
                                placeholder="••••••••"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full btn-primary font-sans text-[11px] uppercase tracking-[0.20em] font-semibold py-4"
                        >
                            {loading ? 'Authenticating...' : 'Sign In'}
                        </button>
                    </form>
                </div>
            </main>

            {/* Footer copyright */}
            <footer className="w-full text-center py-4 border-t border-[var(--border)] text-[var(--text-3)] font-sans text-[9px] uppercase tracking-[0.15em]">
                © {new Date().getFullYear()} Frovell (Pvt) Ltd. All Rights Reserved.
            </footer>
        </div>
    );
}
