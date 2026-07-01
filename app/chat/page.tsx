'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Send, ArrowUp, Loader2 } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at?: string;
}

function ChatInterface() {
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputValue, setInputValue] = useState('');
    const [conversationId, setConversationId] = useState<string | null>(null);
    const [botName, setBotName] = useState('Frovell AI');
    const [loading, setLoading] = useState(false);
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Get source UTM parameter (e.g. ?source=whatsapp)
    const searchParams = useSearchParams();
    const source = searchParams.get('source') || 'website';

    useEffect(() => {
        // 1. Fetch Bot Settings for Greeting
        const loadSettingsAndSession = async () => {
            try {
                const { data: settingsData, error: settingsError } = await supabase
                    .from('bot_settings')
                    .select('bot_name, greeting_message')
                    .eq('id', '00000000-0000-0000-0000-000000000000')
                    .single();

                let initialBotName = 'Frovell AI';
                let initialGreeting = 'Hello! Welcome to Frovell. How can I help you grow your business today?';

                if (settingsData && !settingsError) {
                    initialBotName = settingsData.bot_name;
                    initialGreeting = settingsData.greeting_message;
                    setBotName(initialBotName);
                }

                setSettingsLoaded(true);

                // 2. Check LocalStorage for existing active conversation
                const savedId = localStorage.getItem('frovell-chat-conv-id');

                if (savedId) {
                    setConversationId(savedId);
                    // Fetch existing conversation messages
                    const { data: existingMessages, error: msgError } = await supabase
                        .from('messages')
                        .select('id, role, content, created_at')
                        .eq('conversation_id', savedId)
                        .order('created_at', { ascending: true });

                    if (!msgError && existingMessages && existingMessages.length > 0) {
                        setMessages(existingMessages.map(m => ({
                            id: m.id,
                            role: m.role as 'user' | 'assistant',
                            content: m.content,
                            created_at: m.created_at
                        })));
                    } else {
                        // No messages in DB, seed greeting
                        setMessages([
                            {
                                id: 'greeting',
                                role: 'assistant',
                                content: initialGreeting,
                            },
                        ]);
                    }
                } else {
                    // New conversation, seed greeting
                    setMessages([
                        {
                            id: 'greeting',
                            role: 'assistant',
                            content: initialGreeting,
                        },
                    ]);
                }
            } catch (err) {
                console.error('Error load settings/session:', err);
                setMessages([
                    {
                        id: 'greeting',
                        role: 'assistant',
                        content: 'Hello! Welcome to Frovell. How can I help you grow your business today?',
                    },
                ]);
                setSettingsLoaded(true);
            }
        };

        loadSettingsAndSession();
    }, []);

    // Autoscroll logic on new message
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, loading]);

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inputValue.trim() || loading) return;

        const userText = inputValue;
        setInputValue('');
        setLoading(true);

        // Save temporary state
        const tempUserMessage: Message = {
            id: Math.random().toString(),
            role: 'user',
            content: userText,
        };
        setMessages((prev) => [...prev, tempUserMessage]);

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    conversationId,
                    message: userText,
                    source,
                }),
            });

            if (!response.ok) throw new Error('API failure');

            const data = await response.json();

            if (data.conversationId) {
                setConversationId(data.conversationId);
                localStorage.setItem('frovell-chat-conv-id', data.conversationId);
            }

            setMessages((prev) => [
                ...prev,
                {
                    id: Math.random().toString(),
                    role: 'assistant',
                    content: data.reply,
                },
            ]);
        } catch (err) {
            console.error(err);
            setMessages((prev) => [
                ...prev,
                {
                    id: Math.random().toString(),
                    role: 'assistant',
                    content: "I'm having trouble connecting to Frovell central right now. Let me know if you would like me to connect you to a human consultant directly!",
                },
            ]);
        } finally {
            setLoading(false);
        }
    };

    const startNewChat = () => {
        if (confirm('Start a fresh conversation? This will clear current session history.')) {
            localStorage.removeItem('frovell-chat-conv-id');
            setConversationId(null);
            window.location.reload();
        }
    };

    return (
        <div className="w-full h-[100dvh] bg-[var(--bg)] text-[var(--text-1)] flex flex-col items-center md:justify-center">

            {/* Inner chat column */}
            <div className="flex flex-col w-full max-w-[650px] h-full md:h-[calc(100dvh-3rem)] md:rounded-2xl md:border md:border-[var(--border)] md:shadow-2xl overflow-hidden bg-[var(--bg)] md:bg-[var(--bg-2)]">

                {/* Header – increased padding */}
                <header className="flex items-center justify-between !p-1 border-b border-[var(--border)] backdrop-blur-md bg-[var(--glass)] flex-shrink-0 select-none">
                    <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1E7A8A] to-[#0E566A] flex items-center justify-center text-white font-serif text-base font-semibold shadow-md flex-shrink-0">
                            F
                        </div>
                        <div>
                            <h1 className="font-serif text-sm font-medium tracking-wide text-[var(--text-1)] italic leading-none">
                                {botName}
                            </h1>
                            <p className="font-sans text-[8px] uppercase tracking-[0.14em] text-[var(--text-3)] font-semibold mt-0.5">
                                Powered by FROV[E]LL
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {conversationId && (
                            <button
                                onClick={startNewChat}
                                className="text-[9px] uppercase tracking-wider font-semibold text-[var(--text-3)] hover:text-white px-2 py-1 rounded hover:bg-[var(--glass)] transition"
                            >
                                Reset Chat
                            </button>
                        )}
                        <ThemeToggle />
                    </div>
                </header>

                {/* Message Screen */}
                <main className="flex-1 overflow-y-auto flex flex-col px-5 pt-6 pb-4 gap-5">
                    {!settingsLoaded ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-3)] text-xs font-sans select-none">
                            <Loader2 className="animate-spin text-[var(--accent)] mb-2" size={24} />
                            <span>Establishing AI secure link...</span>
                        </div>
                    ) : (
                        <>
                            {messages.map((msg) => {
                                const isAssistant = msg.role === 'assistant';
                                return (
                                    <div
                                        key={msg.id}
                                        className={`flex flex-col max-w-[85%] ${isAssistant ? 'self-start' : 'self-end'} animate-fade-up`}
                                    >
                                        <p className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] mb-1 select-none">
                                            {isAssistant ? botName : 'You'}
                                        </p>
                                        {/* Bubble – increased padding */}
                                        <div
                                            className={`rounded-[var(--radius)] px-5 py-2 text-xs leading-relaxed font-sans whitespace-pre-wrap ${isAssistant
                                                ? 'bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-2)] shadow-sm'
                                                : 'bg-[var(--accent-dim)] border border-[var(--accent)] text-white shadow-[0_0_15px_rgba(30,122,138,0.1)]'
                                                }`}
                                        >
                                            {msg.content}
                                        </div>
                                    </div>
                                );
                            })}

                            {loading && (
                                <div className="flex flex-col max-w-[85%] self-start animate-pulse">
                                    <p className="font-sans text-[8px] uppercase tracking-wider text-[var(--text-3)] mb-1 select-none">
                                        {botName}
                                    </p>
                                    <div className="rounded-[var(--radius)] px-5 py-4 bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-3)] shadow-sm flex items-center gap-1.5 h-10 select-none">
                                        <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                                        <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                                        <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </>
                    )}
                </main>

                {/* Input Footer – increased padding */}
                <footer className="px-6 pt-4 pb-6 border-t border-[var(--border)] bg-[var(--bg-2)] flex-shrink-0">
                    <form onSubmit={handleSendMessage} className="relative flex items-center w-full">
                        <input
                            type="text"
                            required
                            value={inputValue}
                            disabled={loading}
                            onChange={(e) => setInputValue(e.target.value)}
                            placeholder="Ask something about Frovell services or booking..."
                            className="w-full h-12 pl-5 pr-14 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-1)] placeholder-[var(--text-3)] focus:border-[var(--accent)] focus:outline-none transition duration-300 font-sans text-xs focus:ring-1 focus:ring-[var(--accent)]/30"
                        />
                        <button
                            type="submit"
                            disabled={!inputValue.trim() || loading}
                            aria-label="Send message"
                            className="absolute right-1.5 w-9 h-9 rounded-full bg-gradient-to-br from-[#1E7A8A] to-[#0E566A] flex items-center justify-center text-white disabled:opacity-40 disabled:cursor-not-allowed hover:scale-105 active:scale-95 transition"
                        >
                            <Send size={12} />
                        </button>
                    </form>
                </footer>
            </div>
        </div>
    );
}

export default function ChatPage() {
    return (
        <React.Suspense fallback={
            <div className="flex-1 w-full bg-[var(--bg)] text-[var(--text-3)] flex flex-col items-center justify-center min-h-[100dvh] font-sans text-xs">
                <Loader2 className="animate-spin text-[var(--accent)] mb-2" size={24} />
                <span>Establishing AI secure link...</span>
            </div>
        }>
            <ChatInterface />
        </React.Suspense>
    );
}