'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
    Download,
    RefreshCw,
    Mail,
    Phone,
    Calendar,
    Tag,
    Check,
    Award,
    Compass,
    Eye,
    X,
    FileText,
    MessageSquare
} from 'lucide-react';

interface Lead {
    id: string;
    conversation_id: string | null;
    name: string;
    contact: string;
    interest: string | null;
    notes: string | null;
    status: 'new' | 'contacted' | 'converted' | 'lost';
    created_at: string;
}

export default function LeadsPage() {
    const [leads, setLeads] = useState<Lead[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorHeader, setErrorHeader] = useState<string | null>(null);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    // Detail Modal states
    const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
    const [mappedConvs, setMappedConvs] = useState<string[]>([]);
    const [loadingConvs, setLoadingConvs] = useState(false);

    useEffect(() => {
        fetchLeads();
    }, []);

    useEffect(() => {
        if (selectedLead) {
            fetchMappedConversations(selectedLead.id);
        } else {
            setMappedConvs([]);
        }
    }, [selectedLead]);

    const fetchLeads = async () => {
        setLoading(true);
        setErrorHeader(null);
        try {
            const { data, error } = await supabase
                .from('leads')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;

            // Map contact from email or phone to fix undefined TypeError
            const mapped = (data || []).map((lead: any) => ({
                ...lead,
                contact: lead.email || lead.phone || 'No contact info'
            }));
            setLeads(mapped);
        } catch (err: any) {
            console.error(err);
            setErrorHeader('Failed to fetch captured leads.');
        } finally {
            setLoading(false);
        }
    };

    const fetchMappedConversations = async (leadId: string) => {
        setLoadingConvs(true);
        try {
            const { data, error } = await supabase
                .from('lead_conversations')
                .select('conversation_id')
                .eq('lead_id', leadId);

            if (error) throw error;
            setMappedConvs((data || []).map(d => d.conversation_id));
        } catch (err) {
            console.error('Failed to get lead conversations:', err);
        } finally {
            setLoadingConvs(false);
        }
    };

    const handleUpdateStatus = async (id: string, newStatus: Lead['status']) => {
        setUpdatingId(id);
        setErrorHeader(null);
        try {
            const { error } = await supabase
                .from('leads')
                .update({ status: newStatus })
                .eq('id', id);

            if (error) throw error;

            // Update local state
            setLeads(prev => prev.map(lead => lead.id === id ? { ...lead, status: newStatus } : lead));
            if (selectedLead && selectedLead.id === id) {
                setSelectedLead(prev => prev ? { ...prev, status: newStatus } : null);
            }
        } catch (err: any) {
            console.error(err);
            setErrorHeader('Failed to update lead status.');
        } finally {
            setUpdatingId(null);
        }
    };

    const handleExportCSV = () => {
        if (leads.length === 0) return;

        // Build headers
        const headers = ['ID', 'Name', 'Contact Info', 'Interest Tag', 'Contextual Notes', 'Status', 'Date Captured'];

        // Format rows
        const rows = leads.map(lead => [
            lead.id,
            lead.name,
            lead.contact,
            lead.interest || 'Unspecified',
            lead.notes || '',
            lead.status,
            new Date(lead.created_at).toLocaleString()
        ]);

        // Construct CSV String
        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(val => `"${val.replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        // Create download link
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Frovell_Leads_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="space-y-6 relative">
            {/* Header Panel */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <p className="overline-label">Lead pipeline</p>
                    <p className="text-[var(--text-3)] text-xs mt-1">
                        Browse, manage, and export business leads captured autonomously by the AI chatbot.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={fetchLeads}
                        className="btn-glass flex items-center gap-2 py-2 px-4 text-[10px] uppercase font-semibold tracking-wider"
                        title="Sync Leads"
                    >
                        <RefreshCw size={12} />
                        Refresh
                    </button>

                    <button
                        onClick={handleExportCSV}
                        disabled={leads.length === 0}
                        className="btn-primary flex items-center gap-2 py-2 px-5 text-[10px] disabled:opacity-40 uppercase font-semibold tracking-wider"
                    >
                        <Download size={12} />
                        Export CSV
                    </button>
                </div>
            </div>

            {errorHeader && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide">
                    {errorHeader}
                </div>
            )}

            {/* Leads Table Card */}
            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] font-sans text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Refreshing Leads Table...</span>
                </div>
            ) : leads.length === 0 ? (
                <div className="py-20 border border-dashed border-[var(--border)] rounded-xl text-center text-[var(--text-2)] font-sans text-xs">
                    No captured leads logged in the database yet.
                </div>
            ) : (
                <div className="premium-card overflow-hidden font-sans text-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--border)] bg-[var(--bg-2)] uppercase text-[10px] tracking-[0.14em] text-[var(--text-3)] font-semibold select-none">
                                    <th className="px-6 py-4">Client Detail</th>
                                    <th className="px-6 py-4">Contact</th>
                                    <th className="px-6 py-4">Interest Area</th>
                                    <th className="px-6 py-4">Notes</th>
                                    <th className="px-6 py-4">Date Captured</th>
                                    <th className="px-6 py-4 text-center">Status</th>
                                    <th className="px-6 py-4 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)] text-[var(--text-2)]">
                                {leads.map((lead) => (
                                    <tr key={lead.id} className="hover:bg-[var(--glass)] transition duration-200">
                                        {/* Name */}
                                        <td className="px-6 py-4 font-medium text-[var(--text-1)]">
                                            {lead.name}
                                        </td>

                                        {/* Contact info */}
                                        <td className="px-6 py-4 font-mono select-all">
                                            <div className="flex items-center gap-1.5">
                                                {lead.contact.includes('@') ? (
                                                    <Mail size={12} className="text-[var(--text-3)]" />
                                                ) : (
                                                    <Phone size={12} className="text-[var(--text-3)]" />
                                                )}
                                                <span>{lead.contact}</span>
                                            </div>
                                        </td>

                                        {/* Interest Area */}
                                        <td className="px-6 py-4 max-w-[150px]">
                                            <span className="inline-flex items-center gap-1 uppercase text-[9px] tracking-wider text-[var(--accent)] bg-[var(--accent-dim)] px-2 py-0.5 rounded font-medium">
                                                <Tag size={10} />
                                                {lead.interest || 'Consultation'}
                                            </span>
                                        </td>

                                        {/* Notes */}
                                        <td className="px-6 py-4 max-w-[200px] text-[var(--text-3)] truncate" title={lead.notes || ''}>
                                            {lead.notes || '-'}
                                        </td>

                                        {/* Date */}
                                        <td className="px-6 py-4 text-[var(--text-3)]">
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={11} />
                                                <span>{formatDate(lead.created_at)}</span>
                                            </div>
                                        </td>

                                        {/* Status Dropdown */}
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-center">
                                                <select
                                                    value={lead.status}
                                                    disabled={updatingId === lead.id}
                                                    onChange={(e) => handleUpdateStatus(lead.id, e.target.value as Lead['status'])}
                                                    className={`px-3 py-1.5 rounded border text-[10px] font-semibold uppercase tracking-wider focus:outline-none transition ${lead.status === 'new' ? 'bg-[var(--accent-dim)] text-white border-[var(--accent)]' :
                                                        lead.status === 'contacted' ? 'bg-[var(--bg-2)] text-[var(--text-2)] border-[var(--border)]' :
                                                            lead.status === 'converted' ? 'bg-emerald-950/20 text-emerald-350 border-emerald-500/35' :
                                                                'bg-red-950/20 text-red-300 border-red-500/35'
                                                        }`}
                                                >
                                                    <option value="new">New</option>
                                                    <option value="contacted">Contacted</option>
                                                    <option value="converted">Converted</option>
                                                    <option value="lost">Lost</option>
                                                </select>
                                            </div>
                                        </td>

                                        {/* Action: Open Modal */}
                                        <td className="px-6 py-4 text-center">
                                            <button
                                                onClick={() => setSelectedLead(lead)}
                                                className="btn-glass p-2 inline-flex items-center justify-center text-zinc-550 hover:text-white"
                                                title="View detailed lead logs"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Expanded Lead Details slide-over modal */}
            {selectedLead && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-end animate-fade-in">
                    <div className="w-full max-w-[500px] h-full bg-[#0F1012] border-l border-zinc-900 p-8 flex flex-col justify-between shadow-2xl relative">
                        <button
                            onClick={() => setSelectedLead(null)}
                            className="absolute top-6 right-6 text-zinc-500 hover:text-white transition p-2 bg-zinc-950 border border-zinc-900 rounded-lg"
                        >
                            <X className="w-4 h-4" />
                        </button>

                        <div className="space-y-6 flex-1 overflow-y-auto pr-1">
                            <div>
                                <span className="overline-label">Lead Details</span>
                                <h3 className="font-serif text-xl italic text-white mt-1">{selectedLead.name}</h3>
                            </div>

                            <div className="space-y-4 font-sans text-xs">
                                <div className="p-4 rounded-lg bg-zinc-950 border border-zinc-900 grid grid-cols-2 gap-4">
                                    <div>
                                        <span className="block text-[8px] uppercase tracking-wider text-zinc-500 font-bold mb-0.5">Contact Method</span>
                                        <span className="font-mono text-white select-all">{selectedLead.contact}</span>
                                    </div>
                                    <div>
                                        <span className="block text-[8px] uppercase tracking-wider text-zinc-500 font-bold mb-0.5">Captured At</span>
                                        <span className="text-zinc-350">{formatDate(selectedLead.created_at)}</span>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Interest Area Tag</label>
                                    <span className="inline-flex items-center gap-1 uppercase text-[9px] tracking-wider text-[var(--accent)] bg-[var(--accent-dim)] px-2 py-1 rounded font-medium border border-[var(--accent)]/15">
                                        <Tag size={10} />
                                        {selectedLead.interest || 'General Consultation'}
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Lead Pipeline Status</label>
                                    <select
                                        value={selectedLead.status}
                                        onChange={(e) => handleUpdateStatus(selectedLead.id, e.target.value as Lead['status'])}
                                        className={`w-full px-4.5 py-3 rounded-lg border text-xs font-semibold focus:outline-none transition ${selectedLead.status === 'new' ? 'bg-[var(--accent-dim)] text-white border-[var(--accent)]' :
                                            selectedLead.status === 'contacted' ? 'bg-zinc-950 text-zinc-350 border-zinc-900' :
                                                selectedLead.status === 'converted' ? 'bg-emerald-950/20 text-emerald-450 border-emerald-500/35' :
                                                    'bg-red-950/20 text-red-400 border-red-500/35'
                                            }`}
                                    >
                                        <option value="new">New Lead</option>
                                        <option value="contacted">Contacted / In Discussion</option>
                                        <option value="converted">Converted Client</option>
                                        <option value="lost">Lost / Archived</option>
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Captured Details & Notes</label>
                                    <div className="p-4 rounded bg-zinc-950 border border-zinc-900 text-zinc-350 leading-relaxed font-mono whitespace-pre-wrap">
                                        {selectedLead.notes || 'No contextual details parsed by AI.'}
                                    </div>
                                </div>

                                {/* Mapped Conversations logs */}
                                <div className="space-y-2">
                                    <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Referenced Interaction Sessions</label>
                                    {loadingConvs ? (
                                        <p className="text-zinc-500 italic">Syncing session links...</p>
                                    ) : mappedConvs.length === 0 ? (
                                        <p className="text-zinc-550 italic">No associated conversation mappings found.</p>
                                    ) : (
                                        <div className="space-y-2">
                                            {mappedConvs.map((convId) => (
                                                <a
                                                    key={convId}
                                                    href={`/dashboard/conversations?id=${convId}`}
                                                    onClick={() => setSelectedLead(null)}
                                                    className="flex justify-between items-center p-3 rounded bg-zinc-950 border border-zinc-900 hover:border-[var(--accent)] transition duration-200"
                                                >
                                                    <span className="font-mono text-zinc-400">Thread: {convId.substring(0, 12)}...</span>
                                                    <span className="text-[9px] uppercase tracking-wider font-semibold text-[var(--accent)] flex items-center gap-1">
                                                        <MessageSquare className="w-3.5 h-3.5" />
                                                        Audit
                                                    </span>
                                                </a>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="pt-6 border-t border-zinc-900 flex justify-end">
                            <button
                                onClick={() => setSelectedLead(null)}
                                className="btn-glass py-2.5 px-6 uppercase font-semibold text-[10px] tracking-wider"
                            >
                                Close Details
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
