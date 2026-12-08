---
name: nestjs-security
description: Harden NestJS APIs with validated input, guards, secure token handling, CORS, rate limits, and safe error responses.
---

# NestJS security

## When to use this skill

Use this skill when adding authentication, authorization, request validation, CORS, rate limiting, or secret handling to a NestJS API.

## Global validation

```typescript
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  }),
);
```

DTO validation is mandatory at the HTTP boundary:

```typescript
export class CreateOrderDto {
  @IsUUID()
  customerId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  lines!: OrderLineDto[];
}
```

## Authentication and authorization

Use a guard for authentication and a second check for resource-level authorization. Hiding a route is not authorization.

```typescript
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

@Controller('invoices')
@UseGuards(JwtAuthGuard)
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.invoices.getForUser(id, user.subject);
  }
}
```

In the service, scope every query by the authenticated owner or tenant. Do not rely on the UI to hide unauthorized records.

## Token validation

- Validate issuer, audience, expiry, and signature.
- Prefer asymmetric keys from a trusted JWKS endpoint.
- Use short-lived access tokens and a documented refresh strategy.
- Do not store long-lived tokens in `localStorage` in browser clients.
- Never log authorization headers or token contents.
- Accept only allowed algorithms; do not let the token choose an unsafe algorithm.

## HTTP hardening

```typescript
app.use(helmet());
app.enableCors({
  origin: ['https://app.example.com'],
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
});
```

Add rate limiting at the edge or with `@nestjs/throttler`, especially for login, registration, password reset, and token exchange endpoints.

## Error handling

- Return `401` for missing or invalid credentials.
- Return `403` for authenticated users without permission.
- Do not expose database errors, stack traces, or upstream URLs.
- Use a global exception filter to normalize responses and log server errors with correlation IDs.

## Secrets

- Load secrets through `ConfigService` or the deployment secret store.
- Validate required secrets at startup.
- Keep `.env` files out of version control.
- Rotate credentials and document the procedure.

## Review checklist

- Is every request body, query, and route parameter validated?
- Are authentication and resource ownership checked separately?
- Are CORS origins explicit?
- Are rate limits present on sensitive endpoints?
- Are secrets absent from logs and repository files?
- Do tests cover unauthenticated, forbidden, and allowed requests?

## Avoid

- Custom auth logic that parses tokens in every controller.
- `@Public()` or `@SkipAuth()` applied broadly.
- `origin: true` or wildcard CORS with credentials.
- Returning internal exception messages to clients.
- Storing passwords with reversible encryption.
- Trusting tenant IDs supplied by the client without checking membership.
