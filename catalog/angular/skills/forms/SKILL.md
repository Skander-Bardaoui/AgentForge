---
name: angular-forms
description: Build typed Angular reactive forms with NonNullableFormBuilder, custom validators, and accessible error display. Use when adding forms, validating input, or handling dynamic form rows.
---

# Angular forms

## When to use this skill

Use this skill when creating a form, adding validation, building dynamic rows, or reviewing form error handling.

## Rules

- Use typed reactive forms with `NonNullableFormBuilder`. Every control has an explicit type, and non-nullable controls avoid `null` checks in templates.
- Declare the form as a `FormGroup` typed from a model interface. Do not cast `form.value` at submit time.
- Custom validators are pure functions returning `ValidationErrors | null`. Cross-field validators attach to the group, not a control.
- Use `FormArray` for dynamic rows and keep a stable identity per row when reordering.
- Validate on submit, then update on change or blur. `updateOn: 'blur'` suits expensive or server-backed checks.
- Mark controls touched before showing errors after a failed submit: `form.markAllAsTouched()`.
- Do not use signal forms in Angular 20; they are not part of the stable API.

## Form

```ts
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  selector: 'app-order-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <label for="customer">Customer</label>
      <input id="customer" formControlName="customer" [attr.aria-invalid]="showError('customer')" />
      @if (showError('customer')) {
        <p role="alert">Customer is required.</p>
      }

      <label for="quantity">Quantity</label>
      <input id="quantity" type="number" formControlName="quantity" />
      @if (showError('quantity')) {
        <p role="alert">Enter 1 to 99.</p>
      }

      <button type="submit" [disabled]="isSubmitting">Create order</button>
    </form>
  `,
})
export class OrderFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  isSubmitting = false;

  protected readonly form = this.fb.group({
    customer: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    quantity: this.fb.control(1, [Validators.required, Validators.min(1), Validators.max(99)]),
  });

  protected showError(name: 'customer' | 'quantity'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    // call the API with this.form.getRawValue()
  }
}
```

## Cross-field validator

```ts
const dateRange = (group: AbstractControl): ValidationErrors | null => {
  const start = group.get('start')?.value as Date | null;
  const end = group.get('end')?.value as Date | null;
  return start && end && end < start ? { dateRange: true } : null;
};
```

## Dynamic rows

```ts
readonly lines = this.fb.array<FormGroup<{ productId: FormControl<string>; quantity: FormControl<number> }>>([]);

addLine() {
  this.lines.push(this.fb.group({ productId: this.fb.control('', { validators: Validators.required }), quantity: this.fb.control(1) }));
}
```

## Gotchas

- `form.value` omits disabled controls and loses typing after narrowing. Use `getRawValue()` when all values matter.
- A `FormArray` needs a `formArrayName` ancestor and `formGroupName` per row in the template.
- Setting validators after creation replaces them unless you pass `{ emitEvent }` deliberately.
- Resetting with `reset()` restores defaults and clears touched state; use `reset(values)` to keep current values.
- Server errors need `setErrors` plus `markAsTouched`; otherwise the message never displays with the show-error pattern.

## Review checklist

- Are forms typed without casts?
- Are cross-field rules group validators?
- Are errors shown only after touch or submit?
- Does the submit path block invalid forms and prevent double submits?
- Are dynamic rows keyed and typed?
