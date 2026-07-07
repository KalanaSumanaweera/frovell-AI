import { NextRequest, NextResponse } from 'next/server';
import { validateSlug } from '@/lib/slug/validateSlug';

// We can bypass RLS checks in api route by using service role key if needed,
// but for public route we can query with regular public key/client as tenants are readable by anon.
// Let's create an admin/service client to verify. Or we can use regular supabase client since select is public on active tenants.
// However, to check availability we want to query ALL tenants including suspended, cancelled slugs or slug_change_requests.
// Thus, using a service role supabase client is best for accurate availability checking.
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const slug = searchParams.get('slug');

        if (!slug) {
            return NextResponse.json({ available: false, valid: false, error: 'Slug parameter is required.' }, { status: 400 });
        }

        const cleanSlug = slug.toLowerCase().trim();
        const validation = validateSlug(cleanSlug);

        if (!validation.valid) {
            return NextResponse.json({ available: false, valid: false, error: validation.error });
        }

        // Check tenants database
        const { data: tenant, error: tenantError } = await supabaseAdmin
            .from('tenants')
            .select('slug')
            .eq('slug', cleanSlug)
            .maybeSingle();

        if (tenantError) {
            throw tenantError;
        }

        if (tenant) {
            return NextResponse.json({ available: false, valid: true, error: 'This slug is already taken.' });
        }

        // Also check pending slug change requests that are approved or pending (taken or requested)
        const { data: slugRequest, error: reqError } = await supabaseAdmin
            .from('slug_change_requests')
            .select('requested_slug')
            .eq('requested_slug', cleanSlug)
            .in('status', ['pending', 'approved'])
            .maybeSingle();

        if (reqError) {
            throw reqError;
        }

        if (slugRequest) {
            return NextResponse.json({ available: false, valid: true, error: 'This slug is already requested by another tenant.' });
        }

        return NextResponse.json({ available: true, valid: true });
    } catch (e: any) {
        console.error('Error checking slug:', e);
        return NextResponse.json({ available: false, valid: false, error: 'Server error check failed.' }, { status: 500 });
    }
}
