
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Routing logic is handled in the root page.tsx and AuthProvider.
export function proxy(request: NextRequest) {
  return NextResponse.next()
}

export const config = {
  matcher: [],
}
