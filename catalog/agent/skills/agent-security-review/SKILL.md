---
name: agent-security-review
description: Check changes for injection, broken access control, secret exposure, and unsafe defaults before shipping. Use when handling user input, authentication, file access, network calls, or dependencies.
---

# Agent security review

## When to use this skill

Use this skill whenever a change touches user input, authentication or authorization, file paths, subprocesses, network requests, serialized data, secrets, or dependencies.

## Rules

- Validate and normalize input at the boundary. Reject invalid shapes; do not sanitize by removing characters and hoping.
- Parameterize queries. Never build SQL, shell, or template commands by concatenating untrusted values.
- Escape output for its destination: HTML, attributes, URLs, logs, CSV, and shell.
- Check authorization on every operation, not only in the UI. The server must decide who may read or mutate a resource.
- Keep secrets in environment or secret stores. Never log tokens, passwords, cookies, or personal data.
- Use safe defaults: deny on error, least privilege, short token lifetimes, explicit allowlists.
- Resolve and constrain file paths before use; reject traversal outside the intended root.
- For subprocesses, pass argument arrays, avoid shells, and never interpolate user input into a command string.
- Pin and verify dependencies; review new packages for maintenance and scripts.

## Common patterns

```typescript
// Query: parameterized, never interpolated.
const rows = await db.query('select * from orders where id = $1', [orderId]);

// Path: resolve, then confirm it stays inside the allowed root.
const root = await realpath(uploadDir);
const target = await realpath(join(root, fileName));

if (!target.startsWith(root + sep)) {
  throw new Error('Path escapes the upload directory.');
}

// Authorization: check ownership on the server for every read.
const order = await orders.findForUser(orderId, session.userId);

if (!order) {
  return notFound();
}
```

## Review checklist

- [ ] Is every untrusted input validated against an explicit schema?
- [ ] Are queries and commands parameterized?
- [ ] Are outputs escaped for their destination?
- [ ] Are authorization checks present server-side on every new route or operation?
- [ ] Are secrets excluded from source, logs, and error messages?
- [ ] Are file paths confined to an intended root?
- [ ] Are new dependencies justified and reviewed?
- [ ] Do failures deny access rather than fall back to allow?

## Gotchas

- Client-side validation is UX, not security; enforce the same rules on the server.
- HTML escaping does not protect attributes, URLs, or JSON embedded in scripts; use the right encoder per context.
- Logging a request body can persist credentials; redact known secret fields before logging.
- Catching an authorization error and continuing as anonymous turns a bug into a breach.
- Symlinks bypass naive string checks; resolve the real path before comparing.

## Severity examples

- Blocking: unparameterized SQL, missing ownership check, hard-coded credentials.
- Should fix: verbose error messages revealing internals, long-lived tokens, permissive CORS.
- Nice to have: dependency updates, stricter CSP, additional logging of denied access.
