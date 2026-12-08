---
name: react-security
description: Prevent XSS, unsafe URL handling, token exposure, and insecure renderer configuration in React applications.
---

# React security

## When to use this skill

Use this skill when rendering untrusted content, handling authentication, adding links or file downloads, or configuring a React application for Electron or the web.

## XSS and rendering

React escapes text rendered through JSX expressions. That protection disappears when you bypass it.

```tsx
// Safe: text is escaped by React.
<p>{order.customerNote}</p>

// Unsafe: never pass untrusted content here.
<div dangerouslySetInnerHTML={{ __html: order.customerNote }} />
```

If rich HTML is a real requirement, sanitize it on the server or in the client with a maintained sanitizer, restrict the allowed tags and attributes, and test against script, event-handler, and `javascript:` payloads. Prefer rendering structured data instead of HTML.

## Safe URLs

Validate URL protocols before using user-controlled values in `href` or `src`.

```typescript
export function safeExternalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}
```

```tsx
const href = safeExternalUrl(link.url);

return href ? (
  <a href={href} rel="noopener noreferrer" target="_blank">
    {link.title}
  </a>
) : (
  <span>{link.title}</span>
);
```

Never allow `javascript:` or `data:` URLs in navigation, images, or downloads unless a narrow, reviewed use case requires it.

## Authentication

- Prefer secure, `HttpOnly`, `SameSite` cookies for browser sessions.
- If bearer tokens are required, keep them in memory and use a refresh flow that limits persistence.
- Treat `localStorage` as readable by any script on the origin; a single XSS becomes session theft.
- Never place API secrets in Vite environment variables. Every `VITE_*` value is public.
- Enforce authorization on the server. Hiding a button is not access control.

## Content Security Policy

Serve a restrictive CSP from the server or Electron session. Avoid `unsafe-eval`; keep `unsafe-inline` limited to what the build genuinely requires.

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
connect-src 'self' https://api.example.com;
object-src 'none';
base-uri 'self';
form-action 'none';
```

A CSP is defense in depth, not a replacement for escaping and sanitization.

## Electron-specific rules

- Keep `contextIsolation` enabled and `nodeIntegration` disabled.
- Expose narrow, typed IPC methods; never expose generic `invoke` or shell execution.
- Validate every IPC argument in the main process.
- Deny navigation and new windows unless a specific trusted flow requires them.
- Do not load remote content into a privileged window.

## Third-party code

- Minimize dependencies and remove unused packages.
- Review scripts and postinstall behavior before adding a package.
- Pin lockfiles and run dependency audits in CI.
- Avoid rendering third-party iframes without a sandbox and an explicit trust decision.

## Review checklist

- Is untrusted content ever passed to `dangerouslySetInnerHTML`?
- Are user-controlled URLs checked for protocol and origin?
- Are secrets absent from the bundle and repository?
- Is authentication state derived from a server response rather than client claims?
- Does the CSP match the assets the application actually loads?
- Are IPC methods narrow and validated?

## Avoid

- `eval`, `new Function`, or dynamic script injection.
- `window.open(userUrl)` without validation and `noopener`.
- Trusting client-side role claims.
- Tokens in URLs or logs.
- Broad CORS or permissive CSP added to make an unrelated bug disappear.
- Storing credentials in Vite environment variables.
