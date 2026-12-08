---
name: laravel-testing
description: Write Laravel feature and unit tests with factories, RefreshDatabase, HTTP assertions, and fakes.
---

# Laravel testing

## When to use this skill

Use this skill when adding a route, action, job, policy, or bug fix and you need a repeatable test that proves the behavior.

## Feature tests

- Extend `Tests\TestCase` and use `RefreshDatabase` for database-backed behavior.
- Arrange data with factories; avoid shared fixture state between tests.
- Exercise the route with `$this->getJson(...)`, `postJson`, `actingAs`, and assert status, JSON shape, and database effects.
- Cover validation failures (`422`), authentication (`401`), authorization (`403`), missing records (`404`), and the success path.
- Assert what changed in the database with `assertDatabaseHas` or `assertDatabaseMissing` instead of re-querying without assertions.

```php
public function test_guest_cannot_create_an_invoice(): void
{
    $this->postJson('/api/invoices', [])->assertUnauthorized();
}

public function test_user_cannot_create_an_invoice_for_another_tenant(): void
{
    $user = User::factory()->create();

    $this->actingAs($user)
        ->postJson('/api/invoices', ['tenant_id' => 'other'])
        ->assertForbidden();
}
```

## Jobs and events

- Use `Queue::fake()` and assert `assertPushed` with the expected payload.
- Use `Event::fake()` when the event is not the behavior under test; test listeners separately.
- For jobs that must run, call `handle()` directly or use `Queue::fake()` plus a focused test of the handler.

## Unit tests

- Test actions and value objects without booting HTTP when the logic is pure.
- Freeze time with `travelTo` when assertions depend on dates.
- Keep one behavior per test and name it with `test_<behavior>` or a Pest `it('...')` description.

## Review checklist

- Does the test fail if the production change is reverted?
- Are failures, not only success paths, covered?
- Is the test independent of execution order and local database state?
- Are external services faked at the boundary?
