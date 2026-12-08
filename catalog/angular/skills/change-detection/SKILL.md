---
name: angular-change-detection
description: Make Angular 20 components update predictably with OnPush and zoneless change detection, signals, and render hooks. Use when a view does not refresh, re-renders too often, or you are migrating from zone.js.
---

# Angular change detection

## When to use this skill

Use this skill when a component fails to update, updates too often, or the app is moving to zoneless change detection.

## Rules

- Set `changeDetection: ChangeDetectionStrategy.OnPush` on every component. Default detection hides dependency mistakes and costs more.
- Enable zoneless with `provideZonelessChangeDetection()` during bootstrap. On Angular 20 it is available as a developer preview that stabilized during the 20.x line; do not mix zone-based and zoneless assumptions in one app.
- Template reads of signals, `async` pipe results, and inputs trigger updates in zoneless mode. Plain mutable fields do not.
- Prefer signals for component state that templates read. Use `computed` for derived values instead of getters that recompute on every check.
- Do not call `markForCheck()` or `detectChanges()` to patch missing reactivity. Fix the data flow instead.
- When a third-party callback mutates state outside Angular's knowledge, use `NgZone.run()` as the escape hatch, then remove it when the library supports signals.
- Use `afterNextRender` / `afterEveryRender` for DOM work, not `setTimeout` hacks.

## Zoneless bootstrap

```ts
// src/main.ts
import { bootstrapApplication, provideZonelessChangeDetection } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [provideZonelessChangeDetection()],
});
```

## Signal state

```ts
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

@Component({
  selector: 'app-order-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p>Items: {{ count() }}</p>
    <p>Total: {{ total() | currency }}</p>
    <button (click)="addLine()">Add line</button>
  `,
})
export class OrderSummaryComponent {
  private readonly lines = signal<CartLine[]>([]);

  readonly count = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly total = computed(() =>
    this.lines().reduce((sum, line) => sum + line.price * line.quantity, 0),
  );

  addLine() {
    this.lines.update((lines) => [...lines, { productId: 'p-1', price: 10, quantity: 1 }]);
  }
}
```

## Render hooks

```ts
import { afterNextRender, Component } from '@angular/core';

@Component({ /* ... */ })
export class ChartComponent {
  constructor() {
    afterNextRender(() => {
      this.chart = createChart(this.host.nativeElement);
    });
  }
}
```

## Gotchas

- Mutating an array in place and expecting a signal update fails: signals compare by reference. Use `update` with a new array.
- A getter used in a template under OnPush still re-evaluates on every check; `computed` memoizes.
- Zoneless mode does not patch browser APIs; callbacks from `setTimeout`, websockets, and third-party widgets need signals or `NgZone.run`.
- `ChangeDetectorRef.detach()` used as a performance trick breaks zoneless assumptions elsewhere; avoid it.
- SSR with zoneless requires `provideServerRendering` and no reliance on browser-only globals during render.

## Review checklist

- Is every component OnPush?
- Does template state come from signals, inputs, or async pipes?
- Are there any `markForCheck` or `detectChanges` calls left as fixes?
- Is third-party callback state brought back into the signal graph?
- Do render hooks replace timing hacks?
