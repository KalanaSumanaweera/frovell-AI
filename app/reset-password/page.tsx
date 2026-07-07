'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';
import { Eye, EyeOff, Lock, CheckCircle2 } from 'lucide-react';

function ResetPasswordContent() {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [checkingSession, setCheckingSession] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const verifySession = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                setError('No active session found. Your password reset link might be invalid or expired. Please contact support or request a new credentials invitation.');
            }
            setCheckingSession(false);
        };
        verifySession();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password.length < 8) {
            setError('Password must be at least 8 characters long.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match. Please verify.');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const { error: updateError } = await supabase.auth.updateUser({
                password: password,
            });

            if (updateError) {
                setError(updateError.message);
            } else {
                setSuccess(true);
                // Redirect user after short latency
                setTimeout(() => {
                    router.push('/dashboard');
                }, 2000);
            }
        } catch (err: any) {
            setError('An unexpected error occurred. Please try again.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    if (checkingSession) {
        return (
            <div className="flex-1 w-full min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center text-text-secondary select-none">
                <span className="font-serif text-4xl mb-4 italic tracking-widest text-[var(--accent)] animate-pulse">
                    FROV[E]LL
                </span>
                <span className="font-sans text-[10px] uppercase tracking-widest text-[var(--text-3)]">
                    Verifying secure credentials session...
                </span>
            </div>
        );
    }

    return (
        <div className="min-h-screen w-full flex flex-col bg-[var(--bg)] text-[var(--text-1)] select-none">
            {/* Top Navigation Header */}
            <header className="w-full flex items-center justify-between px-6 py-4 border-b border-[var(--border)] backdrop-blur-md bg-[var(--glass)] z-10">
                <div className="flex items-center gap-2">
                    <span className="font-sans text-[10px] tracking-[0.20em] text-[var(--accent)] font-semibold">
                        FROVELL
                    </span>
                    <span className="text-[var(--text-3)] text-xs font-light">|</span>
                    <span className="font-serif text-sm tracking-wide font-normal italic text-[var(--text-2)]">
                        Account Activation
                    </span>
                </div>
                <ThemeToggle />
            </header>

            {/* Main Content */}
            <main className="flex-1 w-full flex items-center justify-center p-4 relative overflow-hidden">
                {/* Glow accent */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[var(--accent-dim)] rounded-full blur-[140px] opacity-10 pointer-events-none" />

                <div className="w-full max-w-[420px] premium-card p-8 z-10 animate-fade-up">
                    <div className="text-center mb-8">
                        <h1 className="font-serif text-3xl mb-2 italic tracking-wide text-[var(--text-1)]">
                            Configure Credentials
                        </h1>
                        <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-[var(--accent)] font-medium">
                            Set password to activate workspace
                        </p>
                    </div>

                    {success ? (
                        <div className="space-y-4 text-center my-6 py-4 animate-fade-up">
                            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-2 animate-bounce" />
                            <h3 className="font-serif text-xl italic text-white">Password Configured!</h3>
                            <p className="font-sans text-[11px] text-[var(--text-3)]">
                                Account is now active. Redirecting to your workspace console...
                            </p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {error && (
                                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide leading-relaxed">
                                    {error}
                                </div>
                            )}

                            <div className="space-y-2">
                                <label
                                    htmlFor="password"
                                    className="block font-sans text-[10px] uppercase tracking-[0.14em] text-[var(--text-3)] font-semibold"
                                >
                                    New Password
                                </label>
                                <div className="relative">
                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full pl-10 pr-10 py-3 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition duration-300 font-sans text-sm"
                                        placeholder="Min. 8 characters"
                                    />
                                    <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]" />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)] hover:text-white"
                                    >
                                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label
                                    htmlFor="confirmPassword"
                                    className="block font-sans text-[10px] uppercase tracking-[0.14em] text-[var(--text-3)] font-semibold"
                                >
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <input
                                        id="confirmPassword"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full pl-10 pr-4 py-3 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition duration-300 font-sans text-sm"
                                        placeholder="Re-enter password"
                                    />
                                    <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]" />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full btn-primary font-sans text-[11px] uppercase tracking-[0.20em] font-semibold py-4"
                            >
                                {loading ? 'Saving Credentials...' : 'Save & Activate Account'}
                            </button>
                        </form>
                    )}
                </div>
            </main>

            {/* Footer */}
            <footer className="w-full text-center py-4 border-t border-[var(--border)] text-[var(--text-3)] font-sans text-[9px] uppercase tracking-[0.15em]">
                © {new Date().getFullYear()} Frovell (Pvt) Ltd. All Rights Reserved.
            </footer>
        </div>
    );
}

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={
            <div className="flex-1 w-full min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center text-text-secondary select-none">
                <span className="font-serif text-4xl mb-4 italic tracking-widest text-[var(--accent)] animate-pulse">
                    FROV[E]LL
                </span>
            </div>
        }>
            <ResetPasswordContent />
        </Suspense>
    );
}
