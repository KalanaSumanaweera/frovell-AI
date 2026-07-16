'use client';

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { suggestSlug } from '@/lib/slug/validateSlug';
import {
    Save,
    Info,
    RefreshCw,
    AlertCircle,
    Copy,
    Download,
    GitPullRequest,
    CheckCircle,
    Clock,
    XCircle,
    ExternalLink
} from 'lucide-react';
import QRCode from 'qrcode';

interface BotSettings {
    id?: string;
    bot_name: string;
    persona_name: string;
    greeting_message: string;
    system_prompt_instructions: string;
    primary_color: string;
    updated_at?: string;
}

interface Tenant {
    id: string;
    slug: string;
    business_name: string;
}

interface KnowledgeItem {
    category: string;
    title: string;
    content: string;
    price: string | null;
    display_order: number;
}

interface SlugRequest {
    id: string;
    requested_slug: string;
    current_slug: string;
    reason: string;
    status: string;
    review_note: string | null;
    requested_at: string;
}

export default function BotSettingsPage() {
    const [settings, setSettings] = useState<BotSettings | null>(null);
    const [tenant, setTenant] = useState<Tenant | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [activeItems, setActiveItems] = useState<KnowledgeItem[]>([]);
    const [slugRequests, setSlugRequests] = useState<SlugRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Form states - Bot customization
    const [botName, setBotName] = useState('Frovell AI');
    const [personaName, setPersonaName] = useState('Vela');
    const [greetingMessage, setGreetingMessage] = useState('Hi there! How can I help you today? 😊');
    const [systemInstructions, setSystemInstructions] = useState('');
    const [primaryColor, setPrimaryColor] = useState('#1E7A8A');

    // Form states - Slug request
    const [requestedSlug, setRequestedSlug] = useState('');
    const [slugReason, setSlugReason] = useState('');
    const [slugValidating, setSlugValidating] = useState(false);
    const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
    const [slugFeedback, setSlugFeedback] = useState<string | null>(null);
    const [requestSubmitting, setRequestSubmitting] = useState(false);
    const [requestError, setRequestError] = useState<string | null>(null);
    const [requestSuccess, setRequestSuccess] = useState<string | null>(null);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [copied, setCopied] = useState(false);

    // Deep link context states
    const [contextAbout, setContextAbout] = useState('');
    const [generatedContextUrl, setGeneratedContextUrl] = useState('');
    const [copiedContext, setCopiedContext] = useState(false);
    const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
    const contextCanvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        fetchInitialData();
    }, []);

    // QR Code renderer
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const chatUrl = tenant ? `${origin}/chat/${tenant.slug}` : '';

    useEffect(() => {
        if (canvasRef.current && chatUrl) {
            QRCode.toCanvas(
                canvasRef.current,
                chatUrl,
                {
                    width: 140,
                    margin: 1.5,
                    color: {
                        dark: '#0A0A0B',
                        light: '#FFFFFF',
                    },
                },
                (err) => {
                    if (err) console.error('QR draw error:', err);
                }
            );
        }
    }, [chatUrl]);

    // Live slug checker
    useEffect(() => {
        if (!requestedSlug || (tenant && requestedSlug === tenant.slug)) {
            setSlugAvailable(null);
            setSlugFeedback(null);
            return;
        }

        const timer = setTimeout(async () => {
            setSlugValidating(true);
            try {
                const res = await fetch(`/api/slugs/check?slug=${requestedSlug}`);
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
    }, [requestedSlug, tenant]);

    const fetchInitialData = async () => {
        setLoading(true);
        setError(null);
        try {
            // Get user session
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');
            setUserId(user.id);

            // Fetch tenant relationship
            const { data: mapping } = await supabase
                .from('tenant_users')
                .select('tenant_id, tenants(slug, business_name)')
                .eq('user_id', user.id)
                .single();

            if (!mapping || !mapping.tenant_id) {
                throw new Error('Tenant profile mapping missing.');
            }

            const tData = mapping.tenants as any;
            const tenantInfo = {
                id: mapping.tenant_id,
                slug: tData.slug,
                business_name: tData.business_name
            };
            setTenant(tenantInfo);

            // 1. Fetch bot settings
            const { data: settingsData, error: settingsError } = await supabase
                .from('bot_settings')
                .select('*')
                .eq('tenant_id', mapping.tenant_id)
                .maybeSingle();

            if (settingsError) throw settingsError;

            if (settingsData) {
                setSettings(settingsData);
                setBotName(settingsData.bot_name || 'Frovell AI');
                setPersonaName(settingsData.persona_name || 'Vela');
                setGreetingMessage(settingsData.greeting_message || 'Hi there! How can I help you today? 😊');
                setSystemInstructions(settingsData.system_prompt_instructions || '');
                setPrimaryColor(settingsData.primary_color || '#1E7A8A');
            }

            // 2. Fetch active knowledge items
            const { data: itemsData, error: itemsError } = await supabase
                .from('knowledge_items')
                .select('category, title, content, price, display_order')
                .eq('is_active', true)
                .order('category')
                .order('display_order', { ascending: true });

            if (itemsError) throw itemsError;
            setActiveItems(itemsData || []);

            // 3. Fetch slug change request history
            const { data: reqs, error: reqsError } = await supabase
                .from('slug_change_requests')
                .select('*')
                .eq('tenant_id', mapping.tenant_id)
                .order('requested_at', { ascending: false });

            if (reqsError) throw reqsError;
            setSlugRequests(reqs || []);

        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to fetch settings parameters. Please reload.');
        } finally {
            setLoading(false);
        }
    };

    const handleSaveBotSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!tenant) return;

        setSaving(true);
        setError(null);
        setSuccess(null);

        const payload = {
            tenant_id: tenant.id,
            bot_name: botName,
            persona_name: personaName,
            greeting_message: greetingMessage,
            system_prompt_instructions: systemInstructions,
            primary_color: primaryColor,
            updated_at: new Date().toISOString(),
        };

        try {
            const { error: dbError } = await supabase
                .from('bot_settings')
                .upsert(payload, { onConflict: 'tenant_id' });

            if (dbError) throw dbError;
            setSuccess('Bot configurations applied successfully.');
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'An error occurred while saving.');
        } finally {
            setSaving(false);
        }
    };

    const handleSlugRequestSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!tenant || !userId || !slugAvailable || slugValidating) return;

        setRequestSubmitting(true);
        setRequestError(null);
        setRequestSuccess(null);

        try {
            const { error: insertError } = await supabase
                .from('slug_change_requests')
                .insert({
                    tenant_id: tenant.id,
                    requested_by: userId,
                    current_slug: tenant.slug,
                    requested_slug: requestedSlug.toLowerCase().trim(),
                    reason: slugReason,
                    status: 'pending'
                });

            if (insertError) throw insertError;

            setRequestSuccess('Your URL slug change request has been submitted to Frovell Admin review.');
            setSlugReason('');
            setRequestedSlug('');
            // reload logs
            const { data: reqs } = await supabase
                .from('slug_change_requests')
                .select('*')
                .eq('tenant_id', tenant.id)
                .order('requested_at', { ascending: false });
            setSlugRequests(reqs || []);
        } catch (err: any) {
            console.error(err);
            setRequestError(err.message || 'Failed to submit slug change request.');
        } finally {
            setRequestSubmitting(false);
        }
    };

    const downloadQR = () => {
        if (!canvasRef.current || !tenant) return;
        const pngUrl = canvasRef.current.toDataURL('image/png');
        const downloadElement = document.createElement('a');
        downloadElement.href = pngUrl;
        downloadElement.download = `frovell-qr-${tenant.slug}.png`;
        downloadElement.click();
    };

    const copyLink = () => {
        if (!chatUrl) return;
        navigator.clipboard.writeText(chatUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleGenerateContextLink = (e: React.FormEvent) => {
        e.preventDefault();
        if (!tenant || !contextAbout.trim()) return;

        const encoded = encodeURIComponent(contextAbout.trim());
        const fullUrl = `${origin}/chat/${tenant.slug}?about=${encoded}`;
        setGeneratedContextUrl(fullUrl);

        setTimeout(() => {
            if (contextCanvasRef.current) {
                QRCode.toCanvas(
                    contextCanvasRef.current,
                    fullUrl,
                    {
                        width: 140,
                        margin: 1.5,
                        color: {
                            dark: '#0A0A0B',
                            light: '#FFFFFF',
                        },
                    },
                    (err) => {
                        if (err) console.error('Context QR draw error:', err);
                    }
                );
            }
        }, 50);
    };

    const copyContextLink = () => {
        if (!generatedContextUrl) return;
        navigator.clipboard.writeText(generatedContextUrl);
        setCopiedContext(true);
        setTimeout(() => setCopiedContext(false), 2000);
    };

    const copyWhatsAppText = () => {
        if (!generatedContextUrl) return;
        const text = `Chat with our AI for more details 👇\n${generatedContextUrl}`;
        navigator.clipboard.writeText(text);
        setCopiedWhatsApp(true);
        setTimeout(() => setCopiedWhatsApp(false), 2000);
    };

    const downloadContextQR = () => {
        if (!contextCanvasRef.current || !tenant) return;
        const pngUrl = contextCanvasRef.current.toDataURL('image/png');
        const downloadElement = document.createElement('a');
        downloadElement.href = pngUrl;
        const cleanName = contextAbout.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        downloadElement.download = `frovell-qr-${tenant.slug}-${cleanName}.png`;
        downloadElement.click();
    };

    // Compile final system prompt view
    const compileSystemPrompt = () => {
        let result = `System Persona Prompt Instructions:\n${systemInstructions}\n\n`;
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

    const activePendingRequest = slugRequests.find(r => r.status === 'pending');

    return (
        <div className="space-y-8 font-sans text-xs">
            {/* Page Header */}
            <div>
                <p className="overline-label">Personality & Configurations</p>
                <p className="text-[var(--text-3)] text-xs mt-1">
                    Customize Frovell AI behaviors, initial greeting bubble, accent color, and manage chat links.
                </p>
            </div>

            {error && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300">
                    {error}
                </div>
            )}
            {success && (
                <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-emerald-300">
                    {success}
                </div>
            )}

            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] font-sans text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Syncing Workspace parameters...</span>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Settings field column */}
                    <div className="lg:col-span-7 space-y-8">
                        {/* Bot configuration form */}
                        <form onSubmit={handleSaveBotSettings} className="premium-card p-6 space-y-4">
                            <h3 className="font-serif text-lg italic text-white mb-4">
                                Bot Personality Parameters
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-1.5">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Bot Display Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={botName}
                                        onChange={(e) => setBotName(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                        placeholder="e.g. Travel Agent Bot"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Persona Name (LLM Identity)
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={personaName}
                                        onChange={(e) => setPersonaName(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                        placeholder="e.g. Vela"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Primary Theme Color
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
                                            className="flex-1 px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none font-mono text-xs uppercase"
                                            placeholder="#1E7A8A"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Greeting Bubble Message
                                </label>
                                <textarea
                                    required
                                    rows={3}
                                    value={greetingMessage}
                                    onChange={(e) => setGreetingMessage(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs resize-none leading-relaxed"
                                    placeholder="e.g. Welcome! How can I help you explore tours today?"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    System Persona Instructions
                                </label>
                                <textarea
                                    required
                                    rows={10}
                                    value={systemInstructions}
                                    onChange={(e) => setSystemInstructions(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs resize-none leading-relaxed"
                                    placeholder="Explain your business style, conversational constraints and priorities here. (e.g. Keep responses concise. Under no circumstance provide pricing not approved in knowledge seeds.)"
                                />
                            </div>

                            <div className="pt-4 border-t border-[var(--border)] flex justify-end">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="btn-primary flex items-center gap-2 py-3 px-6 uppercase tracking-wider disabled:opacity-50"
                                >
                                    <Save size={14} />
                                    {saving ? 'Applying...' : 'Save Settings'}
                                </button>
                            </div>
                        </form>

                        {/* URL Slug Requests Panel */}
                        <div className="premium-card p-6 space-y-6">
                            <div>
                                <h3 className="font-serif text-lg italic text-white flex items-center gap-2">
                                    <GitPullRequest className="w-4 h-4 text-[var(--accent)]" />
                                    Workspace URL Slug Modifier
                                </h3>
                                <p className="text-[10px] text-[var(--text-3)] mt-1">
                                    Submit a slug modification request for review. Your current live link is:
                                    <a href={chatUrl} target="_blank" className="text-[var(--accent)] hover:underline ml-1 font-mono break-all inline-flex items-center gap-0.5">
                                        {chatUrl}
                                        <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                </p>
                            </div>

                            {activePendingRequest ? (
                                <div className="p-4 bg-amber-950/20 border border-amber-500/20 rounded-lg text-amber-300 space-y-2 leading-relaxed">
                                    <p className="font-bold flex items-center gap-1.5 uppercase tracking-wide text-[10px]">
                                        <Clock className="w-4 h-4" />
                                        Slug Change Request Pending
                                    </p>
                                    <p className="text-[10px]">
                                        Your request to change slug link to <strong>"/{activePendingRequest.requested_slug}"</strong> has been logged and is awaiting Frovell administrative approval.
                                        Old link remains fully configured in the interim.
                                    </p>
                                </div>
                            ) : (
                                <form onSubmit={handleSlugRequestSubmit} className="space-y-4 font-sans text-xs">
                                    {requestError && (
                                        <div className="p-3 bg-red-950/20 border border-red-500/30 text-red-300">{requestError}</div>
                                    )}
                                    {requestSuccess && (
                                        <div className="p-3 bg-emerald-950/20 border border-emerald-500/30 text-emerald-300">{requestSuccess}</div>
                                    )}

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5 animate-fade-in">
                                            <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">Requested Slug</label>
                                            <input
                                                type="text"
                                                required
                                                value={requestedSlug}
                                                onChange={(e) => setRequestedSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                                                placeholder="new-travel-lanka"
                                                className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none text-xs font-mono"
                                            />
                                            {requestedSlug && (
                                                <div className="flex justify-between items-center text-[9px] mt-1 select-none">
                                                    <span>Preview: /{requestedSlug}</span>
                                                    <span className={`font-semibold uppercase tracking-wide ${slugValidating ? 'text-zinc-500' :
                                                        slugAvailable ? 'text-emerald-400' : 'text-red-400'
                                                        }`}>
                                                        {slugValidating ? 'Checking...' : slugFeedback}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">Reason for Request</label>
                                            <input
                                                type="text"
                                                required
                                                value={slugReason}
                                                onChange={(e) => setSlugReason(e.target.value)}
                                                placeholder="e.g. Rebranding traveling project details..."
                                                className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none text-xs"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-2">
                                        <button
                                            type="submit"
                                            disabled={requestSubmitting || !slugAvailable || slugValidating}
                                            className="btn-primary py-2.5 px-6 uppercase tracking-wider disabled:opacity-50"
                                        >
                                            {requestSubmitting ? 'Submitting...' : 'Request URL Change'}
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Slug request history */}
                            {slugRequests.length > 0 && (
                                <div className="space-y-3 border-t border-[var(--border)] pt-4">
                                    <h4 className="text-[10px] uppercase tracking-wider text-[var(--text-3)] font-bold">Historical Requests</h4>
                                    <div className="divide-y divide-[var(--border)]">
                                        {slugRequests.map(r => (
                                            <div key={r.id} className="py-2.5 flex justify-between items-start gap-4">
                                                <div>
                                                    <p className="font-mono text-white text-[11px]">/{r.requested_slug}</p>
                                                    <p className="text-[9px] text-[var(--text-3)] mt-0.5" title={r.reason}>Reason: {r.reason}</p>
                                                    {r.review_note && (
                                                        <p className="text-[9px] text-red-300 mt-1 bg-red-950/20 p-2 rounded border border-red-500/10">Rejection Note: {r.review_note}</p>
                                                    )}
                                                </div>
                                                <div className="text-right">
                                                    <span className={`px-2 py-0.5 rounded text-[8px] uppercase tracking-wide font-bold ${r.status === 'approved' ? 'bg-emerald-950/40 text-emerald-400' :
                                                        r.status === 'pending' ? 'bg-amber-950/40 text-amber-400' :
                                                            r.status === 'rejected' ? 'bg-red-950/40 text-red-400' :
                                                                'bg-zinc-950/40 text-zinc-400'
                                                        }`}>
                                                        {r.status}
                                                    </span>
                                                    <p className="text-[8px] text-[var(--text-3)] mt-1">{new Date(r.requested_at).toLocaleDateString()}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Generate Contextual Deep Link Card */}
                        <div className="premium-card p-6 space-y-6">
                            <div>
                                <h3 className="font-serif text-lg italic text-white flex items-center gap-2">
                                    Generate a Context Link
                                </h3>
                                <p className="text-[10px] text-[var(--text-3)] mt-1">
                                    Direct customers to a deep-linked workspace session with a pre-configured first response.
                                </p>
                            </div>

                            <form onSubmit={handleGenerateContextLink} className="space-y-4 font-sans text-xs">
                                <div className="space-y-1.5">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        What is this link about?
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={contextAbout}
                                        onChange={(e) => setContextAbout(e.target.value)}
                                        placeholder="e.g. Red Toyota Corolla 2019 — LKR 4.5M"
                                        className="w-full px-3 py-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none text-xs"
                                    />
                                </div>
                                <div className="flex justify-end pt-2">
                                    <button
                                        type="submit"
                                        className="btn-primary py-2.5 px-6 uppercase tracking-wider"
                                    >
                                        Generate Link
                                    </button>
                                </div>
                            </form>

                            {generatedContextUrl && (
                                <div className="space-y-4 border-t border-[var(--border)] pt-4 animate-fade-in">
                                    <div className="space-y-1.5">
                                        <p className="font-bold flex items-center gap-1.5 uppercase tracking-wide text-[10px] text-emerald-400">
                                            ✅ Your link:
                                        </p>
                                        <p className="font-mono text-[10px] text-[var(--text-2)] break-all p-3 rounded bg-[var(--bg-2)] border border-[var(--border)]">
                                            {generatedContextUrl}
                                        </p>
                                    </div>

                                    {/* Temporary/Hidden QR canvas container for link generation flow */}
                                    <div className="flex flex-col items-center justify-center p-3 bg-white rounded border border-zinc-200 w-fit mx-auto shadow-inner">
                                        <canvas ref={contextCanvasRef} />
                                    </div>

                                    <div className="flex flex-wrap gap-2 w-full pt-1">
                                        <button
                                            onClick={copyContextLink}
                                            className="flex-1 btn-glass py-2 flex items-center justify-center gap-1.5 uppercase font-semibold text-[9px] tracking-wide min-w-[90px]"
                                        >
                                            <Copy className="w-3 h-3" />
                                            {copiedContext ? 'Copied' : 'Copy Link'}
                                        </button>
                                        <button
                                            onClick={copyWhatsAppText}
                                            className="flex-1 btn-glass py-2 flex items-center justify-center gap-1.5 uppercase font-semibold text-[9px] tracking-wide min-w-[130px]"
                                        >
                                            <Copy className="w-3 h-3" />
                                            {copiedWhatsApp ? 'Copied WhatsApp' : 'Copy for WhatsApp'}
                                        </button>
                                        <button
                                            onClick={downloadContextQR}
                                            className="flex-1 btn-primary py-2 flex items-center justify-center gap-1.5 uppercase font-semibold text-[9px] tracking-wide min-w-[110px]"
                                        >
                                            <Download className="w-3 h-3" />
                                            Download QR
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* QR Code and System Prompt Monitor column */}
                    <div className="lg:col-span-5 space-y-6">
                        {/* QR Code Panel */}
                        <div className="premium-card p-6 flex flex-col items-center justify-center space-y-4 text-center select-none">
                            <h3 className="font-serif text-lg italic text-white">Your Public Chat Interface Link</h3>

                            {/* <div className="p-3 bg-white rounded-lg inline-block border-[3px] border-[var(--border)] shadow-xl relative mt-2">
                                <canvas ref={canvasRef} />
                            </div> */}

                            {/* <p className="text-[10px] text-[var(--text-3)] leading-relaxed max-w-xs">
                                Customers can scan this QR code to access your chatbot representative instantly from their mobile screens.
                            </p> */}

                            <div className="flex gap-2 w-full max-w-xs pt-2">
                                <button onClick={copyLink} className="flex-1 btn-glass py-2.5 flex items-center justify-center gap-1.5 uppercase font-semibold text-[10px] tracking-wide">
                                    <Copy className="w-3.5 h-3.5" />
                                    {copied ? 'Copied' : 'Copy URL'}
                                </button>
                                {/* <button onClick={downloadQR} className="flex-1 btn-primary py-2.5 flex items-center justify-center gap-1.5 uppercase font-semibold text-[10px] tracking-wide">
                                    <Download className="w-3.5 h-3.5" />
                                    Download QR
                                </button> */}
                            </div>
                        </div>

                        {/* Compiled System Prompt Monitor */}
                        <div className="premium-card p-6 space-y-3">
                            <h3 className="font-serif text-lg italic text-white flex items-center gap-2 pb-2 border-b border-[var(--border)]">
                                <Info size={15} className="text-[var(--accent)]" />
                                Compiled Context Preview
                            </h3>

                            <p className="text-[10px] text-[var(--text-3)] leading-relaxed">
                                This live preview displays your core system prompt combined with your active knowledge base instructions.
                            </p>

                            <div className="w-full h-80 overflow-y-auto p-4 rounded-lg bg-[var(--bg-2)] border border-[var(--border)] text-[var(--text-2)] font-mono text-[9px] leading-relaxed whitespace-pre-wrap select-text">
                                {compileSystemPrompt()}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
