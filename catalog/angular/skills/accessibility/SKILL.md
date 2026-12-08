---
name: angular-accessibility
description: Make Angular components keyboard-accessible with CDK a11y utilities, live announcements, focus management, and ARIA bindings. Use when building custom widgets, dialogs, or reviewing templates for accessibility defects.
---

# Angular accessibility

## When to use this skill

Use this skill when building interactive components, adding dialogs or menus, or reviewing accessibility before release.

## Rules

- Prefer native elements and `@angular/material` components, which preserve accessibility contracts. Add ARIA only when no native pattern fits.
- Use `@angular/cdk/a11y`: `cdkTrapFocus` for modal content, `LiveAnnouncer` for status, `FocusMonitor` for keyboard versus mouse focus styling, `FocusKeyManager` for list navigation.
- Every control has a programmatic label. Bind `[attr.aria-invalid]` and `[attr.aria-describedby]` for form errors.
- Move focus deliberately when views change: into an opened dialog, back to the trigger on close, to the first invalid field after a failed submit.
- Announce asynchronous results with `LiveAnnouncer` or an `aria-live` region.
- Do not attach `(click)` to non-interactive elements for actions. Use a button or add complete keyboard support.
- Respect `prefers-reduced-motion`; Motion animations must not be the only signal.
- Run axe checks in component tests; they catch missing labels and invalid ARIA, not keyboard logic.

## Dialog with CDK

```ts
import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule],
  template: `
    <div
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
    >
      <h2 id="confirm-title">Delete order?</h2>
      <p>This cannot be undone.</p>
      <button type="button" cdkFocusInitial (click)="close.emit()">Keep order</button>
      <button type="button" (click)="confirm.emit()">Delete</button>
    </div>
  `,
})
export class ConfirmDialogComponent {
  readonly close = output<void>();
  readonly confirm = output<void>();
}
```

`cdkTrapFocusAutoCapture` focuses the initial element on open and restores focus to the trigger on destroy.

## Announcements

```ts
import { LiveAnnouncer } from '@angular/cdk/a11y';

private readonly announcer = inject(LiveAnnouncer);

save(): void {
  this.api.save().subscribe(() => this.announcer.announce('Order saved.', 'polite'));
}
```

## Forms

```html
<label for="email">Email</label>
<input
  id="email"
  type="email"
  [formControl]="email"
  [attr.aria-invalid]="email.invalid && email.touched"
  [attr.aria-describedby]="email.invalid && email.touched ? 'email-error' : null"
/>
@if (email.invalid && email.touched) {
  <p id="email-error" role="alert">Enter a valid email address.</p>
}
```

## Gotchas

- `aria-label` overrides visible text and breaks voice control. Prefer visible labels.
- Adding `tabindex="0"` without key handling creates a focus stop users cannot operate.
- NgIf removal of a focused element drops focus to `<body>`; manage focus before closing.
- Custom dropdowns need arrow keys, Home/End, typeahead, and Escape. Prefer CDK Menu or Angular Material.
- A modal that only styles an overlay does not trap focus or hide background content from screen readers.

## Review checklist

- Can the flow be completed with the keyboard alone?
- Does every control have an accessible name?
- Are dialogs trapping and restoring focus?
- Are async results announced?
- Do axe checks pass in CI?
