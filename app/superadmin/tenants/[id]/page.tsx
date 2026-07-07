'use client';

import React, { useEffect, useState, use } from 'react';
import { supabase } from '@/lib/supabase';
import { validateSlug, suggestSlug } from '@/lib/slug/validateSlug';
import {
    ArrowLeft,
    Check,
    X,
    FileText,
    TrendingUp,
    CheckSquare,
    AlertTriangle,
    Mail,
    FileWarning,
    Database,
    Archive
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface TenantDetail {
    id: string;
    business_name: string;
    slug: string;
    owner_email: string;
    plan: string;
    status: string;
    onboarding_complete: boolean;
    created_at: string;
}

interface Metrics {
    conversations: number;
    leads: number;
    knowledgeItems: number;
    files: number;
}

interface SlugRequest {
    id: string;
    requested_slug: string;
    current_slug: string;
    status: string;
    reason: string;
    requested_at: string;
}

interface Conversation {
    id: string;
    visitor_token: string;
    started_at: string;
    status: string;
    source: string;
}

export default function TenantDetailView({ params }: { params: Promise<{ id: string }> }) {
    const { id: tenantId } = use(params);
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [tenant, setTenant] = useState<TenantDetail | null>(null);
    const [metrics, setMetrics] = useState<Metrics>({ conversations: 0, leads: 0, knowledgeItems: 0, files: 0 });
    const [recentConvs, setRecentConvs] = useState<Conversation[]>([]);
    const [slugRequests, setSlugRequests] = useState<SlugRequest[]>([]);

    // Edit states
    const [editName, setEditName] = useState('');
    const [editPlan, setEditPlan] = useState('');
    const [editStatus, setEditStatus] = useState('');
    const [editSlug, setEditSlug] = useState('');

    // Slug checks
    const [slugValidating, setSlugValidating] = useState(false);
    const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
    const [slugFeedback, setSlugFeedback] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    useEffect(() => {
        fetchTenantData();
    }, [tenantId]);

    // Live slug checker
    useEffect(() => {
        if (!editSlug || (tenant && editSlug === tenant.slug)) {
            setSlugAvailable(null);
            setSlugFeedback(null);
            return;
        }

        const timer = setTimeout(async () => {
            setSlugValidating(true);
            try {
                const res = await fetch(`/api/slugs/check?slug=${editSlug}`);
                const data = await res.json();
                if (data.valid && data.available) {
                    setSlugAvailable(true);
                    setSlugFeedback('Available');
                } else {
                    setSlugAvailable(false);
                    setSlugFeedback(data.error || 'Invalid or Taken');
                }
            } catch (e) {
                console.error(e);
                setSlugAvailable(false);
                setSlugFeedback('Error checking slug');
            } finally {
                setSlugValidating(false);
            }
        }, 400);

        return () => clearTimeout(timer);
    }, [editSlug, tenant]);

    const fetchTenantData = async () => {
        try {
            setLoading(true);
            setError(null);

            // Fetch tenant
            const { data: tenantData, error: tenantErr } = await supabase
                .from('tenants')
                .select('*')
                .eq('id', tenantId)
                .single();

            if (tenantErr || !tenantData) {
                throw new Error('Tenant not found.');
            }

            setTenant(tenantData);
            setEditName(tenantData.business_name);
            setEditPlan(tenantData.plan);
            setEditStatus(tenantData.status);
            setEditSlug(tenantData.slug);

            // Fetch counts
            const [
                { count: convCount },
                { count: leadCount },
                { count: kbCount },
                { count: filesCount }
            ] = await Promise.all([
                supabase.from('conversations').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId),
                supabase.from('leads').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId),
                supabase.from('knowledge_items').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId),
                supabase.from('attachments').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId)
            ]);

            setMetrics({
                conversations: convCount || 0,
                leads: leadCount || 0,
                knowledgeItems: kbCount || 0,
                files: filesCount || 0
            });

            // Fetch recent 10 conversations
            const { data: convs } = await supabase
                .from('conversations')
                .select('id, visitor_token, started_at, status, source')
                .eq('tenant_id', tenantId)
                .order('started_at', { ascending: false })
                .limit(10);

            setRecentConvs(convs || []);

            // Fetch slug requests
            const { data: requests } = await supabase
                .from('slug_change_requests')
                .select('id, requested_slug, current_slug, status, reason, requested_at')
                .eq('tenant_id', tenantId)
                .order('requested_at', { ascending: false });

            setSlugRequests(requests || []);

        } catch (e: any) {
            console.error('Fetch error:', e);
            setError(e.message || 'Failed to fetch details');
        } finally {
            setLoading(false);
        }
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!tenant) return;

        setSaving(true);
        setError(null);
        setSuccess(null);

        try {
            // 1. If slug has changed, use API route to handle database update + email send
            if (editSlug !== tenant.slug) {
                if (!slugAvailable || slugValidating) {
                    throw new Error('Please select a valid and available slug.');
                }

                const res = await fetch('/api/superadmin/tenants/update-slug', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tenant_id: tenantId, new_slug: editSlug })
                });
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.error || 'Failed to update slug URL');
                }
            }

            // 2. Saveother details to tenants table
            const { error: updateError } = await supabase
                .from('tenants')
                .update({
                    business_name: editName,
                    plan: editPlan,
                    status: editStatus
                })
                .eq('id', tenantId);

            if (updateError) throw updateError;

            setSuccess('Tenant profiling updated successfully.');
            fetchTenantData();
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Profile save failed.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="w-full h-[60vh] flex items-center justify-center font-sans text-xs uppercase tracking-widest text-[var(--accent)] animate-pulse">
                Accessing tenant credentials...
            </div>
        );
    }

    if (!tenant) {
        return (
            <div className="p-8 text-center text-red-400 font-sans text-xs max-w-sm mx-auto space-y-4">
                <FileWarning className="w-12 h-12 mx-auto mb-2 text-red-500" />
                <p>{error || 'Tenant not found.'}</p>
                <Link href="/superadmin/tenants" className="btn-glass py-2.5 px-4 font-semibold text-xs">
                    Return to Tenants list
                </Link>
            </div>
        );
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    return (
        <div className="space-y-8 max-w-5xl">
            {/* Navigation Header */}
            <div>
                <Link href="/superadmin/tenants" className="inline-flex items-center text-xs uppercase tracking-wider text-[var(--text-3)] hover:text-white transition gap-1.5 mb-4">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Control Board
                </Link>
                <p className="overline-label">Tenant Details</p>
                <h2 className="font-serif text-3xl italic mt-1 text-white">{tenant.business_name}</h2>
            </div>

            {/* Quick Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="premium-card p-5">
                    <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Conversations</p>
                    <p className="font-serif text-3xl mt-2 text-white">{metrics.conversations}</p>
                </div>
                <div className="premium-card p-5">
                    <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Captured Leads</p>
                    <p className="font-serif text-3xl mt-2 text-white">{metrics.leads}</p>
                </div>
                <div className="premium-card p-5">
                    <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Knowledge Items</p>
                    <p className="font-serif text-3xl mt-2 text-white">{metrics.knowledgeItems}</p>
                </div>
                <div className="premium-card p-5">
                    <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--text-3)]">Shared Files</p>
                    <p className="font-serif text-3xl mt-2 text-white">{metrics.files}</p>
                </div>
            </div>

            {/* Main Content splits */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Form column */}
                <div className="premium-card p-6 lg:col-span-2 space-y-6">
                    <div>
                        <h3 className="font-serif text-xl italic text-white">Modify Tenant Workspace</h3>
                        <p className="font-sans text-[9px] uppercase tracking-wider text-[var(--text-3)] mt-1">Tenant Profile Variables</p>
                    </div>

                    {error && (
                        <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs">
                            {error}
                        </div>
                    )}
                    {success && (
                        <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-xs">
                            {success}
                        </div>
                    )}

                    <form onSubmit={handleSaveProfile} className="space-y-5 font-sans text-xs">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Business Name</label>
                                <input
                                    type="text"
                                    required
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Owner Email Address</label>
                                <input
                                    type="email"
                                    readOnly
                                    value={tenant.owner_email}
                                    className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-3)] opacity-60 outline-none text-xs select-none"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Subscription Plan</label>
                                <select
                                    value={editPlan}
                                    onChange={(e) => setEditPlan(e.target.value)}
                                    className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                >
                                    <option value="starter" className="bg-[var(--bg-card)]">Starter Plan</option>
                                    <option value="growth" className="bg-[var(--bg-card)]">Growth Plan</option>
                                    <option value="business" className="bg-[var(--bg-card)]">Business Plan</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Account Status</label>
                                <select
                                    value={editStatus}
                                    onChange={(e) => setEditStatus(e.target.value)}
                                    className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                >
                                    <option value="active" className="bg-[var(--bg-card)]">Active</option>
                                    <option value="suspended" className="bg-[var(--bg-card)]">Suspended</option>
                                    <option value="cancelled" className="bg-[var(--bg-card)]">Cancelled</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1 border-t border-[var(--border)] pt-4">
                            <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Workspace Slug URL</label>
                            <input
                                type="text"
                                required
                                value={editSlug}
                                onChange={(e) => setEditSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                                className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs font-mono"
                            />

                            <div className="flex justify-between items-center mt-1">
                                <span className="text-[10px] text-zinc-400 truncate max-w-[280px]">
                                    Live link: {origin}/chat/<span className="text-[var(--accent)] font-semibold">{editSlug}</span>
                                </span>
                                {editSlug !== tenant.slug && (
                                    <span className={`text-[9px] uppercase tracking-wide font-bold ${slugValidating ? 'text-zinc-500' :
                                            slugAvailable ? 'text-emerald-400' : 'text-red-400'
                                        }`}>
                                        {slugValidating ? 'Checking...' : slugFeedback}
                                    </span>
                                )}
                            </div>

                            {editSlug !== tenant.slug && (
                                <div className="mt-4 p-4 bg-red-950/20 border border-red-500/20 rounded-lg space-y-2 text-red-300">
                                    <div className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-[99px]">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Important: Slug Change Warning
                                    </div>
                                    <p className="text-[10px] leading-relaxed">
                                        Changing this slug will immediately break the client's current chat link. Their WhatsApp auto-replies, menus, or printed QR codes using the slug <strong>"{tenant.slug}"</strong> will output errors immediately upon save. A notification email will be dispatched to their contact address.
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <button
                                type="submit"
                                disabled={saving || (editSlug !== tenant.slug && (!slugAvailable || slugValidating))}
                                className="btn-primary py-3 uppercase tracking-wider disabled:opacity-50"
                            >
                                {saving ? 'Saving...' : 'Apply Modifications'}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Right hand side list info */}
                <div className="space-y-6">
                    {/* Metadata details */}
                    <div className="premium-card p-6 space-y-4">
                        <h4 className="font-serif text-lg italic text-white flex items-center gap-2">
                            <Database className="w-4 h-4 text-[var(--accent)]" />
                            System Metadata
                        </h4>

                        <div className="grid grid-cols-2 gap-4 text-xs font-sans">
                            <div>
                                <p className="text-[var(--text-3)] text-[9px] uppercase tracking-wider">Tenant Id</p>
                                <p className="font-mono text-[9px] text-[var(--text-2)] truncate" title={tenant.id}>{tenant.id}</p>
                            </div>
                            <div>
                                <p className="text-[var(--text-3)] text-[9px] uppercase tracking-wider">Onboarding Complete</p>
                                <p className="font-medium text-white">{tenant.onboarding_complete ? 'Yes' : 'No'}</p>
                            </div>
                            <div className="col-span-2">
                                <p className="text-[var(--text-3)] text-[9px] uppercase tracking-wider">Created at</p>
                                <p className="font-medium text-white">{new Date(tenant.created_at).toLocaleString()}</p>
                            </div>
                        </div>
                    </div>

                    {/* Recently tracked conversation list (last 10) */}
                    <div className="premium-card p-6 space-y-4">
                        <h4 className="font-serif text-lg italic text-white flex items-center gap-2">
                            <Archive className="w-4 h-4 text-[var(--accent)]" />
                            Recent Chats (Privacy Mode)
                        </h4>

                        <div className="space-y-3 font-sans text-xs">
                            {recentConvs.length === 0 ? (
                                <p className="text-[var(--text-3)] text-center py-4 italic">No conversation logs collected yet.</p>
                            ) : (
                                recentConvs.map(c => (
                                    <div key={c.id} className="border-b border-[var(--border)] pb-2 last:border-none last:pb-0 flex justify-between items-center">
                                        <div>
                                            <p className="font-mono text-[9px] text-[var(--text-3)] truncate w-32" title={c.visitor_token}>visitor: {c.visitor_token.split('-')[0]}</p>
                                            <p className="text-[9px] text-[var(--text-3)]">{new Date(c.started_at).toLocaleDateString()}</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wide bg-[var(--bg-3)] text-[var(--text-2)]">
                                                {c.source || 'website'}
                                            </span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Slug requests list for this tenant if any */}
            {slugRequests.length > 0 && (
                <div className="premium-card p-6 space-y-4">
                    <h3 className="font-serif text-xl italic text-white">Historical Slug Requests</h3>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left font-sans text-xs">
                            <thead>
                                <tr className="border-b border-[var(--border)] text-[var(--text-3)] uppercase tracking-wider text-[9px]">
                                    <th className="pb-3">Sub Date</th>
                                    <th className="pb-3">Current Slug</th>
                                    <th className="pb-3">Requested Slug</th>
                                    <th className="pb-3">Reason</th>
                                    <th className="pb-3 text-center">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)] text-[var(--text-2)]">
                                {slugRequests.map(r => (
                                    <tr key={r.id}>
                                        <td className="py-3">{new Date(r.requested_at).toLocaleDateString()}</td>
                                        <td className="py-3 font-mono">/chat/{r.current_slug}</td>
                                        <td className="py-3 font-mono text-[var(--accent)] font-semibold">/chat/{r.requested_slug}</td>
                                        <td className="py-3 max-w-xs truncate" title={r.reason}>{r.reason}</td>
                                        <td className="py-3 text-center">
                                            <span className={`px-2 py-0.5 rounded text-[9px] uppercase tracking-wide font-bold ${r.status === 'approved' ? 'bg-emerald-950/40 text-emerald-400' :
                                                    r.status === 'pending' ? 'bg-amber-950/40 text-amber-400 animate-pulse' :
                                                        r.status === 'rejected' ? 'bg-red-950/40 text-red-400' :
                                                            'bg-zinc-950/40 text-zinc-400'
                                                }`}>
                                                {r.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
