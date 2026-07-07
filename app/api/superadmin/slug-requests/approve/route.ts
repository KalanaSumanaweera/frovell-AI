import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resend } from '@/lib/resend';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { request_id } = body;

        if (!request_id) {
            return NextResponse.json({ error: 'Request ID is required.' }, { status: 400 });
        }

        // Fetch auth uid in headers if needed, but since this endpoint is protected `/superadmin/*` by middleware,
        // we can authenticate using supabase getUser or trust middleware. Let's fetch user to audit:
        const supabaseAnon = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL || '',
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
            {
                auth: {
                    persistSession: false
                }
            }
        );
        // Extract authorization header or cookie token to resolve super admin uid
        const authHeader = request.headers.get('Authorization') || '';
        const cookieSession = request.cookies.get('sb-access-token'); // Check standard cookies
        // We can get uid from request to log reviewed_by. For safety, let's fetch the request from DB:
        const { data: slugReq, error: fetchErr } = await supabaseAdmin
            .from('slug_change_requests')
            .select('*, tenants(business_name, owner_email)')
            .eq('id', request_id)
            .single();

        if (fetchErr || !slugReq) {
            return NextResponse.json({ error: 'Slug request not found.' }, { status: 404 });
        }

        if (slugReq.status !== 'pending') {
            return NextResponse.json({ error: 'This request is no longer pending.' }, { status: 400 });
        }

        const requestedSlug = slugReq.requested_slug.toLowerCase().trim();

        // 1. Verify slug availability
        const { data: existingTenant } = await supabaseAdmin
            .from('tenants')
            .select('id')
            .eq('slug', requestedSlug)
            .maybeSingle();

        if (existingTenant) {
            return NextResponse.json({ error: 'The requested slug is already taken.' }, { status: 400 });
        }

        // 2. Perform updates
        // Update tenant slug
        const { error: tenantErr } = await supabaseAdmin
            .from('tenants')
            .update({ slug: requestedSlug })
            .eq('id', slugReq.tenant_id);

        if (tenantErr) {
            return NextResponse.json({ error: `Failed to update tenant slug: ${tenantErr.message}` }, { status: 500 });
        }

        // Update request status
        const { error: requestErr } = await supabaseAdmin
            .from('slug_change_requests')
            .update({
                status: 'approved',
                reviewed_at: new Date().toISOString()
            })
            .eq('id', request_id);

        if (requestErr) {
            // Attempt rollback tenant slug (best effort)
            await supabaseAdmin.from('tenants').update({ slug: slugReq.current_slug }).eq('id', slugReq.tenant_id);
            return NextResponse.json({ error: `Failed to save request status: ${requestErr.message}` }, { status: 500 });
        }

        // Send Email via Resend
        const origin = request.headers.get('origin') || 'http://localhost:3000';
        const newChatUrl = `${origin}/chat/${requestedSlug}`;
        const oldChatUrl = `${origin}/chat/${slugReq.current_slug}`;
        const businessName = (slugReq.tenants as any)?.business_name || 'Your';
        const ownerEmail = (slugReq.tenants as any)?.owner_email;

        if (ownerEmail) {
            const emailHTML = `
                <div style="font-family: inherit; font-size: 14px; line-height: 1.6; color: #0A0A0B; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #E8E8EE; border-radius: 14px; background-color: #FAFAFA;">
                    <h2 style="font-family: Georgia, serif; font-style: italic; font-weight: normal; font-size: 24px; color: #1E7A8A; margin-bottom: 20px;">
                        Your Chat Link Has Been Approved
                    </h2>
                    
                    <p>Great news! The slug change request for <strong>${businessName}</strong> has been approved.</p>
                    
                    <p><strong>Your new chat link is active:</strong></p>
                    <div style="background-color: #E8E8EE; padding: 12px 18px; border-radius: 8px; font-family: monospace; font-size: 14px; margin: 16px 0; word-break: break-all;">
                        <a href="${newChatUrl}" style="color: #1E7A8A; text-decoration: none; font-weight: bold;">${newChatUrl}</a>
                    </div>
                    
                    <p style="color: #FF5A5F; font-weight: bold;">
                        ⚠️ WARNING: Your old link (${oldChatUrl}) is no longer active.
                    </p>
                    
                    <p>Please update your social bios, automations, and ad materials. You can log into your Frovell dashboard to copy the new link and download the updated QR code graphic.</p>
                    
                    <div style="margin: 28px 0; text-align: center;">
                        <a href="${origin}/login" style="display: inline-block; background: linear-gradient(135deg, #1E7A8A, #0E566A); color: #FAFAFA; text-decoration: none; padding: 12px 30px; border-radius: 50px; font-weight: 500; font-size: 13px; letter-spacing: 0.05em; text-transform: uppercase;">
                            Log Into Dashboard
                        </a>
                    </div>
                </div>
            `;

            try {
                await resend.emails.send({
                    from: 'Frovell AI <noreply@frovell.lk>',
                    to: ownerEmail,
                    subject: 'Your chat link has been updated',
                    html: emailHTML,
                });
            } catch (mailError) {
                console.error('Mail delivery warning:', mailError);
            }
        }

        return NextResponse.json({ success: true, newSlug: requestedSlug, newChatUrl });
    } catch (e: any) {
        console.error('Error approving slug request:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
