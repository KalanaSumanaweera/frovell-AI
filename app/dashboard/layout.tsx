'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
    Home,
    BookOpen,
    Settings,
    MessageSquare,
    Users,
    LogOut,
    Menu,
    X,
    HardDrive
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';

const navItems = [
    { href: '/dashboard', label: 'Overview', icon: Home },
    { href: '/dashboard/knowledge', label: 'Knowledge Base', icon: BookOpen },
    { href: '/dashboard/settings', label: 'Bot Settings', icon: Settings },
    { href: '/dashboard/conversations', label: 'Conversations', icon: MessageSquare },
    { href: '/dashboard/leads', label: 'Captured Leads', icon: Users },
    // { href: '/dashboard/files', label: 'Files Browser', icon: HardDrive },
];

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        // Check if user is logged in
        const checkAuth = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                // If not logged in, redirect to login page
                router.push('/dashboard/login');
            } else {
                // Check onboarding status
                const { data: mapping } = await supabase
                    .from('tenant_users')
                    .select('tenant_id, tenants(onboarding_complete)')
                    .eq('user_id', session.user.id)
                    .single();

                if (mapping) {
                    const tInfo = mapping.tenants as any;
                    if (tInfo && !tInfo.onboarding_complete && pathname !== '/dashboard/onboarding') {
                        router.push('/dashboard/onboarding');
                        return;
                    }
                }
                setLoading(false);
            }
        };

        checkAuth();

        // Subscribe to auth state updates
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (event === 'SIGNED_OUT' || !session) {
                    router.push('/dashboard/login');
                }
            }
        );

        return () => {
            subscription.unsubscribe();
        };
    }, [router, pathname]);

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        router.push('/dashboard/login');
    };

    // If we are on the login or onboarding page itself, don't show the dashboard shell
    if (pathname === '/dashboard/login' || pathname === '/dashboard/onboarding') {
        return <>{children}</>;
    }

    if (loading) {
        return (
            <div className="flex-1 w-full min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center text-text-secondary select-none">
                <span className="font-serif text-4xl mb-4 italic tracking-widest text-[var(--accent)] animate-pulse">
                    FROV[E]LL
                </span>
                <div className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen w-full flex bg-[var(--bg)] text-[var(--text-1)] select-none overflow-hidden">
            {/* Sidebar for Desktop */}
            <aside className="hidden md:flex flex-col w-[260px] border-r border-[var(--border)] bg-[var(--bg-2)] relative z-20">
                <div className="h-16 flex items-center justify-between px-6 border-b border-[var(--border)]">
                    <span className="font-serif text-xl tracking-wider font-light text-[var(--text-1)]">
                        FROV<span className="text-[var(--accent)]">[</span>E<span className="text-[var(--accent)]">]</span>LL
                    </span>
                </div>

                {/* Navigation list */}
                <nav className="flex-grow px-4 py-8 space-y-2 overflow-y-auto">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = pathname === item.href;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-3 px-4 py-3 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition duration-300 ${isActive
                                    ? 'bg-[var(--accent-dim)] text-white border-l-2 border-[var(--accent)]'
                                    : 'text-[var(--text-2)] hover:bg-[var(--glass)] hover:text-white'
                                    }`}
                            >
                                <Icon size={16} className={isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'} />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                {/* User context footer */}
                <div className="p-4 border-t border-[var(--border)]">
                    <button
                        onClick={handleSignOut}
                        className="w-full flex items-center justify-center gap-2 btn-glass py-3 text-[10px] uppercase tracking-wider font-semibold"
                    >
                        <LogOut size={14} />
                        Sign Out
                    </button>
                </div>
            </aside>

            {/* Sidebar for Mobile */}
            {sidebarOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[40] md:hidden" onClick={() => setSidebarOpen(false)}>
                    <aside
                        className="w-[250px] h-full bg-[var(--bg-2)] border-r border-[var(--border)] flex flex-col z-[50]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="h-16 flex items-center justify-between px-6 border-b border-[var(--border)]">
                            <span className="font-serif text-lg tracking-wider font-light text-[var(--text-1)]">
                                FROVELL
                            </span>
                            <button
                                onClick={() => setSidebarOpen(false)}
                                className="text-[var(--text-2)] hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const isActive = pathname === item.href;

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setSidebarOpen(false)}
                                        className={`flex items-center gap-3 px-4 py-3 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition duration-300 ${isActive
                                            ? 'bg-[var(--accent-dim)] text-white border-l-2 border-[var(--accent)]'
                                            : 'text-[var(--text-2)] hover:bg-[var(--glass)] hover:text-white'
                                            }`}
                                    >
                                        <Icon size={16} className={isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'} />
                                        {item.label}
                                    </Link>
                                );
                            })}
                        </nav>

                        <div className="p-4 border-t border-[var(--border)]">
                            <button
                                onClick={handleSignOut}
                                className="w-full flex items-center justify-center gap-2 btn-glass py-3 text-[10px] uppercase tracking-wider font-semibold"
                            >
                                <LogOut size={14} />
                                Sign Out
                            </button>
                        </div>
                    </aside>
                </div>
            )}

            {/* Main Shell */}
            <div className="flex-grow flex flex-col min-w-0 h-full overflow-hidden">
                {/* Top bar header */}
                <header className="h-16 flex items-center justify-between px-6 border-b border-[var(--border)] backdrop-blur-md bg-[var(--glass)] z-10">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="md:hidden text-[var(--text-2)] hover:text-white focus:outline-none"
                        >
                            <Menu size={20} />
                        </button>
                        <h1 className="font-serif text-lg font-normal tracking-wide text-[var(--text-1)] italic">
                            {navItems.find((item) => pathname === item.href)?.label || 'Administration'}
                        </h1>
                    </div>

                    <div className="flex items-center gap-4">
                        <ThemeToggle />
                    </div>
                </header>

                {/* Sub-layout Content Scroll Container */}
                <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[var(--bg)]">
                    {children}
                </main>
            </div>
        </div>
    );
}
