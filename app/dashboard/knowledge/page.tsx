'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
    Plus,
    Edit3,
    Trash2,
    Eye,
    EyeOff,
    HelpCircle,
    Briefcase,
    DollarSign,
    FileText,
    MapPin,
    Bookmark,
    CheckCircle,
    X
} from 'lucide-react';

interface KnowledgeItem {
    id: string;
    category: 'service' | 'product' | 'faq' | 'process' | 'contact' | 'policy';
    title: string;
    content: string;
    price: string | null;
    display_order: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

const CATEGORIES = [
    { value: 'service', label: 'Services', icon: Briefcase },
    { value: 'product', label: 'Products', icon: DollarSign },
    { value: 'faq', label: 'FAQs', icon: HelpCircle },
    { value: 'process', label: 'Process/Method', icon: FileText },
    { value: 'contact', label: 'Contact/Location', icon: MapPin },
    { value: 'policy', label: 'Policies/Disclaimers', icon: Bookmark },
];

export default function KnowledgeBasePage() {
    const [items, setItems] = useState<KnowledgeItem[]>([]);
    const [tenantId, setTenantId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeCategory, setActiveCategory] = useState<string>('all');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Form State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formCategory, setFormCategory] = useState<KnowledgeItem['category']>('service');
    const [formTitle, setFormTitle] = useState('');
    const [formContent, setFormContent] = useState('');
    const [formPrice, setFormPrice] = useState('');
    const [formDisplayOrder, setFormDisplayOrder] = useState(0);
    const [formIsActive, setFormIsActive] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const init = async () => {
            await fetchTenant();
            await fetchItems();
        };
        init();
    }, []);

    const fetchTenant = async () => {
        try {
            const { data } = await supabase.from('tenant_users').select('tenant_id').maybeSingle();
            if (data?.tenant_id) {
                setTenantId(data.tenant_id);
            }
        } catch (e) {
            console.error('Error fetching tenant role mapping:', e);
        }
    };

    const fetchItems = async () => {
        setLoading(true);
        setError(null);
        try {
            const { data, error: dbError } = await supabase
                .from('knowledge_items')
                .select('*')
                .order('category')
                .order('display_order', { ascending: true });

            if (dbError) throw dbError;
            setItems(data || []);
        } catch (err: any) {
            console.error(err);
            setError('Failed to fetch knowledge items. Let\'s try reloading.');
        } finally {
            setLoading(false);
        }
    };

    const openAddModal = () => {
        setEditingId(null);
        setFormCategory('service');
        setFormTitle('');
        setFormContent('');
        setFormPrice('');
        setFormDisplayOrder(0);
        setFormIsActive(true);
        setIsModalOpen(true);
    };

    const openEditModal = (item: KnowledgeItem) => {
        setEditingId(item.id);
        setFormCategory(item.category);
        setFormTitle(item.title);
        setFormContent(item.content);
        setFormPrice(item.price || '');
        setFormDisplayOrder(item.display_order);
        setFormIsActive(item.is_active);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setEditingId(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        setSuccess(null);

        const payload: any = {
            category: formCategory,
            title: formTitle,
            content: formContent,
            price: formPrice || null,
            display_order: Number(formDisplayOrder),
            is_active: formIsActive,
            updated_at: new Date().toISOString()
        };

        try {
            if (editingId) {
                // Edit Item
                const { error: dbError } = await supabase
                    .from('knowledge_items')
                    .update(payload)
                    .eq('id', editingId);

                if (dbError) throw dbError;
                setSuccess('Knowledge item updated successfully.');
            } else {
                // Add Item
                if (!tenantId) {
                    throw new Error('Tenant user identification missing. Please sign in again.');
                }
                payload.tenant_id = tenantId;
                const { error: dbError } = await supabase
                    .from('knowledge_items')
                    .insert([payload]);

                if (dbError) throw dbError;
                setSuccess('Knowledge item created successfully.');
            }

            await fetchItems();
            setIsModalOpen(false);
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'An error occurred while saving the item.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this knowledge item? This cannot be undone.')) {
            return;
        }

        setLoading(true);
        setError(null);
        setSuccess(null);
        try {
            const { error: dbError } = await supabase
                .from('knowledge_items')
                .delete()
                .eq('id', id);

            if (dbError) throw dbError;
            setSuccess('Knowledge item deleted.');
            await fetchItems();
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to delete the item.');
        } finally {
            setLoading(false);
        }
    };

    const toggleActiveStatus = async (item: KnowledgeItem) => {
        setError(null);
        try {
            const { error: dbError } = await supabase
                .from('knowledge_items')
                .update({ is_active: !item.is_active, updated_at: new Date().toISOString() })
                .eq('id', item.id);

            if (dbError) throw dbError;
            setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_active: !i.is_active } : i));
        } catch (err: any) {
            console.error(err);
            setError('Failed to update status.');
        }
    };

    // Filter items
    const filteredItems = activeCategory === 'all'
        ? items
        : items.filter(item => item.category === activeCategory);

    return (
        <div className="space-y-6">
            {/* Action Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <p className="overline-label">Knowledge Repository</p>
                    <p className="text-[var(--text-3)] text-xs mt-1">
                        Train the AI bot by adding custom business instructions, products, and pricings.
                    </p>
                </div>
                <button
                    onClick={openAddModal}
                    className="btn-primary flex items-center gap-2 py-3 px-6 text-xs"
                >
                    <Plus size={14} />
                    Add Knowledge Item
                </button>
            </div>

            {/* Notifications */}
            {error && (
                <div className="p-4 rounded-lg bg-red-950/20 border border-red-500/30 text-red-300 text-xs font-sans tracking-wide leading-relaxed">
                    {error}
                </div>
            )}
            {success && (
                <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-xs font-sans tracking-wide leading-relaxed flex items-center justify-between">
                    <span>{success}</span>
                    <button onClick={() => setSuccess(null)} className="text-emerald-400 hover:text-white">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap gap-2 pb-2 border-b border-[var(--border)] overflow-x-auto">
                <button
                    onClick={() => setActiveCategory('all')}
                    className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-wider font-semibold transition ${activeCategory === 'all'
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--glass)] hover:bg-[var(--glass-b)] text-[var(--text-2)] hover:text-white border border-[var(--border)]'
                        }`}
                >
                    All Items ({items.length})
                </button>
                {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const count = items.filter(item => item.category === cat.value).length;
                    return (
                        <button
                            key={cat.value}
                            onClick={() => setActiveCategory(cat.value)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-full text-[11px] uppercase tracking-wider font-semibold transition ${activeCategory === cat.value
                                ? 'bg-[var(--accent)] text-white'
                                : 'bg-[var(--glass)] hover:bg-[var(--glass-b)] text-[var(--text-2)] hover:text-white border border-[var(--border)]'
                                }`}
                        >
                            <Icon size={12} />
                            {cat.label} ({count})
                        </button>
                    );
                })}
            </div>

            {/* Knowledge Base Table */}
            {loading ? (
                <div className="py-20 text-center text-[var(--text-3)] font-sans text-xs flex flex-col items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    <span>Polling Knowledge Base...</span>
                </div>
            ) : filteredItems.length === 0 ? (
                <div className="py-20 border border-dashed border-[var(--border)] rounded-xl text-center text-[var(--text-2)] font-sans text-xs">
                    No knowledge items found in matches. Click Add Knowledge Item to seed details.
                </div>
            ) : (
                <div className="premium-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--border)] bg-[var(--bg-2)] uppercase text-[10px] tracking-[0.14em] text-[var(--text-3)] font-semibold select-none">
                                    <th className="px-6 py-4">Title / Info</th>
                                    <th className="px-6 py-4">Category</th>
                                    <th className="px-6 py-4">Price</th>
                                    <th className="px-6 py-4">Order</th>
                                    <th className="px-6 py-4 text-center">Status</th>
                                    <th className="px-6 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)] text-xs font-sans text-[var(--text-2)]">
                                {filteredItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-[var(--glass)] transition duration-200">
                                        <td className="px-6 py-4 max-w-[320px]">
                                            <div className="font-medium text-[var(--text-1)] truncate">{item.title}</div>
                                            <div className="text-[9px] text-[var(--text-3)] truncate mt-1">{item.content}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="uppercase text-[9px] tracking-wider text-[var(--accent)] bg-[var(--accent-dim)] px-2 py-1 rounded">
                                                {item.category}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 font-mono text-[var(--text-1)]">
                                            {item.price ? item.price : '-'}
                                        </td>
                                        <td className="px-6 py-4 font-mono text-[var(--text-3)]">
                                            {item.display_order}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-center">
                                                <button
                                                    onClick={() => toggleActiveStatus(item)}
                                                    className={`flex items-center gap-1 transition ${item.is_active
                                                        ? 'text-emerald-400 hover:text-emerald-500'
                                                        : 'text-zinc-650 hover:text-white'
                                                        }`}
                                                    title={item.is_active ? 'Mark inactive' : 'Mark active'}
                                                >
                                                    {item.is_active ? <Eye size={16} /> : <EyeOff size={16} />}
                                                    <span className="text-[9px] uppercase tracking-wider font-semibold">
                                                        {item.is_active ? 'Active' : 'Muted'}
                                                    </span>
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-3">
                                                <button
                                                    onClick={() => openEditModal(item)}
                                                    className="text-[var(--text-3)] hover:text-[var(--accent)] transition"
                                                    title="Edit"
                                                >
                                                    <Edit3 size={15} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(item.id)}
                                                    className="text-[var(--text-3)] hover:text-red-400 transition"
                                                    title="Delete"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Editor Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[990] flex items-center justify-center p-4">
                    <div className="w-full max-w-[550px] bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl p-6 relative animate-fade-up">
                        <button
                            onClick={handleCloseModal}
                            className="absolute top-4 right-4 text-[var(--text-3)] hover:text-white"
                        >
                            <X size={18} />
                        </button>

                        <div className="mb-6">
                            <h2 className="font-serif text-2xl text-[var(--text-1)] italic">
                                {editingId ? 'Edit Knowledge Item' : 'New Knowledge Item'}
                            </h2>
                            <p className="font-sans text-[10px] uppercase tracking-wider text-[var(--accent)] mt-1">
                                Frovell Information Seeds
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4 font-sans text-xs">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Category
                                    </label>
                                    <select
                                        value={formCategory}
                                        onChange={(e) => setFormCategory(e.target.value as KnowledgeItem['category'])}
                                        className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                    >
                                        {CATEGORIES.map(cat => (
                                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-2">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Pricing / Cost label (optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={formPrice}
                                        placeholder="e.g. LKR 40,000 / Starting"
                                        onChange={(e) => setFormPrice(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Title
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Growth Marketing Campaign"
                                    value={formTitle}
                                    onChange={(e) => setFormTitle(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                    Content (Body Details to train AI context)
                                </label>
                                <textarea
                                    required
                                    rows={6}
                                    placeholder="Insert exact facts, details, processes, or answers to queries about this item here..."
                                    value={formContent}
                                    onChange={(e) => setFormContent(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs resize-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4 items-center">
                                <div className="space-y-2">
                                    <label className="block text-[10px] uppercase tracking-wider text-[var(--text-3)] font-semibold">
                                        Display Order (Sorting weight)
                                    </label>
                                    <input
                                        type="number"
                                        value={formDisplayOrder}
                                        onChange={(e) => setFormDisplayOrder(Number(e.target.value))}
                                        className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[var(--text-1)] focus:border-[var(--accent)] focus:outline-none transition text-xs"
                                    />
                                </div>

                                <div className="flex items-center gap-2 mt-4 select-none">
                                    <input
                                        id="modal-isActive"
                                        type="checkbox"
                                        checked={formIsActive}
                                        onChange={(e) => setFormIsActive(e.target.checked)}
                                        className="w-4 h-4 accent-[var(--accent)] rounded border-[var(--border)] bg-[var(--bg)]"
                                    />
                                    <label
                                        htmlFor="modal-isActive"
                                        className="text-[10px] uppercase tracking-wider text-[var(--text-2)] font-semibold cursor-pointer"
                                    >
                                        Active in Bot Training
                                    </label>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    className="btn-glass px-4 py-2 text-[10px]"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="btn-primary px-6 py-2 text-[10px]"
                                >
                                    {submitting ? 'Saving changes...' : 'Save Item'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
