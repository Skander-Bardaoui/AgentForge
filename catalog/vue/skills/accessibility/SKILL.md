---
name: vue-accessibility
description: Make Vue templates keyboard-accessible with semantic markup, managed focus, live regions, and lint-driven checks. Use when building interactive components, adding modals or menus, or reviewing templates for accessibility defects.
---

# Vue accessibility

## When to use this skill

Use this skill when creating interactive components, fixing keyboard navigation, or reviewing templates before release.

## Rules

- Prefer native elements: `button`, `a`, `input`, `label`, `dialog`, `ul`. ARIA supplements semantics; it does not replace them.
- Every input has a programmatic label via `<label for>` or a wrapping label. Placeholders are not labels.
- Never put `@click` on a `div` or `span` for action. Use a button, or implement focusability and keyboard handling deliberately.
- Manage focus when views change: into an opened dialog, back to the trigger on close, to the first invalid field after a failed submit.
- Announce async results with `aria-live` or `role="status"`. Reserve `role="alert"` for errors that interrupt.
- Bind errors with `aria-invalid` and `aria-describedby`.
- Respect `prefers-reduced-motion` in `<Transition>` animations; meaning must not depend on motion.
- Enable `eslint-plugin-vuejs-accessibility` and assert axe checks in component tests.

## Dialog

```vue
<script setup lang="ts">
import { nextTick, ref, useId } from 'vue';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement | null>(null);
const titleId = useId();

watch(
  () => props.open,
  async (open) => {
    await nextTick();
    if (open) dialog.value?.showModal();
    else dialog.value?.close();
  },
);
</script>

<template>
  <dialog ref="dialog" :aria-labelledby="titleId" @cancel="emit('close')">
    <h2 :id="titleId">Delete order?</h2>
    <p>This cannot be undone.</p>
    <button type="button" autofocus @click="emit('close')">Keep order</button>
    <button type="button" @click="emit('close')">Delete</button>
  </dialog>
</template>
```

The native `<dialog>` traps focus and restores it on close when opened with `showModal()`.

## Status messages

```vue
<template>
  <button type="button" @click="save">Save</button>
  <p role="status" aria-live="polite">{{ message }}</p>
</template>
```

## Forms

```vue
<template>
  <label for="email">Email</label>
  <input
    id="email"
    v-model="email"
    type="email"
    :aria-invalid="Boolean(error)"
    :aria-describedby="error ? 'email-error' : undefined"
  />
  <p v-if="error" id="email-error" role="alert">{{ error }}</p>
</template>
```

## Gotchas

- Removing a focused element sends focus to `<body>`. Move focus before unmounting content.
- `aria-label` overrides visible text and breaks voice control; prefer visible labels and `aria-labelledby` for composed content.
- `tabindex="0"` makes an element focusable but not operable. Add keyboard behavior or use a native control.
- `Teleport`ed menus escape the DOM order; focus and escape handling must be implemented explicitly.
- Tests that assert only text miss focus regressions. Use `toHaveFocus()` where focus management matters.

## Review checklist

- Can the flow be completed by keyboard alone?
- Does every control have an accessible name?
- Is focus managed for dialogs, menus, and route changes?
- Are errors announced and linked?
- Do lint and axe checks pass in CI?
