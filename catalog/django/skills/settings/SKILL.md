---
name: django-settings
description: Split Django settings by environment with validated environment variables, safe defaults, and deploy checks. Use when adding settings, preparing deployments, or separating local and production configuration.
---

# Django settings

## When to use this skill

Use this skill when adding a setting, splitting settings modules, or preparing a production deployment.

## Rules

- Organize settings in a package: `config/settings/{base,local,test,prod}.py`, with `DJANGO_SETTINGS_MODULE` selecting one.
- Read deploy-time values from environment variables with explicit casting and fail-fast validation (`django-environ`, `environs`, or a small parser).
- `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, and `CSRF_TRUSTED_ORIGINS` always come from the environment, never from source.
- Production defaults: `DEBUG=False`, `SECURE_SSL_REDIRECT=True`, `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, HSTS enabled behind TLS.
- Static files go through WhiteNoise or a CDN; media goes to object storage, not the app container.
- Logging is configured explicitly with a stdout handler for containers and a level per module.
- Run `python manage.py check --deploy` in CI with production settings.
- Keep secrets out of test fixtures; tests use deterministic values.

## Settings package

```python
# config/settings/base.py
import environ

env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env")  # local only; never in production images

SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = env.bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])

DATABASES = {"default": env.db("DATABASE_URL")}
```

```python
# config/settings/prod.py
from .base import *  # noqa: F403

DEBUG = False
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31_536_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
```

## Logging

```python
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
}
```

## Gotchas

- `env.bool("DEBUG")` applied to the string `"False"` is only safe with a real parser; `bool("False")` is `True`.
- `ALLOWED_HOSTS=[]` with `DEBUG=False` rejects every request; empty is not "allow everything".
- Loading `.env` files in containers hides missing deploy configuration. Read the environment directly in production.
- `CSRF_TRUSTED_ORIGINS` must include the scheme, for example `https://app.example.com`.
- A custom user model must be set before the first migration; changing it later is a data migration project.

## Review checklist

- Are settings split by environment with one base?
- Are required values validated at startup?
- Do production security switches match the TLS termination setup?
- Are static and media files served by the right layer?
- Does `check --deploy` pass in CI?
