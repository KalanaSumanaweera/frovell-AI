'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { MessageSquare, Calendar, Smartphone, RefreshCw, Eye } from 'lucide-react';

interface Conversation {
    id: string;
    started_at: string;
    source: string | null;
    status: string;
    message_count?: number;
}

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    provider_used?: string | null;
}

export default function ConversationsPage() {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [errorHeader, setErrorHeader] = useState<string | null>(null);

    useEffect(() => {
        fetchConversations();
    }, []);

    useEffect(() => {
        if (selectedConvId) {
            fetchMessages(selectedConvId);
        } else {
            setMessages([]);
        }
    }, [selectedConvId]);

    const fetchConversations = async () => {
        setLoadingList(true);
        setErrorHeader(null);
        try {
            // 1. Fetch conversations
            const { data: convs, error: convError } = await supabase
                .from('conversations')
                .select('*')
                .order('started_at', { ascending: false });

            if (convError) throw convError;

            // 2. Fetch message counts for each conversation
            const listData = convs || [];
            const updatedList = await Promise.all(
                listData.map(async (c) => {
                    const { count, error: countError } = await supabase
                        .from('messages')
                        .select('*', { count: 'exact', head: true })
                        .eq('conversation_id', c.id);

                    return {
                        ...c,
                        message_count: countError ? 0 : (count || 0)
                    };
                })
            );

            setConversations(updatedList);
        } catch (err: any) {
            console.error(err);
            setErrorHeader('Failed to fetch conversation list.');
        } finally {
            setLoadingList(false);
        }
    };

    const fetchMessages = async (convId: string) => {
        setLoadingMessages(true);
        try {
            const { data, error } = await supabase
                .from('messages')
                .select('*')
                .eq('conversation_id', convId)
                .order('created_at', { ascending: true });

            if (error) throw error;
            setMessages(data || []);
        } catch (err: any) {
            console.error(err);
            setErrorHeader('Failed to retrieve chat thread.');
        } finally {
            setLoadingMessages(false);
        }
    };

    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <p className="overline-label">Interaction Log</p>
                    <p className="text-[var(--text-3)] text-xs mt-1">
                        Monitor and audit active and completed chat dialogue records.
                    </p>
                </div>
                <button
                    onClick={fetchConversations}
                    className="btn-glass flex items-center gap-2 py-2 px-4 text-[10px]"
                    title="Refresh list"
                >
                    <RefreshCw size={12} />
                    Sync Logs
                </button>
            </div>

            {errorHeader && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide">
                    {errorHeader}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch font-sans text-xs">
                {/* Left Side: Conversations List */}
                <div className="lg:col-span-4 flex flex-col h-[600px] premium-card overflow-hidden">
                    <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-2)] uppercase text-[10px] tracking-[0.14em] text-[var(--text-3)] font-semibold select-none">
                        Conversations ({conversations.length})
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
                        {loadingList ? (
                            <div className="p-10 text-center text-text-secondary select-none flex justify-center items-center">
                                <SpinnerSmall />
                            </div>
                        ) : conversations.length === 0 ? (
                            <div className="p-10 text-center text-text-secondary">
                                No active conversations logged yet.
                            </div>
                        ) : (
                            conversations.map((conv) => (
                                <button
                                    key={conv.id}
                                    onClick={() => setSelectedConvId(conv.id)}
                                    className={`w-full text-left p-4 hover:bg-[var(--glass)] transition flex flex-col gap-2 ${selectedConvId === conv.id ? 'bg-[var(--accent-dim)] border-r-2 border-[var(--accent)]' : ''
                                        }`}
                                >
                                    <div className="flex justify-between items-center w-full">
                                        <span className="font-mono text-[9px] text-[var(--text-3)] truncate max-w-[120px]">
                                            ID: {conv.id.substring(0, 8)}...
                                        </span>
                                        <span className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-[var(--accent)] font-medium">
                                            <Smartphone size={10} />
                                            {conv.source || 'website'}
                                        </span>
                                    </div>

                                    <div className="flex justify-between items-center w-full mt-1 text-[var(--text-2)]">
                                        <span className="flex items-center gap-1.5 text-[10px]">
                                            <Calendar size={11} className="text-[var(--text-3)]" />
                                            {formatDate(conv.started_at)}
                                        </span>
                                        <span className="bg-[var(--border)] px-1.5 py-0.5 rounded text-[9px] font-semibold text-[var(--text-3)]">
                                            {conv.message_count || 0} msgs
                                        </span>
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* Right Side: Message Thread Thread View */}
                <div className="lg:col-span-8 flex flex-col h-[600px] premium-card overflow-hidden bg-[var(--bg-card)]">
                    {!selectedConvId ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-text-secondary p-8 select-none">
                            <MessageSquare size={36} className="text-[var(--text-3)] mb-3 opacity-30" />
                            <p className="font-serif italic text-sm">No Conversation Selected</p>
                            <p className="text-[10px] text-text-muted mt-1">Select a conversation from the left side logs to view the message details.</p>
                        </div>
                    ) : (
                        <>
                            {/* Thread Info Header */}
                            <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-2)] flex justify-between items-center select-none">
                                <div>
                                    <span className="block font-medium text-[var(--text-1)] text-xs">
                                        Thread Viewer
                                    </span>
                                    <span className="font-mono text-[9px] text-[var(--text-3)]">
                                        id: {selectedConvId}
                                    </span>
                                </div>
                                <button
                                    onClick={() => fetchMessages(selectedConvId)}
                                    className="text-[var(--text-3)] hover:text-white transition"
                                    title="Reload messages"
                                >
                                    <RefreshCw size={13} className={loadingMessages ? 'animate-spin' : ''} />
                                </button>
                            </div>

                            {/* Messages Body */}
                            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[var(--bg)]">
                                {loadingMessages ? (
                                    <div className="h-full flex items-center justify-center text-text-secondary">
                                        <SpinnerSmall />
                                    </div>
                                ) : messages.length === 0 ? (
                                    <div className="h-full flex items-center justify-center text-text-secondary italic">
                                        This conversation has no message log items.
                                    </div>
                                ) : (
                                    messages.map((msg) => {
                                        const isAssistant = msg.role === 'assistant';
                                        return (
                                            <div
                                                key={msg.id}
                                                className={`flex flex-col max-w-[80%] ${isAssistant ? 'self-start' : 'self-end ml-auto'
                                                    }`}
                                            >
                                                <div className="flex items-center gap-2 mb-1 text-[8px] uppercase tracking-wider text-[var(--text-3)] select-none flex-wrap">
                                                    <span>{isAssistant ? 'Frovell AI' : 'User'}</span>
                                                    <span>•</span>
                                                    <span>{formatDate(msg.created_at)}</span>
                                                    {isAssistant && msg.provider_used && (
                                                        <span className={`px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-widest ${msg.provider_used === 'gemini' ? 'bg-teal-900/60 text-teal-300 border border-teal-700/50' :
                                                                msg.provider_used === 'deepseek' ? 'bg-violet-900/60 text-violet-300 border border-violet-700/50' :
                                                                    msg.provider_used === 'claude' ? 'bg-amber-900/60 text-amber-300 border border-amber-700/50' :
                                                                        'bg-red-900/60 text-red-300 border border-red-700/50'
                                                            }`}>
                                                            {msg.provider_used}
                                                        </span>
                                                    )}
                                                </div>
                                                <div
                                                    className={`rounded-lg px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${isAssistant
                                                        ? 'bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-2)]'
                                                        : 'bg-[var(--accent-dim)] border border-[var(--accent)] text-white'
                                                        }`}
                                                >
                                                    {msg.content}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

function SpinnerSmall() {
    return (
        <div className="flex items-center gap-1.5 select-none">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
        </div>
    );
}
