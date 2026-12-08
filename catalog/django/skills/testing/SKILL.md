---
name: django-testing
description: Test Django models, views, forms, and APIs with TestCase, factories, and query assertions.
---

# Django testing

## When to use this skill

Use this skill when changing a model, view, form, permission rule, or migration and you need a regression test.

## Test layout

- Keep tests beside the app: `apps/orders/tests/test_views.py`, `test_models.py`, `test_services.py`.
- Use Django's `TestCase` for database behavior or pytest-django when the project already uses pytest.
- Build data with `factory_boy` factories or explicit helpers; avoid shared mutable fixtures.

## Views and APIs

- Use `self.client` or DRF's `APIClient` against real URLs via `reverse()`.
- Cover authentication (`401` or redirect), permission denial (`403`), missing objects (`404`), validation errors (`400`/`422`), and success.
- Assert response content and database effects, not internal call order.
- Test pagination and filtering for list endpoints.

## Models and services

- Test constraints, `clean()` behavior, and custom managers directly.
- Wrap multi-step service tests with expected transaction behavior.
- Use `assertNumQueries` when eager loading is part of the contract.

## Migrations

- Apply migrations on a fresh test database as part of CI.
- Test data migrations separately and make them reversible when practical.

## Review checklist

- Does the test fail if the behavior is reverted?
- Is test data isolated between tests?
- Are permissions and validation failures covered?
- Are slow external calls patched at the boundary?
- Does the suite run without network access?
