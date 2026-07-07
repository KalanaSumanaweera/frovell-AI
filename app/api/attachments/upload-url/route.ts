import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'text/csv',
    'text/plain'
];

export async function POST(req: NextRequest) {
    try {
        const { fileName, fileType, fileSize, conversationId, uploader } = await req.json();

        if (!fileName || !fileType || !fileSize || !conversationId || !uploader) {
            return NextResponse.json({ error: 'All parameters (fileName, fileType, fileSize, conversationId, uploader) are required.' }, { status: 400 });
        }

        // 1. Verify file size
        if (fileSize > MAX_FILE_SIZE) {
            return NextResponse.json({ error: 'File exceeds maximum size of 10MB.' }, { status: 400 });
        }

        // 2. Verify file type
        if (!ALLOWED_TYPES.includes(fileType)) {
            return NextResponse.json({ error: 'Unsupported file format. Supported formats: PDF, PNG, JPG, JPEG, CSV, TXT.' }, { status: 400 });
        }

        // 3. Resolve conversation & tenant correlation
        const { data: conv, error: convErr } = await supabaseAdmin
            .from('conversations')
            .select('tenant_id')
            .eq('id', conversationId)
            .single();

        if (convErr || !conv) {
            return NextResponse.json({ error: 'Conversation log not found.' }, { status: 404 });
        }

        // 4. Generate unique file tracking path
        const fileId = crypto.randomUUID();
        const cleanFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
        const storagePath = `${conv.tenant_id}/${conversationId}/${fileId}-${cleanFileName}`;

        // 5. Generate signed upload URL from Supabase Storage
        // Private bucket: chat-attachments
        const { data: uploadData, error: uploadErr } = await supabaseAdmin
            .storage
            .from('chat-attachments')
            .createSignedUploadUrl(storagePath);

        if (uploadErr || !uploadData) {
            return NextResponse.json({ error: `Failed to create secure upload link: ${uploadErr?.message}` }, { status: 500 });
        }

        return NextResponse.json({
            token: uploadData.token,
            signedUrl: uploadData.signedUrl,
            storagePath,
            fileId
        });
    } catch (e: any) {
        console.error('Upload URL generation error:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
