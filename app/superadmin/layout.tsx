'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
    Home,
    Users,
    GitPullRequest,
    LogOut,
    Menu,
    X,
    Shield
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';

const navItems = [
    { href: '/superadmin', label: 'Platform Overview', icon: Home },
    { href: '/superadmin/tenants', label: 'Tenants Control', icon: Users },
    { href: '/superadmin/slug-requests', label: 'Slug Requests', icon: GitPullRequest },
];

export default function SuperAdminLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        const checkAuth = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                router.push('/login');
                return;
            }

            // Verify super admin role
            const { data: tenantUser, error } = await supabase
                .from('tenant_users')
                .select('role')
                .eq('user_id', session.user.id)
                .maybeSingle();

            if (error || tenantUser?.role !== 'super_admin') {
                await supabase.auth.signOut();
                router.push('/login?message=Access+denied.');
            } else {
                setLoading(false);
                fetchPendingRequestsCount();
            }
        };

        checkAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (event === 'SIGNED_OUT' || !session) {
                    router.push('/login');
                }
            }
        );

        return () => {
            subscription.unsubscribe();
        };
    }, [router]);

    const fetchPendingRequestsCount = async () => {
        try {
            const { count, error } = await supabase
                .from('slug_change_requests')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'pending');
            if (!error && count !== null) {
                setPendingCount(count);
            }
        } catch (e) {
            console.error('Count fetch error:', e);
        }
    };

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        router.push('/login');
    };

    if (loading) {
        return (
            <div className="flex-1 w-full min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center text-text-secondary select-none">
                <span className="font-serif text-4xl mb-4 italic tracking-widest text-[var(--accent)] animate-pulse">
                    FROV[E]LL ADMIN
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
        <div className="min-h-screen w-full flex bg-[var(--bg)] text-[var(--text-1)] select-none">
            {/* Sidebar for Desktop */}
            <aside className="hidden md:flex flex-col w-[260px] border-r border-[var(--border)] bg-[var(--bg-2)] relative z-20">
                <div className="h-16 flex items-center justify-between px-6 border-b border-[var(--border)]">
                    <span className="font-serif text-lg tracking-wider font-light text-[var(--text-1)] flex items-center gap-2">
                        <Shield className="text-[var(--accent)] w-4 h-4" />
                        FROVELL <span className="text-[10px] overline-label text-[var(--accent)]">SA</span>
                    </span>
                </div>

                <nav className="flex-1 px-4 py-8 space-y-2">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = pathname === item.href;
                        const isRequests = item.href === '/superadmin/slug-requests';

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center justify-between px-4 py-3 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition duration-300 ${isActive
                                    ? 'bg-[var(--accent-dim)] text-white border-l-2 border-[var(--accent)]'
                                    : 'text-[var(--text-2)] hover:bg-[var(--glass)] hover:text-white'
                                    }`}
                            >
                                <span className="flex items-center gap-3">
                                    <Icon size={16} className={isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'} />
                                    {item.label}
                                </span>
                                {isRequests && pendingCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold">
                                        {pendingCount}
                                    </span>
                                )}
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
                        Exit Control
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
                                FROVELL SA
                            </span>
                            <button
                                onClick={() => setSidebarOpen(false)}
                                className="text-[var(--text-2)] hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <nav className="flex-1 px-4 py-6 space-y-2">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const isActive = pathname === item.href;
                                const isRequests = item.href === '/superadmin/slug-requests';

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setSidebarOpen(false)}
                                        className={`flex items-center justify-between px-4 py-3 rounded-lg text-xs uppercase tracking-[0.12em] font-medium transition duration-300 ${isActive
                                            ? 'bg-[var(--accent-dim)] text-white border-l-2 border-[var(--accent)]'
                                            : 'text-[var(--text-2)] hover:bg-[var(--glass)] hover:text-white'
                                            }`}
                                    >
                                        <span className="flex items-center gap-3">
                                            <Icon size={16} className={isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'} />
                                            {item.label}
                                        </span>
                                        {isRequests && pendingCount > 0 && (
                                            <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold">
                                                {pendingCount}
                                            </span>
                                        )}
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
                                Exit Control
                            </button>
                        </div>
                    </aside>
                </div>
            )}

            {/* Main Shell */}
            <div className="flex-grow flex flex-col min-w-0">
                <header className="h-16 flex items-center justify-between px-6 border-b border-[var(--border)] backdrop-blur-md bg-[var(--glass)] z-10">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="md:hidden text-[var(--text-2)] hover:text-white focus:outline-none"
                        >
                            <Menu size={20} />
                        </button>
                        <h1 className="font-serif text-lg font-normal tracking-wide text-[var(--text-1)] italic">
                            SUPER ADMIN : {navItems.find((item) => pathname === item.href)?.label || 'Console'}
                        </h1>
                    </div>

                    <div className="flex items-center gap-4">
                        <ThemeToggle />
                    </div>
                </header>

                <main className="flex-grow overflow-y-auto p-8 md:p-10 bg-[var(--bg)]">
                    {children}
                </main>
            </div>
        </div>
    );
}
