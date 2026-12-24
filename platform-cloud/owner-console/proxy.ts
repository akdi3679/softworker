import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(_request: NextRequest) {
  return NextResponse.next();
}

export default proxy;

export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };