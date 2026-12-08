---
name: laravel-architecture
description: Structure Laravel applications with thin controllers, form requests, policies, actions, and queued jobs.
---

# Laravel architecture

## When to use this skill

Use this skill when adding a feature, designing a controller, moving logic out of a model, or deciding where validation, authorization, and queued work belong.

## Request flow

```text
routes/api.php
  -> Controller (authorize, validate, delegate)
  -> FormRequest (validation and authorization)
  -> Action or Service (domain work)
  -> Model / Repository (persistence)
  -> Resource (response shaping)
```

## Layout

```text
app/
  Actions/
  Http/
    Controllers/
    Requests/
    Resources/
  Jobs/
  Models/
  Policies/
  Services/
database/
  factories/
  migrations/
routes/
  api.php
  web.php
tests/
  Feature/
  Unit/
```

## Rules

- Controllers receive a Form Request, call one action, and return a Resource or redirect. No query building in controllers.
- A Form Request owns validation and request-level authorization. Policies own resource authorization.
- Actions are single-purpose classes such as `CreateInvoice`. Services coordinate several actions or external systems.
- Models define relationships, casts, scopes, and small domain methods. Keep orchestration out of accessors and observers.
- Queue slow work with jobs. Make jobs idempotent, serialize IDs rather than models, and set retries and timeouts.
- Use database transactions around multi-write actions and dispatch events after the transaction commits when appropriate.
- Shape API output with Resources so internal columns never leak by accident.

## Review checklist

- Can the controller be read in under a minute?
- Is every request validated and every mutation authorized?
- Are slow side effects queued and retry-safe?
- Are relationships eager-loaded where lists are rendered?
- Are route names and resource URLs stable?
