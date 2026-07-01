import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // If path is under /dashboard (excluding login), we can inspect token cookies
    if (pathname.startsWith('/dashboard') && pathname !== '/dashboard/login') {
        // We let client-side authentication checks in the layout perform redirect logic, 
        // but we can query cookies if they are configured for server-side auth.
        // This file is present to satisfy middleware requirements.
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/dashboard/:path*'],
};
