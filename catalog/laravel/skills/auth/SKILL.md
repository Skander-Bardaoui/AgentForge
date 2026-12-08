---
name: laravel-auth
description: Implement Laravel API authentication with Sanctum tokens or SPA sessions, scoped abilities, and throttled login. Use when adding login, protecting routes, or choosing between Sanctum and Passport.
---

# Laravel authentication

## When to use this skill

Use this skill when adding sign-in, protecting API routes, issuing tokens, or reviewing credential handling.

## Decisions

| Client                                    | Default                                     |
| ----------------------------------------- | ------------------------------------------- |
| First-party SPA on the same site          | Sanctum cookie session with CSRF            |
| Mobile app or third-party API client      | Sanctum personal access tokens             |
| Third-party OAuth2 authorization servers  | Passport or an external identity provider   |

Do not mix cookie-session and token-bearer authentication on the same route group without a deliberate policy.

## Rules

- Protect authenticated routes with `auth:sanctum`. Public routes stay explicit.
- Tokens carry abilities and optional expiration. Check with `$user->tokenCan('orders:read')` or middleware `abilities:` / `ability:`.
- Set `SANCTUM_STATEFUL_DOMAINS` for SPA cookie mode, keep CSRF enabled, and use `withCredentials` on the client.
- Hash passwords with the configured bcrypt or argon2 driver. Never store or log plaintext credentials.
- Rate-limit login, registration, and password reset: `RateLimiter::for('login', ...)` and throttle middleware.
- Rotate sessions on login and revoke tokens on password change and logout.
- Do not expose tokens in URLs or local storage for XSS-reachable clients; session cookies are `httpOnly`.

## Token issuance

```php
public function login(LoginRequest $request): TokenResource
{
    $request->authenticate();

    $user = $request->user();
    $token = $user->createToken(
        $request->deviceName(),
        ['orders:read', 'orders:write'],
        now()->addDays(30),
    );

    return new TokenResource([
        'token' => $token->plainTextToken,
        'expires_at' => $token->accessToken->expires_at?->toIso8601String(),
    ]);
}
```

The plaintext token is returned once. Store only the hash, which Sanctum does.

## Route abilities

```php
Route::middleware(['auth:sanctum', 'ability:orders:read'])->group(function () {
    Route::get('/orders', [OrderController::class, 'index']);
});
```

## SPA mode

```php
// config/sanctum.php
'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS', 'localhost:5173')),
```

```ts
axios.defaults.withCredentials = true;
axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';
```

The SPA must first request `/sanctum/csrf-cookie`, then authenticate to the session endpoint.

## Gotchas

- Sanctum's `HasApiTokens` trait is required on the user model; without it, `createToken` fails at runtime.
- Token abilities are not automatically enforced by `auth:sanctum`; add middleware or checks per route.
- Placing token routes in the `web` group adds session and CSRF behavior that mobile clients do not expect.
- Throttling only the login route leaves password reset and registration open to abuse.
- Logging out one device must revoke only that token; `tokens()->delete()` signs out everything.

## Review checklist

- Is the auth mechanism chosen per client type?
- Are tokens scoped, expiring, and revocable?
- Are login and reset endpoints throttled?
- Is the SPA protected with CSRF and httpOnly cookies?
- Do password changes revoke old tokens and sessions?
