'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
    Check,
    X,
    GitPullRequest,
    AlertTriangle,
    Eye,
    MessageSquare,
    CornerDownRight
} from 'lucide-react';
import Link from 'next/link';

interface SlugRequest {
    id: string;
    tenant_id: string;
    requested_slug: string;
    current_slug: string;
    reason: string;
    status: string;
    requested_at: string;
    tenants: {
        business_name: string;
    } | null;
}

export default function SlugRequestsReview() {
    const [requests, setRequests] = useState<SlugRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');

    // Action Confirmation States
    const [approveModal, setApproveModal] = useState<SlugRequest | null>(null);
    const [rejectModal, setRejectModal] = useState<SlugRequest | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [actionSubmitting, setActionSubmitting] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    useEffect(() => {
        fetchRequests();
    }, []);

    const fetchRequests = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('slug_change_requests')
                .select('*, tenants(business_name)')
                .order('requested_at', { ascending: false });

            if (error) throw error;
            setRequests(data || []);
        } catch (e) {
            console.error('Error fetching slug requests:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleApprove = async () => {
        if (!approveModal) return;
        setActionSubmitting(true);
        setActionError(null);

        try {
            const res = await fetch('/api/superadmin/slug-requests/approve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ request_id: approveModal.id })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Failed to approve request');
            }

            setApproveModal(null);
            fetchRequests();
        } catch (e: any) {
            console.error(e);
            setActionError(e.message || 'Error occurred during approval');
        } finally {
            setActionSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!rejectModal || !rejectionReason.trim()) return;
        setActionSubmitting(true);
        setActionError(null);

        try {
            const res = await fetch('/api/superadmin/slug-requests/reject', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ request_id: rejectModal.id, rejection_reason: rejectionReason })
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Failed to reject request');
            }

            setRejectModal(null);
            setRejectionReason('');
            fetchRequests();
        } catch (e: any) {
            console.error(e);
            setActionError(e.message || 'Error occurred during rejection');
        } finally {
            setActionSubmitting(false);
        }
    };

    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const pendingRequests = requests.filter(r => r.status === 'pending');
    const filteredRequests = activeTab === 'pending' ? pendingRequests : requests;

    return (
        <div className="space-y-8">
            <div>
                <p className="overline-label">Review Panel</p>
                <h2 className="font-serif text-3xl text-white italic mt-1 font-light">Workspace Slug URL Requests</h2>
            </div>

            {/* Tabs */}
            <div className="flex gap-4 border-b border-[var(--border)] font-sans text-xs">
                <button
                    onClick={() => setActiveTab('pending')}
                    className={`pb-3 font-medium uppercase tracking-wider relative transition duration-300 ${activeTab === 'pending' ? 'text-white' : 'text-[var(--text-3)] hover:text-white'
                        }`}
                >
                    Pending Review
                    {pendingRequests.length > 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold">
                            {pendingRequests.length}
                        </span>
                    )}
                    {activeTab === 'pending' && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[var(--accent)]" />}
                </button>

                <button
                    onClick={() => setActiveTab('all')}
                    className={`pb-3 font-medium uppercase tracking-wider relative transition duration-300 ${activeTab === 'all' ? 'text-white' : 'text-[var(--text-3)] hover:text-white'
                        }`}
                >
                    All Requests
                    {activeTab === 'all' && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[var(--accent)]" />}
                </button>
            </div>

            {loading ? (
                <div className="w-full h-40 flex items-center justify-center font-sans text-xs uppercase tracking-widest text-[var(--accent)] animate-pulse">
                    Pulling queue logs...
                </div>
            ) : filteredRequests.length === 0 ? (
                <div className="premium-card p-12 text-center text-[var(--text-3)] font-sans text-xs uppercase tracking-wider">
                    No requests found in this view.
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-6">
                    {filteredRequests.map(r => (
                        <div key={r.id} className="premium-card p-6 flex flex-col md:flex-row md:items-start justify-between gap-6 animate-fade-up">
                            <div className="space-y-4 font-sans text-xs flex-1">
                                <div className="flex items-center gap-3">
                                    <span className="font-serif text-lg italic text-white">{r.tenants?.business_name || 'Business'}</span>
                                    <span className={`px-2 py-0.5 rounded text-[8px] uppercase tracking-wide font-bold ${r.status === 'approved' ? 'bg-emerald-950/40 text-emerald-400' :
                                            r.status === 'pending' ? 'bg-amber-950/40 text-amber-400 animate-pulse' :
                                                r.status === 'rejected' ? 'bg-red-950/40 text-red-400' :
                                                    'bg-zinc-950/40 text-zinc-400'
                                        }`}>
                                        {r.status}
                                    </span>
                                    <span className="text-[9px] text-[var(--text-3)]">
                                        Submitted {new Date(r.requested_at).toLocaleDateString()}
                                    </span>
                                </div>

                                <div className="space-y-2 bg-[var(--bg-2)] p-4 rounded-lg border border-[var(--border)]">
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 text-[11px] font-mono text-[var(--text-3)] select-all">
                                        <span className="text-zinc-500 font-semibold uppercase tracking-wide text-[9px] font-sans w-24">Current URL</span>
                                        <span>{origin}/chat/<span className="text-zinc-400">{r.current_slug}</span></span>
                                    </div>
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 text-[11px] font-mono text-white select-all border-t border-[var(--border)] pt-2 mt-2">
                                        <span className="text-[var(--accent)] font-semibold uppercase tracking-wide text-[9px] font-sans w-24 flex items-center gap-0.5">
                                            <CornerDownRight className="w-3 h-3" />
                                            Requested
                                        </span>
                                        <span>{origin}/chat/<span className="text-[var(--accent)] font-semibold">{r.requested_slug}</span></span>
                                    </div>
                                </div>

                                <div>
                                    <h4 className="text-[9px] uppercase tracking-wider text-[var(--text-3)] font-semibold mb-1">Reason for request</h4>
                                    <p className="text-[var(--text-2)] leading-relaxed italic bg-[var(--glass)] p-3 rounded font-serif text-sm">
                                        "{r.reason}"
                                    </p>
                                </div>
                            </div>

                            {r.status === 'pending' && (
                                <div className="flex md:flex-col gap-3 font-sans text-xs select-none">
                                    <button
                                        onClick={() => { setApproveModal(r); setActionError(null); }}
                                        className="btn-primary py-2.5 px-5 uppercase tracking-wider"
                                    >
                                        <Check className="w-3.5 h-3.5 mr-1" />
                                        Approve
                                    </button>
                                    <button
                                        onClick={() => { setRejectModal(r); setRejectionReason(''); setActionError(null); }}
                                        className="btn-glass py-2.5 px-5 uppercase tracking-wider !text-red-400 hover:!border-red-500/50 hover:!bg-red-950/10"
                                    >
                                        <X className="w-3.5 h-3.5 mr-1" />
                                        Reject
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Approval Modal */}
            {approveModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-8 max-w-md w-full space-y-6">
                        <div>
                            <span className="text-[10px] overline-label">Confirmation Control</span>
                            <h3 className="font-serif text-2xl italic text-white mt-1">Approve URL Change</h3>
                        </div>

                        {actionError && (
                            <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs">
                                {actionError}
                            </div>
                        )}

                        <div className="text-xs text-[var(--text-2)] space-y-3 font-sans leading-relaxed">
                            <p>
                                You are about to approve <strong>{approveModal.tenants?.business_name}</strong>'s slug change from:
                            </p>
                            <p className="font-mono bg-[var(--bg-2)] p-2 rounded text-[11px] text-zinc-400 truncate">
                                /chat/{approveModal.current_slug}
                            </p>
                            <p>to the newly requested URL:</p>
                            <p className="font-mono bg-[var(--bg-2)] p-2 rounded text-[11px] text-[var(--accent)] font-semibold truncate">
                                /chat/{approveModal.requested_slug}
                            </p>
                            <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-lg text-red-300 flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                                <span className="text-[10px]">
                                    Their current chat link will fail instructions immediately. An confirmation email will trigger automatically.
                                </span>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 font-sans text-xs">
                            <button
                                onClick={() => setApproveModal(null)}
                                className="btn-glass py-2.5 px-4 font-semibold uppercase tracking-wider"
                                disabled={actionSubmitting}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleApprove}
                                disabled={actionSubmitting}
                                className="btn-primary py-2.5 px-6 font-semibold uppercase tracking-wider"
                            >
                                {actionSubmitting ? 'Applying...' : 'Confirm Approval'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Rejection Modal */}
            {rejectModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-8 max-w-md w-full space-y-6">
                        <div>
                            <span className="text-[10px] overline-label text-red-400">Rejection Control</span>
                            <h3 className="font-serif text-2xl italic text-red-400 mt-1">Reject slug request</h3>
                        </div>

                        {actionError && (
                            <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs">
                                {actionError}
                            </div>
                        )}

                        <div className="space-y-4 font-sans text-xs">
                            <div className="space-y-1.5">
                                <label className="block text-[var(--text-3)] uppercase tracking-wide font-semibold">Rejection Explanation (Required)</label>
                                <textarea
                                    required
                                    rows={4}
                                    value={rejectionReason}
                                    onChange={(e) => setRejectionReason(e.target.value)}
                                    placeholder="Explain why this request is rejected (e.g. This contains reserved terms, or rebranding needs verification)..."
                                    className="w-full px-4 py-3 rounded bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-1)] focus:border-red-500 outline-none text-xs leading-relaxed resize-none"
                                />
                            </div>
                            <p className="text-[10px] text-zinc-400 italic">
                                This message will be sent directly to <strong>{rejectModal.tenants?.business_name}</strong>'s administrator.
                            </p>
                        </div>

                        <div className="flex justify-end gap-3 font-sans text-xs">
                            <button
                                onClick={() => setRejectModal(null)}
                                className="btn-glass py-2.5 px-4 font-semibold uppercase tracking-wider"
                                disabled={actionSubmitting}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleReject}
                                disabled={actionSubmitting || !rejectionReason.trim()}
                                className="bg-red-650 hover:bg-red-700 border border-red-500 text-white rounded-50px py-2.5 px-6 font-semibold uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed transition"
                            >
                                {actionSubmitting ? 'Submitting...' : 'Reject Request'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
