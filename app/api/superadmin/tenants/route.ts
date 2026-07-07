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
        const { business_name, owner_email, plan, slug } = body;

        if (!business_name || !owner_email || !plan || !slug) {
            return NextResponse.json({ error: 'All fields are required.' }, { status: 400 });
        }

        const cleanSlug = slug.toLowerCase().trim();
        const validation = validateSlug(cleanSlug);
        if (!validation.valid) {
            return NextResponse.json({ error: validation.error }, { status: 400 });
        }

        // Check if slug is unique
        const { data: existingTenant } = await supabaseAdmin
            .from('tenants')
            .select('id')
            .eq('slug', cleanSlug)
            .maybeSingle();

        if (existingTenant) {
            return NextResponse.json({ error: 'Slug is already in use.' }, { status: 400 });
        }

        // Check if owner email is unique in tenants table
        const { data: existingOwner } = await supabaseAdmin
            .from('tenants')
            .select('id')
            .eq('owner_email', owner_email)
            .maybeSingle();

        if (existingOwner) {
            return NextResponse.json({ error: 'Owner email is already registered.' }, { status: 400 });
        }

        // Check if user already exists in auth
        const { data: usersList } = await supabaseAdmin.auth.admin.listUsers();
        let authUser = usersList?.users.find(u => u.email?.toLowerCase() === owner_email.toLowerCase());
        let userId = authUser?.id;

        if (!userId) {
            // Create user via Admin API bypassing Supabase SMTP rate limits
            const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
                email: owner_email,
                email_confirm: true,
                user_metadata: { is_invited_tenant: true }
            });
            if (createError) {
                return NextResponse.json({ error: `Auth error: ${createError.message}` }, { status: 500 });
            }
            userId = userData.user.id;
        }

        // Insert into tenants table
        const { data: tenant, error: tenantError } = await supabaseAdmin
            .from('tenants')
            .insert({
                slug: cleanSlug,
                business_name,
                owner_email,
                plan,
                status: 'active',
                onboarding_complete: false
            })
            .select()
            .single();

        if (tenantError) {
            return NextResponse.json({ error: `Database error: ${tenantError.message}` }, { status: 500 });
        }

        // Check and delete existing map if any, then insert role mapping
        await supabaseAdmin.from('tenant_users').delete().eq('user_id', userId);
        const { error: userError } = await supabaseAdmin
            .from('tenant_users')
            .insert({
                user_id: userId,
                tenant_id: tenant.id,
                role: 'admin'
            });

        if (userError) {
            // Rollback tenant
            await supabaseAdmin.from('tenants').delete().eq('id', tenant.id);
            return NextResponse.json({ error: `Database error role: ${userError.message}` }, { status: 500 });
        }

        // Insert bot settings defaults
        const { error: botError } = await supabaseAdmin
            .from('bot_settings')
            .insert({
                tenant_id: tenant.id,
                bot_name: 'Frovell AI',
                persona_name: 'Vela',
                greeting_message: 'Hi there! How can I help you today? 😊',
                system_prompt_instructions: 'You are Vela, the AI representative.'
            });

        if (botError) {
            console.error('Error inserting bot settings defaults:', botError);
        }

        // Generate Auth recovery link which permits setting the user's password securely
        const origin = request.headers.get('origin') || 'http://localhost:3000';
        let setupLink = '';

        try {
            const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
                type: 'recovery',
                email: owner_email,
            });
            if (linkErr) throw linkErr;

            const tokenHash = linkData?.properties?.hashed_token;
            if (tokenHash) {
                setupLink = `${origin}/api/auth/callback?token_hash=${tokenHash}&type=recovery&next=/reset-password`;
            }
        } catch (e) {
            console.error('Recovery link generation failed:', e);
        }

        // Send transactional email via Resend
        const chatUrl = `${origin}/chat/${cleanSlug}`;
        const emailHTML = `
            <div style="font-family: inherit; font-size: 14px; line-height: 1.6; color: #0A0A0B; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #E8E8EE; border-radius: 14px; background-color: #FAFAFA;">
                <h2 style="font-family: Georgia, serif; font-style: italic; font-weight: normal; font-size: 24px; color: #1E7A8A; margin-bottom: 20px;">
                    Your ${business_name} AI Assistant is ready
                </h2>
                
                <p>Welcome! Your multi-tenant chatbot workspace for <strong>${business_name}</strong> is now initialized. Your dedicated public chat interface is live at:</p>
                
                <div style="background-color: #E8E8EE; padding: 12px 18px; border-radius: 8px; font-family: monospace; font-size: 14px; margin: 16px 0; word-break: break-all;">
                    <a href="${chatUrl}" style="color: #1E7A8A; text-decoration: none; font-weight: bold;">${chatUrl}</a>
                </div>
                
                <p>Please share this link on your WhatsApp Business auto-replies, Instagram bio, Facebook page, or printed QR codes to start capturing leads instantly!</p>
                
                <div style="margin: 28px 0; text-align: center;">
                    <a href="${setupLink || `${origin}/login`}" style="display: inline-block; background: linear-gradient(135deg, #1E7A8A, #0E566A); color: #FAFAFA; text-decoration: none; padding: 12px 30px; border-radius: 50px; font-weight: 500; font-size: 13px; letter-spacing: 0.05em; text-transform: uppercase;">
                        Activate Account & Set Password
                    </a>
                </div>
                
                <hr style="border: 0; border-top: 1px solid #E8E8EE; margin: 24px 0;" />
                
                <p style="font-size: 12px; color: #8A8A98;">
                    If you need assistance setting up your knowledge base or connecting platforms, message our Frovell technical support hotline on WhatsApp: +94768393539.
                </p>
            </div>
        `;

        try {
            await resend.emails.send({
                from: 'Frovell AI <noreply@frovell.lk>',
                to: owner_email,
                subject: `Your ${business_name} AI Assistant is ready — activate your account`,
                html: emailHTML,
            });
        } catch (mailError) {
            console.error('Mail delivery warning (Resend might be sandboxed):', mailError);
        }

        return NextResponse.json({
            success: true,
            tenant: {
                id: tenant.id,
                business_name: tenant.business_name,
                slug: tenant.slug,
                owner_email: tenant.owner_email,
                chatUrl,
                setupLink
            }
        });
    } catch (e: any) {
        console.error('Error creating tenant:', e);
        return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
    }
}
