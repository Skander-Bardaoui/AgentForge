---
name: nextjs-images-fonts
description: Optimize Next.js 16 media, fonts, and bundles with next/image defaults, next/font, and bundle analysis. Use when adding images or fonts, improving Core Web Vitals, or trimming client JavaScript.
---

# Next.js images, fonts, and bundles

## When to use this skill

Use this skill when adding imagery, fonts, or large dependencies, or when LCP, CLS, or bundle size regresses.

## Images

- Use `next/image` for content and above-the-fold images. It handles sizing, format negotiation, and lazy loading.
- Always provide intrinsic size: explicit `width`/`height`, or `fill` plus a sized container. Without it, CLS returns.
- Set `priority` only on the single LCP image of a route. Multiple priorities compete and delay all of them.
- Next.js 16 defaults favor quality `75` and a longer minimum cache TTL. Change defaults only with measured evidence.
- Remote hosts must be declared in `remotePatterns`, not the removed `domains` option. Use `localPatterns` when query strings select variants.
- Decorative images use `alt=""`; content images describe the information, not the filename.

```tsx
import Image from 'next/image';

<Image
  src="/products/steel-anvil.png"
  alt="Steel anvil with a blue glow"
  width={640}
  height={480}
  priority
  sizes="(min-width: 1024px) 640px, 100vw"
/>
```

## Fonts

```ts
import { Inter } from 'next/font/google';

export const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});
```

`next/font` self-hosts the font, eliminates render-blocking requests, and generates a metric-matched fallback. Do not add a `<link>` to a font CDN next to it.

## Bundles

- Keep client components small and at the leaves. Convert to server components unless the file needs hooks, browser APIs, or event handlers.
- Import from the specific path for large libraries (`lucide-react/icons/search`) when the package builds its own entry points.
- Inspect the client bundle before optimizing:

```bash
npx next build
npx @next/bundle-analyzer
```

- Turbopack is the default builder in Next.js 16; verify any custom webpack configuration still applies or migrate it.

## Gotchas

- `fill` without a `relative` parent overflows the page. The wrapper needs explicit dimensions.
- `unoptimized` disables the optimizer and is almost never the fix for remote image errors; fix `remotePatterns` instead.
- Dynamic `import()` of a client component still ships its dependencies to the client; it only changes when they load.
- Adding `"use client"` at the top of a layout turns the whole subtree into client components. Push the directive to interactive leaves.
- Font `variable` names must match the CSS variable you consume in Tailwind or stylesheets.

## Review checklist

- Does every image have dimensions and correct `alt` text?
- Is `priority` used on exactly the LCP image?
- Are remote image hosts allowlisted with `remotePatterns`?
- Are fonts self-hosted with a swap fallback?
- Did bundle analysis confirm the client payload is intentional?
