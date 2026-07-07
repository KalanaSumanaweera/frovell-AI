import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.warn(
        'Supabase environment variables NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY are missing.'
    );
}

// createBrowserClient from @supabase/ssr automatically handles persisting sessions in cookies,
// ensuring the Next.js middleware receives the auth cookies on server-side requests/redirects.
export const supabase = createBrowserClient(
    supabaseUrl || '',
    supabaseAnonKey || ''
);
