import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resend } from '@/lib/resend';
import { validateSlug } from '@/lib/slug/validateSlug';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { tenant_id, new_slug } = body;

        if (!tenant_id || !new_slug) {
            return NextResponse.json({ error: 'Tenant ID and New Slug are required.' }, { status: 400 });
        }

        const cleanSlug = new_slug.toLowerCase().trim();
        const validation = validateSlug(cleanSlug);
        if (!validation.valid) {
            return NextResponse.json({ error: validation.error }, { status: 400 });
        }

        // Fetch tenant current details
        const { data: tenant, error: fetchError } = await supabaseAdmin
            .from('tenants')
            .select('*')
            .eq('id', tenant_id)
            .single();

        if (fetchError || !tenant) {
            return NextResponse.json({ error: 'Tenant not found.' }, { status: 404 });
        }

        if (tenant.slug === cleanSlug) {
            return NextResponse.json({ error: 'New slug must be different from current slug.' }, { status: 400 });
        }

        // Check if new slug is unique
        const { data: existingTenant } = await supabaseAdmin
            .from('tenants')
            .select('id')
            .eq('slug', cleanSlug)
            .maybeSingle();

        if (existingTenant) {
            return NextResponse.json({ error: 'Slug is already in use by another tenant.' }, { status: 400 });
        }

        // Update database
        const { error: updateError } = await supabaseAdmin
            .from('tenants')
            .update({ slug: cleanSlug })
            .eq('id', tenant_id);

        if (updateError) {
            return NextResponse.json({ error: `Update failed: ${updateError.message}` }, { status: 500 });
        }

        // Send email via Resend
        const origin = request.headers.get('origin') || 'http://localhost:3000';
        const newChatUrl = `${origin}/chat/${cleanSlug}`;
        const oldChatUrl = `${origin}/chat/${tenant.slug}`;

        const emailHTML = `
            <div style="font-family: inherit; font-size: 14px; line-height: 1.6; color: #0A0A0B; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #E8E8EE; border-radius: 14px; background-color: #FAFAFA;">
                <h2 style="font-family: Georgia, serif; font-style: italic; font-weight: normal; font-size: 24px; color: #1E7A8A; margin-bottom: 20px;">
                    Your Chat Link Has Been Updated
                </h2>
                
                <p>Hello, the Super Admin has updated the URL slug for <strong>${tenant.business_name}</strong>.</p>
                
                <p><strong>Your new chat link is:</strong></p>
                <div style="background-color: #E8E8EE; padding: 12px 18px; border-radius: 8px; font-family: monospace; font-size: 14px; margin: 16px 0; word-break: break-all;">
                    <a href="${newChatUrl}" style="color: #1E7A8A; text-decoration: none; font-weight: bold;">${newChatUrl}</a>
                </div>
                
                <p style="color: #FF5A5F; font-weight: bold;">
                    ⚠️ WARNING: Your old link (${oldChatUrl}) no longer works.
                </p>
                
                <p>Please update your WhatsApp auto-reply, Instagram bio, Facebook page, and any printed promo materials as soon as possible. You can log into your workspace dashboard to download the updated QR code graphic.</p>
                
                <div style="margin: 28px 0; text-align: center;">
                    <a href="${origin}/login" style="display: inline-block; background: linear-gradient(135deg, #1E7A8A, #0E566A); color: #FAFAFA; text-decoration: none; padding: 12px 30px; border-radius: 50px; font-weight: 500; font-size: 13px; letter-spacing: 0.05em; text-transform: uppercase;">
                        Log Into Dashboard
                    </a>
                </div>
                
                <hr style="border: 0; border-top: 1px solid #E8E8EE; margin: 24px 0;" />
                
                <p style="font-size: 12px; color: #8A8A98;">
                    If you have questions, please support message us via our WhatsApp line: +94768393539.
                </p>
            </div>
        `;

        try {
            await resend.emails.send({
                from: 'Frovell AI <noreply@frovell.lk>',
                to: tenant.owner_email,
                subject: 'Your chat link has been updated',
                html: emailHTML,
            });
        } catch (mailError) {
            console.error('Mail delivery warning:', mailError);
        }

        return NextResponse.json({ success: true, newSlug: cleanSlug, newChatUrl });
    } catch (e: any) {
        console.error('Error updating tenant slug:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
