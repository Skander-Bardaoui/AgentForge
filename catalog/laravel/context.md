# Laravel context

## Stack

- Laravel 12 on PHP 8.3 with Composer 2.
- The generated project includes Artisan, Eloquent, Blade, migrations, queues, and the test runner.
- Pest is the default test runner in new Laravel applications; PHPUnit remains available.
- Frontend assets use Vite with npm, either through Blade and Tailwind or an Inertia/API split.

## Commands

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan test
php artisan serve
npm install
npm run dev
npm run build
```

Keep `.env` local. Commit `.env.example` with every required key and a safe placeholder value.

## Architecture

- Controllers stay thin: authorize, validate through Form Requests, delegate to an action or service, and return a response or API Resource.
- Put multi-step business logic in `app/Actions` or `app/Services` classes with constructor-injected dependencies.
- Eloquent models own relationships, scopes, casts, and small domain behavior. Avoid putting orchestration in models.
- Use Policies and Gates for authorization, Form Requests for validation, and API Resources for response shaping.
- Queue slow work with jobs and events. Keep jobs idempotent and retry-safe.
- Organize routes by concern (`routes/web.php`, `routes/api.php`) and use named routes for URL generation.

## Conventions

- Follow PSR-12 and the Laravel conventions already configured by the project.
- Prefer dependency injection and the container over facades inside domain classes. Facades are fine in controllers, jobs, and tests.
- Define `$fillable` or `$guarded` deliberately on every model. Never mass-assign request arrays without validation.
- Use migrations for every schema change and never edit an applied migration in a shared environment.
- Read configuration through `config()` and environment variables; do not call `env()` outside config files.
- Return typed responses (`JsonResponse`, resources) and avoid leaking internal exception details.
- Use `DatabaseTransactions` or `RefreshDatabase` in tests rather than shared fixture state.

## Testing

- Prefer feature tests that exercise HTTP routes, validation, authorization, and database effects.
- Use model factories for data setup and assert on observable responses and persisted state.
- Test queued jobs and events with `Queue::fake()` and `Event::fake()`.
- Cover validation failures, authorization failures, and empty states, not only the happy path.

## Things to avoid

- Business logic in controllers, Blade templates, or model accessors that hide queries.
- Raw SQL built by string interpolation; use bindings or the query builder.
- N+1 queries from missing `with()` eager loads.
- Committing `.env`, database dumps, or generated storage files.
- `dd()`, `dump()`, or debug routes left in production code.
- Disabling CSRF, authentication middleware, or mass-assignment protections to make a test pass.
