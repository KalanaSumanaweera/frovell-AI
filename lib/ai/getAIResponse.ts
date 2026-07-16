export interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
}

const TIMEOUT_MS = 12000; // 12 seconds per provider

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(id);
        return response;
    } catch (err) {
        clearTimeout(id);
        throw err;
    }
}

/**
 * Normalizes history format to Google Gemini parts structure
 */
function toGeminiHistory(history: ChatMessage[]) {
    // Gemini roles: user, model
    const mapped = history
        .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
        .map((msg) => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }],
        }));

    // Must start with user and alternate
    if (mapped[0]?.role === 'model') {
        mapped.shift();
    }
    return mapped;
}

/**
 * Normalizes history format to OpenAI/DeepSeek/Claude standard structure
 */
function toStandardHistory(history: ChatMessage[]) {
    return history
        .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
        .map((msg) => ({
            role: msg.role === 'assistant' ? 'assistant' as const : 'user' as const,
            content: msg.content,
        }));
}

/**
 * Sequential multi-provider fallback AI fetch mechanism
 */
export async function getAIResponse(
    systemPrompt: string,
    messageHistory: ChatMessage[]
): Promise<{ reply: string; providerUsed: string; modelUsed: string }> {
    const geminiApiKey = process.env.GEMINI_API_KEY || '';
    const deepseekApiKey = process.env.DEEPSEEK_API_KEY || '';
    const anthropicApiKey = process.env.ANTHROPIC_API_KEY || '';

    // 1. Google Gemini Models Fallback List (Ordered by priority)
    const GEMINI_MODELS = [
        'gemini-3.5-flash',
        'gemini-3.1-pro-preview',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-2.5-pro',
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gemini-2.5-flash-lite'
    ];

    if (geminiApiKey && geminiApiKey !== 'your-gemini-key-here') {
        const geminiHistory = toGeminiHistory(messageHistory);

        for (const modelId of GEMINI_MODELS) {
            try {
                console.log(`[AI Fallback] Attempting Google Gemini (Model: ${modelId})...`);

                const response = await fetchWithTimeout(
                    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${geminiApiKey}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: geminiHistory,
                            systemInstruction: {
                                parts: [{ text: systemPrompt }]
                            },
                            generationConfig: {
                                maxOutputTokens: 1500,
                                temperature: 0.7,
                            }
                        })
                    },
                    TIMEOUT_MS
                );

                if (!response.ok) {
                    const errText = await response.text();
                    throw new Error(`HTTP Status ${response.status} - ${errText}`);
                }

                const data = await response.json();
                const textReply = data.candidates?.[0]?.content?.parts?.[0]?.text;
                if (textReply) {
                    console.log(`[AI Fallback] Google Gemini (${modelId}) call succeeded!`);
                    return { reply: textReply, providerUsed: 'gemini', modelUsed: modelId };
                }
                throw new Error('Gemini API returned empty candidate response content.');
            } catch (geminiErr: any) {
                console.error(`[AI Fallback] Gemini (${modelId}) call failed:`, geminiErr.message || geminiErr);
                // Continue to next model in the fallback chain
            }
        }
    } else {
        console.warn(`[AI Fallback] Gemini API Key not configured or placeholder.`);
    }

    // 2. DeepSeek (Backup 1)
    if (deepseekApiKey && deepseekApiKey !== 'your-deepseek-key-here') {
        try {
            console.log(`[AI Fallback] Attempting DeepSeek (Model: deepseek-v4-pro)...`);
            const deepseekHistory = toStandardHistory(messageHistory);
            const messagesPayload = [
                { role: 'system', content: systemPrompt },
                ...deepseekHistory
            ];

            const response = await fetchWithTimeout(
                'https://api.deepseek.com/chat/completions',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${deepseekApiKey}`
                    },
                    body: JSON.stringify({
                        model: 'deepseek-v4-pro',
                        messages: messagesPayload,
                        max_tokens: 1500,
                        temperature: 0.7,
                    })
                },
                TIMEOUT_MS
            );

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`HTTP Status ${response.status} - ${errText}`);
            }

            const data = await response.json();
            const textReply = data.choices?.[0]?.message?.content;
            if (textReply) {
                console.log(`[AI Fallback] DeepSeek call succeeded!`);
                return { reply: textReply, providerUsed: 'deepseek', modelUsed: 'deepseek-v4-pro' };
            }
            throw new Error('DeepSeek API returned empty choice content.');
        } catch (deepseekErr: any) {
            console.error(`[AI Fallback] DeepSeek call failed:`, deepseekErr.message || deepseekErr);
        }
    } else {
        console.warn(`[AI Fallback] DeepSeek API Key not configured or placeholder.`);
    }

    // 3. Anthropic Claude (Backup 2 - Optional)
    if (anthropicApiKey && anthropicApiKey !== 'your-anthropic-key-here') {
        try {
            console.log(`[AI Fallback] Attempting Anthropic Claude (Model: claude-haiku-4-5-20251001)...`);
            const claudeHistory = toStandardHistory(messageHistory);

            const response = await fetchWithTimeout(
                'https://api.anthropic.com/v1/messages',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': anthropicApiKey,
                        'anthropic-version': '2023-06-01'
                    },
                    body: JSON.stringify({
                        model: 'claude-haiku-4-5-20251001',
                        max_tokens: 1500,
                        system: systemPrompt,
                        messages: claudeHistory
                    })
                },
                TIMEOUT_MS
            );

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`HTTP Status ${response.status} - ${errText}`);
            }

            const data = await response.json();
            const textReply = data.content?.[0]?.text;
            if (textReply) {
                console.log(`[AI Fallback] Anthropic Claude call succeeded!`);
                return { reply: textReply, providerUsed: 'claude', modelUsed: 'claude-haiku' };
            }
            throw new Error('Claude API returned empty content block response.');
        } catch (claudeErr: any) {
            console.error(`[AI Fallback] Anthropic Claude call failed:`, claudeErr.message || claudeErr);
        }
    } else {
        console.warn(`[AI Fallback] Anthropic Claude API Key not configured or placeholder.`);
    }

    // 4. Critical Failure Event (All providers failed)
    console.error(`[AI Fallback] CRITICAL FAILURE: All configured LLM providers failed or timed out.`);
    return {
        reply: "Sorry, I'm having trouble connecting right now — please try again in a moment, or reach us directly on WhatsApp at +94 76 925 9694.",
        providerUsed: 'fallback_error',
        modelUsed: 'fallback_error'
    };
}
