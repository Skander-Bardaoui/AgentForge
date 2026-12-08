---
name: react-forms
description: Build React forms with react-hook-form and zod schemas, using uncontrolled registration, typed validation, and server error mapping. Use when adding a form, changing validation rules, wiring submit or server errors, or reviewing form state handling.
---

# React forms

## When to use this skill

Use this skill when creating a form, validating input, handling submissions, mapping API errors to fields, or replacing per-field `useState` handling.

## Rules

- Define one zod schema per form and derive the TypeScript type with `z.infer`. Do not restate field types by hand.
- Register inputs with react-hook-form so fields stay uncontrolled. Use `Controller` only for third-party controlled widgets.
- Keep field-level state out of `useState`. `formState.errors`, `isSubmitting`, and `isDirty` already cover the common cases.
- Validate on submit and re-validate on change after the first submit attempt. Do not block typing with eager validation.
- Map server validation errors back to fields with `setError`; reserve `root.server` for form-level failures.
- Disable the submit button while `isSubmitting`, and keep the entered values after a failed submission.

## Schema and form

```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const orderSchema = z.object({
  customer: z.string().trim().min(1, 'Customer is required.'),
  email: z.email('Enter a valid email address.'),
  quantity: z.coerce.number().int().min(1).max(99),
});

type OrderValues = z.infer<typeof orderSchema>;

export function OrderForm({ onSubmit }: { onSubmit: (values: OrderValues) => Promise<void> }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: { customer: '', email: '', quantity: 1 },
  });

  async function submit(values: OrderValues) {
    try {
      await onSubmit(values);
    } catch (error) {
      if (isFieldError(error, 'email')) {
        setError('email', { message: error.fields.email });
        return;
      }

      setError('root.server', { message: 'The order could not be saved. Try again.' });
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <label htmlFor="customer">Customer</label>
      <input id="customer" {...register('customer')} aria-invalid={Boolean(errors.customer)} />
      {errors.customer && <p role="alert">{errors.customer.message}</p>}

      <label htmlFor="email">Email</label>
      <input id="email" type="email" {...register('email')} aria-invalid={Boolean(errors.email)} />
      {errors.email && <p role="alert">{errors.email.message}</p>}

      {errors.root?.server && <p role="alert">{errors.root.server.message}</p>}

      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving…' : 'Create order'}
      </button>
    </form>
  );
}
```

## Dynamic fields

Use `useFieldArray` for repeatable rows and give every row a stable key from the field array, not the array index.

```tsx
const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
```

## Controlled widgets

Wrap components that do not forward refs with `Controller`:

```tsx
<Controller
  control={control}
  name="priority"
  render={({ field }) => (
    <PriorityPicker value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
  )}
/>
```

## Gotchas

- `z.coerce.number()` turns an empty input into `0`. Prefer `z.string().min(1)` plus explicit conversion when empty must stay invalid.
- Do not call `reset()` after a successful submit unless the form is meant to clear; users lose context otherwise.
- `handleSubmit` swallows validation failures, so never rely on it to run submit side effects for invalid data.
- Server errors clear on the next change only if the field is re-validated. Call `clearErrors('email')` when a retry starts if the message becomes stale.
- Tests should use `userEvent` and assert accessible error text, not internal react-hook-form state.

## Review checklist

- Is there a single schema that also types the form values?
- Are inputs registered instead of mirrored in `useState`?
- Are server errors mapped to the right field or the form root?
- Is the submit path disabled and re-enabled correctly?
- Do labels and `aria-invalid` stay wired to each error message?
