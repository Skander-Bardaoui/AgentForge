---
name: vue-composables
description: Extract Vue 3.5 composables that return refs, clean up side effects, and reuse stateful logic without global state. Use when sharing logic between components, fixing leaked watchers, or reviewing a use* function.
---

# Vue composables

## When to use this skill

Use this skill when two components need the same stateful logic, a watcher keeps firing after unmount, or a composable has grown tangled.

## Rules

- Name composables `useSomething` and place them in `src/composables/` or next to their feature.
- Return refs. Returning a `reactive` object can be destructured only with care; refs survive destructuring and wrap/unwrap predictably.
- Accept refs or getters as inputs and normalize with `toValue()`. Do not force callers to pass `.value`.
- Register cleanup with `onScopeDispose` or `onWatcherCleanup`. Clear timers, abort requests, and remove listeners.
- Create scoped helpers with `effectScope` only when logic must be disposed independently of a component.
- Use `useTemplateRef` (Vue 3.5) instead of matching ref strings in template and script.
- A pure transformation is not a composable. Keep it a plain function.

## Shape

```ts
// src/composables/useDebouncedSearch.ts
import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';

export function useDebouncedSearch<T>(
  source: MaybeRefOrGetter<string>,
  search: (query: string) => Promise<T[]>,
  delay = 250,
) {
  const results = ref<T[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;

  watch(
    () => toValue(source),
    (query) => {
      clearTimeout(timer);
      controller?.abort();

      timer = setTimeout(async () => {
        controller = new AbortController();
        isLoading.value = true;
        error.value = null;

        try {
          results.value = await search(query);
        } catch (cause) {
          if (!controller.signal.aborted) error.value = 'Search failed.';
        } finally {
          isLoading.value = false;
        }
      }, delay);
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    clearTimeout(timer);
    controller?.abort();
  });

  return { results, isLoading, error };
}
```

## Template refs

```ts
const input = useTemplateRef<HTMLInputElement>('input');
onMounted(() => input.value?.focus());
```

## Gotchas

- Calling a composable outside `setup()` or `effectScope` throws or leaks. Guard reusable utilities that may be called anywhere.
- Returning a plain object of refs loses reactivity if the caller destructures without `storeToRefs`-style helpers; document the returned refs.
- `watch` stops on unmount only when registered in setup scope. Watchers created later or inside async callbacks need manual cleanup.
- Multiple composables sharing a module-level ref create hidden global state. Scope state inside the function unless sharing is intentional.
- Aborting a request after a newer one starts prevents out-of-order results overwriting fresh data.

## Review checklist

- Does the composable return refs and accept refs/getters?
- Is every timer, listener, watcher, and request cleaned up?
- Is there hidden module-level state?
- Does it work when called twice with independent instances?
- Is it tested with a mounted host component or `effectScope`?
