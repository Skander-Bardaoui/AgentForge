---
name: react-accessibility
description: Make React interfaces keyboard-accessible with semantic markup, focus management, live regions, and automated checks. Use when building interactive UI, adding dialogs or menus, or reviewing components for accessibility defects.
---

# React accessibility

## When to use this skill

Use this skill when creating interactive components, fixing keyboard or screen-reader issues, or reviewing a feature before release.

## Rules

- Start with the native element: `button`, `a`, `input`, `label`, `dialog`, `ul`. Add ARIA only when no native element fits.
- Every input needs a programmatic label. Use `htmlFor`/`id` or wrap the input; placeholders are not labels.
- Never attach click handlers to non-interactive elements. A clickable `div` needs a real button, tab focus, and Enter/Space handling.
- Move focus when the interface changes view: into an opened dialog, back to the trigger when it closes, to the first invalid field after a failed submit.
- Announce asynchronous results and errors with `aria-live="polite"` regions, not by moving focus unexpectedly.
- Use `aria-invalid` and `aria-describedby` to bind error text to its field.
- Respect `prefers-reduced-motion` for animation and avoid motion that conveys meaning alone.
- Run `eslint-plugin-jsx-a11y` and axe assertions in component tests; neither replaces a keyboard pass.

## Dialog pattern

```tsx
function ConfirmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();

  return (
    <dialog
      open={open}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <h2 id={titleId}>Delete order?</h2>
      <p>This cannot be undone.</p>
      <button type="button" autoFocus onClick={onClose}>
        Keep order
      </button>
      <button type="button" onClick={onClose}>
        Delete
      </button>
    </dialog>
  );
}
```

For modal overlays, use the native `<dialog>` or an accessible primitive such as Radix Dialog. Both trap focus and restore it on close.

## Async feedback

```tsx
const [message, setMessage] = useState('');

return (
  <>
    <button onClick={() => void save().then(() => setMessage('Order saved.'))}>Save</button>
    <p role="status" aria-live="polite">
      {message}
    </p>
  </>
);
```

`role="status"` implies polite live updating. Use `role="alert"` only for errors that interrupt the task.

## Forms

```tsx
<label htmlFor="email">Email</label>
<input
  id="email"
  type="email"
  aria-invalid={Boolean(error)}
  aria-describedby={error ? 'email-error' : undefined}
/>
{error && (
  <p id="email-error" role="alert">
    {error}
  </p>
)}
```

## Gotchas

- Removing an element that had focus drops focus to `<body>`; users lose their place. Move focus deliberately before unmounting.
- `aria-label` on a visible element overrides the visible text and breaks voice-control matching. Prefer visible labels.
- `tabIndex={0}` on a container makes it focusable but does not make it operable. Implement keyboard behavior or use a native control.
- Autofocus on page load pulls screen-reader context away. Reserve `autoFocus` for dialogs and forms the user just opened.
- Tests that assert only on text miss focus and keyboard regressions. Assert focus with `toHaveFocus()`.

## Review checklist

- Can the whole flow be completed with the keyboard alone?
- Does every control have an accessible name?
- Is focus managed for dialogs, menus, and route changes?
- Are errors announced and linked to their fields?
- Do axe or Testing Library accessibility assertions pass?
