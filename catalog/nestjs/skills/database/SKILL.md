---
name: nestjs-database
description: Use NestJS persistence adapters, TypeORM entities, migrations, transactions, and query patterns that keep entities out of HTTP responses.
---

# NestJS database

## When to use this skill

Use this skill when adding relational persistence, entities, migrations, transactions, or query optimization to a NestJS service.

## Persistence boundary

Keep ORM entities and repositories inside the feature. Services should return domain objects or response DTOs.

```text
orders/
  orders.service.ts
  dto/order-response.dto.ts
  persistence/order.entity.ts
  persistence/orders.repository.ts
```

If the project uses Prisma instead of TypeORM, keep the same boundary: feature repositories wrap the Prisma client and services never expose generated models directly.

## Data source configuration

```typescript
TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'postgres',
    url: config.getOrThrow<string>('DATABASE_URL'),
    autoLoadEntities: true,
    synchronize: false,
    migrationsRun: false,
    logging: config.get('NODE_ENV') === 'development' ? ['error', 'warn'] : ['error'],
  }),
});
```

`synchronize` must remain false outside disposable local experiments. Run migrations as a separate deployment step.

## Entity example

```typescript
@Entity({ name: 'orders' })
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ type: 'varchar', length: 32 })
  status!: OrderStatus;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @OneToMany(() => OrderLineEntity, (line) => line.order, { cascade: true })
  lines!: OrderLineEntity[];
}
```

Use explicit column names and types when they differ from the default naming strategy.

## Repository example

```typescript
@Injectable()
export class OrdersRepository {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly repository: Repository<OrderEntity>,
  ) {}

  async findSummaries(customerId: string, page: number, size: number) {
    const [rows, total] = await this.repository.findAndCount({
      where: { customerId },
      order: { createdAt: 'DESC' },
      skip: page * size,
      take: size,
      select: ['id', 'status', 'createdAt'],
    });

    return { rows, total };
  }
}
```

## Transactions

Use a transaction for multi-row invariants and operations that must succeed or fail together.

```typescript
async transfer(id: string, targetId: string): Promise<void> {
  await this.dataSource.transaction(async (manager) => {
    const source = await manager.findOneOrFail(OrderEntity, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    const target = await manager.findOneOrFail(OrderEntity, {
      where: { id: targetId },
      lock: { mode: 'pessimistic_write' },
    });
    source.moveTo(target);
    await manager.save([source, target]);
  });
}
```

Keep transactions short. Do not call external services while holding a transaction open.

## Query rules

- Use migrations for every schema change.
- Add indexes for real filters and sort keys.
- Paginate list endpoints with a stable order.
- Avoid loading relations that the response does not use.
- Watch for N+1 queries and prefer joins or batched loaders where appropriate.
- Select only required columns for list endpoints.
- Use database constraints for uniqueness and referential integrity.

## Testing

- Use Testcontainers with PostgreSQL for migrations and non-trivial queries.
- Test unique constraints, transaction rollback, pagination boundaries, and tenant scoping.
- Keep test data factories explicit and isolated.
- Never point integration tests at a shared database.

## Avoid

- `synchronize: true` in shared environments.
- Returning TypeORM entities with relations from controllers.
- Constructor-level `findOne` in loops that creates N+1 queries.
- Using `any` for query conditions that bypass type checking.
- Storing money as floating point.
- String-concatenated SQL.
- Long-running transactions around network calls.
