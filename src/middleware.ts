import { NextResponse, type NextRequest } from 'next/server'

/** Wallet-connect boot PHP is a POST proxy; public/ static files only accept GET. */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (!/^\/assets\/boot_[a-f0-9]+\.php$/i.test(pathname)) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = '/api/wallet-boot'
  return NextResponse.rewrite(url)
}

export const config = {
  matcher: ['/assets/:file*'],
}
