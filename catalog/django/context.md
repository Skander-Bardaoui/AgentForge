# Django context

## Stack

- Django 5.2 on Python 3.12 with pip.
- The project package defaults to `config`; application code lives in separate Django apps.
- Django templates, the ORM, migrations, and the admin are available without extra dependencies.
- Add Django REST Framework only when the project exposes an API for external clients.

## Commands

```bash
python -m venv .venv
.venv\Scripts\activate            # Windows
source .venv/bin/activate         # macOS and Linux
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
python manage.py test
python manage.py makemigrations
python manage.py createsuperuser
```

Pin dependencies in `requirements.txt`. Keep virtual environments and database files out of version control.

## Architecture

- Split the application into focused apps (`accounts`, `orders`, `billing`), each with its own models, views, forms, URLs, admin, and tests.
- Keep views thin: validate with forms or serializers, authorize explicitly, and delegate multi-step work to `services.py`.
- Put reusable query logic in custom managers or selectors. Use `QuerySet` methods and `select_related`/`prefetch_related` instead of follow-up queries.
- Use class-based views for standard CRUD and function views for small endpoints. Name every URL pattern.
- Store settings in `config/settings/` and read secrets from environment variables.
- Use Django signals sparingly; prefer explicit service calls for core behavior.
- Set `AUTH_USER_MODEL` before the first migration when a custom user model is planned.

## Conventions

- Follow PEP 8 and Django's naming: `snake_case` for functions and fields, `PascalCase` for classes.
- Define `__str__` on models and explicit `related_name` on foreign keys.
- Use `get_object_or_404` in views and enforce ownership with `PermissionRequiredMixin`, decorators, or explicit checks.
- Validate all input through forms or serializers; never trust `request.GET` or JSON payloads directly.
- Use timezone-aware datetimes (`USE_TZ = True`) and store UTC.
- Commit migrations and review them for destructive changes before applying.
- Keep templates presentational. Avoid queries inside templates and use `{% url %}` for links.

## Testing

- Use Django's `TestCase` (or pytest-django) for model, view, and form behavior.
- Build data with factories (`factory_boy`) or explicit helpers, not shared mutable fixtures.
- Test authorization, validation errors, redirects, and empty states as well as success paths.
- Use `assertNumQueries` or query-count checks when a view’s performance depends on eager loading.
- Run the full test suite before merging; migrations must apply cleanly on a fresh database.

## Things to avoid

- Raw SQL built with string interpolation; use the ORM or bound parameters.
- `DEBUG = True` or a hard-coded `SECRET_KEY` outside local development.
- A wildcard `ALLOWED_HOSTS` or disabled CSRF protection in deployed environments.
- Business logic in templates, model signals, or admin classes.
- Storing derived data twice instead of querying it.
- `Model.objects.all()` in list views without pagination or filtering.
