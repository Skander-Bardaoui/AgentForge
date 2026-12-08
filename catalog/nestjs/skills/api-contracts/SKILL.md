---
name: nestjs-api-contracts
description: Publish a stable NestJS REST contract with OpenAPI generation, versioning, pagination, and predictable resource shapes. Use when creating endpoints, versioning an API, or generating client documentation.
---

# NestJS API contracts

## When to use this skill

Use this skill when adding or changing endpoints, versioning a public API, or generating OpenAPI docs.

## Rules

- Generate OpenAPI from DTOs and the CLI plugin (`@nestjs/swagger`), not by hand-writing every `@ApiProperty`. DTOs stay the single source for validation and documentation.
- Version APIs through Nest's versioning: URI (`/v1/orders`), header, or media type. Choose one strategy per API and stop changing it.
- Define collection responses with a stable envelope: `{ items, page, pageSize, total }`. Do not return bare arrays that leaves no room for metadata.
- Use `@Param('id', ParseUUIDPipe)` and UUID identifiers plus ISO 8601 UTC timestamps. Never expose auto-increment IDs in public contracts.
- Document error responses with the same schema used at runtime (code, message, optional fields).
- Pagination, filtering, and sorting are part of the contract: document defaults, maxima, and allowed fields.
- Deprecate by adding new fields and versions, never by changing the meaning of an existing field.

## Versioning and docs

```ts
// src/main.ts
const app = await NestFactory.create(AppModule);

app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

const config = new DocumentBuilder()
  .setTitle('Orders API')
  .setVersion('1.0')
  .addBearerAuth()
  .build();

SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
```

```ts
@Controller({ path: 'orders', version: '1' })
export class OrdersController {
  @Get()
  list(@Query() query: ListOrdersQuery): Promise<Page<OrderResponse>> {
    return this.orders.list(query);
  }
}
```

## Response mapping

```ts
export class OrderResponse {
  id!: string;
  customer!: string;
  total!: number;
  status!: 'open' | 'paid' | 'closed';
  createdAt!: string;
}

function toOrderResponse(order: Order): OrderResponse {
  return {
    id: order.id,
    customer: order.customer,
    total: order.total.toNumber(),
    status: order.status,
    createdAt: order.createdAt.toISOString(),
  };
}
```

Entities never appear in responses. Services return domain objects; controllers map them to response DTOs.

## Pagination contract

```ts
export class ListOrdersQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}
```

Document that ordering is stable (for example `createdAt DESC, id DESC`) so pagination does not skip rows.

## Gotchas

- The Swagger CLI plugin must be enabled in `nest-cli.json`; otherwise decorators stay manual and drift from validation.
- A new required field in a response is a breaking change for typed clients. Add optional fields first.
- Returning `Date` objects serializes to an ISO string but assumes UTC; convert explicitly for consistency.
- Decimals serialized as numbers lose precision above JavaScript's safe integer range. Serialize money as strings.
- Versioning one controller but not its nested resources creates mixed URLs that clients cannot compose.

## Review checklist

- Is OpenAPI generated from DTOs?
- Is the versioning strategy consistent?
- Do all collections share one pagination envelope with stable ordering?
- Are entities mapped at the boundary?
- Are errors and money formats part of the documented contract?
