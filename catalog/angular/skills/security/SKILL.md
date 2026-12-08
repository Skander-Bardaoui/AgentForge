---
name: angular-security
description: Protect Angular apps from XSS, unsafe sanitizer bypasses, token leakage, and permissive HTTP or CSP configuration.
---

# Angular security

## When to use this skill

Use this skill when rendering untrusted content, adding authentication, configuring HTTP interceptors, or hardening an Angular deployment.

## Angular escaping and sanitization

Angular escapes values rendered with interpolation and property bindings. Do not defeat that protection.

```html
<!-- Safe: escaped text -->
<p>{{ order.note }}</p>

<!-- Angular sanitizes some HTML but still treats it as dangerous input -->
<div [innerHTML]="order.note"></div>
```

Prefer structured data over raw HTML. If HTML is required, sanitize it on a trusted boundary, restrict the policy to expected tags and attributes, and test malicious payloads. Never call `bypassSecurityTrustHtml` on user or third-party content.

```typescript
// Only for a reviewed, constant, trusted source.
readonly trustedNotice = inject(DomSanitizer).bypassSecurityTrustHtml(
  '<strong>Maintenance at 22:00 UTC</strong>',
);
```

Avoid `bypassSecurityTrustScript`, `bypassSecurityTrustUrl`, and `bypassSecurityTrustResourceUrl` unless the source is fixed and the risk is documented.

## Safe URLs

- Bind external links with `rel="noopener noreferrer"`.
- Validate protocols for user-controlled URLs; accept `https:` only unless the product requires another protocol.
- Do not build `routerLink` values from unvalidated raw input.
- Do not load arbitrary remote content into an iframe without a sandbox and explicit trust decision.

## Authentication and authorization

- Keep access tokens in memory when possible.
- Use secure, `HttpOnly`, `SameSite` cookies for browser sessions.
- Let server responses determine identity and permissions; client-side route guards are not authorization.
- Implement a functional guard for authenticated routes and a server-side ownership check for every resource.

```typescript
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
```

## HTTP interceptor

Send credentials only to trusted origins:

```typescript
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();

  if (!token || !request.url.startsWith('/api/')) {
    return next(request);
  }

  return next(
    request.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    }),
  );
};
```

Do not attach authorization headers to arbitrary external URLs.

## CSRF and XSRF

For cookie-authenticated requests, enable Angular's XSRF support:

```typescript
provideHttpClient(
  withXsrfConfiguration({
    cookieName: 'XSRF-TOKEN',
    headerName: 'X-XSRF-TOKEN',
  }),
);
```

The server must set the cookie and validate the header. Stateless bearer-token APIs should not accept cookie credentials for state-changing requests.

## Content Security Policy

Serve a restrictive CSP from the web server or Electron session. Avoid `unsafe-eval`; keep `unsafe-inline` limited to what the build requires.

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

## Review checklist

- Is `bypassSecurityTrust*` used anywhere? Justify every call.
- Are user-controlled URLs validated before navigation or resource loading?
- Are route guards paired with server-side authorization?
- Are tokens kept out of URLs, logs, and long-lived browser storage?
- Is the API origin allowlist explicit?
- Does the CSP match the application's actual assets?

## Avoid

- `innerHTML` with unsanitized content.
- `eval`, dynamic script injection, and remote code execution.
- Trusting client-side roles or hidden UI controls.
- Wildcard CORS with credentials.
- Disabling certificate validation.
- Storing secrets in Angular environment files.
- Broad sanitizer bypasses added to fix a rendering symptom.
