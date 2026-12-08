---
name: laravel-security
description: Apply Laravel authentication, authorization, mass-assignment, validation, and secret-handling rules.
---

# Laravel security

## When to use this skill

Use this skill when adding endpoints, forms, file uploads, admin areas, or any code that reads user input or touches credentials.

## Baseline

- Authenticate with Laravel's guards and middleware. Use Sanctum for first-party tokens and Passport only when OAuth2 is required.
- Authorize every resource action with a Policy or Gate. Never rely on a hidden UI control.
- Validate with Form Requests and explicit rules. Use `Rule::exists`, `Rule::unique`, and `Password::defaults()` where relevant.
- Define `$fillable` on models and never pass unvalidated request arrays to `create` or `update`.
- Escape Blade output with `{{ }}`. Use `{!! !!}` only for trusted, sanitized HTML.
- Store secrets in environment variables. Never commit `.env` or log credentials, tokens, or full request bodies.
- Use HTTPS, secure cookies, and `SameSite=Lax` or stricter for session cookies.
- Rate-limit authentication and expensive endpoints with the `throttle` middleware.

## Input and persistence

- Cast and normalize request values through Form Request `prepareForValidation` when needed.
- Use bound parameters or Eloquent; never interpolate input into SQL.
- Validate uploaded files for size, MIME type, and extension, and store them outside the public web root unless they are explicitly public.
- For multi-tenant data, scope every query by tenant and add a policy check that proves ownership.

## Review checklist

- Is every route protected by the correct middleware?
- Does each mutation check a policy for the target record?
- Are mass-assignment and validation rules explicit?
- Could any error message or log line leak secrets or internal paths?
- Are tokens short-lived, revocable, and stored where XSS cannot read them?
