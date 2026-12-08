---
name: nextjs-auth
description: Implement Next.js 16 authentication with proxy redirects, authoritative data-access checks, httpOnly sessions, and safe route protection. Use when adding login, sessions, protected pages, or authorization to server code.
---

# Next.js authentication

## When to use this skill

Use this skill when adding sign-in, protecting routes, reading the current user, or reviewing session handling.

## Layering

- `proxy.ts` (the Next.js 16 rename of `middleware.ts`) performs optimistic redirects. Export a `proxy` function and keep it off the Node.js-only APIs.
- Authorization is authoritative only in server code: a data-access layer used by server components, Server Actions, and Route Handlers.
- Client components never receive tokens. They receive a minimal, serializable user summary or nothing at all.
- Third-party identity (Auth.js v5 or equivalent) is acceptable; the rules below still apply.

## Session access

```ts
// lib/auth.ts
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySession } from './session';

export async function getSession() {
  const token = (await cookies()).get('session')?.value;
  return token ? verifySession(token) : null;
}

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect('/login');
  return session.user;
}
```

Call `requireUser()` in every protected server component, action, and route handler. The proxy redirect is a convenience, not the boundary.

## Proxy

```ts
// proxy.ts
import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from './lib/auth';

export async function proxy(request: NextRequest) {
  const session = await getSession();

  if (!session && request.nextUrl.pathname.startsWith('/app')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/app/:path*'],
};
```

## Cookies and sessions

- Set cookies with `httpOnly: true`, `secure` in production, and `sameSite: 'lax'` unless cross-site POSTs require `'none'`.
- Rotate the session identifier on sign-in and privilege changes. Expire idle and absolute sessions.
- Store opaque session IDs server-side or use short-lived signed tokens with rotation; never put roles in a client-readable token and trust them.
- Sign out by deleting the cookie server-side and revoking the session record.
- Rate-limit sign-in and password reset endpoints.

## Route handlers and actions

Every Route Handler under `app/**/route.ts` and every Server Action must repeat the session check. Proxy does not run for actions invoked directly, and headers or `searchParams` may be user-controlled.

## Gotchas

- `middleware.ts` is renamed `proxy.ts` in Next.js 16; the old name is no longer the supported entry point.
- Reading `cookies()` makes the route dynamic. Keep auth reads close to the pages that need them.
- Trusting a `x-user-id` header set by a proxy opens impersonation if requests can reach the origin directly.
- Caching pages that call `getSession()` can leak one user's data to another. Keep user-scoped pages uncached.
- Client-side route guards improve UX only; they never enforce authorization.

## Review checklist

- Does every protected entry point call the authoritative session check?
- Are cookies httpOnly, secure, and rotated on login?
- Is role or tenant authorization enforced server-side per resource?
- Are sign-in and reset endpoints rate-limited?
- Is there any user data in a shared cache?
