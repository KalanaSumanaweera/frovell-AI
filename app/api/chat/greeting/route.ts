import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAIResponse } from '@/lib/ai/getAIResponse';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

export async function POST(req: NextRequest) {
    try {
        const { slug, conversation_id, context_ref } = await req.json();

        if (!slug || !conversation_id || !context_ref) {
            return NextResponse.json({ error: 'Missing required parameters.' }, { status: 400 });
        }

        const cleanSlug = slug.toLowerCase().trim();
        const cleanRef = context_ref.substring(0, 200).trim();

        if (!cleanRef) {
            return NextResponse.json({ error: 'Empty context reference.' }, { status: 400 });
        }

        // 1. Resolve Tenant Info
        const { data: tenant, error: tenantErr } = await supabaseAdmin
            .from('tenants')
            .select('id, business_name, status')
            .eq('slug', cleanSlug)
            .single();

        if (tenantErr || !tenant) {
            return NextResponse.json({ error: 'Workspace tenant not found.' }, { status: 404 });
        }

        if (tenant.status !== 'active') {
            return NextResponse.json({ error: 'Tenant workspace is inactive.' }, { status: 403 });
        }

        const tenantId = tenant.id;

        // 2. Security Check: Verify conversation belongs to this tenant
        const { data: conversation, error: convErr } = await supabaseAdmin
            .from('conversations')
            .select('id, context_greeting')
            .eq('id', conversation_id)
            .eq('tenant_id', tenantId)
            .maybeSingle();

        if (convErr || !conversation) {
            return NextResponse.json({ error: 'Conversation secure verification failed.' }, { status: 403 });
        }

        // 3. Fetch bot_settings settings
        const { data: botSettings, error: botErr } = await supabaseAdmin
            .from('bot_settings')
            .select('bot_name, persona_name, greeting_message')
            .eq('tenant_id', tenantId)
            .single();

        const botName = botSettings?.bot_name || 'Frovell AI';
        const personaName = botSettings?.persona_name || 'Vela';
        const defaultGreeting = botSettings?.greeting_message || 'Hi there! How can I help you today? 😊';

        // Fast path: if greeting already populated, return it directly
        if (conversation.context_greeting) {
            return NextResponse.json({ greeting: conversation.context_greeting, conversation_id });
        }

        // 4. Fetch Active Knowledge Items
        const { data: knowledgeItems } = await supabaseAdmin
            .from('knowledge_items')
            .select('category, title, content, price')
            .eq('tenant_id', tenantId)
            .eq('is_active', true);

        // Group knowledge base items by category (mimicking buildSystemPrompt formatting)
        let kbContent = '';
        if (knowledgeItems && knowledgeItems.length > 0) {
            const categories = ['service', 'product', 'faq', 'process', 'contact', 'policy'];
            categories.forEach((cat) => {
                const items = knowledgeItems.filter((i) => i.category === cat);
                if (items.length > 0) {
                    kbContent += `\nCATEGORY: ${cat.toUpperCase()}\n`;
                    items.forEach((item) => {
                        kbContent += `  - TITLE: ${item.title}\n`;
                        if (item.price) {
                            kbContent += `    PRICING: ${item.price}\n`;
                        }
                        kbContent += `    FACT DETAILS: ${item.content}\n\n`;
                    });
                }
            });
        }

        // 5. Construct customized greeting system instructions
        const systemPrompt = `You are "${personaName}" from "${tenant.business_name}".
A customer has just arrived via a link specifically about:
'${cleanRef}'

Generate ONE short, friendly, specific opening message (maximum 2 sentences).
The message must:
— Reference what they came for (the context above) directly and naturally
— Invite them to ask questions or take the next step
— Sound like a real human team member, not a robot
— Use a casual friendly tone with one emoji maximum
— NOT say 'How can I help you today' generically
— NOT be longer than 2 sentences

Here is what you know about ${tenant.business_name} for context:
${kbContent || '(No specific business details loaded.)'}

Reply with ONLY the opening message. Nothing else.`;

        // 6. Call AI Multi-Provider Fallback Chain
        let aiGreeting = '';
        let aiProvider: string | undefined = undefined;
        let aiModel: string | undefined = undefined;

        try {
            const { reply, providerUsed, modelUsed } = await getAIResponse(systemPrompt, []);
            aiGreeting = reply?.trim() || '';
            aiProvider = providerUsed;
            aiModel = modelUsed;
        } catch (aiErr) {
            console.error('Greeting AI generation failed, using standard fallback:', aiErr);
        }

        // If generation returned empty or failed entirely, fall back to default greeting
        const finalGreeting = aiGreeting || defaultGreeting;

        // 7. Save custom greeting to conversations table
        await supabaseAdmin
            .from('conversations')
            .update({ context_greeting: finalGreeting })
            .eq('id', conversation_id);

        // 8. Insert validation log as assistant message
        await supabaseAdmin
            .from('messages')
            .insert({
                conversation_id,
                role: 'assistant',
                content: finalGreeting,
                provider_used: aiProvider || null,
                model_used: aiModel || null
            });

        // 9. Return result output
        return NextResponse.json({ greeting: finalGreeting, conversation_id });
    } catch (e: any) {
        console.error('Error generating contextual greeting:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
