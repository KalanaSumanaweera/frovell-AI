'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Users, MessageSquare, UserCheck, Bot, BarChart2 } from 'lucide-react';

interface Stats {
    tenants: { active: number; suspended: number; cancelled: number; total: number };
    conversations: { today: number; week: number; month: number; total: number };
    leadsThisMonth: number;
    providers: { gemini: number; deepseek: number; claude: number };
    geminiModels: Record<string, number>;
    topTenants: Array<{ id: string; name: string; slug: string; conversationsCount: number; leadsCount: number }>;
}

export default function SuperAdminDashboard() {
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<Stats | null>(null);

    useEffect(() => {
        fetchPlatformStats();
    }, []);

    const fetchPlatformStats = async () => {
        try {
            setLoading(true);

            // 1. Fetch tenants
            const { data: tenants, error: tenantsErr } = await supabase
                .from('tenants')
                .select('id, business_name, slug, status');

            if (tenantsErr) throw tenantsErr;

            const tenantStats = { active: 0, suspended: 0, cancelled: 0, total: tenants?.length || 0 };
            tenants?.forEach(t => {
                if (t.status === 'active') tenantStats.active++;
                else if (t.status === 'suspended') tenantStats.suspended++;
                else if (t.status === 'cancelled') tenantStats.cancelled++;
            });

            // 2. Fetch conversations
            const now = new Date();
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
            const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay())).toISOString();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

            const { data: convs, error: convsErr } = await supabase
                .from('conversations')
                .select('id, started_at, tenant_id');

            if (convsErr) throw convsErr;

            const convStats = { today: 0, week: 0, month: 0, total: convs?.length || 0 };
            convs?.forEach(c => {
                const startedAt = new Date(c.started_at);
                if (startedAt >= new Date(startOfToday)) convStats.today++;
                if (startedAt >= new Date(startOfWeek)) convStats.week++;
                if (startedAt >= new Date(startOfMonth)) convStats.month++;
            });

            // 3. Fetch leads monthly
            const { count: leadsCount, error: leadsErr } = await supabase
                .from('leads')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', startOfMonth);

            if (leadsErr) throw leadsErr;

            // 4. Fetch message provider breakdown
            const { data: msgs, error: msgsErr } = await supabase
                .from('messages')
                .select('provider_used, model_used')
                .eq('role', 'assistant');

            if (msgsErr) throw msgsErr;

            const providerStats = { gemini: 0, deepseek: 0, claude: 0 };
            const geminiModelStats: Record<string, number> = {
                'gemini-2.5-flash': 0,
                'gemini-2.5-pro': 0,
                'gemini-2.5-flash-lite': 0,
            };

            msgs?.forEach(m => {
                if (m.provider_used === 'gemini') {
                    providerStats.gemini++;
                    const model = m.model_used;
                    if (model && model in geminiModelStats) {
                        geminiModelStats[model]++;
                    } else {
                        geminiModelStats['gemini-3.5-flash']++; // default fallback
                    }
                }
                else if (m.provider_used === 'deepseek') providerStats.deepseek++;
                else if (m.provider_used === 'claude') providerStats.claude++;
                else {
                    providerStats.gemini++;
                    geminiModelStats['gemini-3.5-flash']++;
                }
            });

            // Calculate lead counts per tenant
            const { data: leadsAll, error: leadsAllErr } = await supabase
                .from('leads')
                .select('tenant_id');

            if (leadsAllErr) throw leadsAllErr;

            // 5. Calculate top active tenants by conversation counts
            const tenantStatsMap: { [key: string]: { conv: number; leads: number } } = {};
            tenants?.forEach(t => {
                tenantStatsMap[t.id] = { conv: 0, leads: 0 };
            });

            convs?.forEach(c => {
                if (tenantStatsMap[c.tenant_id]) {
                    tenantStatsMap[c.tenant_id].conv++;
                }
            });

            leadsAll?.forEach(l => {
                if (tenantStatsMap[l.tenant_id]) {
                    tenantStatsMap[l.tenant_id].leads++;
                }
            });

            const topTenants = (tenants || [])
                .map(t => ({
                    id: t.id,
                    name: t.business_name,
                    slug: t.slug,
                    conversationsCount: tenantStatsMap[t.id]?.conv || 0,
                    leadsCount: tenantStatsMap[t.id]?.leads || 0
                }))
                .sort((a, b) => b.conversationsCount - a.conversationsCount)
                .slice(0, 5);

            setStats({
                tenants: tenantStats,
                conversations: convStats,
                leadsThisMonth: leadsCount || 0,
                providers: providerStats,
                geminiModels: geminiModelStats,
                topTenants
            });

        } catch (e) {
            console.error('Error fetching dashboard info:', e);
        } finally {
            setLoading(false);
        }
    };

    if (loading || !stats) {
        return (
            <div className="w-full h-[60vh] flex items-center justify-center">
                <span className="font-sans text-xs uppercase tracking-widest text-[var(--accent)] animate-pulse">
                    Aggregating platform data...
                </span>
            </div>
        );
    }

    const providerTotal = stats.providers.gemini + stats.providers.deepseek + stats.providers.claude || 1;
    const pGemini = Math.round((stats.providers.gemini / providerTotal) * 100);
    const pDeepSeek = Math.round((stats.providers.deepseek / providerTotal) * 100);
    const pClaude = Math.round((stats.providers.claude / providerTotal) * 100);

    return (
        <div className="space-y-8">
            <div>
                <p className="overline-label">Platform Analytics</p>
                <h2 className="font-serif text-3xl text-[var(--text-1)] italic mt-1">Console Control Overview</h2>
            </div>

            {/* Grid of Key Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Tenants */}
                <div className="premium-card p-6 flex items-center justify-between">
                    <div>
                        <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Active Tenants</p>
                        <p className="font-serif text-4xl mt-2 text-[var(--text-1)]">
                            {stats.tenants.active} <span className="font-sans text-xs text-[var(--text-3)]">/ {stats.tenants.total}</span>
                        </p>
                        <p className="font-sans text-[10px] text-emerald-400 mt-1">Suspended: {stats.tenants.suspended}</p>
                    </div>
                    <Users className="text-[var(--accent)] w-8 h-8 opacity-80" />
                </div>

                {/* Conversations Today */}
                <div className="premium-card p-6 flex items-center justify-between">
                    <div>
                        <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Convs. Today</p>
                        <p className="font-serif text-4xl mt-2 text-[var(--text-1)]">{stats.conversations.today}</p>
                        <p className="font-sans text-[10px] text-[var(--text-3)] mt-1">This Month: {stats.conversations.month}</p>
                    </div>
                    <MessageSquare className="text-[var(--accent)] w-8 h-8 opacity-80" />
                </div>

                {/* Leads Captured */}
                <div className="premium-card p-6 flex items-center justify-between">
                    <div>
                        <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Leads This Month</p>
                        <p className="font-serif text-4xl mt-2 text-[var(--text-1)]">{stats.leadsThisMonth}</p>
                        <p className="font-sans text-[10px] text-[var(--text-3)] mt-1">Across all active accounts</p>
                    </div>
                    <UserCheck className="text-[var(--accent)] w-8 h-8 opacity-80" />
                </div>

                {/* Total Conversations */}
                <div className="premium-card p-6 flex items-center justify-between">
                    <div>
                        <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Total Conversations</p>
                        <p className="font-serif text-4xl mt-2 text-[var(--text-1)]">{stats.conversations.total}</p>
                        <p className="font-sans text-[10px] text-[var(--text-3)] mt-1">Volume since launch</p>
                    </div>
                    <Bot className="text-[var(--accent)] w-8 h-8 opacity-80" />
                </div>
            </div>

            {/* Platform Analytics columns */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Provider Usage Breakdowns */}
                <div className="premium-card p-6 lg:col-span-1 space-y-6">
                    <div>
                        <h3 className="font-serif text-xl italic text-[var(--text-1)]">AI Provider Distribution</h3>
                        <p className="font-sans text-[9px] uppercase tracking-wider text-[var(--text-3)] mt-1">Real-time load split</p>
                    </div>

                    <div className="space-y-4">
                        {/* Gemini */}
                        <div className="space-y-1">
                            <div className="flex justify-between text-xs font-sans">
                                <span className="text-[var(--text-2)] uppercase tracking-wide">Gemini Suite (Primary)</span>
                                <span className="font-semibold text-[var(--accent)]">{pGemini}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-[var(--bg-3)] rounded-full overflow-hidden">
                                <div className="h-full bg-[var(--accent)] rounded-full" style={{ width: `${pGemini}%` }} />
                            </div>

                            {/* Nested Gemini Models Breakdown */}
                            <div className="pl-4 pt-2 space-y-2 border-l border-[var(--border)] mt-2">
                                {Object.entries(stats.geminiModels).map(([modelName, count]) => {
                                    const modelPercentage = stats.providers.gemini > 0 ? Math.round((count / stats.providers.gemini) * 100) : 0;
                                    return (
                                        <div key={modelName} className="space-y-1">
                                            <div className="flex justify-between text-[10px] font-sans">
                                                <span className="text-[var(--text-3)] font-mono">{modelName}</span>
                                                <span className="text-[var(--text-2)] font-semibold">{count} ({modelPercentage}%)</span>
                                            </div>
                                            <div className="h-1 w-full bg-[var(--bg-3)] rounded-full overflow-hidden">
                                                <div className="h-full bg-[var(--accent)]/60 rounded-full" style={{ width: `${modelPercentage}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* DeepSeek */}
                        <div className="space-y-1">
                            <div className="flex justify-between text-xs font-sans">
                                <span className="text-[var(--text-2)] uppercase tracking-wide">DeepSeek Chat (Backup 1)</span>
                                <span className="font-semibold text-sky-400">{pDeepSeek}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-[var(--bg-3)] rounded-full overflow-hidden">
                                <div className="h-full bg-sky-400 rounded-full" style={{ width: `${pDeepSeek}%` }} />
                            </div>
                        </div>

                        {/* Anthropic */}
                        <div className="space-y-1">
                            <div className="flex justify-between text-xs font-sans">
                                <span className="text-[var(--text-2)] uppercase tracking-wide">Claude Haiku (Backup 2)</span>
                                <span className="font-semibold text-amber-500">{pClaude}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-[var(--bg-3)] rounded-full overflow-hidden">
                                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pClaude}%` }} />
                            </div>
                        </div>
                    </div>

                    <div className="p-4 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[10px] text-[var(--text-3)] font-sans leading-relaxed">
                        The primary Gemini interface is monitored. In the event of latency spikes or error status responses (5xx/429), deepseek-chat or claude-haiku-4-5-20251001 are engaged for continuous routing.
                    </div>
                </div>

                {/* Top Active Tenants list */}
                <div className="premium-card p-6 lg:col-span-2 space-y-6">
                    <div className="flex justify-between items-center">
                        <div>
                            <h3 className="font-serif text-xl italic text-[var(--text-1)]">Most Active Tenants</h3>
                            <p className="font-sans text-[9px] uppercase tracking-wider text-[var(--text-3)] mt-1">Ranked by total chats</p>
                        </div>
                        <BarChart2 className="w-5 h-5 text-[var(--text-3)]" />
                    </div>

                    {stats.topTenants.length === 0 ? (
                        <div className="text-center py-10 font-sans text-xs text-[var(--text-3)] uppercase tracking-wider">
                            No tenant activity logged yet.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left font-sans text-xs">
                                <thead>
                                    <tr className="border-b border-[var(--border)] text-[var(--text-3)] uppercase tracking-wider text-[9px]">
                                        <th className="pb-3 font-semibold">Business Name</th>
                                        <th className="pb-3 font-semibold">Chat URL Slug</th>
                                        <th className="pb-3 font-semibold text-right">Conversations</th>
                                        <th className="pb-3 font-semibold text-right">Captured Leads</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border)]">
                                    {stats.topTenants.map((t, idx) => (
                                        <tr key={t.id} className="text-[var(--text-2)] hover:text-white transition duration-200">
                                            <td className="py-3.5 font-medium text-[var(--text-1)]">{t.name}</td>
                                            <td className="py-3.5 font-mono text-[11px] text-[var(--accent)]">/chat/{t.slug}</td>
                                            <td className="py-3.5 text-right font-semibold">{t.conversationsCount}</td>
                                            <td className="py-3.5 text-right font-semibold">{t.leadsCount}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
