---
name: nestjs-testing
description: Test NestJS services with the Nest testing module and verify HTTP contracts with Supertest and disposable infrastructure.
---

# NestJS testing

## When to use this skill

Use this skill when adding unit or end-to-end tests to a NestJS service, replacing brittle mocks, or setting up test infrastructure.

## Commands

```bash
npm test
npm run test:watch
npm run test:cov
npm run test:e2e
```

Keep e2e tests in a separate Jest configuration and use a disposable database. Never run destructive tests against a shared environment.

## Unit test example

```typescript
describe('OrdersService', () => {
  let service: OrdersService;
  const repository = {
    save: jest.fn(),
    findById: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [OrdersService, { provide: OrdersRepository, useValue: repository }],
    }).compile();

    service = module.get(OrdersService);
  });

  it('returns a response for a saved order', async () => {
    repository.save.mockResolvedValue(orderFixture());

    const result = await service.create(createOrderFixture());

    expect(result.id).toBe('order-1');
    expect(repository.save).toHaveBeenCalledTimes(1);
  });

  it('throws not found for a missing order', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.get('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
```

## E2E test example

```typescript
describe('Orders (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(OrdersRepository)
      .useValue(inMemoryOrdersRepository())
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects an invalid order', async () => {
    await request(app.getHttpServer()).post('/orders').send({ lines: [] }).expect(400);
  });
});
```

Use real DTO validation in e2e tests so route contracts include serialization and status codes.

## What to test

- Domain invariants in services.
- DTO validation and transformation at the HTTP boundary.
- Authentication and authorization outcomes.
- Not-found, conflict, and malformed input paths.
- Persistence queries with a real database when SQL behavior matters.
- Queue or webhook handlers with idempotency checks.

## Rules

- Mock external providers, not the service under test.
- Prefer narrow repositories and stable fixtures over large object graphs.
- Clear mocks between tests; do not share mutable state through module-level variables.
- Close the Nest application and database connections in `afterAll`.
- Use `await` for every assertion that returns a promise.
- Assert status codes and response shapes, not raw stack traces.
- Use Testcontainers or an isolated database image for integration tests.

## Avoid

- Testing private methods through `as any`.
- Snapshotting entire error responses.
- `setTimeout` to wait for asynchronous work.
- A shared development database.
- Mocking DTO validation away in e2e tests.
- Assertions that depend on generated UUIDs or current timestamps.
