---
name: symfony-testing
description: Test Symfony services and HTTP behavior with KernelTestCase, WebTestCase, fixtures, and transaction isolation.
---

# Symfony testing

## When to use this skill

Use this skill when changing a controller, voter, service, message handler, or Doctrine query and you need a repeatable regression test.

## Setup

- Install `symfony/phpunit-bridge` and `symfony/browser-kit` for HTTP tests.
- Use a dedicated test database selected by `.env.test`.
- Add Doctrine fixtures and `dama/doctrine-test-bundle` so each test runs in a transaction.

## Service tests

- Extend `KernelTestCase` and fetch services from the booted container.
- Test one behavior per test and prefer real collaborators unless the dependency is external.
- Use ClockMock or a fixed clock when behavior depends on time.

## HTTP tests

- Extend `WebTestCase`, load fixtures, and use `$client->request(...)` with real routes.
- Assert status codes, redirects, flash messages, and rendered content through the crawler.
- Log in with `loginUser()` or a test firewall rather than posting real credentials repeatedly.
- Cover `401`, `403`, `404`, `422`, and the success path for every new endpoint.

## Handlers and messages

- Test Messenger handlers directly by instantiating them or fetching the handler service.
- Use `inMemoryTransport` to assert messages are dispatched, then run the handler in a separate test.
- Ensure handlers are idempotent and test the duplicate-delivery case.

## Review checklist

- Does the test fail if the behavior is removed?
- Is the database isolated between tests?
- Are external HTTP clients and mailers replaced by test doubles?
- Are authorization and validation failures covered?
- Do tests run with deprecations visible and without network access?
