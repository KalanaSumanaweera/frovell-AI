'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
    Building2,
    MessageSquare,
    BookOpen,
    Sparkles,
    CheckCircle,
    ArrowRight,
    ArrowLeft,
    Plus,
    X,
    Loader2,
    AlertCircle
} from 'lucide-react';

interface SeedItem {
    category: string;
    title: string;
    content: string;
    price?: string;
}

export default function OnboardingWizard() {
    const router = useRouter();
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [tenantId, setTenantId] = useState<string | null>(null);
    const [currentSlug, setCurrentSlug] = useState('');
    const [error, setError] = useState<string | null>(null);

    // Step 1: Business Identity
    const [businessName, setBusinessName] = useState('');
    const [industry, setIndustry] = useState('Tourism & Hospitality');

    // Step 2: AI Personality
    const [botName, setBotName] = useState('Frovell AI');
    const [personaName, setPersonaName] = useState('Vela');
    const [greetingMessage, setGreetingMessage] = useState('Hello! Welcome to our boutique. How can I help you today? 😊');
    const [primaryColor, setPrimaryColor] = useState('#1E7A8A');

    // Step 3: Knowledge Base Seeds
    const [seeds, setSeeds] = useState<SeedItem[]>([
        {
            category: 'faq',
            title: 'Operating Hours',
            content: 'We are open from 8:30 AM to 5:30 PM (SLST), Monday through Friday.'
        },
        {
            category: 'contact',
            title: 'Official Helpline Support',
            content: 'You can contact our booking agents direct on WhatsApp at +94 76 925 9694 or email us at support@frovell.com.'
        },
        {
            category: 'policy',
            title: 'Reservation Cancellation Policy',
            content: 'Booking reservations can be fully refunded if cancelled at least 48 hours prior to targeted scheduling.'
        }
    ]);
    const [newSeedCategory, setNewSeedCategory] = useState('faq');
    const [newSeedTitle, setNewSeedTitle] = useState('');
    const [newSeedContent, setNewSeedContent] = useState('');
    const [newSeedPrice, setNewSeedPrice] = useState('');

    // Step 4: System instructions
    const [systemInstructions, setSystemInstructions] = useState('Keep replies elegant and concise. Focus heavily on friendly customer service. Recommend free consultation booking whenever lead buying interest is detected.');

    useEffect(() => {
        checkCurrentTenant();
    }, []);

    const checkCurrentTenant = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                router.push('/login');
                return;
            }

            // Fetch tenant relationship
            const { data: mapping, error: mappingErr } = await supabase
                .from('tenant_users')
                .select('tenant_id, tenants(business_name, slug, onboarding_complete)')
                .eq('user_id', user.id)
                .single();

            if (mappingErr || !mapping || !mapping.tenant_id) {
                setError('No tenant workspace link associated with this account. Contact Support.');
                setLoading(false);
                return;
            }

            const tInfo = mapping.tenants as any;
            if (tInfo.onboarding_complete) {
                // Already completed! Redirect to dashboard Home
                router.push('/dashboard');
                return;
            }

            setTenantId(mapping.tenant_id);
            setBusinessName(tInfo.business_name || '');
            setCurrentSlug(tInfo.slug || '');
        } catch (e: any) {
            console.error(e);
            setError('Could not verify onboarding status query.');
        } finally {
            setLoading(false);
        }
    };

    const addSeedItem = () => {
        if (!newSeedTitle.trim() || !newSeedContent.trim()) return;
        setSeeds(prev => [...prev, {
            category: newSeedCategory,
            title: newSeedTitle,
            content: newSeedContent,
            price: newSeedPrice || undefined
        }]);
        setNewSeedTitle('');
        setNewSeedContent('');
        setNewSeedPrice('');
    };

    const removeSeedItem = (index: number) => {
        setSeeds(prev => prev.filter((_, idx) => idx !== index));
    };

    const handleCompleteOnboarding = async () => {
        if (!tenantId) return;
        setSubmitting(true);
        setError(null);

        try {
            // 1. Update tenant entry
            const { error: tErr } = await supabase
                .from('tenants')
                .update({
                    business_name: businessName,
                    onboarding_complete: true
                })
                .eq('id', tenantId);

            if (tErr) throw tErr;

            // 2. Set bot settings configuration
            const { error: botErr } = await supabase
                .from('bot_settings')
                .upsert({
                    tenant_id: tenantId,
                    bot_name: botName,
                    persona_name: personaName,
                    greeting_message: greetingMessage,
                    system_prompt_instructions: systemInstructions,
                    primary_color: primaryColor,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'tenant_id' });

            if (botErr) throw botErr;

            // 3. Seed knowledge items if any
            if (seeds.length > 0) {
                const dbSeeds = seeds.map((s, idx) => ({
                    tenant_id: tenantId,
                    category: s.category,
                    title: s.title,
                    content: s.content,
                    price: s.price || null,
                    is_active: true,
                    display_order: idx + 1
                }));

                const { error: kbErr } = await supabase
                    .from('knowledge_items')
                    .insert(dbSeeds);

                if (kbErr) throw kbErr;
            }

            // Onboarding completed, redirect home
            router.push('/dashboard');
        } catch (e: any) {
            console.error(e);
            setError(e.message || 'An error occurred during onboarding setup sync.');
            setSubmitting(false);
        }
    };

    const nextStep = () => setStep(prev => prev + 1);
    const prevStep = () => setStep(prev => prev - 1);

    if (loading) {
        return (
            <div className="flex-1 w-full bg-[#0A0A0B] text-zinc-400 flex flex-col items-center justify-center min-h-[100dvh] font-sans text-xs">
                <Loader2 className="animate-spin text-[#1E7A8A] mb-2" size={24} />
                <span>Initializing onboarding stream...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex-1 w-full bg-[#0A0A0B] text-zinc-400 flex flex-col items-center justify-center min-h-[100dvh] font-sans p-6 text-center text-xs">
                <AlertCircle className="w-12 h-12 text-red-400/80 mb-4" />
                <h1 className="font-serif italic text-lg text-white mb-2">{error}</h1>
                <p className="text-zinc-500 max-w-sm">Please refresh the dashboard or contact your Frovell site technical team.</p>
            </div>
        );
    }

    return (
        <div className="min-h-[100dvh] w-full bg-[#0A0A0B] text-zinc-300 font-sans flex flex-col justify-center items-center py-20 px-4 text-xs select-none">

            {/* Header branding */}
            <div className="text-center mb-8">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#1E7A8A] to-[#0E566A] flex items-center justify-center text-white font-serif text-2xl font-bold shadow-xl mx-auto mb-4 border border-[#1E7A8A]/30">
                    F
                </div>
                <h1 className="font-serif italic text-2xl text-white">Frovell AI Setup Wizard</h1>
                <p className="text-zinc-500 uppercase tracking-widest text-[9px] mt-1 font-semibold">Welcome configuration panel</p>
            </div>

            {/* Main wizard wrapper */}
            <div className="premium-card w-full max-w-[650px] p-8 space-y-6">

                {/* Visual Step Tracker */}
                <div className="flex justify-between items-center pb-6 border-b border-zinc-900">
                    {[1, 2, 3, 4, 5].map(idx => (
                        <div key={idx} className="flex items-center flex-1 last:flex-initial">
                            <div className={`w-8 h-8 rounded-full border flex items-center justify-center font-bold text-xs transition duration-300 ${step === idx ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-md shadow-[var(--accent)]/10' :
                                step > idx ? 'bg-zinc-900 text-[var(--accent)] border-zinc-800' :
                                    'bg-transparent text-zinc-500 border-zinc-800'
                                }`}>
                                {idx}
                            </div>
                            {idx < 5 && (
                                <div className={`flex-1 h-[2px] mx-2 rounded transition-colors duration-300 ${step > idx ? 'bg-[var(--accent)]/50' : 'bg-zinc-900'
                                    }`} />
                            )}
                        </div>
                    ))}
                </div>

                {/* STEP 1: BUSINESS IDENTITY */}
                {step === 1 && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="flex items-center gap-3">
                            <Building2 className="w-6 h-6 text-[#1E7A8A]" />
                            <h2 className="font-serif text-lg italic text-white">Tell us about your Business</h2>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-relaxed">
                            Confirm your business legal profile and check the slug reserved for your digital chatbot link.
                        </p>

                        <div className="space-y-3 pt-2">
                            <div className="space-y-1.5">
                                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Business Name</label>
                                <input
                                    type="text"
                                    required
                                    value={businessName}
                                    onChange={(e) => setBusinessName(e.target.value)}
                                    placeholder="e.g. Travel Lanka Tours"
                                    className="w-full px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white placeholder-zinc-600 focus:border-[#1E7A8A] focus:outline-none"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Industry Channel</label>
                                <select
                                    value={industry}
                                    onChange={(e) => setIndustry(e.target.value)}
                                    className="w-full px-4 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:border-[#1E7A8A] focus:outline-none select-none text-[11px]"
                                >
                                    <option>Tourism & Hospitality</option>
                                    <option>Retail & E-commerce</option>
                                    <option>Professional Legal Services</option>
                                    <option>Real Estate & Construction</option>
                                    <option>Education & Training</option>
                                    <option>Other / Consultancy</option>
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[9px] uppercase tracking-wider text-zinc-450 font-bold">Reserved Public Web Link (Slug)</label>
                                <div className="px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 border-dashed text-zinc-400 font-mono select-all">
                                    frovell.com/chat/{currentSlug}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 2: AI PERSONALITY */}
                {step === 2 && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="flex items-center gap-3">
                            <Sparkles className="w-6 h-6 text-[#1E7A8A]" />
                            <h2 className="font-serif text-lg italic text-white">Design your Bot Agent</h2>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-relaxed">
                            Configure the visual persona of your AI representation. This includes name, initial greeting, and matching brand theme color.
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                            <div className="space-y-1.5">
                                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Bot Display Name</label>
                                <input
                                    type="text"
                                    required
                                    value={botName}
                                    onChange={(e) => setBotName(e.target.value)}
                                    placeholder="e.g. Travel Guide Assistant"
                                    className="w-full px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:outline-none"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Assistant Core Identifier (Persona Name)</label>
                                <input
                                    type="text"
                                    required
                                    value={personaName}
                                    onChange={(e) => setPersonaName(e.target.value)}
                                    placeholder="e.g. Vela"
                                    className="w-full px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Greeting Message Bubble</label>
                            <textarea
                                rows={3}
                                required
                                value={greetingMessage}
                                onChange={(e) => setGreetingMessage(e.target.value)}
                                className="w-full px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:outline-none resize-none leading-relaxed text-xs"
                                placeholder="..."
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Primary Brand Accent Hex Color</label>
                            <div className="flex gap-2">
                                <input
                                    type="color"
                                    value={primaryColor}
                                    onChange={(e) => setPrimaryColor(e.target.value)}
                                    className="w-12 h-12 border border-zinc-900 rounded bg-transparent p-0 cursor-pointer flex-shrink-0"
                                />
                                <input
                                    type="text"
                                    required
                                    value={primaryColor}
                                    onChange={(e) => setPrimaryColor(e.target.value)}
                                    className="flex-1 px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:outline-none font-mono uppercase text-xs"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 3: KNOWLEDGE BASE SEEDS */}
                {step === 3 && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="flex items-center gap-3">
                            <BookOpen className="w-6 h-6 text-[#1E7A8A]" />
                            <h2 className="font-serif text-lg italic text-white">Seed Knowledge Base (Min. 3 Items)</h2>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-relaxed">
                            Seed at least 3 initial records so your assistant can represent tour dates, prices, guidelines, or contacts accurately.
                        </p>

                        {/* List of current seeds */}
                        <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                            {seeds.map((s, idx) => (
                                <div key={idx} className="flex justify-between items-center p-3 rounded-lg bg-zinc-950 border border-zinc-900">
                                    <div>
                                        <p className="font-semibold text-white">{s.title}</p>
                                        <p className="text-[9px] text-zinc-500 font-mono uppercase mt-0.5">Category: {s.category}</p>
                                    </div>
                                    <button onClick={() => removeSeedItem(idx)} className="text-zinc-500 hover:text-red-400 p-1.5 transition">
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>

                        {/* Seed creator form inputs */}
                        <div className="p-4 rounded-lg bg-zinc-950/60 border border-zinc-900 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[8px] uppercase tracking-wider text-zinc-400 font-bold mb-1">Category</label>
                                    <select
                                        value={newSeedCategory}
                                        onChange={(e) => setNewSeedCategory(e.target.value)}
                                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white focus:outline-none text-[11px]"
                                    >
                                        <option value="faq">FAQ / Operational Information</option>
                                        <option value="service">Business Service</option>
                                        <option value="product">Retail Product</option>
                                        <option value="contact">Contact Detail & Support</option>
                                        <option value="policy">Policy / Guideline</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[8px] uppercase tracking-wider text-zinc-400 font-bold mb-1">Item Title</label>
                                    <input
                                        type="text"
                                        value={newSeedTitle}
                                        onChange={(e) => setNewSeedTitle(e.target.value)}
                                        placeholder="e.g. Standard Tour Rate"
                                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="md:col-span-2">
                                    <label className="block text-[8px] uppercase tracking-wider text-zinc-400 font-bold mb-1">Content Details</label>
                                    <input
                                        type="text"
                                        value={newSeedContent}
                                        onChange={(e) => setNewSeedContent(e.target.value)}
                                        placeholder="Explain this record detail briefly..."
                                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[8px] uppercase tracking-wider text-zinc-400 font-bold mb-1">Price/Cost (Optional)</label>
                                    <input
                                        type="text"
                                        value={newSeedPrice}
                                        onChange={(e) => setNewSeedPrice(e.target.value)}
                                        placeholder="e.g. $45 USD"
                                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 text-white focus:outline-none font-mono"
                                    />
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={addSeedItem}
                                className="w-full py-2 rounded border border-zinc-800 bg-zinc-900 hover:bg-zinc-850 flex items-center justify-center gap-1.5 uppercase font-semibold text-[10px] tracking-wide text-white transition"
                            >
                                <Plus className="w-4 h-4 text-[#1E7A8A]" />
                                Add Seed Item
                            </button>
                        </div>
                    </div>
                )}

                {/* STEP 4: SYSTEM INSTRUCTIONS */}
                {step === 4 && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="flex items-center gap-3">
                            <MessageSquare className="w-6 h-6 text-[#1E7A8A]" />
                            <h2 className="font-serif text-lg italic text-white">System Prompt Rule Constraints</h2>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-relaxed">
                            Describe absolute verbal rules constraints. (e.g. Do not speak about competitor companies, never negotiate on prices).
                        </p>

                        <div className="space-y-2 pt-2">
                            <label className="block text-[9px] uppercase tracking-wider text-zinc-400 font-bold">Verbatim Prompt Instructions</label>
                            <textarea
                                rows={8}
                                required
                                value={systemInstructions}
                                onChange={(e) => setSystemInstructions(e.target.value)}
                                className="w-full px-4.5 py-3 rounded-lg bg-zinc-950 border border-zinc-900 text-white focus:outline-none resize-none leading-relaxed text-xs"
                                placeholder="State any instructions here..."
                            />
                        </div>
                    </div>
                )}

                {/* STEP 5: REVIEW & SUMMARY */}
                {step === 5 && (
                    <div className="space-y-4 animate-fade-in">
                        <div className="flex items-center gap-3">
                            <CheckCircle className="w-6 h-6 text-[#1E7A8A]" />
                            <h2 className="font-serif text-lg italic text-white">Review & Activate</h2>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-relaxed">
                            Confirm your setup metrics. Once submitted, your public bot will become instantly live.
                        </p>

                        <div className="space-y-3 pt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2.5 p-4 rounded-lg bg-zinc-950 border border-zinc-900">
                                <h4 className="font-semibold text-white uppercase text-[8px] tracking-wider text-zinc-500">Business Identity</h4>
                                <p className="font-serif italic text-sm text-[var(--accent)]">{businessName}</p>
                                <p className="text-zinc-400">Industry: {industry}</p>
                                <p className="font-mono text-zinc-500 text-[10px]">Slug: /{currentSlug}</p>
                            </div>

                            <div className="space-y-2.5 p-4 rounded-lg bg-zinc-950 border border-zinc-900">
                                <h4 className="font-semibold text-white uppercase text-[8px] tracking-wider text-zinc-500">AI Identity</h4>
                                <p className="font-semibold text-white">Name: {botName} ({personaName})</p>
                                <p className="text-zinc-400">Theme Color: <span className="font-mono uppercase text-[10px]">{primaryColor}</span></p>
                                <p className="text-zinc-500 truncate" title={greetingMessage}>Greeting: {greetingMessage}</p>
                            </div>
                        </div>

                        <div className="p-4 rounded-lg bg-zinc-950 border border-zinc-900 space-y-1">
                            <p className="font-semibold text-white">Seeded Knowledge Items: {seeds.length}</p>
                            <p className="text-[10px] text-zinc-500 leading-relaxed">
                                {seeds.length < 3 ? (
                                    <span className="text-red-400 font-semibold uppercase tracking-wider text-[8px]">Warning: We recommend seeding at least 3 items to optimize the initial AI answering experience.</span>
                                ) : (
                                    <span>Workspace seeds correctly satisfied.</span>
                                )}
                            </p>
                        </div>
                    </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-between items-center pt-6 border-t border-zinc-900">
                    {step > 1 ? (
                        <button
                            type="button"
                            onClick={prevStep}
                            disabled={submitting}
                            className="btn-glass py-3 px-6 flex items-center gap-1.5 uppercase font-semibold text-[10px] tracking-wider transition disabled:opacity-40"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Back
                        </button>
                    ) : (
                        <div />
                    )}

                    {step < 5 ? (
                        <button
                            type="button"
                            onClick={nextStep}
                            className="btn-primary py-3 px-6 flex items-center gap-1.5 uppercase font-semibold text-[10px] tracking-wider transition ml-auto"
                        >
                            Continue
                            <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={handleCompleteOnboarding}
                            disabled={submitting}
                            className="btn-primary py-3 px-8 flex items-center gap-2 uppercase font-semibold text-[10px] tracking-wider transition bg-gradient-to-r from-[#1E7A8A] to-[#0E566A] ml-auto disabled:opacity-40"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Activating channel...
                                </>
                            ) : (
                                <>
                                    Activate Bot Channel
                                    <CheckCircle className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
