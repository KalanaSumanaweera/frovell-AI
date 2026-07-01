import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getAIResponse, ChatMessage } from '@/lib/ai/getAIResponse';

export async function POST(req: NextRequest) {
    try {
        const { conversationId, message, source } = await req.json();

        if (!message || typeof message !== 'string') {
            return NextResponse.json({ error: 'Message content is required.' }, { status: 400 });
        }

        // 1. Resolve or Create Conversation
        let activeConversationId = conversationId;
        if (!activeConversationId) {
            const { data: convData, error: convError } = await supabase
                .from('conversations')
                .insert([{ source: source || 'website', status: 'active' }])
                .select('id')
                .single();

            if (convError) throw convError;
            activeConversationId = convData.id;
        }

        // Double check that conversation exists
        const { data: checkConv } = await supabase
            .from('conversations')
            .select('id')
            .eq('id', activeConversationId)
            .single();

        if (!checkConv) {
            const { data: convData, error: convError } = await supabase
                .from('conversations')
                .insert([{ id: activeConversationId || undefined, source: source || 'website', status: 'active' }])
                .select('id')
                .single();
            if (convError) throw convError;
            activeConversationId = convData.id;
        }

        // 2. Save User Message to Database
        const { error: userMsgError } = await supabase
            .from('messages')
            .insert([{ conversation_id: activeConversationId, role: 'user', content: message }]);

        if (userMsgError) throw userMsgError;

        // 3. Fetch Bot settings
        const { data: botSettings, error: settingsError } = await supabase
            .from('bot_settings')
            .select('*')
            .eq('id', '00000000-0000-0000-0000-000000000000')
            .single();

        if (settingsError) throw settingsError;

        // 4. Fetch Active Knowledge Items
        const { data: knowledgeItems, error: kbError } = await supabase
            .from('knowledge_items')
            .select('category, title, content, price')
            .eq('is_active', true);

        if (kbError) throw kbError;

        // 5. Construct System Prompt
        let knowledgeBlock = `=========================================\n`;
        knowledgeBlock += `FROVELL BUSINESS KNOWLEDGE BASE:\n`;
        knowledgeBlock += `=========================================\n`;

        const categories = ['service', 'product', 'faq', 'process', 'contact', 'policy'];
        categories.forEach((cat) => {
            const items = (knowledgeItems || []).filter((item) => item.category === cat);
            if (items.length > 0) {
                knowledgeBlock += `\nCATEGORY: ${cat.toUpperCase()}\n`;
                items.forEach((item) => {
                    knowledgeBlock += `  - ITEM: ${item.title}\n`;
                    if (item.price) {
                        knowledgeBlock += `    PRICE/PRICING: ${item.price}\n`;
                    }
                    knowledgeBlock += `    DETAILS: ${item.content}\n\n`;
                });
            }
        });

        const multilingualInstructions = `
=========================================
LANGUAGE & COMMUNICATION STYLE:
=========================================
Always respond in the same language and style the user writes in.
- If they write in Sinhala script, reply in Sinhala.
- If they write in Tamil, reply in Tamil.
- If they write in English, reply in English.
- If they write in Singlish (Sinhala words typed in English letters, e.g. "price eka kiyada?"), reply naturally in the same Singlish style — do not switch to formal English or formal Sinhala script unless the user does.
Keep responses natural and conversational, never sounding like a literal translation.
If unsure of the user's preferred language, default to a friendly mix similar to how Sri Lankan businesses naturally chat with customers.
`;

        const leadCaptureInstructions = `
=========================================
CRITICAL INSTRUCTIONS FOR LEAD CAPTURING:
=========================================
Frovell services can be purchased/retained or discussed via free consultations.
If the visitor shows buying intent, inquires how to book, asks for pricing quotes, or displays project specifications:
You must naturally ask them for:
1. Their Full Name
2. Their Contact details (WhatsApp Phone number or Email Address)
3. Their Specific Interest (e.g. SEO Campaign, Accounting software, Technical audit)

If you successfullly gather their particulars (even just Name + Contact info), you MUST construct a hidden XML lead tag at the VERY END of your final reply.
Format the XML EXACTLY as shown below:
<lead_captured>
  <name>Customer Name</name>
  <contact>Customer Contact details (Phone or Email)</contact>
  <interest>Brief description of client interest</interest>
  <notes>Contextual notes about their inquiry (e.g. they want custom ecommerce site, budget LKR 100k)</notes>
</lead_captured>

Rule: Do NOT output the XML tag until you have BOTH the Name and Contact detail.
Rule: Do NOT tell the visitor you are formatting an XML block. Keep this completely hidden inside your raw output.
Rule: Be warm, highly editorial, concise, and do not make up any Frovell facts not in the Knowledge Base above. If you don't know, suggest they talk to a human consultant.
`;

        const systemPrompt = `${botSettings.system_prompt_instructions}\n\n${multilingualInstructions}\n\n${knowledgeBlock}\n\n${leadCaptureInstructions}`;

        // 6. Fetch previous chat history
        const { data: dbHistory, error: historyError } = await supabase
            .from('messages')
            .select('role, content')
            .eq('conversation_id', activeConversationId)
            .order('created_at', { ascending: true })
            .limit(20);

        if (historyError) throw historyError;

        // Convert history to standard ChatMessage format
        const messageHistory: ChatMessage[] = (dbHistory || [])
            .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
            .map((msg) => ({
                role: msg.role as 'user' | 'assistant',
                content: msg.content,
            }));

        // If history empty due to sync delay, seed with current message
        if (messageHistory.length === 0) {
            messageHistory.push({ role: 'user', content: message });
        }

        // 7. Call AI via multi-provider fallback chain
        const { reply: replyText, providerUsed } = await getAIResponse(systemPrompt, messageHistory);

        // 8. Scan for Lead Capture Tag
        let finalReplyText = replyText;
        const leadMatch = replyText.match(/<lead_captured>([\s\S]*?)<\/lead_captured>/);

        if (leadMatch) {
            try {
                const leadBlock = leadMatch[1];
                const nameVal = leadBlock.match(/<name>([\s\S]*?)<\/name>/)?.[1]?.trim();
                const contactVal = leadBlock.match(/<contact>([\s\S]*?)<\/contact>/)?.[1]?.trim();
                const interestVal = leadBlock.match(/<interest>([\s\S]*?)<\/interest>/)?.[1]?.trim();
                const notesVal = leadBlock.match(/<notes>([\s\S]*?)<\/notes>/)?.[1]?.trim();

                if (nameVal && contactVal) {
                    const parsedLead = {
                        conversation_id: activeConversationId,
                        name: nameVal,
                        contact: contactVal,
                        interest: interestVal || 'Unspecified',
                        notes: notesVal || '',
                        status: 'new',
                    };

                    const { data: leadData, error: leadError } = await supabase
                        .from('leads')
                        .insert([parsedLead])
                        .select('id')
                        .single();

                    if (leadError) throw leadError;

                    if (leadData) {
                        const protocol = req.headers.get('x-forwarded-proto') || 'http';
                        const host = req.headers.get('host') || 'localhost:3000';
                        const notifyUrl = `${protocol}://${host}/api/leads/notify`;
                        fetch(notifyUrl, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ leadId: leadData.id }),
                        }).catch((err) => console.error('Failed to trigger email notification:', err));
                    }
                }
            } catch (leadParseErr) {
                console.error('Lead parsing/insert failed:', leadParseErr);
            }

            finalReplyText = replyText.replace(/<lead_captured>([\s\S]*?)<\/lead_captured>/, '').trim();
        }

        // 9. Save Assistant Response to Database (with provider tracking)
        const { error: assistantMsgError } = await supabase
            .from('messages')
            .insert([{
                conversation_id: activeConversationId,
                role: 'assistant',
                content: finalReplyText,
                provider_used: providerUsed,
            }]);

        if (assistantMsgError) throw assistantMsgError;

        // 10. Return response
        return NextResponse.json({
            conversationId: activeConversationId,
            reply: finalReplyText,
            providerUsed,
        });
    } catch (err: any) {
        console.error('Chat API Error:', err);
        return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
    }
}
