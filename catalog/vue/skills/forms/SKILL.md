---
name: vue-forms
description: Build Vue 3 forms with defineModel components, vee-validate and zod schemas, typed errors, and accessible error wiring. Use when adding forms, validating input, or creating reusable field components.
---

# Vue forms

## When to use this skill

Use this skill when adding a form, building a reusable input component, validating with a schema, or displaying submit errors.

## Rules

- One schema per form with zod. Derive types with `z.infer`; do not restate field types.
- Use `useForm` from vee-validate with `toTypedSchema(zodSchema)` and validate on submit, then on change after the first attempt.
- Reusable field components use `defineModel` and emit their own errors; parents keep one form state.
- Use `.number`, `.trim`, and `.lazy` modifiers deliberately. `v-model.number` returns `''` as an empty string, not `0`.
- Bind error text with `aria-invalid` and `aria-describedby`. Show errors after `meta.touched` or a submit attempt.
- Disable the submit button while `isSubmitting` and keep entered values on failure.

## Form

```vue
<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';

const schema = toTypedSchema(
  z.object({
    customer: z.string().trim().min(1, 'Customer is required.'),
    email: z.email('Enter a valid email address.'),
    quantity: z.number().int().min(1).max(99),
  }),
);

const { handleSubmit, errors, defineField, isSubmitting, setFieldError } = useForm({
  validationSchema: schema,
  initialValues: { customer: '', email: '', quantity: 1 },
});

const [customer, customerProps] = defineField('customer');
const [email, emailProps] = defineField('email');
const [quantity, quantityProps] = defineField('quantity');

const submit = handleSubmit(async (values) => {
  try {
    await api.createOrder(values);
  } catch (error) {
    if (isFieldError(error)) {
      setFieldError(error.field, error.message);
    }
  }
});
</script>

<template>
  <form novalidate @submit="submit">
    <label for="customer">Customer</label>
    <input
      id="customer"
      v-model="customer"
      v-bind="customerProps"
      :aria-invalid="Boolean(errors.customer)"
      aria-describedby="customer-error"
    />
    <p v-if="errors.customer" id="customer-error" role="alert">{{ errors.customer }}</p>

    <label for="email">Email</label>
    <input
      id="email"
      type="email"
      v-model="email"
      v-bind="emailProps"
      :aria-invalid="Boolean(errors.email)"
      aria-describedby="email-error"
    />
    <p v-if="errors.email" id="email-error" role="alert">{{ errors.email }}</p>

    <label for="quantity">Quantity</label>
    <input id="quantity" v-model.number="quantity" v-bind="quantityProps" type="number" min="1" max="99" />

    <button type="submit" :disabled="isSubmitting">
      {{ isSubmitting ? 'Saving…' : 'Create order' }}
    </button>
  </form>
</template>
```

## Reusable field

```vue
<script setup lang="ts">
const model = defineModel<string>({ required: true });
const props = defineProps<{ label: string; error?: string }>();
</script>

<template>
  <label>
    {{ props.label }}
    <input v-model="model" :aria-invalid="Boolean(props.error)" />
  </label>
  <p v-if="props.error" role="alert">{{ props.error }}</p>
</template>
```

`defineModel` replaces the `modelValue` prop and `update:modelValue` emit pair.

## Gotchas

- `v-model` on a component whose child input uses `trim`/`number` applies modifiers on the parent binding, not inside the child.
- Validating the whole schema on every keystroke floods users with errors. Validate on submit, then on change.
- Resetting the form after success only when the UI expects a fresh form; otherwise users lose entered context.
- `setFieldError` with a field name that does not exist is silently ignored. Keep field names aligned with the schema.
- Server errors remain until the field is re-validated; clear them when a retry begins.

## Review checklist

- Is there one schema that also types the form?
- Do reusable fields accept a model and expose their errors?
- Are errors linked with `aria-invalid` and `aria-describedby`?
- Is submit state handled and the button disabled while pending?
- Are server errors mapped to the correct field?
