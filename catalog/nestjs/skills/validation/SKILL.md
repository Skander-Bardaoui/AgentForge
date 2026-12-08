---
name: nestjs-validation
description: Validate NestJS requests with DTOs, a global ValidationPipe, and consistent exception responses. Use when defining endpoints, adding DTOs, or normalizing API errors.
---

# NestJS validation and errors

## When to use this skill

Use this skill when adding an endpoint, defining request DTOs, or making error responses consistent.

## Rules

- Enable one global `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, and `transformOptions: { enableImplicitConversion: false }`.
- DTOs are classes with class-validator decorators. Types alone do not validate at runtime.
- Avoid `enableImplicitConversion`; it silently turns `"true"` into `true` and masks malformed input. Convert with explicit `@Type()` where a transform is intended.
- Nested objects need `@ValidateNested()` and `@Type(() => ChildDto)`. Arrays need `@IsArray()` plus `@ValidateNested({ each: true })`.
- Custom validators are reusable classes implementing `ValidatorConstraint` or decorators using `registerDecorator`.
- Normalize error responses with `exceptionFactory` so every client parses the same envelope.
- Map domain errors to HTTP status codes with exception filters. Never let ORM or stack details reach the client.

## Global pipe

```ts
// src/main.ts
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) => {
      const fields = flattenValidationErrors(errors);
      return new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed.',
        fields,
      });
    },
  }),
);
```

## DTO

```ts
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderLineDto {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;
}

export class CreateOrderDto {
  @IsString()
  @IsNotEmpty()
  customer!: string;

  @IsEmail()
  email!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  lines!: OrderLineDto[];
}
```

## Error filter

```ts
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    const body = exception instanceof HttpException ? exception.getResponse() : null;
    const message = status === 500 ? 'Unexpected server error.' : extractMessage(body);

    response.status(status).json({ code: codeFor(status), message });
  }
}
```

Register with `app.useGlobalFilters(new HttpExceptionFilter())`; log the full exception server-side with a request id.

## Gotchas

- DTO classes must be plain classes. Interfaces disappear at runtime and validate nothing.
- `whitelist: true` strips unknown fields, but `forbidNonWhitelisted: true` is what rejects them. Choose deliberately.
- Query and param values are strings; use `ParseIntPipe`, `ParseUUIDPipe`, or explicit `@Type` conversion.
- `@IsOptional()` treats `null` as present. Use `@ValidateIf((o) => o.field !== undefined)` when `null` must be rejected.
- Validation messages from class-validator are English-only; localize at the exception factory if the API is user-facing.

## Review checklist

- Is there one global validation policy?
- Does every endpoint use a validating DTO?
- Are nested and array payloads typed for transformation?
- Is the error envelope identical across endpoints?
- Do 500 responses hide internal details while logs keep them?
