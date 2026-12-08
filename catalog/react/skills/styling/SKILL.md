---
name: react-styling
description: Style React interfaces with Tailwind v4 theme tokens and owned shadcn/ui components, keeping semantic colors, variants, and Radix accessibility intact. Use when adding UI primitives, changing themes, or replacing ad-hoc CSS.
---

# React styling

## When to use this skill

Use this skill when building components, adding UI primitives, supporting dark mode, or reviewing class composition.

## Rules

- Tailwind v4 configuration is CSS-first. Define tokens in `@theme` inside the stylesheet; there is no `tailwind.config.js` token list to duplicate.
- Use semantic tokens (`bg-surface`, `text-secondary`, `border-subtle`) instead of literal palette values in components.
- Compose conditional classes with `cn()`: `clsx` for conditionals and `tailwind-merge` to let later classes win.
- shadcn/ui components are owned source in the repository. Edit them directly; do not wrap them in another abstraction layer.
- Keep Radix behavior: focus management, ARIA attributes, and keyboard navigation come from the primitive. Do not re-implement them.
- Dark mode changes token values under a `.dark` class. Components never branch on theme.
- Use the design system's spacing and radius scale. Arbitrary values (`w-[417px]`, `text-[#123456]`) need a real reason.

## Tokens

```css
/* src/styles/global.css */
@import 'tailwindcss';

@theme {
  --color-canvas: #f8fafc;
  --color-surface: #ffffff;
  --color-border-subtle: #e2e8f0;
  --color-primary: #1d4ed8;
  --color-primary-hover: #1e40af;
  --color-text-primary: #0f172a;
  --color-text-secondary: #64748b;
}

.dark {
  --color-canvas: #0b1120;
  --color-surface: #111827;
  --color-border-subtle: #1f2937;
  --color-text-primary: #f8fafc;
  --color-text-secondary: #94a3b8;
}
```

## Variants

```tsx
import { cva } from 'class-variance-authority';

const button = cva('inline-flex items-center rounded-btn font-medium transition-colors', {
  variants: {
    variant: {
      primary: 'bg-primary text-white hover:bg-primary-hover',
      secondary: 'border border-border-subtle bg-surface text-text-primary hover:bg-canvas',
    },
    size: {
      sm: 'h-8 px-3 text-sm',
      md: 'h-10 px-4 text-sm',
    },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});
```

## Gotchas

- Conditional class strings joined with `&&` produce `false` and `undefined` classes. Use `cn()` instead.
- A later conflicting class only wins after `tailwind-merge`; plain string concatenation leaves both.
- Do not add `outline-none` without a replacement focus style. Keyboard users lose the focus indicator.
- Overriding shadcn internals through `!important` snippets breaks on the next registry update. Change the component source.
- Test dark mode by toggling the `.dark` class on `<html>`, not by setting a prop on components.

## Review checklist

- Are colors, spacing, and radii semantic tokens?
- Is class composition routed through `cn()`?
- Do focus, hover, and disabled states exist for every interactive control?
- Are owned UI primitives edited instead of wrapped or overridden globally?
- Does the component still look correct in dark mode?
