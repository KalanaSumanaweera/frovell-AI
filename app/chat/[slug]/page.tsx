'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
    Send,
    Loader2,
    Paperclip,
    AlertCircle,
    Check,
    Image as ImageIcon,
    FileText,
    Download,
    ArrowDown,
    RefreshCw
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { renderFormattedText } from '@/lib/ui/renderFormattedText';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    has_attachment?: boolean;
    created_at?: string;
}

interface Tenant {
    id: string;
    slug: string;
    business_name: string;
    status: 'active' | 'suspended' | 'inactive';
}

interface BotSettings {
    bot_name: string;
    persona_name: string;
    greeting_message: string;
    primary_color: string;
}

export default function TenantPublicChat() {
    const params = useParams();
    const searchParams = useSearchParams();
    const slug = (params?.slug as string) || '';
    const source = searchParams.get('source') || 'website';

    const [tenant, setTenant] = useState<Tenant | null>(null);
    const [botSettings, setBotSettings] = useState<BotSettings | null>(null);
    const [loadingTenant, setLoadingTenant] = useState(true);
    const [tenantError, setTenantError] = useState<string | null>(null);

    // Chat States
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputValue, setInputValue] = useState('');
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [visitorToken, setVisitorToken] = useState<string>('');
    const [sending, setSending] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // 1. Resolve Tenant and Bot Settings
    useEffect(() => {
        if (!slug) return;
        resolveTenant();
    }, [slug]);

    const resolveTenant = async () => {
        setLoadingTenant(true);
        setTenantError(null);
        try {
            // Resolve tenant matching slug
            const { data: tenantData, error: tenantErr } = await supabase
                .from('tenants')
                .select('id, slug, business_name, status')
                .eq('slug', slug.toLowerCase().trim())
                .maybeSingle();

            if (tenantErr || !tenantData) {
                setTenantError('Workspace not found. Check the URL and try again.');
                setLoadingTenant(false);
                return;
            }

            if (tenantData.status !== 'active') {
                setTenantError(`This chat service is currently ${tenantData.status}.`);
                setLoadingTenant(false);
                return;
            }

            setTenant(tenantData);

            // Resolve visitor token UUID from localStorage early for parallelization
            const tokenKey = `frovell-visitor-${tenantData.slug}-token`;
            let token = localStorage.getItem(tokenKey);
            if (!token) {
                token = crypto.randomUUID();
                localStorage.setItem(tokenKey, token);
            }
            setVisitorToken(token);

            const timeLimit = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

            // Run bot settings query AND resumable conversation lookup in parallel!
            const [settingsRes, conversationRes] = await Promise.all([
                supabase
                    .from('bot_settings')
                    .select('bot_name, persona_name, greeting_message, primary_color')
                    .eq('tenant_id', tenantData.id)
                    .maybeSingle(),
                supabase
                    .from('conversations')
                    .select('id, context_greeting, context_ref')
                    .eq('tenant_id', tenantData.id)
                    .eq('visitor_token', token)
                    .eq('status', 'active')
                    .gt('started_at', timeLimit)
                    .order('started_at', { ascending: false })
                    .limit(1)
                    .maybeSingle()
            ]);

            const settingsData = settingsRes.data;
            const activeConv = conversationRes.data;

            const defaultSettings: BotSettings = {
                bot_name: 'Frovell AI',
                persona_name: 'Vela',
                greeting_message: 'Hi there! How can I help you today? 😊',
                primary_color: '#1E7A8A',
            };

            const resolvedBotSettings: BotSettings = settingsData ? {
                bot_name: settingsData.bot_name || defaultSettings.bot_name,
                persona_name: settingsData.persona_name || defaultSettings.persona_name,
                greeting_message: settingsData.greeting_message || defaultSettings.greeting_message,
                primary_color: settingsData.primary_color || defaultSettings.primary_color,
            } : defaultSettings;

            setBotSettings(resolvedBotSettings);

            // Sync visitor token & conversation state
            await initializeChatSession(
                tenantData,
                resolvedBotSettings.greeting_message,
                token,
                activeConv
            );

        } catch (e: any) {
            console.error(e);
            setTenantError('Failed to establish contact channel connection.');
        } finally {
            setLoadingTenant(false);
        }
    };

    const initializeChatSession = async (
        tenantData: Tenant,
        defaultGreeting: string,
        token: string,
        activeConv: any
    ) => {
        // Read query parameter contextRef client-side (Step 1)
        const contextRefRaw = searchParams.get('about') || searchParams.get('ref') || searchParams.get('context') || '';
        const contextRef = decodeURIComponent(contextRefRaw).trim().slice(0, 200) || null;

        if (activeConv) {
            // Resumable conversation found! Load its messages and ignore the context parameter
            const convId = activeConv.id;
            setConversationId(convId);
            localStorage.setItem(`frovell-chat-${tenantData.slug}-conv-id`, convId);

            // Pull messages
            const { data: convMsgs, error: msgsErr } = await supabase
                .from('messages')
                .select('id, role, content, has_attachment, created_at')
                .eq('conversation_id', convId)
                .order('created_at', { ascending: true })
                .limit(20);

            if (!msgsErr && convMsgs && convMsgs.length > 0) {
                setMessages(convMsgs.map(m => ({
                    id: m.id,
                    role: m.role as 'user' | 'assistant',
                    content: m.content,
                    has_attachment: m.has_attachment || false,
                    created_at: m.created_at
                })));
            } else {
                // If there are no messages, fall back to showing the stored context greeting, or default greeting
                seedGreeting(activeConv.context_greeting || defaultGreeting);
            }
        } else {
            // No resumable conversation. This is a new session/visitor.
            if (contextRef) {
                // Create a new conversation row immediately with context_ref
                setSending(true); // Show typing indicator while waiting for custom greeting
                const { data: newConv, error: createError } = await supabase
                    .from('conversations')
                    .insert({
                        tenant_id: tenantData.id,
                        visitor_token: token,
                        source: source || 'website',
                        status: 'active',
                        context_ref: contextRef
                    })
                    .select('id')
                    .single();

                if (createError || !newConv) {
                    console.error('Failed to create new conversation:', createError);
                    seedGreeting(defaultGreeting);
                    setSending(false);
                    return;
                }

                const newConvId = newConv.id;
                setConversationId(newConvId);
                localStorage.setItem(`frovell-chat-${tenantData.slug}-conv-id`, newConvId);

                // Fetch context-aware greeting from greeting API
                try {
                    const greetRes = await fetch('/api/chat/greeting', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            slug: tenantData.slug,
                            conversation_id: newConvId,
                            context_ref: contextRef
                        })
                    });

                    if (!greetRes.ok) throw new Error('Failed to fetch custom greeting');

                    const greetData = await greetRes.json();
                    seedGreeting(greetData.greeting);
                } catch (gErr) {
                    console.error('Failed fetching custom greeting from LLM:', gErr);
                    seedGreeting(defaultGreeting);
                } finally {
                    setSending(false);
                }
            } else {
                // Clean session, no context parameter. Seed default greeting immediately.
                localStorage.removeItem(`frovell-chat-${tenantData.slug}-conv-id`);
                setConversationId(null);
                seedGreeting(defaultGreeting);
            }
        }
    };

    const seedGreeting = (greeting: string) => {
        setMessages([
            {
                id: 'greeting',
                role: 'assistant',
                content: greeting,
                has_attachment: false
            }
        ]);
    };

    // Autoscroll
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sending, uploading]);

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inputValue.trim() || sending || !tenant) return;

        const userText = inputValue;
        setInputValue('');
        setSending(true);

        // Put user message in chat feed temporarily
        const tempMsg: Message = {
            id: crypto.randomUUID(),
            role: 'user',
            content: userText
        };
        setMessages(prev => [...prev, tempMsg]);

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slug: tenant.slug,
                    message: userText,
                    visitorToken,
                    conversationId: conversationId || undefined,
                    source
                })
            });

            if (!res.ok) throw new Error('API server error');

            const data = await res.json();

            if (data.conversationId) {
                setConversationId(data.conversationId);
                localStorage.setItem(`frovell-chat-${tenant.slug}-conv-id`, data.conversationId);
            }

            setMessages(prev => [
                ...prev,
                {
                    id: crypto.randomUUID(),
                    role: 'assistant',
                    content: data.reply
                }
            ]);
        } catch (err) {
            console.error(err);
            setMessages(prev => [
                ...prev,
                {
                    id: crypto.randomUUID(),
                    role: 'assistant',
                    content: "Sorry, I'm having trouble responding right now. Please try again or refresh the page."
                }
            ]);
        } finally {
            setSending(false);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !tenant) return;

        setUploading(true);
        setUploadError(null);

        try {
            // 1. Resolve / Create conversation session first if not initialized
            let activeConvId = conversationId;
            if (!activeConvId) {
                // To avoid floating files, initialize a placeholder conversation
                const { data: newConv, error: newConvErr } = await supabase
                    .from('conversations')
                    .insert({
                        tenant_id: tenant.id,
                        visitor_token: visitorToken,
                        source,
                        status: 'active'
                    })
                    .select('id')
                    .single();

                if (newConvErr || !newConv) throw new Error('Could not start conversation session.');
                activeConvId = newConv.id as string;
                setConversationId(activeConvId);
                localStorage.setItem(`frovell-chat-${tenant.slug}-conv-id`, activeConvId as string);
            }

            // 2. Request upload signature URL
            const sigRes = await fetch('/api/attachments/upload-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fileName: file.name,
                    fileType: file.type,
                    fileSize: file.size,
                    conversationId: activeConvId,
                    uploader: 'user'
                })
            });

            if (!sigRes.ok) {
                const errData = await sigRes.json();
                throw new Error(errData.error || 'Failed to request upload signature.');
            }

            const sigData = await sigRes.json();
            const { signedUrl, storagePath } = sigData;

            // 3. Put/Upload file directly to Supabase storage URL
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

            // 4. Confirm upload to API route (registers attachment & records message)
            const confRes = await fetch('/api/attachments/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    conversationId: activeConvId,
                    storagePath,
                    fileName: file.name,
                    fileType: file.type,
                    fileSize: file.size,
                    uploader: 'user'
                })
            });

            if (!confRes.ok) throw new Error('Failed to confirm upload registration.');

            const confData = await confRes.json();
            const confirmedMsg = confData.message;

            // Real-time append message to viewer list
            setMessages(prev => [
                ...prev,
                {
                    id: confirmedMsg.id,
                    role: 'user',
                    content: confirmedMsg.content,
                    has_attachment: true
                }
            ]);

            // 5. Trigger LLM to analyze file name/type
            setSending(true);
            const promptAIRes = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slug: tenant.slug,
                    message: `[UPLOADED ATTACHMENT]: Customer uploaded file "${file.name}" of type "${file.type}". Let them know you received the file.`,
                    visitorToken,
                    source
                })
            });

            if (promptAIRes.ok) {
                const promptAIData = await promptAIRes.json();
                setMessages(prev => [
                    ...prev,
                    {
                        id: crypto.randomUUID(),
                        role: 'assistant',
                        content: promptAIData.reply
                    }
                ]);
            }
        } catch (err: any) {
            console.error(err);
            setUploadError(err.message || 'Failed to upload attachment.');
        } finally {
            setUploading(false);
            setSending(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const clearSession = () => {
        if (!tenant) return;
        if (confirm('Clear current session? This will wipe conversation history.')) {
            localStorage.removeItem(`frovell-chat-${tenant.slug}-conv-id`);
            setConversationId(null);
            seedGreeting(botSettings?.greeting_message || 'Hi there! How can I help you today? 😊');
        }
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

    if (loadingTenant) {
        return (
            <div className="flex-1 w-full bg-[var(--bg)] text-[var(--text-2)] flex flex-col items-center justify-center min-h-[100dvh] font-sans text-xs">
                <Loader2 className="animate-spin text-[var(--accent)] mb-2" size={24} />
                <span>Syncing Workspace parameters...</span>
            </div>
        );
    }

    if (tenantError) {
        return (
            <div className="flex-1 w-full bg-[var(--bg)] text-[var(--text-2)] flex flex-col items-center justify-center min-h-[100dvh] font-sans p-6 text-center text-xs">
                <AlertCircle className="w-12 h-12 text-red-400/80 mb-4" />
                <h1 className="font-serif italic text-lg text-[var(--text-1)] mb-2">{tenantError}</h1>
                <p className="text-[var(--text-3)] max-w-xs">Double check your link slug or speak with the platform administrator.</p>
            </div>
        );
    }

    const primaryColor = botSettings?.primary_color || '#1E7A8A';

    return (
        <div className="w-full h-[100dvh] bg-[var(--bg)] text-[var(--text-2)] flex flex-col items-center justify-center relative select-none transition-colors duration-300">
            {/* Dynamic CSS variables injected for custom tenant colors */}
            <style>{`
                :root {
                    --accent: ${primaryColor};
                    --accent-dim: ${primaryColor}1A;
                    --accent-dim-border: ${primaryColor}4D;
                }
            `}</style>

            <div className="flex flex-col w-full max-w-[600px] h-full bg-[var(--bg-2)] md:border border-[var(--border)] md:shadow-2xl relative overflow-hidden md:rounded-t-2xl transition-colors duration-300">
                {/* Header */}
                <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-2)] z-10 select-none transition-colors duration-300">
                    <div className="flex items-center gap-3">
                        <div
                            style={{ backgroundColor: primaryColor }}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-serif text-base font-bold shadow-md shadow-black/45"
                        >
                            {botSettings?.bot_name?.charAt(0) || 'F'}
                        </div>
                        <div>
                            <h1 className="font-serif text-sm font-semibold tracking-wide text-[var(--text-1)] leading-none">
                                {botSettings?.bot_name}
                            </h1>
                            <p className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] font-semibold mt-0.5">
                                Ref: {tenant?.business_name}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {conversationId && (
                            <button
                                onClick={clearSession}
                                className="text-[9px] uppercase tracking-wider font-bold text-[var(--text-2)] hover:text-[var(--text-1)] px-2.5 py-1 rounded bg-[var(--bg-3)] border border-[var(--border)] transition"
                            >
                                Clear Chat
                            </button>
                        )}
                        <ThemeToggle />
                    </div>
                </header>

                {/* File Upload Errors Banner */}
                {uploadError && (
                    <div className="px-4 py-2 bg-red-950/40 border-b border-red-500/20 text-red-400 flex justify-between items-center text-[10px]">
                        <span>{uploadError}</span>
                        <button onClick={() => setUploadError(null)} className="text-white hover:underline">Dismiss</button>
                    </div>
                )}

                {/* Message display feed */}
                <main className="flex-1 overflow-y-auto px-4 py-5 space-y-4 select-text flex flex-col w-full">
                    {messages.map((msg) => {
                        const isAssistant = msg.role === 'assistant';
                        return (
                            <div
                                key={msg.id}
                                className={`flex flex-col max-w-[85%] ${isAssistant ? 'self-start' : 'self-end'} ${isAssistant ? 'items-start' : 'items-end'} animate-fade-in`}
                            >
                                <span className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] mb-1 select-none">
                                    {isAssistant ? botSettings?.bot_name : 'You'}
                                </span>
                                <div>
                                    {msg.has_attachment ? (
                                        renderAttachmentBubble(msg.content)
                                    ) : (
                                        <div
                                            className={`rounded-xl px-4 py-2.5 text-xs leading-relaxed font-sans ${isAssistant
                                                ? 'bg-[var(--bg-3)] border border-[var(--border)] text-[var(--text-2)] shadow-sm'
                                                : 'bg-[var(--accent-dim)] border border-[var(--accent-dim-border)] text-[var(--text-1)] shadow-sm'
                                                }`}
                                        >
                                            {renderFormattedText(msg.content)}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {/* Loader/Typing and uploading states */}
                    {uploading && (
                        <div className="flex flex-col items-end max-w-[85%] self-end animate-pulse">
                            <span className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] mb-1">You</span>
                            <div className="rounded-xl px-4 py-3 bg-[var(--bg-3)] border border-[var(--border)] text-[var(--text-2)] flex items-center gap-2 h-10 select-none">
                                <Loader2 className="animate-spin w-3.5 h-3.5 text-[var(--accent)]" />
                                <span>Uploading file attachment...</span>
                            </div>
                        </div>
                    )}

                    {sending && (
                        <div className="flex flex-col items-start max-w-[85%] self-start animate-fade-in">
                            <span className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] mb-1">
                                {botSettings?.bot_name}
                            </span>
                            <div className="rounded-xl px-4 py-2.5 bg-[var(--bg-3)] border border-[var(--border)] text-[var(--text-2)] flex items-center gap-1.5 h-10 select-none">
                                <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                                <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                                <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                            </div>
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </main>

                {/* Footer Input Bar */}
                <footer className="px-4 py-4 border-t border-[var(--border)] bg-[var(--bg-2)] transition-colors duration-300">
                    <form onSubmit={handleSendMessage} className="flex items-center gap-2 w-full relative">
                        {/* Hidden file input */}
                        {/* <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileUpload}
                            className="hidden"
                            accept=".png,.jpg,.jpeg,.pdf,.csv,.txt"
                        /> */}

                        {/* File attach trigger */}
                        {/* <button
                            type="button"
                            disabled={sending || uploading}
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="Attach file"
                            className="w-11 h-11 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition disabled:opacity-50"
                        >
                            <Paperclip size={16} />
                        </button> */}

                        <input
                            type="text"
                            required
                            value={inputValue}
                            disabled={sending || uploading}
                            onChange={(e) => setInputValue(e.target.value)}
                            placeholder="Type a message"
                            className="flex-1 h-11 px-4 rounded-xl bg-[var(--bg-3)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                        />

                        <button
                            type="submit"
                            disabled={!inputValue.trim() || sending || uploading}
                            aria-label="Send message"
                            style={{ backgroundColor: primaryColor }}
                            className="w-11 h-11 rounded-xl flex items-center justify-center text-white disabled:opacity-40 disabled:scale-100 hover:scale-105 active:scale-95 transition"
                        >
                            <Send size={14} />
                        </button>
                    </form>

                    <p className="text-[8px] text-[var(--text-3)] tracking-wider text-center mt-3 uppercase font-sans font-semibold mt-2.5">
                        SECURE AI CUSTOMER CHANNEL • FROVELL PLATFORM
                    </p>
                </footer>
            </div>
        </div>
    );
}
