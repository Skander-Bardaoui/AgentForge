---
name: django-architecture
description: Structure Django projects with focused apps, thin views, services, and deliberate ORM query paths.
---

# Django architecture

## When to use this skill

Use this skill when starting a Django project, adding an app, designing views, or moving logic out of models and templates.

## Layout

```text
config/
  settings/
  urls.py
  asgi.py
  wsgi.py
apps/
  orders/
    admin.py
    models.py
    selectors.py
    services.py
    urls.py
    views.py
    tests/
manage.py
```

## Rules

- One app owns one bounded concern. An app exposes models and views; other apps call its services instead of reaching into internals.
- Views validate with forms or serializers, authorize explicitly, call a service, and return a response.
- Services own multi-step write workflows and run inside `transaction.atomic()` when several rows change together.
- Selectors own reusable read queries and apply `select_related` and `prefetch_related` deliberately.
- Models define fields, constraints, indexes, and small behavior. Keep request handling out of models.
- Set `AUTH_USER_MODEL` before the first migration when a custom user model is planned.
- Name URLs and use `reverse()` or `{% url %}` rather than hard-coded paths.

## Review checklist

- Is the project split into apps with clear ownership?
- Does each view have one job and explicit authorization?
- Are writes wrapped in transactions where needed?
- Are list queries paginated and eager-loaded?
- Are settings and secrets read from the environment?
