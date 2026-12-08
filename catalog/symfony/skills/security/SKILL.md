---
name: symfony-security
description: Configure Symfony firewalls, voters, CSRF protection, validation, and secrets without weakening defaults.
---

# Symfony security

## When to use this skill

Use this skill when adding authentication, role checks, admin routes, form handlers, file uploads, or any endpoint that exposes user data.

## Baseline

- Define explicit firewalls in `config/packages/security.yaml`. Keep `access_control` rules ordered from most to least specific.
- Use voters for resource authorization; roles are coarse-grained and do not prove ownership.
- Keep CSRF protection enabled for browser form submissions. Disable it only for a documented stateless API firewall.
- Validate all input DTOs with the Validator and reject invalid payloads before touching entities.
- Hash passwords with Symfony's configured password hasher. Never roll custom password storage.
- Store secrets in environment variables or the secrets vault. Never commit `.env.local` or credentials.
- Serve over HTTPS and set secure, HTTP-only session cookies.
- Rate-limit login and expensive endpoints with the RateLimiter component.

## Input and persistence

- Use Doctrine parameter binding; never concatenate input into DQL or SQL.
- Guard against mass assignment by mapping DTOs to entities explicitly.
- Validate uploaded files for size and MIME type, generate storage names, and keep private files outside the public directory.
- Escape Twig output by default. Use `|raw` only for trusted, sanitized HTML.

## Review checklist

- Is every route covered by a firewall and an access rule?
- Does each resource mutation check a voter for ownership and role?
- Are CSRF, validation, and parameter binding left intact?
- Could logs, error pages, or serialized entities leak secrets or internal fields?
- Are authentication endpoints rate-limited and audited?
