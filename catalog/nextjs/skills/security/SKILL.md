---
name: nextjs-security
description: Protect Next.js server actions, route handlers, sessions, and client boundaries without leaking secrets.
---

# Next.js security

## When to use this skill

Use this skill when adding authentication, forms, cookies, file uploads, route handlers, or any server code that trusts user input.

## Server boundaries

- Treat every Server Action and Route Handler as a public endpoint. Authenticate, authorize, and validate input on the server.
- Keep secrets and privileged clients in modules imported only by server code. Never prefix secrets with `NEXT_PUBLIC_`.
- Use HTTP-only, secure, same-site cookies for sessions. Do not store access tokens in `localStorage`.
- Validate action payloads with a schema library and return typed field errors.
- Check object ownership for every read and mutation; a session does not prove access to a record.
- Escape user content by default. Use `dangerouslySetInnerHTML` only with sanitized, trusted HTML.
- Set security headers (CSP, HSTS, frame ancestors) in the application or the reverse proxy.
- Rate-limit authentication and expensive actions.

## Data access

- Use parameterized queries or an ORM; never build SQL or URLs from unchecked input.
- Validate redirect targets against an allowlist to prevent open redirects.
- Restrict uploaded file size and type, and store private files outside the public directory.

## Review checklist

- Is every action and handler authenticated, authorized, and validated?
- Could any client bundle or log contain a secret?
- Are cookies HTTP-only and secure?
- Are redirects and return URLs allowlisted?
- Is personalized data excluded from shared caches?
