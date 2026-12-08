---
name: vue-routing
description: Structure Vue Router routes with lazy components, typed metadata, guards, and route-level data loading. Use when adding pages, protecting routes, or sharing filters through the URL.
---

# Vue routing

## When to use this skill

Use this skill when adding a route, lazy-loading a page, adding navigation guards, or moving URL state into the router.

## Rules

- Lazy-load page components: `component: () => import('../pages/OrdersPage.vue')`. Keep the initial bundle to the shell and the landing route.
- Type route params and metadata. With unplugin-vue-router, generated types make names and params checked.
- Use `beforeEnter` for route-specific rules and global guards only for cross-cutting concerns such as session refresh.
- Guards must either return `true`, return a redirect location, or return `false` deliberately. Never leave an async guard without a return value.
- Filters, tabs, and pagination that must survive reloads belong in query params.
- Data loaders (`defineBasicLoader`) are experimental. Prefer fetching in the page's query layer unless the project already standardizes on loaders.
- Set `scrollBehavior` once to restore or reset scroll on navigation.

## Route table

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router';
import { useSessionStore } from '../stores/session';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: () => import('../pages/DashboardPage.vue') },
    {
      path: '/orders',
      name: 'orders',
      component: () => import('../pages/OrdersPage.vue'),
      meta: { requiresAuth: true },
      beforeEnter: (to) => {
        const status = to.query.status;
        if (status !== undefined && !['open', 'paid', 'closed'].includes(String(status))) {
          return { name: 'orders', query: { ...to.query, status: 'open' } };
        }
        return true;
      },
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../pages/NotFoundPage.vue') },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
});

router.beforeEach(async (to) => {
  const session = useSessionStore();
  await session.ensureLoaded();

  if (to.meta.requiresAuth && !session.user) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
});

export default router;
```

## URL state in components

```vue
<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const status = computed(() => String(route.query.status ?? 'open'));

function selectStatus(next: string) {
  void router.replace({ query: { ...route.query, status: next } });
}
</script>
```

Normalize unknown query values in a guard or computed getter; users can type any URL.

## Typed meta

```ts
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    title?: string;
  }
}
```

## Gotchas

- Registering the router before Pinia means guards cannot use stores. Install Pinia first.
- A guard that returns `false` on the first load leaves a blank screen. Prefer redirecting to a real route.
- Reusing a route component between params does not re-run `setup`; watch the param or use `onBeforeRouteUpdate`.
- Hash history hides deep-link problems in development; production history mode needs a server fallback.
- Lazy-loading every component fragments the bundle into too many requests. Split per page, not per component.

## Review checklist

- Are pages lazy-loaded and the shell small?
- Do guards always return a value?
- Is shareable state in the URL?
- Do params and metadata have types?
- Does direct navigation to any route work in production?
