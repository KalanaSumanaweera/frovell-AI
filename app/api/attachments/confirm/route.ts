import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

export async function POST(req: NextRequest) {
    try {
        const { conversationId, storagePath, fileName, fileType, fileSize, uploader } = await req.json();

        if (!conversationId || !storagePath || !fileName || !fileType || !fileSize || !uploader) {
            return NextResponse.json({ error: 'Missing parameter entries for attachment confirmation.' }, { status: 400 });
        }

        // 1. Resolve conversation and tenant details
        const { data: conv, error: convErr } = await supabaseAdmin
            .from('conversations')
            .select('tenant_id')
            .eq('id', conversationId)
            .single();

        if (convErr || !conv) {
            return NextResponse.json({ error: 'Conversation trace not found.' }, { status: 404 });
        }

        const tenantId = conv.tenant_id;

        // 2. Generate signed read URL (expiring in 1 year)
        const EXPIRY_SECONDS = 365 * 24 * 60 * 60; // 1 year
        const { data: signData, error: signErr } = await supabaseAdmin
            .storage
            .from('chat-attachments')
            .createSignedUrl(storagePath, EXPIRY_SECONDS);

        if (signErr || !signData) {
            return NextResponse.json({ error: `Failed to compile read link: ${signErr?.message}` }, { status: 500 });
        }

        const publicReadUrl = signData.signedUrl;

        // 3. Create the message referencing the upload
        const { data: msg, error: msgErr } = await supabaseAdmin
            .from('messages')
            .insert({
                conversation_id: conversationId,
                role: uploader === 'admin' ? 'assistant' : 'user',
                content: publicReadUrl, // store url directly
                has_attachment: true
            })
            .select('id, role, content, has_attachment, created_at')
            .single();

        if (msgErr || !msg) {
            return NextResponse.json({ error: `Failed to record upload message: ${msgErr?.message}` }, { status: 500 });
        }

        // 4. Record attachment registry entry
        const { data: attachment, error: attachErr } = await supabaseAdmin
            .from('attachments')
            .insert({
                message_id: msg.id,
                conversation_id: conversationId,
                tenant_id: tenantId,
                uploader,
                file_name: fileName,
                file_type: fileType,
                file_size_bytes: fileSize,
                storage_path: storagePath,
                public_url: publicReadUrl
            })
            .select('*')
            .single();

        if (attachErr || !attachment) {
            // Rollback message entry
            await supabaseAdmin.from('messages').delete().eq('id', msg.id);
            return NextResponse.json({ error: `Failed to register attachment record: ${attachErr?.message}` }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            message: msg,
            attachment
        });
    } catch (e: any) {
        console.error('Attachment confirmation error:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
