import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // We only intercept login, dashboard, and superadmin routes
    const isDashboard = pathname.startsWith('/dashboard');
    const isSuperAdmin = pathname.startsWith('/superadmin');
    const isLogin = pathname === '/login' || pathname === '/dashboard/login';

    if (!isDashboard && !isSuperAdmin && !isLogin) {
        return NextResponse.next();
    }

    let response = NextResponse.next({
        request: {
            headers: request.headers,
        },
    });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

    const supabase = createServerClient(
        supabaseUrl,
        supabaseAnonKey,
        {
            cookies: {
                get(name: string) {
                    return request.cookies.get(name)?.value;
                },
                set(name: string, value: string, options: CookieOptions) {
                    request.cookies.set({
                        name,
                        value,
                        ...options,
                    });
                    response = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    });
                    response.cookies.set({
                        name,
                        value,
                        ...options,
                    });
                },
                remove(name: string, options: CookieOptions) {
                    request.cookies.delete(name);
                    response = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    });
                    response.cookies.delete(name);
                },
            },
        }
    );

    // Refresh session
    const { data: { user } } = await supabase.auth.getUser();

    // Route Protection Checks
    if (isLogin) {
        if (user) {
            // Already logged in. Fetch role and redirect accordingly.
            try {
                const { data: tenantUser } = await supabase
                    .from('tenant_users')
                    .select('role')
                    .eq('user_id', user.id)
                    .maybeSingle();

                if (tenantUser?.role === 'super_admin') {
                    return NextResponse.redirect(new URL('/superadmin', request.url));
                } else if (tenantUser?.role === 'admin') {
                    return NextResponse.redirect(new URL('/dashboard', request.url));
                }
            } catch (e) {
                console.error('Middleware check role error:', e);
            }
        }
        return response;
    }

    // Protection for admin and super admin routes
    if (!user) {
        // Not authenticated, redirect to /login
        const redirectUrl = new URL('/login', request.url);
        if (pathname !== '/dashboard/login' && pathname !== '/login') {
            redirectUrl.searchParams.set('message', 'Please log in to access this page.');
        }
        return NextResponse.redirect(redirectUrl);
    }

    // Authenticated, check role permissions
    try {
        const { data: tenantUser } = await supabase
            .from('tenant_users')
            .select('role, tenant_id')
            .eq('user_id', user.id)
            .maybeSingle();

        if (!tenantUser) {
            // Logged in but not in tenant_users, sign out and redirect to login
            await supabase.auth.signOut();
            return NextResponse.redirect(new URL('/login?message=Unauthorized+access.', request.url));
        }

        if (isSuperAdmin) {
            if (tenantUser.role !== 'super_admin') {
                return NextResponse.redirect(new URL('/login?message=Unauthorized+role.', request.url));
            }
        }

        if (isDashboard) {
            // Exclusion for onboarding wizard, which is under dashboard
            const isOnboarding = pathname === '/dashboard/onboarding';

            if (tenantUser.role !== 'admin' || !tenantUser.tenant_id) {
                return NextResponse.redirect(new URL('/login?message=Unauthorized+role.', request.url));
            }

            // Check tenant details
            const { data: tenant } = await supabase
                .from('tenants')
                .select('status, onboarding_complete')
                .eq('id', tenantUser.tenant_id)
                .single();

            if (!tenant) {
                return NextResponse.redirect(new URL('/login?message=Tenant+not+found.', request.url));
            }

            if (tenant.status === 'suspended') {
                await supabase.auth.signOut();
                return NextResponse.redirect(new URL('/login?message=This+account+is+suspended.', request.url));
            }

            // Force onboarding if incomplete and user is trying to access other dashboard routes
            if (!tenant.onboarding_complete && !isOnboarding) {
                return NextResponse.redirect(new URL('/dashboard/onboarding', request.url));
            }

            // If onboarding is complete, but user is on onboarding, redirect home
            if (tenant.onboarding_complete && isOnboarding) {
                return NextResponse.redirect(new URL('/dashboard', request.url));
            }
        }
    } catch (e: any) {
        console.error('Middleware database query error:', e);
        // Let it pass or redirect to login on failure? If network/parsing fails, let's keep session intact but fail safe
        return NextResponse.redirect(new URL('/login?message=Authentication+validation+failed.', request.url));
    }

    return response;
}

export const config = {
    matcher: [
        '/dashboard/:path*',
        '/superadmin/:path*',
        '/login'
    ],
};
