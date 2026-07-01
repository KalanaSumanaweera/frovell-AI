'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Save, Info, RefreshCw, AlertCircle } from 'lucide-react';

interface BotSettings {
    id: string;
    bot_name: string;
    greeting_message: string;
    system_prompt_instructions: string;
    primary_color: string;
    updated_at: string;
}

interface KnowledgeItem {
    category: string;
    title: string;
    content: string;
    price: string | null;
    display_order: number;
}

export default function BotSettingsPage() {
    const [settings, setSettings] = useState<BotSettings | null>(null);
    const [activeItems, setActiveItems] = useState<KnowledgeItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Form states
    const [botName, setBotName] = useState('');
    const [greetingMessage, setGreetingMessage] = useState('');
    const [systemInstructions, setSystemInstructions] = useState('');
    const [primaryColor, setPrimaryColor] = useState('#1E7A8A');

    useEffect(() => {
        fetchSettingsAndKnowledge();
    }, []);

    const fetchSettingsAndKnowledge = async () => {
        setLoading(true);
        setError(null);
        try {
            // 1. Fetch settings
            const { data: settingsData, error: settingsError } = await supabase
                .from('bot_settings')
                .select('*')
                .eq('id', '00000000-0000-0000-0000-000000000000')
                .single();

            if (settingsError && settingsError.code !== 'PGRST116') {
                throw settingsError;
            }

            if (settingsData) {
                setSettings(settingsData);
                setBotName(settingsData.bot_name);
                setGreetingMessage(settingsData.greeting_message);
                setSystemInstructions(settingsData.system_prompt_instructions);
                setPrimaryColor(settingsData.primary_color);
            }

            // 2. Fetch active knowledge items forCompiled Preview
            const { data: itemsData, error: itemsError } = await supabase
                .from('knowledge_items')
                .select('category, title, content, price, display_order')
                .eq('is_active', true)
                .order('category')
                .order('display_order', { ascending: true });

            if (itemsError) throw itemsError;
            setActiveItems(itemsData || []);
        } catch (err: any) {
            console.error(err);
            setError('Failed to fetch settings parameters. Please reload.');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        setSuccess(null);

        const payload = {
            id: '00000000-0000-0000-0000-000000000000',
            bot_name: botName,
            greeting_message: greetingMessage,
            system_prompt_instructions: systemInstructions,
            primary_color: primaryColor,
            updated_at: new Date().toISOString(),
        };

        try {
            const { error: dbError } = await supabase
                .from('bot_settings')
                .upsert(payload, { onConflict: 'id' });

            if (dbError) throw dbError;
            setSuccess('Bot configurations upserted successfully.');
            setSettings(payload);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'An error occurred while saving.');
        } finally {
            setSaving(false);
        }
    };

    // Compile final system prompt view
    const compileSystemPrompt = () => {
        let result = `${systemInstructions}\n\n`;
        result += `=========================================\n`;
        result += `KNOWLEDGE BASE CATEGORIES:\n`;
        result += `=========================================\n`;

        const categories = ['service', 'product', 'faq', 'process', 'contact', 'policy'];
        categories.forEach((cat) => {
            const items = activeItems.filter((i) => i.category === cat);
            if (items.length > 0) {
                result += `\nCATEGORY: ${cat.toUpperCase()}\n`;
                items.forEach((item) => {
                    result += `  - TITLE: ${item.title}\n`;
                    if (item.price) {
                        result += `    COST/PRICING: ${item.price}\n`;
                    }
                    result += `    DETAILS: ${item.content}\n\n`;
                });
            }
        });

        return result;
    };

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div>
                <p className="overline-label">Personality & Prompt settings</p>
                <p className="text-[var(--text-3)] text-xs mt-1">
                    Customize Frovell AI behaviors, initial greeting bubble, and raw context parameters.
                </p>
            </div>

            {error && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide">
                    {error}
                </div>
            )}
            {success && (
                <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-xs font-sans tracking-wide">
                    {success}
                </div>
            )}

            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] font-sans text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Syncing Bot profile...</span>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-sans text-xs">
                    {/* Settings Parameters Form */}
                    <div className="lg:col-span-6 space-y-6">
                        <form onSubmit={handleSave} className="premium-card p-6 space-y-4">
                            <h3 className="font-serif text-lg italic text-[var(--text-1)] mb-4">
                                Configuration Fields
                            </h3>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Bot Display Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={botName}
                                        onChange={(e) => setBotName(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                        placeholder="e.g. Frovell Assistant"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Theme Hex Accent
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="color"
                                            value={primaryColor}
                                            onChange={(e) => setPrimaryColor(e.target.value)}
                                            className="w-10 h-10 border border-[var(--border)] rounded bg-transparent p-0 cursor-pointer"
                                        />
                                        <input
                                            type="text"
                                            required
                                            value={primaryColor}
                                            onChange={(e) => setPrimaryColor(e.target.value)}
                                            className="flex-1 px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none font-mono text-xs uppercase"
                                            placeholder="#1E7A8A"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Greeting Message
                                </label>
                                <textarea
                                    required
                                    rows={3}
                                    value={greetingMessage}
                                    onChange={(e) => setGreetingMessage(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs resize-none"
                                    placeholder="Hey there! How can I assist you with Frovell services?"
                                />
                                <p className="text-[10px] text-[var(--text-3)] mt-1">
                                    Sent immediately to the web chat page when first initialized.
                                </p>
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold flex items-center gap-1">
                                    System Prompt Instructions
                                </label>
                                <textarea
                                    required
                                    rows={14}
                                    value={systemInstructions}
                                    onChange={(e) => setSystemInstructions(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs resize-none"
                                    placeholder="Insert instructions for LLM personas here..."
                                />
                                <p className="text-[10px] text-[var(--text-3)] mt-1">
                                    Primary system instructions given to Claude to define its personality, constraints, and guidelines.
                                </p>
                            </div>

                            <div className="pt-4 border-t border-[var(--border)] flex justify-end">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="btn-primary flex items-center gap-2 py-3 px-6 text-xs uppercase"
                                >
                                    <Save size={14} />
                                    {saving ? 'Saving changes...' : 'Save Settings'}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Compiled System Prompt Monitor */}
                    <div className="lg:col-span-6 space-y-4">
                        <div className="premium-card p-6 space-y-4">
                            <div className="flex justify-between items-center border-b border-[var(--border)] pb-3">
                                <h3 className="font-serif text-lg italic text-[var(--text-1)] flex items-center gap-2">
                                    <Info size={16} className="text-[var(--accent)]" />
                                    Live Compiled Prompt
                                </h3>
                                <button
                                    onClick={fetchSettingsAndKnowledge}
                                    className="text-[var(--text-3)] hover:text-white transition"
                                    title="Reload context preview"
                                >
                                    <RefreshCw size={14} />
                                </button>
                            </div>

                            <p className="text-[10px] text-[var(--text-3)] leading-relaxed">
                                This is a compiled presentation of the system prompt injected into the Anthropic API call.
                                Frovell knowledge categories are automatically structured and appended to your core instructions.
                            </p>

                            <div className="w-full h-[400px] overflow-y-auto p-4 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-2)] font-mono text-[10px] leading-relaxed whitespace-pre-wrap select-text">
                                {compileSystemPrompt()}
                            </div>

                            <div className="p-3 rounded-lg border border-[var(--accent-dim)] bg-[var(--accent-dim)]/10 text-[10px] text-[var(--text-2)] leading-relaxed flex items-start gap-3">
                                <AlertCircle size={16} className="text-[var(--accent)] shrink-0 mt-0.5" />
                                <span>
                                    The prompt includes {activeItems.length} active knowledge base seeds.
                                    Modify seed parameters in the <a href="/dashboard/knowledge" className="text-[var(--accent)] hover:underline">Knowledge Repository</a> to update this compilation.
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
