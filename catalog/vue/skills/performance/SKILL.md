---
name: vue-performance
description: Improve Vue 3.5 rendering and hydration performance with shallow reactivity, async components, lazy hydration, and bundle splits. Use when lists lag, hydration warnings appear, or bundles grow.
---

# Vue performance

## When to use this skill

Use this skill when a view renders slowly, large lists lag, hydration mismatches appear, or the bundle grows. Measure first.

## Rules

- Use `shallowRef` or `shallowReactive` for large immutable arrays and third-party instances. Deep reactivity on thousands of rows costs more than it saves.
- Use `v-memo` on rows that render expensively and change rarely. It is not a default; measure the win.
- Lazy-load routes and heavy widgets with `defineAsyncComponent` or dynamic route imports.
- Vue 3.5 supports lazy hydration for async components (`hydrateOnVisible`, `hydrateOnIdle`, `hydrateOnInteraction`). Use it for heavy below-the-fold content, not for the initial view.
- Split bundles per route, not per tiny leaf component.
- Keep derived data in `computed`; recompute only what changed instead of recomputing whole lists.

## Shallow state for large collections

```ts
import { shallowRef, triggerRef } from 'vue';

const rows = shallowRef<Row[]>([]);

async function load() {
  rows.value = await api.listRows();
}

function patchRow(index: number, next: Row) {
  rows.value[index] = next;
  triggerRef(rows);
}
```

Only use `triggerRef` for in-place changes; replacing `rows.value` triggers updates by itself.

## Async components

```ts
import { defineAsyncComponent } from 'vue';

const RevenueChart = defineAsyncComponent({
  loader: () => import('../components/RevenueChart.vue'),
  delay: 200,
  timeout: 10_000,
});
```

## Lazy hydration

```vue
<template>
  <HeavyReport hydrate-on-visible />
</template>

<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
const HeavyReport = defineAsyncComponent(() => import('../components/HeavyReport.vue'));
</script>
```

## Hydration stability

- Do not read `Date.now()`, `Math.random()`, or browser-only APIs during SSR render. They produce different server and client output.
- Keep the first render deterministic and move browser checks into `onMounted`.
- Do not mutate DOM directly inside setup on hydrated content.

## Gotchas

- `shallowRef` does not react to nested mutations; pair in-place updates with `triggerRef` or replace the array.
- `v-memo` with an incorrect dependency list renders stale rows. Include every value the row displays.
- Wrapping every component in `defineAsyncComponent` creates request waterfalls and layout shift. Reserve it for clearly heavy or below-the-fold content.
- Teleport targets that do not exist during SSR break hydration; use `defer` for client-only teleports.
- Vue 3.6 Vapor is opt-in per component and still stabilizing. Do not enable it in a Vue 3.5 project.

## Review checklist

- Is there a measured rendering or bundle problem?
- Are large collections shallowly reactive?
- Are heavy widgets lazy-loaded or lazily hydrated?
- Is first-render output deterministic for SSR?
- Did bundle analysis confirm the split?
