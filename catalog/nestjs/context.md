# NestJS context

## Stack

- Node.js 20.19 or newer, npm 10, TypeScript, and the NestJS CLI.
- NestJS modules, controllers, providers, guards, interceptors, pipes, and exception filters.
- `class-validator` and `class-transformer` for validated request DTOs.
- Jest and Supertest for unit and end-to-end tests.
- PostgreSQL with TypeORM when the project needs relational persistence; keep database access behind repositories or feature services.

## Commands

```bash
npm install
npm run start:dev
npm run build
npm test
npm run test:e2e
npm run lint
```

The catalog scaffold runs `nest new` with npm and strict TypeScript. Run it in an empty target directory. Do not combine generated code with an existing project without reviewing the overwrite prompts.

## Architecture

- Organize by feature module: `src/orders/orders.module.ts`, controller, service, DTOs, and persistence adapters.
- A module should export only what other modules need. Importing a provider directly from another module's file breaks encapsulation.
- Controllers handle transport concerns and delegate to services. Services own business rules and transactions.
- Use dependency injection with constructor parameters. Prefer interfaces or tokens for replaceable infrastructure such as email or object storage.
- Keep global concerns global only when they apply to every route: validation pipe, exception filter, logging interceptor, and request correlation.
- Use `ConfigModule` with validated environment variables. Do not read `process.env` throughout feature code.
- Separate HTTP transport from application logic so a worker, queue consumer, or CLI can reuse the same services.

## Conventions

- DTOs use `class-validator` decorators. Enable `whitelist`, `forbidNonWhitelisted`, and `transform` in the global validation pipe.
- Return plain serializable response DTOs, not ORM entities with lazy relations or password fields.
- Throw Nest HTTP exceptions in transport-facing code, or map domain errors through a global exception filter.
- Use `Logger` from Nest instead of `console.log`; include request or correlation IDs where possible.
- Keep async code promise-based and avoid unhandled floating promises.
- Use `@nestjs/config` and typed configuration factories for ports, URLs, timeouts, and secrets.
- Document module boundaries and test commands in the project's `AGENTS.md`.

## Testing

- Instantiate services with `Test.createTestingModule` and mock external providers.
- Use Supertest against a test application for route contracts, validation, auth, and status codes.
- Use a disposable database or Testcontainers for persistence tests. Never point tests at a shared development database.
- Test guards and pipes directly when they contain non-trivial logic.
- Close the Nest application and database connections after each e2e suite.

## Things to avoid

- Business logic in controllers or entity lifecycle hooks.
- A single `AppModule` containing every provider.
- Trusting request bodies without DTO validation or enabling validation only on selected routes.
- Returning stack traces, SQL errors, or secrets from exception filters.
- `synchronize: true` in any environment that shares data.
- Long-running CPU work on the HTTP event loop; move it to a queue or worker.
- Circular module imports used as a substitute for a clear shared boundary.
