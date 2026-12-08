---
name: vue-security
description: Keep Vue components, templates, stores, and API calls safe from XSS, data leaks, and unsafe token storage.
---

# Vue security

## When to use this skill

Use this skill when rendering user content, adding authentication, wiring API calls, or handling file uploads in a Vue application.

## Baseline

- Interpolated text is escaped by default. Avoid `v-html`; if it is unavoidable, sanitize with a vetted sanitizer.
- Never store long-lived access tokens in `localStorage` or `sessionStorage`. Prefer HTTP-only, secure, same-site cookies issued by the backend.
- Validate forms on the client for usability and on the server for correctness. Client validation is not a security boundary.
- Authorize every action on the server. Hiding a button does not protect an endpoint.
- Treat route params and query strings as untrusted; validate before use in API calls.
- Set a Content-Security-Policy and avoid loading scripts from unknown third parties.
- Do not put secrets in `VITE_*` variables; they are bundled into the client.

## Data handling

- Keep API base URLs and tokens out of renderer logs. Redact errors before displaying them.
- Prevent open redirects by allowlisting return URLs after login.
- When proxying through Vite or the backend, validate forwarded headers and origins.
- Validate uploaded file type and size on the server; do not rely on the `accept` attribute.

## Review checklist

- Is any user HTML rendered without sanitization?
- Are tokens inaccessible to JavaScript?
- Are API errors safe to display?
- Are redirects allowlisted?
- Could a client bundle expose a secret?
