'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
    FileText,
    Image as ImageIcon,
    Download,
    Eye,
    Calendar,
    User,
    ExternalLink,
    HardDrive,
    Trash2
} from 'lucide-react';

interface Attachment {
    id: string;
    file_name: string;
    file_type: string;
    file_size_bytes: number;
    public_url: string;
    storage_path: string;
    uploader: 'user' | 'admin';
    created_at: string;
    conversation_id: string;
}

export default function TenantFilesBrowser() {
    const [files, setFiles] = useState<Attachment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filterType, setFilterType] = useState<'all' | 'image' | 'document'>('all');
    const [filterUploader, setFilterUploader] = useState<'all' | 'user' | 'admin'>('all');

    useEffect(() => {
        fetchFiles();
    }, []);

    const fetchFiles = async () => {
        setLoading(true);
        setError(null);
        try {
            const { data, error: fetchErr } = await supabase
                .from('attachments')
                .select('*')
                .order('created_at', { ascending: false });

            if (fetchErr) throw fetchErr;
            setFiles(data || []);
        } catch (e: any) {
            console.error(e);
            setError('Failed to load registered files repository.');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: string, storagePath: string) => {
        if (!confirm('Are you sure you want to delete this file attachment? It will be removed from storage and logs.')) {
            return;
        }

        try {
            // Delete from storage
            const { error: storageErr } = await supabase.storage
                .from('chat-attachments')
                .remove([storagePath]);

            if (storageErr) console.warn('Storage deletion warning:', storageErr);

            // Delete database row
            const { error: dbErr } = await supabase
                .from('attachments')
                .delete()
                .eq('id', id);

            if (dbErr) throw dbErr;

            setFiles(prev => prev.filter(f => f.id !== id));
        } catch (e: any) {
            console.error(e);
            alert('Failed to delete file entry.');
        }
    };

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const isImage = (type: string) => {
        return type.startsWith('image/');
    };

    const filteredFiles = files.filter(file => {
        const matchesType =
            filterType === 'all' ||
            (filterType === 'image' && isImage(file.file_type)) ||
            (filterType === 'document' && !isImage(file.file_type));

        const matchesUploader =
            filterUploader === 'all' ||
            file.uploader === filterUploader;

        return matchesType && matchesUploader;
    });

    return (
        <div className="space-y-6 font-sans text-xs">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <p className="overline-label">File Repository</p>
                    <p className="text-[var(--text-3)] text-xs mt-1">
                        Browse, inspect, and download system files and image attachments transferred during chat sessions.
                    </p>
                </div>
                <div className="flex items-center gap-2 bg-[var(--bg-2)] border border-[var(--border)] px-4 py-2 rounded-lg text-[var(--text-2)]">
                    <HardDrive className="w-4 h-4 text-[var(--accent)]" />
                    <span>Total Files: {files.length}</span>
                </div>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap gap-4 items-center bg-[var(--bg-card)] p-4 rounded-xl border border-[var(--border)]">
                <div className="space-y-1">
                    <label className="block text-[8px] uppercase tracking-wider text-[var(--text-3)] font-bold">Category Format</label>
                    <select
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value as any)}
                        className="px-3 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] select-none text-[11px] focus:outline-none focus:border-[var(--accent)]"
                    >
                        <option value="all">All File Types</option>
                        <option value="image">Images Only</option>
                        <option value="document">Documents Only (PDF/CSV/TXT)</option>
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="block text-[8px] uppercase tracking-wider text-[var(--text-3)] font-bold">Transferred By</label>
                    <select
                        value={filterUploader}
                        onChange={(e) => setFilterUploader(e.target.value as any)}
                        className="px-3 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] select-none text-[11px] focus:outline-none focus:border-[var(--accent)]"
                    >
                        <option value="all">All Uploaders</option>
                        <option value="user">Public Site Visitors</option>
                        <option value="admin">Support Agents (Admin)</option>
                    </select>
                </div>
            </div>

            {error && (
                <div className="p-4 rounded bg-red-950/20 border border-red-500/30 text-red-350">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] font-sans text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Polling file database...</span>
                </div>
            ) : filteredFiles.length === 0 ? (
                <div className="py-20 text-center border border-dashed border-[var(--border)] rounded-xl text-[var(--text-3)]">
                    No files found matching the criteria.
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {filteredFiles.map(file => (
                        <div key={file.id} className="premium-card p-4 flex flex-col justify-between space-y-4 hover:border-[var(--accent)]/50 transition duration-300">
                            <div>
                                {/* Icon / Thumbnail preview */}
                                <div className="h-32 rounded bg-[var(--bg-2)] border border-[var(--border)] flex items-center justify-center overflow-hidden relative group">
                                    {isImage(file.file_type) ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={file.public_url}
                                            alt={file.file_name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition"
                                        />
                                    ) : (
                                        <FileText className="w-12 h-12 text-[var(--text-3)]" />
                                    )}
                                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/60 text-[8px] text-white uppercase tracking-wider font-semibold">
                                        {file.file_type.split('/')[1] || 'FILE'}
                                    </div>
                                </div>

                                <div className="mt-3 space-y-1">
                                    <h4 className="font-semibold text-white truncate text-[11px]" title={file.file_name}>
                                        {file.file_name}
                                    </h4>
                                    <p className="text-[9px] text-[var(--text-3)] select-all truncate">
                                        Size: {formatBytes(file.file_size_bytes)}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3 pt-3 border-t border-[var(--border)]">
                                <div className="flex justify-between items-center text-[9px] text-zinc-400">
                                    <span className="flex items-center gap-1">
                                        <User className="w-3 h-3 text-[var(--accent)]" />
                                        {file.uploader === 'admin' ? 'Agent' : 'Visitor'}
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        {new Date(file.created_at).toLocaleDateString()}
                                    </span>
                                </div>

                                <div className="flex gap-2">
                                    <a
                                        href={file.public_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex-1 btn-glass py-2 flex items-center justify-center gap-1 text-[9px] uppercase tracking-wider font-semibold"
                                    >
                                        <Eye className="w-3 h-3" />
                                        Preview
                                    </a>
                                    <button
                                        onClick={() => handleDelete(file.id, file.storage_path)}
                                        className="btn-glass py-2 px-2.5 text-zinc-400 hover:text-red-400 hover:border-red-500/30 transition"
                                        title="Delete File"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
