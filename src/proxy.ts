import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

const proxy = auth((request) => {
  const path = request.nextUrl.pathname;
  if (path.startsWith('/api/auth') || path.startsWith('/api/health/') || path === '/' || path.startsWith('/login') || (process.env.NODE_ENV !== 'production' && path === '/html-preview-test') || path.startsWith('/icons/') || path === '/manifest.json' || path === '/melody-bass-clef.png') {
    return NextResponse.next();
  }
  if (!request.auth) {
    const url = new URL('/login', request.nextUrl);
    url.searchParams.set('callbackUrl', `${path}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export default proxy;

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|workbox-.*\\.js).*)'] };
