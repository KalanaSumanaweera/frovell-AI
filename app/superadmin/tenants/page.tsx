'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { suggestSlug } from '@/lib/slug/validateSlug';
import {
    Plus,
    Search,
    Pause,
    Check,
    Trash2,
    Eye,
    Copy,
    CheckCircle,
    X,
    ExternalLink
} from 'lucide-react';
import Link from 'next/link';

interface Tenant {
    id: string;
    business_name: string;
    slug: string;
    owner_email: string;
    plan: string;
    status: string;
    created_at: string;
    onboarding_complete: boolean;
    conversationsCount?: number;
    leadsCount?: number;
}

export default function TenantsManagement() {
    const [tenants, setTenants] = useState<Tenant[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [copiedId, setCopiedId] = useState<string | null>(null);

    // Modal States
    const [createOpen, setCreateOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
    const [confirmDeleteName, setConfirmDeleteName] = useState('');

    // Create Form States
    const [businessName, setBusinessName] = useState('');
    const [ownerEmail, setOwnerEmail] = useState('');
    const [plan, setPlan] = useState('starter');
    const [slug, setSlug] = useState('');
    const [slugValidating, setSlugValidating] = useState(false);
    const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
    const [slugFeedback, setSlugFeedback] = useState<string | null>(null);
    const [creationSuccess, setCreationSuccess] = useState<any | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        fetchTenants();
    }, []);

    // Debounce slug availability check
    useEffect(() => {
        if (!slug) {
            setSlugAvailable(null);
            setSlugFeedback(null);
            return;
        }

        const timer = setTimeout(async () => {
            setSlugValidating(true);
            try {
                const res = await fetch(`/api/slugs/check?slug=${slug}`);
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
    }, [slug]);

    const fetchTenants = async () => {
        try {
            setLoading(true);
            const { data: tenantsList, error } = await supabase
                .from('tenants')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;

            // Fetch metrics
            const { data: convs } = await supabase.from('conversations').select('tenant_id');
            const { data: leads } = await supabase.from('leads').select('tenant_id');

            const convCounts: { [key: string]: number } = {};
            const leadCounts: { [key: string]: number } = {};

            convs?.forEach(c => {
                convCounts[c.tenant_id] = (convCounts[c.tenant_id] || 0) + 1;
            });

            leads?.forEach(l => {
                leadCounts[l.tenant_id] = (leadCounts[l.tenant_id] || 0) + 1;
            });

            const enriched = (tenantsList || []).map((t: any) => ({
                ...t,
                conversationsCount: convCounts[t.id] || 0,
                leadsCount: leadCounts[t.id] || 0
            }));

            setTenants(enriched);
        } catch (e) {
            console.error('Error fetching tenants list:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!slugAvailable || slugValidating) return;

        setSubmitting(true);
        setFormError(null);

        try {
            const res = await fetch('/api/superadmin/tenants', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ business_name: businessName, owner_email: ownerEmail, plan, slug }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Failed to create tenant');
            }

            setCreationSuccess(data.tenant);
            fetchTenants();
        } catch (err: any) {
            setFormError(err.message || 'Error occurred during submission.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleNameChange = (name: string) => {
        setBusinessName(name);
        // Suggest slug automatically
        setSlug(suggestSlug(name));
    };

    const handleSuspend = async (tenant: Tenant) => {
        try {
            const { error } = await supabase
                .from('tenants')
                .update({ status: 'suspended' })
                .eq('id', tenant.id);
            if (error) throw error;
            fetchTenants();
        } catch (e) {
            console.error('Suspension failed:', e);
        }
    };

    const handleReactivate = async (tenant: Tenant) => {
        try {
            const { error } = await supabase
                .from('tenants')
                .update({ status: 'active' })
                .eq('id', tenant.id);
            if (error) throw error;
            fetchTenants();
        } catch (e) {
            console.error('Reactivation failed:', e);
        }
    };

    const triggerDelete = (tenant: Tenant) => {
        setSelectedTenant(tenant);
        setConfirmDeleteName('');
        setDeleteOpen(true);
    };

    const handleDeleteConfirm = async () => {
        if (!selectedTenant || confirmDeleteName !== selectedTenant.business_name) return;

        try {
            const { error } = await supabase
                .from('tenants')
                .delete()
                .eq('id', selectedTenant.id);

            if (error) throw error;

            setDeleteOpen(false);
            setSelectedTenant(null);
            fetchTenants();
        } catch (e) {
            console.error('Deletion failed:', e);
        }
    };

    const copyToClipboard = (text: string, id: string) => {
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const filteredTenants = tenants.filter(t =>
        t.business_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.owner_email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.slug.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <p className="overline-label">Platform Control</p>
                    <h2 className="font-serif text-3xl text-[var(--text-1)] italic mt-1 font-light">Tenants Workspace Management</h2>
                </div>
                <button
                    onClick={() => {
                        setCreationSuccess(null);
                        setBusinessName('');
                        setOwnerEmail('');
                        setPlan('starter');
                        setSlug('');
                        setFormError(null);
                        setCreateOpen(true);
                    }}
                    className="btn-primary uppercase tracking-[0.14em]"
                >
                    <Plus className="w-4 h-4 mr-2" />
                    Create New Tenant
                </button>
            </div>

            {/* Filter and search bar */}
            <div className="flex items-center gap-3 max-w-md bg-[var(--bg-2)] border border-[var(--border)] px-4 py-2.5 rounded-lg">
                <Search size={16} className="text-[var(--text-3)]" />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tenants by name, slug, or email..."
                    className="w-full bg-transparent outline-none border-none text-xs text-[var(--text-1)] placeholder-[var(--text-3)]"
                />
            </div>

            {loading ? (
                <div className="w-full h-40 flex items-center justify-center font-sans text-xs uppercase tracking-widest text-[var(--text-3)]">
                    Loading tenants database...
                </div>
            ) : (
                <div className="premium-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left font-sans text-xs">
                            <thead>
                                <tr className="border-b border-[var(--border)] text-[var(--text-3)] uppercase tracking-wider text-[9px] bg-[var(--bg-3)]/30">
                                    <th className="p-4 font-semibold">Business Name</th>
                                    <th className="p-4 font-semibold">Slug / Chat URL</th>
                                    <th className="p-4 font-semibold">Owner Email</th>
                                    <th className="p-4 font-semibold">Plan</th>
                                    <th className="p-4 font-semibold">Status</th>
                                    <th className="p-4 font-semibold text-right">Chats</th>
                                    <th className="p-4 font-semibold text-right">Leads</th>
                                    <th className="p-4 font-semibold text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)]">
                                {filteredTenants.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="p-8 text-center text-[var(--text-3)]">
                                            No matching tenants found in system database.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredTenants.map((t) => (
                                        <tr key={t.id} className="hover:bg-[var(--glass)] transition duration-200">
                                            <td className="p-4 font-medium text-[var(--text-1)]">{t.business_name}</td>
                                            <td className="p-4 font-mono text-[11px] text-[var(--accent)]">
                                                <a href={`${origin}/chat/${t.slug}`} target="_blank" className="flex items-center gap-1 hover:underline">
                                                    /chat/{t.slug}
                                                    <ExternalLink className="w-2.5 h-2.5" />
                                                </a>
                                            </td>
                                            <td className="p-4 text-[var(--text-2)]">{t.owner_email}</td>
                                            <td className="p-4 text-[var(--text-2)] uppercase tracking-wider text-[10px] font-semibold">{t.plan}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-0.5 rounded text-[9px] uppercase tracking-wide font-bold ${t.status === 'active' ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/20' :
                                                    t.status === 'suspended' ? 'bg-amber-950/40 text-amber-400 border border-amber-500/20' :
                                                        'bg-zinc-950/40 text-zinc-400 border border-zinc-500/20'
                                                    }`}>
                                                    {t.status}
                                                </span>
                                            </td>
                                            <td className="p-4 text-right font-semibold text-[var(--text-2)]">{t.conversationsCount}</td>
                                            <td className="p-4 text-right font-semibold text-[var(--text-2)]">{t.leadsCount}</td>
                                            <td className="p-4 text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                    <Link href={`/superadmin/tenants/${t.id}`} title="View Details" className="p-1 hover:text-[var(--accent)] transition text-[var(--text-3)]">
                                                        <Eye className="w-3.5 h-3.5" />
                                                    </Link>
                                                    {t.status === 'active' ? (
                                                        <button onClick={() => handleSuspend(t)} title="Suspend Tenant" className="p-1 hover:text-amber-400 transition text-[var(--text-3)]">
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    ) : (
                                                        <button onClick={() => handleReactivate(t)} title="Reactivate Tenant" className="p-1 hover:text-emerald-400 transition text-[var(--text-3)]">
                                                            <Check className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <button onClick={() => triggerDelete(t)} title="Delete Tenant" className="p-1 hover:text-red-400 transition text-[var(--text-3)]">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Create modal */}
            {createOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-xl bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-8 space-y-6 relative max-h-[90vh] overflow-y-auto">
                        <button onClick={() => setCreateOpen(false)} className="absolute top-6 right-6 text-[var(--text-3)] hover:text-white">
                            <X className="w-5 h-5" />
                        </button>

                        {creationSuccess ? (
                            <div className="space-y-6 animate-fade-up">
                                <div className="text-center">
                                    <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                                    <h3 className="font-serif text-2xl italic text-white">Tenant Workspace Initialized</h3>
                                    <p className="font-sans text-[10px] text-emerald-400 uppercase tracking-widest mt-1">Tenant Created & Invited</p>
                                </div>
                                <div className="bg-[var(--bg-2)] p-5 border border-[var(--border)] rounded-lg space-y-4 font-sans text-xs">
                                    <div>
                                        <p className="text-[var(--text-3)] uppercase tracking-wider text-[9px] mb-1">Business Name</p>
                                        <p className="font-semibold text-white">{creationSuccess.business_name}</p>
                                    </div>
                                    <div>
                                        <p className="text-[var(--text-3)] uppercase tracking-wider text-[9px] mb-1">Chat Link URL</p>
                                        <div className="flex items-center gap-2">
                                            <code className="text-[var(--accent)] font-semibold select-all">{creationSuccess.chatUrl}</code>
                                            <button onClick={() => copyToClipboard(creationSuccess.chatUrl, 'chatUrl')} className="text-[var(--text-3)] hover:text-white">
                                                {copiedId === 'chatUrl' ? 'Copied!' : <Copy className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>
                                    </div>
                                    {creationSuccess.setupLink && (
                                        <div>
                                            <p className="text-[var(--text-3)] uppercase tracking-wider text-[9px] mb-1">Account Activation Link (Supabase Invite)</p>
                                            <div className="flex items-center gap-2">
                                                <code className="text-sky-300 font-semibold truncate select-all max-w-[360px]">{creationSuccess.setupLink}</code>
                                                <button onClick={() => copyToClipboard(creationSuccess.setupLink, 'setupLink')} className="text-[var(--text-3)] hover:text-white">
                                                    {copiedId === 'setupLink' ? 'Copied!' : <Copy className="w-3.5 h-3.5" />}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    <p className="text-[10px] text-zinc-400 italic">
                                        An activation invitation has been sent to <strong>{creationSuccess.owner_email}</strong>. They will complete onboarding upon signing in.
                                    </p>
                                </div>
                                <button onClick={() => { setCreateOpen(false); fetchTenants(); }} className="w-full btn-primary py-3 uppercase tracking-wider">
                                    Return to List
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleCreateSubmit} className="space-y-6">
                                <div>
                                    <p className="overline-label">Provisioning Control</p>
                                    <h3 className="font-serif text-2xl italic text-white mt-1">Create New Tenant</h3>
                                </div>

                                {formError && (
                                    <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs">
                                        {formError}
                                    </div>
                                )}

                                <div className="space-y-4 font-sans text-xs">
                                    <div className="space-y-1.5">
                                        <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Business Name</label>
                                        <input
                                            type="text"
                                            required
                                            value={businessName}
                                            onChange={(e) => handleNameChange(e.target.value)}
                                            placeholder="e.g. Travel Lanka"
                                            className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Owner Email</label>
                                            <input
                                                type="email"
                                                required
                                                value={ownerEmail}
                                                onChange={(e) => setOwnerEmail(e.target.value)}
                                                placeholder="owner@lankatravel.com"
                                                className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Subscription Plan</label>
                                            <select
                                                value={plan}
                                                onChange={(e) => setPlan(e.target.value)}
                                                className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs"
                                            >
                                                <option value="starter" className="bg-[var(--bg-card)]">Starter Plan</option>
                                                <option value="growth" className="bg-[var(--bg-card)]">Growth Plan</option>
                                                <option value="business" className="bg-[var(--bg-card)]">Business Plan</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">URL Slug</label>
                                        <input
                                            type="text"
                                            required
                                            value={slug}
                                            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                                            placeholder="travel-lanka"
                                            className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] outline-none text-xs font-mono"
                                        />

                                        <div className="flex justify-between items-center mt-1">
                                            <span className="text-[10px] text-zinc-400 truncate max-w-[280px]">
                                                Preview: {origin}/chat/<span className="text-[var(--accent)]">{slug || '[slug]'}</span>
                                            </span>
                                            {slug && (
                                                <span className={`text-[9px] uppercase tracking-wide font-bold ${slugValidating ? 'text-zinc-500' :
                                                    slugAvailable ? 'text-emerald-400' : 'text-red-400'
                                                    }`}>
                                                    {slugValidating ? 'Checking...' : slugFeedback}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-3 font-sans text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setCreateOpen(false)}
                                        className="btn-glass py-3 uppercase tracking-wider"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting || !slugAvailable || slugValidating}
                                        className="btn-primary py-3 uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {submitting ? 'Creating...' : 'Initialize Workspace'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Delete Modal */}
            {deleteOpen && selectedTenant && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
                    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-8 max-w-md w-full relative space-y-6">
                        <div>
                            <span className="text-[10px] overline-label text-red-400">Critical Action</span>
                            <h3 className="font-serif text-2xl italic text-white mt-1">Delete Workspace</h3>
                        </div>

                        <div className="text-xs text-[var(--text-2)] space-y-3 font-sans leading-relaxed">
                            <p>
                                Are you absolutely sure you want to delete <strong>{selectedTenant.business_name}</strong>?
                            </p>
                            <p className="text-red-400 font-semibold">
                                This action is irreversible. All knowledge bases, conversations, attachments, and leads associated with this tenant will be deleted immediately.
                            </p>
                            <p>
                                Please type <span className="font-mono text-white bg-[var(--bg-3)] px-2 py-0.5 rounded font-semibold select-none">{selectedTenant.business_name}</span> to confirm details.
                            </p>
                        </div>

                        <input
                            type="text"
                            value={confirmDeleteName}
                            onChange={(e) => setConfirmDeleteName(e.target.value)}
                            placeholder="Type business name..."
                            className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-red-500 outline-none text-xs font-sans"
                        />

                        <div className="flex justify-end gap-3 text-xs font-sans">
                            <button
                                onClick={() => { setDeleteOpen(false); setSelectedTenant(null); }}
                                className="btn-glass py-2.5 px-4 font-semibold uppercase tracking-wider"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDeleteConfirm}
                                disabled={confirmDeleteName !== selectedTenant.business_name}
                                className="bg-red-650 hover:bg-red-700 border border-red-500 text-white rounded-50px py-2.5 px-6 font-semibold uppercase tracking-wider filter disabled:opacity-40 disabled:cursor-not-allowed text-xs transition inline-flex items-center justify-center"
                            >
                                <Trash2 className="w-3.5 h-3.5 mr-2" />
                                Confirm Destruction
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
