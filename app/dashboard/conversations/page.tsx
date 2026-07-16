'use client';

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import {
    MessageSquare,
    Calendar,
    Smartphone,
    RefreshCw,
    Send,
    Paperclip,
    Download,
    FileText,
    Image as ImageIcon,
    Loader2
} from 'lucide-react';
import { renderFormattedText } from '@/lib/ui/renderFormattedText';

interface Conversation {
    id: string;
    started_at: string;
    source: string | null;
    status: string;
    message_count?: number;
    last_message_at?: string;
}

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    conversation_id?: string;
    provider_used?: string | null;
    has_attachment?: boolean;
}

export default function ConversationsPage() {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [errorHeader, setErrorHeader] = useState<string | null>(null);

    // Manual Agent reply states
    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const selectedConvIdRef = useRef<string | null>(null);

    // Sync selectedConvId to ref so realtime listener can access it without resetting subscription
    useEffect(() => {
        selectedConvIdRef.current = selectedConvId;
    }, [selectedConvId]);

    // Initial load
    useEffect(() => {
        fetchConversations();
    }, []);

    // Listen to changes on selectedConvId
    useEffect(() => {
        if (selectedConvId) {
            fetchMessages(selectedConvId);
        } else {
            setMessages([]);
        }
    }, [selectedConvId]);

    // Autoscroll
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sendingReply, uploading]);

    // Realtime Postgres listener for messages table
    useEffect(() => {
        const channel = supabase
            .channel('dashboard-realtime-messages')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'messages'
                },
                (payload) => {
                    const newMsg = payload.new as Message;
                    const currentSelectedId = selectedConvIdRef.current;

                    // If message is for the currently selected conversation, append it in real-time
                    if (currentSelectedId && newMsg.conversation_id === currentSelectedId) {
                        setMessages((prev) => {
                            if (prev.some((m) => m.id === newMsg.id)) return prev;
                            return [...prev, newMsg];
                        });
                    }

                    // Refresh conversation list to get latest counts and bubble active conversation to the top
                    fetchConversations();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    const fetchConversations = async () => {
        setLoadingList(true);
        setErrorHeader(null);
        try {
            // 1. Fetch conversations
            const { data: convs, error: convError } = await supabase
                .from('conversations')
                .select('*');

            if (convError) throw convError;

            // 2. Fetch all messages metadata for counts and sorting
            const { data: msgs, error: msgsError } = await supabase
                .from('messages')
                .select('conversation_id, created_at');

            if (msgsError) throw msgsError;

            // Calculate counts and max created_at per conversation in-memory
            const counts: Record<string, number> = {};
            const latestMsgTime: Record<string, string> = {};

            msgs?.forEach((m) => {
                counts[m.conversation_id] = (counts[m.conversation_id] || 0) + 1;
                const currentTime = latestMsgTime[m.conversation_id];
                if (!currentTime || new Date(m.created_at) > new Date(currentTime)) {
                    latestMsgTime[m.conversation_id] = m.created_at;
                }
            });

            const updatedList = (convs || []).map((c) => ({
                ...c,
                message_count: counts[c.id] || 0,
                last_message_at: latestMsgTime[c.id] || c.started_at
            }));

            // Sort conversations by last_message_at descending (newest activity at the top)
            updatedList.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());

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

    // Send direct manual reply from Dashboard
    const handleSendManualReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyText.trim() || sendingReply || !selectedConvId) return;

        const textOutput = replyText;
        setReplyText('');
        setSendingReply(true);

        try {
            const { data: userMsg, error: userMsgErr } = await supabase
                .from('messages')
                .insert({
                    conversation_id: selectedConvId,
                    role: 'assistant',
                    content: textOutput,
                    provider_used: 'admin' // Marked as manual admin reply
                })
                .select('*')
                .single();

            if (userMsgErr || !userMsg) throw userMsgErr;

            setMessages(prev => [...prev, userMsg]);

            // Reload message counts on sidebar lists
            setConversations(prev => prev.map(c => c.id === selectedConvId ? { ...c, message_count: (c.message_count || 0) + 1 } : c));
        } catch (err: any) {
            console.error(err);
            setErrorHeader(err.message || 'Failed to send manual agent reply.');
        } finally {
            setSendingReply(false);
        }
    };

    // Upload attachment from Dashboard
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !selectedConvId) return;

        setUploading(true);
        setUploadError(null);

        try {
            // 1. Get upload signed URL
            const sigRes = await fetch('/api/attachments/upload-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fileName: file.name,
                    fileType: file.type,
                    fileSize: file.size,
                    conversationId: selectedConvId,
                    uploader: 'admin'
                })
            });

            if (!sigRes.ok) {
                const errData = await sigRes.json();
                throw new Error(errData.error || 'Failed to request upload signature URL.');
            }

            const sigData = await sigRes.json();
            const { signedUrl, storagePath } = sigData;

            // 2. Put file to Supabase storage URL
            const uploadRes = await fetch(signedUrl, {
                method: 'PUT',
                body: file,
                headers: {
                    'Content-Type': file.type
                }
            });

            if (!uploadRes.ok) {
                throw new Error('Supabase Storage PUT transaction failed.');
            }

            // 3. Confirm upload
            const confRes = await fetch('/api/attachments/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    conversationId: selectedConvId,
                    storagePath,
                    fileName: file.name,
                    fileType: file.type,
                    fileSize: file.size,
                    uploader: 'admin' // dashboard uploader is admin
                })
            });

            if (!confRes.ok) throw new Error('Failed to confirm upload registration.');

            const confData = await confRes.json();
            const confirmedMsg = confData.message;

            setMessages(prev => [...prev, confirmedMsg]);
            setConversations(prev => prev.map(c => c.id === selectedConvId ? { ...c, message_count: (c.message_count || 0) + 1 } : c));
        } catch (err: any) {
            console.error(err);
            setUploadError(err.message || 'File upload failed.');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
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

    // Render helper for attachment bubbles
    const renderAttachmentBubble = (content: string) => {
        const isImg = content.match(/\.(jpg|jpeg|png|gif|webp)/i) || content.includes('image/');
        return (
            <div className="flex flex-col gap-2 rounded bg-zinc-950/40 p-2.5 max-w-sm border border-[var(--border)] overflow-hidden">
                {isImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={content} alt="Attachment" className="max-h-60 w-auto object-contain rounded" />
                ) : (
                    <div className="flex items-center gap-3">
                        <FileText className="w-8 h-8 text-[var(--accent)]" />
                        <div className="flex-1 truncate max-w-[200px]">
                            <p className="font-semibold text-white truncate text-[11px]">Attachment Document</p>
                            <p className="text-[9px] text-zinc-500 font-mono">Uploaded</p>
                        </div>
                    </div>
                )}
                <a
                    href={content}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[var(--accent)] text-white text-[9px] uppercase tracking-wider font-semibold hover:opacity-90 transition font-mono"
                >
                    <Download className="w-3.5 h-3.5" />
                    Open file
                </a>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center flex-shrink-0">
                <div>
                    <p className="overline-label">Interaction Log</p>
                    <p className="text-[var(--text-3)] text-xs mt-1">
                        Monitor, audit, and directly reply manually to active customer dialogue streams.
                    </p>
                </div>
                <button
                    onClick={fetchConversations}
                    className="btn-glass flex items-center gap-2 py-2 px-4 text-[10px] uppercase font-semibold tracking-wider"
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-0 font-sans text-xs">
                {/* Left Side: Conversations List */}
                <div className="lg:col-span-4 flex flex-col h-[480px] lg:h-[calc(100vh-260px)] premium-card overflow-hidden">
                    <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-2)] uppercase text-[10px] tracking-[0.14em] text-[var(--text-3)] font-semibold select-none flex justify-between items-center">
                        <span>Conversations ({conversations.length})</span>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
                        {loadingList ? (
                            <div className="p-10 text-center text-zinc-500 select-none flex justify-center items-center">
                                <SpinnerSmall />
                            </div>
                        ) : conversations.length === 0 ? (
                            <div className="p-10 text-center text-zinc-500">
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

                {/* Right Side: Message Thread View */}
                <div className="lg:col-span-8 flex flex-col h-[480px] lg:h-[calc(100vh-260px)] premium-card overflow-hidden bg-[var(--bg-card)]">
                    {!selectedConvId ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 p-8 select-none">
                            <MessageSquare size={36} className="text-[var(--text-3)] mb-3 opacity-30" />
                            <p className="font-serif italic text-sm text-[var(--text-2)]">No Conversation Selected</p>
                            <p className="text-[10px] text-zinc-500 mt-1">Select a conversation from the left side logs to audit the message details.</p>
                        </div>
                    ) : (
                        <>
                            {/* Thread Info Header */}
                            <div className="p-4 border-b border-[var(--border)] bg-[var(--bg-2)] flex justify-between items-center select-none">
                                <div>
                                    <span className="block font-medium text-[var(--text-1)] text-xs">
                                        Thread Log Auditor
                                    </span>
                                    <span className="font-mono text-[9px] text-[var(--text-3)] select-text">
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
                                    <div className="h-full flex items-center justify-center text-zinc-500">
                                        <SpinnerSmall />
                                    </div>
                                ) : messages.length === 0 ? (
                                    <div className="h-full flex items-center justify-center text-zinc-500 italic">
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
                                                    <span>{isAssistant ? (msg.provider_used === 'admin' ? 'Agent Support (You)' : 'AI Representative') : 'Visitor'}</span>
                                                    <span>•</span>
                                                    <span>{formatDate(msg.created_at)}</span>
                                                    {isAssistant && msg.provider_used && (
                                                        <span className={`px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-widest ${msg.provider_used === 'gemini' ? 'bg-teal-950/60 text-teal-400 border border-teal-500/20' :
                                                            msg.provider_used === 'deepseek' ? 'bg-violet-950/60 text-violet-400 border border-violet-500/20' :
                                                                msg.provider_used === 'claude' ? 'bg-amber-950/60 text-amber-400 border border-amber-500/20' :
                                                                    msg.provider_used === 'admin' ? 'bg-emerald-950/60 text-emerald-450 border border-emerald-500/20' :
                                                                        'bg-red-950/60 text-red-400 border border-red-500/20'
                                                            }`}>
                                                            {msg.provider_used}
                                                        </span>
                                                    )}
                                                </div>
                                                <div>
                                                    {msg.has_attachment ? (
                                                        renderAttachmentBubble(msg.content)
                                                    ) : (
                                                        <div
                                                            className={`rounded-lg px-4 py-2.5 text-xs leading-relaxed ${isAssistant
                                                                ? 'bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-2)]'
                                                                : 'bg-[var(--accent-dim)] border border-[var(--border)] text-white'
                                                                }`}
                                                        >
                                                            {renderFormattedText(msg.content)}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}

                                {uploading && (
                                    <div className="flex flex-col items-start max-w-[80%] animate-pulse">
                                        <div className="text-[8px] uppercase font-bold text-zinc-500 mb-1">Agent (You)</div>
                                        <div className="rounded-lg px-4 py-2.5 bg-zinc-950 border border-zinc-900 text-zinc-400 text-xs flex items-center gap-2">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                                            Uploading manual agent attachment...
                                        </div>
                                    </div>
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Direct manual response footer input */}
                            <div className="p-4 border-t border-[var(--border)] bg-[var(--bg-2)] flex flex-col gap-2">
                                {uploadError && (
                                    <p className="text-[10px] text-red-400 font-semibold">{uploadError}</p>
                                )}
                                <form onSubmit={handleSendManualReply} className="flex gap-2 items-center">
                                    {/* <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileUpload}
                                        className="hidden"
                                        accept=".png,.jpg,.jpeg,.pdf,.csv,.txt"
                                    />

                                    <button
                                        type="button"
                                        disabled={sendingReply || uploading}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="btn-glass p-2.5 flex items-center justify-center text-zinc-450 hover:text-white"
                                        title="Send file attachment"
                                    >
                                        <Paperclip className="w-4 h-4" />
                                    </button> */}

                                    <input
                                        type="text"
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        disabled={sendingReply || uploading}
                                        placeholder="Send a manual agent reply directly..."
                                        className="flex-1 px-4 py-2.5 bg-[var(--bg)] border border-[var(--border)] text-white placeholder-zinc-500 rounded focus:border-[var(--accent)] focus:outline-none transition leading-none text-xs"
                                    />

                                    <button
                                        type="submit"
                                        disabled={!replyText.trim() || sendingReply || uploading}
                                        className="btn-primary py-2.5 px-5 flex items-center gap-1.5 uppercase font-semibold text-[10px] tracking-wide"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        Send
                                    </button>
                                </form>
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
