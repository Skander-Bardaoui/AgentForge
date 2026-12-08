---
name: vue-state-management
description: Choose Pinia setup stores for shared client state and a query layer for server data, avoiding duplicated or over-globalized state. Use when deciding where Vue state lives, adding Pinia, or fixing stale store data.
---

# Vue state management

## When to use this skill

Use this skill when adding shared state, introducing Pinia, connecting server data, or reviewing what belongs in a store.

## Decision guide

| State kind                                          | Default choice                                |
| --------------------------------------------------- | --------------------------------------------- |
| Input values, open/closed UI, hover                 | `ref` in the closest component                |
| Shared wizard or filter state across nearby components | `provide`/`inject` in the feature subtree  |
| Shared client state across distant routes           | Pinia store                                   |
| Server data, caching, retries, invalidation         | Pinia Colada or the project's query layer     |
| URL-addressable filters and tabs                    | Vue Router query params                       |

Do not place server data in Pinia just because one screen needs it. A query layer already caches, deduplicates, and invalidates.

## Setup store

```ts
// src/stores/cart.ts
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

export const useCartStore = defineStore('cart', () => {
  const lines = ref<CartLine[]>([]);

  const total = computed(() => lines.value.reduce((sum, line) => sum + line.price * line.quantity, 0));
  const count = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0));

  function add(line: CartLine) {
    const existing = lines.value.find((entry) => entry.productId === line.productId);

    if (existing) {
      existing.quantity += line.quantity;
    } else {
      lines.value.push({ ...line });
    }
  }

  function clear() {
    lines.value = [];
  }

  return { lines, total, count, add, clear };
});
```

- Getters are `computed`. Mutations are plain functions ("actions").
- Destructure with `storeToRefs` for state and getters; call actions from the store instance.

```ts
const cart = useCartStore();
const { total, count } = storeToRefs(cart);
const { add } = cart;
```

## Server state

With Pinia Colada:

```ts
const { data: orders, isLoading, refetch } = useQuery({
  key: () => ['orders'],
  query: () => api.listOrders(),
});
```

Invalidate with `queryCache.invalidateQueries({ key: ['orders'] })` after mutations. Do not mirror query results into a store.

## Persistence

Use a persistence plugin with an explicit allowlist per store, version the payload, and store only what the server cannot reconstruct. Never persist tokens in `localStorage`; use httpOnly cookies.

## Gotchas

- Destructuring a store directly (`const { total } = useCartStore()`) loses reactivity. Use `storeToRefs`.
- Replacing state by assigning a new object is fine in setup stores; mutating deeply reactive state in hot loops is slower than replacing arrays.
- Registering Pinia after the router or app mount produces "no active Pinia" errors; install it before any store is used.
- Stores are singletons per app. Per-request state belongs in SSR-safe app-level providers, not module state.
- Circular stores mask an architecture problem. Move shared behavior into a plain module both stores import.

## Review checklist

- Is each piece of state owned at the lowest level that needs it?
- Is server data in the query layer instead of a store?
- Are destructured bindings wrapped in `storeToRefs`?
- Is persisted state versioned and free of secrets?
- Is there any action that duplicates query invalidation?
