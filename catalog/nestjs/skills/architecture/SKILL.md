---
name: nestjs-architecture
description: Structure NestJS applications with feature modules, thin controllers, explicit providers, validated DTOs, and reusable application services.
---

# NestJS architecture

## When to use this skill

Use this skill when creating a NestJS service, adding a module, reviewing dependency boundaries, or separating transport concerns from business rules.

## Target shape

```text
src/
  app.module.ts
  main.ts
  orders/
    orders.module.ts
    orders.controller.ts
    orders.service.ts
    dto/
      create-order.dto.ts
      order-response.dto.ts
    entities/
      order.entity.ts
    orders.service.spec.ts
  platform/
    config/
    database/
    logging/
```

Each feature module owns its controller, service, DTOs, persistence adapter, and tests. The root module imports feature modules and global platform configuration; it does not contain feature logic.

## Module example

```typescript
@Module({
  imports: [TypeOrmModule.forFeature([OrderEntity])],
  controllers: [OrdersController],
  providers: [OrdersService, OrdersRepository],
  exports: [OrdersService],
})
export class OrdersModule {}
```

Import `OrdersModule` where another feature needs `OrdersService`. Do not import providers by reaching into another feature's file.

## Controller example

```typescript
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateOrderDto): Promise<OrderResponseDto> {
    return this.orders.create(dto);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<OrderResponseDto> {
    return this.orders.get(id);
  }
}
```

Controllers handle routing, parsing, status codes, and transport DTOs. They delegate use cases and do not access repositories.

## Service example

```typescript
@Injectable()
export class OrdersService {
  constructor(private readonly orders: OrdersRepository) {}

  async create(dto: CreateOrderDto): Promise<OrderResponseDto> {
    const order = Order.create(dto.customerId, dto.lines);
    const saved = await this.orders.save(order);
    return OrderResponseDto.from(saved);
  }
}
```

## Dependency rules

1. Use constructor injection and `@Injectable()` providers.
2. Depend on narrow interfaces or tokens for replaceable infrastructure.
3. Keep modules acyclic. Extract a shared module only when both features genuinely share a contract.
4. Use `ConfigService` for environment configuration; validate values at startup.
5. Keep global pipes, filters, and interceptors limited to concerns that apply everywhere.
6. Prefer explicit exports over `@Global()` for feature providers.
7. Separate background workers, schedulers, and queue consumers into modules that reuse application services.

## Configuration

```typescript
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().uri().required(),
        PORT: Joi.number().port().default(3000),
      }),
    }),
  ],
})
export class AppModule {}
```

## Review checklist

- Does each route delegate to one service method?
- Are DTOs validated and mapped to response DTOs?
- Are module dependencies acyclic and intentional?
- Is configuration validated at startup?
- Can services be tested without an HTTP server?
- Are exception mappings implemented once?

## Avoid

- Business logic in controllers, guards, or entity hooks.
- A single module that provides every service.
- `forwardRef` chains that hide a circular design.
- Repository access from controllers.
- Returning entities with passwords, lazy relations, or internal fields.
- Global providers used to avoid defining clear module boundaries.
