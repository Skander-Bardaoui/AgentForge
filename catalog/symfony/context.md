# Symfony context

## Stack

- Symfony 7.3 on PHP 8.3 with Composer 2.
- The `symfony/skeleton` template is intentionally minimal. Add `symfony/webapp-pack`, `symfony/orm-pack`, `symfony/serializer-pack`, or `symfony/messenger` only when the application needs them.
- Services are autowired and autoconfigured from `config/services.yaml`.
- PHPUnit is the default test runner once `symfony/phpunit-bridge` is installed.

## Commands

```bash
composer install
php bin/console about
php bin/console cache:clear
php bin/console doctrine:migrations:migrate
php bin/console messenger:consume async
php bin/phpunit
symfony server:start
```

The Symfony CLI is optional. Without it, run the application with the project's configured web server and PHP-FPM.

## Architecture

- Keep controllers thin. Validate with DTOs and the Validator, authorize with voters, and delegate domain work to services.
- Organize domain code under `src/` by concern: `Controller`, `Entity`, `Repository`, `Service`, `Security/Voter`, `MessageHandler`, and `Dto`.
- Use constructor injection and readonly dependencies. Constructor property promotion is preferred.
- Route with attributes on controller methods and name every route. Keep route prefixes and requirements explicit.
- Persist through Doctrine entities and repositories. Put complex queries in repository methods, not controllers.
- Use Messenger for slow or external work and keep message handlers idempotent.
- Store configuration in `config/` and secrets in environment variables or the Symfony secrets vault.

## Conventions

- Follow PSR-12 and start PHP files with `declare(strict_types=1);`.
- Prefer final classes for services unless the class is designed for extension.
- Use `readonly` for immutable value objects and constructor-injected collaborators.
- Type every method argument and return value. Avoid array shapes when a DTO expresses the contract.
- Use Symfony's Serializer and Validator instead of hand-written parsing in controllers.
- Keep templates presentational; expose prepared view models rather than entities with lazy relations.
- Add database migrations for every schema change and review generated SQL before running it.

## Testing

- Extend `KernelTestCase` for services and `WebTestCase` for HTTP behavior.
- Use Doctrine fixtures and a dedicated test database. Wrap mutating tests in transactions.
- Test validation errors, security access control, and not-found responses alongside success paths.
- Use `symfony/phpunit-bridge` to keep deprecations visible and fail on new ones when practical.

## Things to avoid

- Business logic in controllers, Twig templates, or entity listeners that trigger hidden queries.
- Fetching services from the container at runtime instead of injecting them.
- Raw SQL concatenation; use Doctrine query builders with bound parameters.
- Disabling CSRF protection, voters, or the firewall in production configuration.
- Committing `.env.local`, secrets, or cache and log directories.
- Unbounded eager loading or serializing entities directly from controllers.
