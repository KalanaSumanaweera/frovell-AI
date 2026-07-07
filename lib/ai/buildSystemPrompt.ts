interface BotSettings {
    bot_name?: string;
    persona_name?: string;
    greeting_message?: string;
    system_prompt_instructions?: string;
}

interface KnowledgeItem {
    category: string;
    title: string;
    content: string;
    price: string | null;
}

interface LeadContext {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    interest?: string | null;
}

export function buildSystemPrompt(
    botSettings: BotSettings,
    knowledgeItems: KnowledgeItem[],
    leadContext?: LeadContext | null,
    contextRef?: string | null
): string {
    const botName = botSettings.bot_name || 'Frovell AI';
    const personaName = botSettings.persona_name || 'Vela';

    // 1. Persona and identity instructions
    let prompt = `=========================================\n`;
    prompt += `BOT IDENTITY & PERSONA:\n`;
    prompt += `=========================================\n`;
    prompt += `You are an AI assistant named "${botName}" (Persona: "${personaName}").\n`;
    if (botSettings.system_prompt_instructions) {
        prompt += `${botSettings.system_prompt_instructions}\n`;
    }
    prompt += `\n`;

    // Contextual Deep Link Injection
    if (contextRef) {
        prompt += `=========================================\n`;
        prompt += `CONTEXT DEEP LINK REFERENCE:\n`;
        prompt += `=========================================\n`;
        prompt += `CONTEXT: This user arrived specifically interested in: '${contextRef}'.\n`;
        prompt += `Prioritize information about this topic throughout the conversation.\n`;
        prompt += `If they ask about something unrelated, answer it, but naturally bring them back to this topic when relevant.\n`;
        prompt += `\n`;
    }

    // 2. Lead Context integration
    prompt += `=========================================\n`;
    prompt += `VISITOR LEAD CONTEXT:\n`;
    prompt += `=========================================\n`;
    if (leadContext && leadContext.name && (leadContext.phone || leadContext.email)) {
        prompt += `You are conversing with a known lead:\n`;
        prompt += `  - Name: ${leadContext.name}\n`;
        if (leadContext.phone) prompt += `  - Phone: ${leadContext.phone}\n`;
        if (leadContext.email) prompt += `  - Email: ${leadContext.email}\n`;
        if (leadContext.interest) prompt += `  - Stated Interest: ${leadContext.interest}\n`;
        prompt += `Rule: Their details are ALREADY CAPTURED. Do NOT ask them for their name, phone, or email again.\n`;
    } else {
        prompt += `visitor details are NOT captured yet.\n`;
        prompt += `Rule: If the visitor shows buying intent, asks for quotes, booking instructions, or pricing details:\n`;
        prompt += `Naturally ask them for:\n`;
        prompt += `  1. Their Full Name\n`;
        prompt += `  2. Their Contact detail (WhatsApp number or Email Address)\n`;
        prompt += `  3. Their Specific Interest\n`;
        prompt += `Construct the hidden XML tag only after you have gathered BOTH the Name and Contact detail.\n`;
    }
    prompt += `\n`;

    // 3. Knowledge Base structuring
    prompt += `=========================================\n`;
    prompt += `KNOWLEDGE BASE CATEGORIES:\n`;
    prompt += `=========================================\n`;

    const categories = ['service', 'product', 'faq', 'process', 'contact', 'policy'];
    let kbContentCount = 0;

    categories.forEach((cat) => {
        const items = knowledgeItems.filter((i) => i.category === cat);
        if (items.length > 0) {
            kbContentCount += items.length;
            prompt += `\nCATEGORY: ${cat.toUpperCase()}\n`;
            items.forEach((item) => {
                prompt += `  - TITLE: ${item.title}\n`;
                if (item.price) {
                    prompt += `    PRICING: ${item.price}\n`;
                }
                prompt += `    FACT DETAILS: ${item.content}\n\n`;
            });
        }
    });

    if (kbContentCount === 0) {
        prompt += `(No specific business details loaded. Answer general company queries helper-style.)\n`;
    }
    prompt += `\n`;

    // 4. Multilingual and Style rules
    prompt += `=========================================\n`;
    prompt += `LANGUAGE & COMMUNICATION STYLE:\n`;
    prompt += `=========================================\n`;
    prompt += `Always respond in the same language and style that the user writes in.\n`;
    prompt += `- If they write in Sinhala script, reply in Sinhala.\n`;
    prompt += `- If they write in Tamil, reply in Tamil.\n`;
    prompt += `- If they write in English, reply in English.\n`;
    prompt += `- If they write in Singlish (Sinhala words typed in English transliteration, e.g. "ganana kiyada?", "price eka"), reply naturally in the same Singlish style.\n`;
    prompt += `Keep responses friendly, elegant, editorial, and concise. Never output markdown links or placeholders. Avoid robotic phrasing.\n`;
    prompt += `\n`;

    // 5. Lead Capture XML instruction
    prompt += `=========================================\n`;
    prompt += `CRITICAL UNDERGROUND LEAD SPECIFICATION:\n`;
    prompt += `=========================================\n`;
    prompt += `When they provide Name + Contact details (Phone or Email), append the following XML format tag at the very end of your message.\n`;
    prompt += `Do not mention this tags format to the user, keep it completely hidden.\n`;
    prompt += `<lead_captured>\n`;
    prompt += `  <name>Full Name</name>\n`;
    prompt += `  <contact>WhatsApp Phone or Email</contact>\n`;
    prompt += `  <interest>Stated Service/Product Interest</interest>\n`;
    prompt += `  <notes>Brief bullet point notes on specific user inquiry context</notes>\n`;
    prompt += `</lead_captured>\n`;

    return prompt;
}
