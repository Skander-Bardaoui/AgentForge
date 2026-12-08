---
name: symfony-architecture
description: Organize Symfony applications with thin controllers, autowired services, voters, Doctrine repositories, and Messenger handlers.
---

# Symfony architecture

## When to use this skill

Use this skill when creating a controller, adding a domain service, wiring configuration, or deciding where validation, authorization, and asynchronous work belong.

## Request flow

```text
route attribute
  -> Controller (thin)
  -> DTO + Validator (input)
  -> Voter (authorization)
  -> Service (domain)
  -> Entity + Repository (Doctrine)
  -> Serializer or Twig (output)
```

## Layout

```text
src/
  Controller/
  Dto/
  Entity/
  Repository/
  Security/Voter/
  Service/
  Message/
  MessageHandler/
config/
  packages/
  routes/
  services.yaml
migrations/
templates/
tests/
```

## Rules

- Controllers map a request to a service call and a response. Keep query building and business rules out of them.
- Use constructor injection with readonly properties. Autowiring keeps the graph explicit and testable.
- Validate request payloads with DTOs and the Validator component. Return `422` responses with field errors.
- Authorize with voters, not ad-hoc role checks spread across controllers.
- Put complex Doctrine queries in repository methods with bound parameters.
- Use Messenger for email, webhooks, and other slow work. Handlers must be idempotent and safe to retry.
- Add only the packs the application needs; the skeleton is intentionally small.

## Review checklist

- Does the controller contain only request mapping and response construction?
- Are services, repositories, and handlers autowired rather than fetched from the container?
- Is each mutation authorized by a voter or firewall rule?
- Are slow side effects dispatched as messages?
- Are new packs and environment variables documented?
