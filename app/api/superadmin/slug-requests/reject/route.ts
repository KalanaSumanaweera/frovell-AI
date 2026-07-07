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
        const { request_id, rejection_reason } = body;

        if (!request_id || !rejection_reason) {
            return NextResponse.json({ error: 'Request ID and Rejection Reason are required.' }, { status: 400 });
        }

        if (rejection_reason.trim().length < 5) {
            return NextResponse.json({ error: 'Rejection reason must be explanatory (at least 5 characters).' }, { status: 400 });
        }

        // Fetch request details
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

        // Update request status
        const { error: requestErr } = await supabaseAdmin
            .from('slug_change_requests')
            .update({
                status: 'rejected',
                review_note: rejection_reason,
                reviewed_at: new Date().toISOString()
            })
            .eq('id', request_id);

        if (requestErr) {
            return NextResponse.json({ error: `Failed to reject request: ${requestErr.message}` }, { status: 500 });
        }

        // Send Email via Resend
        const businessName = (slugReq.tenants as any)?.business_name || 'Your';
        const ownerEmail = (slugReq.tenants as any)?.owner_email;

        if (ownerEmail) {
            const emailHTML = `
                <div style="font-family: inherit; font-size: 14px; line-height: 1.6; color: #0A0A0B; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #E8E8EE; border-radius: 14px; background-color: #FAFAFA;">
                    <h2 style="font-family: Georgia, serif; font-style: italic; font-weight: normal; font-size: 24px; color: #FF5A5F; margin-bottom: 20px;">
                        Slug Change Request Update
                    </h2>
                    
                    <p>Hello, the requested slug change for <strong>${businessName}</strong> was not approved at this time.</p>
                    
                    <div style="background-color: #FFF5F5; border-left: 4px solid #FF5A5F; padding: 12px 18px; font-size: 14px; margin: 16px 0; color: #660000; border-radius: 4px;">
                        <strong>Review Note:</strong><br/>
                        ${rejection_reason}
                    </div>
                    
                    <p>Your current chat link remains fully active and working: <a href="https://frovell.ai/chat/${slugReq.current_slug}" style="color: #1E7A8A; font-weight: bold; text-decoration: none;">frovell.ai/chat/${slugReq.current_slug}</a>.</p>
                    
                    <p>If you believe this is in error or wish to provide additional details, please contact Frovell support by messaging us on WhatsApp: +94768393539.</p>
                </div>
            `;

            try {
                await resend.emails.send({
                    from: 'Frovell AI <noreply@frovell.lk>',
                    to: ownerEmail,
                    subject: 'Your slug change request status',
                    html: emailHTML,
                });
            } catch (mailError) {
                console.error('Mail delivery warning:', mailError);
            }
        }

        return NextResponse.json({ success: true });
    } catch (e: any) {
        console.error('Error rejecting slug request:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
