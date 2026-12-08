# Spring Boot context

## Stack

- Java 21, Spring Boot 3.5, and the Maven Wrapper checked into the repository.
- Spring Web for HTTP, Bean Validation for request contracts, Spring Data JPA for relational persistence, and Flyway for schema migrations.
- Actuator for health and metrics; configure only the endpoints the deployment exposes.
- JUnit 5, Mockito, Spring Boot Test, and Testcontainers for verification.

## Commands

Run commands from the project root and prefer the wrapper so every machine uses the same Maven version.

```bash
./mvnw test
./mvnw verify
./mvnw spring-boot:run
./mvnw -DskipTests package
```

The catalog scaffold downloads a Spring Initializr archive. Extract it before opening the project:

```bash
unzip agentforge-service.zip
cd agentforge-service
./mvnw test
```

On Windows use `mvnw.cmd` or Git Bash with the wrapper script. The wrapper needs a JDK 21 but does not need a globally installed Maven.

## Architecture

- Keep the application class in a top-level package and place feature code in subpackages by capability, for example `orders`, `catalog`, and `identity`.
- Within a feature, separate inbound HTTP adapters (`web`), application services, domain types, and persistence adapters. Avoid a repository-wide `controller`/`service`/`repository` split that hides feature boundaries.
- Controllers translate HTTP to application calls. Services own transactions and business rules. Repositories own persistence details.
- Use constructor injection. Prefer records for immutable request and response models.
- Put cross-cutting behavior in small, explicit components: `@RestControllerAdvice` for problem responses, filters for correlation IDs, and configuration properties for typed settings.
- Use profile-specific configuration (`application-local.yml`, `application-prod.yml`) and environment variables for deployment values. Never commit credentials.

## Conventions

- Return `ProblemDetail` or a consistent error envelope from exception handlers.
- Validate request bodies with `jakarta.validation` annotations and `@Valid`; do not hand-roll field checks in controllers.
- Keep entities inside the persistence boundary. Map to DTOs before returning data across the HTTP boundary.
- Annotate write operations with `@Transactional` at the service boundary. Keep read-only queries explicit with `@Transactional(readOnly = true)`.
- Name REST resources with plural nouns and use HTTP status codes consistently. Do not put verbs in paths when a method and resource already express the action.
- Configure `spring.jpa.hibernate.ddl-auto=validate` in deployed environments and manage schema changes with Flyway.
- Add Actuator health checks and structured logging before production deployment.

## Testing

- Unit-test services with Mockito only for collaborator boundaries.
- Use `@WebMvcTest` for controller contracts and validation, and `@DataJpaTest` or Testcontainers for persistence behavior.
- Use `@SpringBootTest` sparingly for full wiring and integration flows.
- Reset mutable test data between tests and avoid order-dependent assertions.
- Test authorization and validation failures, not only success paths.

## Things to avoid

- Field injection, hidden static state, and service locators.
- Exposing JPA entities directly from controllers or serializing lazy relationships.
- `ddl-auto=update` in shared or production environments.
- Catching `Exception` in controllers and returning `200 OK`.
- Wildcard CORS, disabled CSRF without a documented stateless-token design, and secrets in `application.yml`.
- Blocking calls inside reactive pipelines if the project adopts WebFlux later.
