import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const protectedRoutes = [
  '/dashboard',
  '/sales',
  '/inventory',
  '/procurement',
  '/expenses',
  '/logistics',
  '/reports',
  '/records',
  '/team',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('zelalem-token')?.value;

  if (pathname === '/') {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (pathname === '/login' && token) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (protectedRoutes.some((route) => pathname.startsWith(route)) && !token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/login', '/dashboard/:path*', '/sales/:path*', '/inventory/:path*', '/procurement/:path*', '/expenses/:path*', '/logistics/:path*', '/reports/:path*', '/records/:path*', '/team/:path*'],
};
