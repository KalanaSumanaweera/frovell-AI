import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const tokenHash = searchParams.get('token_hash');
    const type = searchParams.get('type') ?? 'recovery';
    const next = searchParams.get('next') ?? '/login';

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

    // Create a response redirect first to let cookies write to its response headers
    const response = NextResponse.redirect(new URL(next, request.url));

    const supabase = createServerClient(
        supabaseUrl,
        supabaseAnonKey,
        {
            cookies: {
                get(name: string) {
                    return request.cookies.get(name)?.value;
                },
                set(name: string, value: string, options: any) {
                    request.cookies.set({ name, value, ...options });
                    response.cookies.set({ name, value, ...options });
                },
                remove(name: string, options: any) {
                    request.cookies.delete({ name, ...options });
                    response.cookies.delete({ name, ...options });
                },
            },
        }
    );

    if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) {
            return response;
        }
    } else if (tokenHash) {
        const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as any,
        });
        if (!error) {
            return response;
        }
    }

    return NextResponse.redirect(new URL('/login?message=Authentication+failed+or+link+expired.', request.url));
}
