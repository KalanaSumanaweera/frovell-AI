'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
    MessageSquare,
    Users,
    Percent,
    Settings,
    BookOpen,
    TrendingUp,
    Calendar,
    ChevronRight,
    TrendingDown
} from 'lucide-react';

interface Stats {
    conversationsCount: number;
    leadsCount: number;
    convertedCount: number;
    conversionRate: number;
}

interface RecentLead {
    id: string;
    name: string;
    interest: string | null;
    created_at: string;
}

export default function DashboardOverviewPage() {
    const [stats, setStats] = useState<Stats>({
        conversationsCount: 0,
        leadsCount: 0,
        convertedCount: 0,
        conversionRate: 0,
    });
    const [recentLeads, setRecentLeads] = useState<RecentLead[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        setLoading(true);
        setError(null);
        try {
            // 1. Fetch conversations count
            const { count: convCount, error: convError } = await supabase
                .from('conversations')
                .select('*', { count: 'exact', head: true });

            if (convError) throw convError;

            // 2. Fetch leads stats
            const { data: leadsData, error: leadsError } = await supabase
                .from('leads')
                .select('status, id, name, interest, created_at');

            if (leadsError) throw leadsError;

            const totalConversations = convCount || 0;
            const totalLeads = leadsData?.length || 0;
            const convertedLeads = leadsData?.filter(l => l.status === 'converted').length || 0;
            const rate = totalConversations > 0 ? (totalLeads / totalConversations) * 100 : 0;

            setStats({
                conversationsCount: totalConversations,
                leadsCount: totalLeads,
                convertedCount: convertedLeads,
                conversionRate: parseFloat(rate.toFixed(1)),
            });

            // Sort and take latest 4 recent leads
            const sortedLeads = [...(leadsData || [])]
                .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                .slice(0, 4);

            setRecentLeads(sortedLeads.map(l => ({
                id: l.id,
                name: l.name,
                interest: l.interest,
                created_at: l.created_at,
            })));
        } catch (err: any) {
            console.error(err);
            setError('Failed to fetch dashboard metrics data.');
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="space-y-8 font-sans text-xs">
            {/* Welcome Banner */}
            <div>
                <p className="overline-label">Frovell Intelligence Central</p>
                <p className="text-[var(--text-3)] text-xs mt-1">
                    Monitor chat bot KPIs, review client context logs, and configure LLM instruction parameters.
                </p>
            </div>

            {error && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Polling KPIs...</span>
                </div>
            ) : (
                <>
                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        {/* Box 1: Total Conversations */}
                        <div className="premium-card p-6 flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Conversations Started
                                </span>
                                <span className="block font-serif text-3xl font-light text-[var(--text-1)]">
                                    {stats.conversationsCount}
                                </span>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-[var(--accent-dim)]/20 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
                                <MessageSquare size={18} />
                            </div>
                        </div>

                        {/* Box 2: Leads count */}
                        <div className="premium-card p-6 flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Total Leads Captured
                                </span>
                                <span className="block font-serif text-3xl font-light text-[var(--text-1)]">
                                    {stats.leadsCount}
                                </span>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-[var(--accent-dim)]/20 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
                                <Users size={18} />
                            </div>
                        </div>

                        {/* Box 3: Conversion Rate */}
                        <div className="premium-card p-6 flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Conversion Rate
                                </span>
                                <span className="block font-serif text-3xl font-light text-[var(--text-1)]">
                                    {stats.conversionRate}%
                                </span>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-[var(--accent-dim)]/20 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
                                <Percent size={16} />
                            </div>
                        </div>

                        {/* Box 4: Converted Leads count */}
                        <div className="premium-card p-6 flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Converted Customers
                                </span>
                                <span className="block font-serif text-3xl font-light text-[var(--text-1)]">
                                    {stats.convertedCount}
                                </span>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-emerald-950/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                                <TrendingUp size={18} />
                            </div>
                        </div>
                    </div>

                    {/* Detailed Dashboard Panels */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                        {/* Quick Actions Panel */}
                        <div className="lg:col-span-5 premium-card p-6 flex flex-col justify-between">
                            <div>
                                <h3 className="font-serif text-lg italic text-[var(--text-1)] mb-4">
                                    Quick Access
                                </h3>
                                <p className="text-[var(--text-3)] leading-relaxed mb-6">
                                    Perform updates to training parameters or review live client chat logs.
                                </p>

                                <div className="space-y-3">
                                    <Link
                                        href="/dashboard/knowledge"
                                        className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] bg-[var(--glass)] hover:bg-[var(--glass-b)] hover:border-[var(--accent)] transition duration-200"
                                    >
                                        <div className="flex items-center gap-3">
                                            <BookOpen size={16} className="text-[var(--accent)]" />
                                            <div>
                                                <span className="block text-xs font-medium text-[var(--text-1)]">Update Knowledge Seeds</span>
                                                <span className="block text-[9px] text-[var(--text-3)]">Feed facts, pricing, portfolios, services.</span>
                                            </div>
                                        </div>
                                        <ChevronRight size={14} className="text-[var(--text-3)]" />
                                    </Link>

                                    <Link
                                        href="/dashboard/settings"
                                        className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] bg-[var(--glass)] hover:bg-[var(--glass-b)] hover:border-[var(--accent)] transition duration-200"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Settings size={16} className="text-[var(--accent)]" />
                                            <div>
                                                <span className="block text-xs font-medium text-[var(--text-1)]">Configure Personality</span>
                                                <span className="block text-[9px] text-[var(--text-3)]">System prompts, name, greetings, color hex.</span>
                                            </div>
                                        </div>
                                        <ChevronRight size={14} className="text-[var(--text-3)]" />
                                    </Link>

                                    <Link
                                        href="/dashboard/conversations"
                                        className="flex items-center justify-between p-3.5 rounded-lg border border-[var(--border)] bg-[var(--glass)] hover:bg-[var(--glass-b)] hover:border-[var(--accent)] transition duration-200"
                                    >
                                        <div className="flex items-center gap-3">
                                            <MessageSquare size={16} className="text-[var(--accent)]" />
                                            <div>
                                                <span className="block text-xs font-medium text-[var(--text-1)]">Read Conversations</span>
                                                <span className="block text-[9px] text-[var(--text-3)]">Inspect raw chat logs.</span>
                                            </div>
                                        </div>
                                        <ChevronRight size={14} className="text-[var(--text-3)]" />
                                    </Link>
                                </div>
                            </div>

                            <div className="mt-8 pt-4 border-t border-[var(--border)] text-[9px] uppercase tracking-wider text-[var(--text-3)]">
                                FROVELL ADMIN SERVICES v1.0
                            </div>
                        </div>

                        {/* Recent Leads Feed */}
                        <div className="lg:col-span-7 premium-card p-6 flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-serif text-lg italic text-[var(--text-1)]">
                                        Recent Captured Leads
                                    </h3>
                                    <Link
                                        href="/dashboard/leads"
                                        className="text-[9px] uppercase tracking-wider text-[var(--accent)] hover:underline"
                                    >
                                        View All Pipeline
                                    </Link>
                                </div>

                                <p className="text-[var(--text-3)] leading-relaxed mb-6">
                                    Autonomously collected user contact info from active public web chat sessions.
                                </p>

                                <div className="divide-y divide-[var(--border)]">
                                    {recentLeads.length === 0 ? (
                                        <div className="py-8 text-center text-[var(--text-3)] italic">
                                            No leads captured during this cycle.
                                        </div>
                                    ) : (
                                        recentLeads.map((lead) => (
                                            <div key={lead.id} className="py-3 flex justify-between items-center">
                                                <div className="space-y-1">
                                                    <span className="block text-xs font-medium text-[var(--text-1)]">
                                                        {lead.name}
                                                    </span>
                                                    <span className="inline-block text-[9px] tracking-wider text-text-muted">
                                                        Interest: {lead.interest || 'Consultation'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-3)]">
                                                    <Calendar size={11} />
                                                    <span>{formatDate(lead.created_at)}</span>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="mt-8 pt-4 border-t border-[var(--border)] bg-transparent">
                                <Link
                                    href="/dashboard/leads"
                                    className="w-full btn-glass py-3.5 text-center flex items-center justify-center gap-2 font-semibold uppercase tracking-wider text-[10px]"
                                >
                                    <Users size={12} />
                                    Manage Captured Leads Pipeline
                                </Link>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
