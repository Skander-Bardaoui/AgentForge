---
name: django-security
description: Apply Django authentication, permissions, CSRF, validation, settings, and query-safety rules.
---

# Django security

## When to use this skill

Use this skill when adding views, forms, APIs, uploads, admin access, or any code that reads user input or touches credentials.

## Baseline

- Keep CSRF middleware enabled for session-authenticated forms. Use `@csrf_protect` where middleware is bypassed.
- Use Django's authentication system, `LoginRequiredMixin`, and permission decorators. Check object ownership explicitly.
- Validate input with forms or DRF serializers. Never trust `request.GET`, `request.POST`, or JSON directly.
- Query through the ORM with parameter binding. Never concatenate input into raw SQL.
- Keep `DEBUG = False` outside local development and set a real `ALLOWED_HOSTS`.
- Read `SECRET_KEY`, database credentials, and API keys from the environment.
- Use HTTPS in production and set secure, HTTP-only session and CSRF cookies.
- Escape template variables by default. Use `|safe` only for trusted, sanitized HTML.

## Data and uploads

- Enforce object-level permissions in every detail, update, and delete view.
- Validate uploaded files for size and content type; store them outside the code tree and serve private media through authorized views.
- For multi-tenant applications, scope queries by the active tenant and test cross-tenant access.

## Review checklist

- Is every view protected by authentication and permission checks?
- Are forms and serializers validating all write paths?
- Are secrets absent from settings, logs, and version control?
- Could an error page or API response leak internal fields?
- Are admin routes restricted to staff and reviewed for destructive actions?
