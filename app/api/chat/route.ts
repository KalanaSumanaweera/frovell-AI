import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAIResponse, ChatMessage } from '@/lib/ai/getAIResponse';
import { buildSystemPrompt } from '@/lib/ai/buildSystemPrompt';

// Create a Supabase admin client to run background tasks with service role permissions
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

// Phone number normalization helper
function normalizePhone(phone: string): string {
    let cleaned = phone.replace(/[^0-9+]/g, '');
    if (cleaned.startsWith('07') && cleaned.length === 10) {
        cleaned = '+94' + cleaned.substring(1);
    } else if (cleaned.startsWith('7') && cleaned.length === 9) {
        cleaned = '+94' + cleaned;
    } else if (cleaned.startsWith('947') && cleaned.length === 11) {
        cleaned = '+' + cleaned;
    }
    return cleaned;
}

export async function POST(req: NextRequest) {
    try {
        const { slug, message, visitorToken, source } = await req.json();

        if (!slug) {
            return NextResponse.json({ error: 'Tenant business slug is required.' }, { status: 400 });
        }
        if (!message || typeof message !== 'string') {
            return NextResponse.json({ error: 'Message content is required.' }, { status: 400 });
        }
        if (!visitorToken) {
            return NextResponse.json({ error: 'Visitor token tracker is required.' }, { status: 400 });
        }

        // 1. Resolve Tenant Info
        const { data: tenant, error: tenantErr } = await supabaseAdmin
            .from('tenants')
            .select('id, business_name, status, slug')
            .eq('slug', slug.toLowerCase().trim())
            .single();

        if (tenantErr || !tenant) {
            return NextResponse.json({ error: 'Workspace business slug not found.' }, { status: 404 });
        }

        if (tenant.status !== 'active') {
            return NextResponse.json({
                error: `This chat service is currently ${tenant.status === 'suspended' ? 'suspended' : 'inactive'}. Please contact support.`
            }, { status: 403 });
        }

        const tenantId = tenant.id;

        // 2. Resolve or Create Conversation
        // Look back up to 24 hours ago for an active conversation containing this visitor token and tenant
        const timeLimit = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        let { data: conversation, error: convFetchErr } = await supabaseAdmin
            .from('conversations')
            .select('id, context_ref')
            .eq('tenant_id', tenantId)
            .eq('visitor_token', visitorToken)
            .eq('status', 'active')
            .gt('started_at', timeLimit)
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        let conversationId = conversation?.id;
        let contextRef = conversation?.context_ref || null;

        if (!conversationId) {
            const { data: newConv, error: convCreateErr } = await supabaseAdmin
                .from('conversations')
                .insert({
                    tenant_id: tenantId,
                    visitor_token: visitorToken,
                    source: source || 'website',
                    status: 'active'
                })
                .select('id, context_ref')
                .single();

            if (convCreateErr || !newConv) {
                throw new Error(`Failed to initialize chatting logs: ${convCreateErr?.message}`);
            }
            conversationId = newConv.id;
            contextRef = newConv.context_ref || null;
        }

        // 3. Save User Input to messages Table
        const { error: userMsgErr } = await supabaseAdmin
            .from('messages')
            .insert({
                conversation_id: conversationId,
                role: 'user',
                content: message
            });

        if (userMsgErr) throw userMsgErr;

        // 4. Resolve Lead Context (if any)
        // Check if there is already a captured lead for this tenant & visitor token
        const { data: existingLead } = await supabaseAdmin
            .from('leads')
            .select('name, phone, email, interest')
            .eq('tenant_id', tenantId)
            .eq('visitor_token', visitorToken)
            .maybeSingle();

        // 5. Gather Bot Settings and Knowledge Items
        const { data: botSettings } = await supabaseAdmin
            .from('bot_settings')
            .select('*')
            .eq('tenant_id', tenantId)
            .maybeSingle();

        const activeSettings = botSettings || {
            bot_name: 'Frovell AI',
            persona_name: 'Vela',
            greeting_message: 'Hi there! How can I help you today? 😊',
            system_prompt_instructions: 'You are a professional Frovell assistant.'
        };

        const { data: knowledgeItems } = await supabaseAdmin
            .from('knowledge_items')
            .select('category, title, content, price')
            .eq('tenant_id', tenantId)
            .eq('is_active', true);

        // 6. Build the Persona-based prompt
        const systemPrompt = buildSystemPrompt(activeSettings, knowledgeItems || [], existingLead, contextRef);

        // 7. Pull recent dialogue history
        const { data: chatLogs } = await supabaseAdmin
            .from('messages')
            .select('role, content')
            .eq('conversation_id', conversationId)
            .order('created_at', { ascending: true })
            .limit(20);

        const history: ChatMessage[] = (chatLogs || [])
            .filter(log => log.role === 'user' || log.role === 'assistant')
            .map(log => ({
                role: log.role as 'user' | 'assistant',
                content: log.content
            }));

        // If history sync had minor lag, ensure user's current message is present
        if (history.length === 0) {
            history.push({ role: 'user', content: message });
        }

        // 8. Contact AI Fallback Stack
        const { reply: rawReply, providerUsed, modelUsed } = await getAIResponse(systemPrompt, history);

        // Guard: Never save empty content to the database
        if (!rawReply || rawReply.trim() === '') {
            console.error('[Chat API] AI returned empty reply. Aborting message save.');
            return NextResponse.json({ error: 'AI provider returned an empty response.' }, { status: 502 });
        }

        // 9. Scan for lead capture tags
        let finalReply = rawReply;
        const leadTagMatch = rawReply.match(/<lead_captured>([\s\S]*?)<\/lead_captured>/);

        if (leadTagMatch) {
            const rawTagContent = leadTagMatch[1];
            const nameVal = rawTagContent.match(/<name>([\s\S]*?)<\/name>/)?.[1]?.trim();
            const contactVal = rawTagContent.match(/<contact>([\s\S]*?)<\/contact>/)?.[1]?.trim();
            const interestVal = rawTagContent.match(/<interest>([\s\S]*?)<\/interest>/)?.[1]?.trim();
            const notesVal = rawTagContent.match(/<notes>([\s\S]*?)<\/notes>/)?.[1]?.trim();

            if (nameVal && contactVal) {
                const isEmail = contactVal.includes('@');
                const cleanPhone = isEmail ? null : normalizePhone(contactVal);
                const cleanEmail = isEmail ? contactVal.toLowerCase().trim() : null;

                const leadPayload: any = {
                    tenant_id: tenantId,
                    name: nameVal,
                    notes: notesVal || '',
                    interest: interestVal || 'Unspecified',
                    status: 'new',
                    visitor_token: visitorToken,
                    updated_at: new Date().toISOString()
                };

                if (cleanPhone) leadPayload.phone = cleanPhone;
                if (cleanEmail) leadPayload.email = cleanEmail;

                try {
                    let leadResultId: string | null = null;

                    if (cleanPhone) {
                        // Upsert on UNIQUE conflict (tenant_id, phone)
                        const { data: upsData, error: upsErr } = await supabaseAdmin
                            .from('leads')
                            .upsert(leadPayload, { onConflict: 'tenant_id,phone' })
                            .select('id')
                            .single();

                        if (upsErr) throw upsErr;
                        if (upsData) leadResultId = upsData.id;
                    } else if (cleanEmail) {
                        // Find by email if exists, else insert
                        const { data: searchEmail } = await supabaseAdmin
                            .from('leads')
                            .select('id')
                            .eq('tenant_id', tenantId)
                            .eq('email', cleanEmail)
                            .maybeSingle();

                        if (searchEmail) {
                            const { data: updData, error: updErr } = await supabaseAdmin
                                .from('leads')
                                .update(leadPayload)
                                .eq('id', searchEmail.id)
                                .select('id')
                                .single();
                            if (updErr) throw updErr;
                            if (updData) leadResultId = updData.id;
                        } else {
                            const { data: insData, error: insErr } = await supabaseAdmin
                                .from('leads')
                                .insert(leadPayload)
                                .select('id')
                                .single();
                            if (insErr) throw insErr;
                            if (insData) leadResultId = insData.id;
                        }
                    }

                    // Trigger notification trigger API route
                    if (leadResultId) {
                        const protocol = req.headers.get('x-forwarded-proto') || 'http';
                        const host = req.headers.get('host') || 'localhost:3000';
                        const notifyUrl = `${protocol}://${host}/api/leads/notify`;

                        fetch(notifyUrl, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ leadId: leadResultId })
                        }).catch(e => console.error('Enotify triggering failed:', e));
                    }
                } catch (leadError) {
                    console.error('[AI Fallback] Failed to store/upsert captured lead in DB:', leadError);
                }
            }

            // Strip the XML tag block from final customer-facing reply
            finalReply = rawReply.replace(/<lead_captured>[\s\S]*?<\/lead_captured>/, '').trim();

            // Guard: if stripping XML leaves an empty string, use a safe default
            if (!finalReply) {
                finalReply = "Thank you! I've captured your details and our team will be in touch shortly.";
            }
        }

        // 10. Record Assistant Response to messages Table
        const { error: assistantMsgErr } = await supabaseAdmin
            .from('messages')
            .insert({
                conversation_id: conversationId,
                role: 'assistant',
                content: finalReply,
                provider_used: providerUsed,
                model_used: modelUsed
            });

        if (assistantMsgErr) throw assistantMsgErr;

        return NextResponse.json({
            conversationId,
            reply: finalReply,
            providerUsed,
            modelUsed
        });
    } catch (err: any) {
        console.error('[Chat API Error]:', err);
        return NextResponse.json({ error: err.message || 'Internal server error.' }, { status: 500 });
    }
}
