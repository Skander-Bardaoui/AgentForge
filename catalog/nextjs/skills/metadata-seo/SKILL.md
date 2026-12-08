---
name: nextjs-metadata-seo
description: Configure Next.js Metadata API, canonical URLs, Open Graph images, sitemaps, and structured data. Use when adding pages, social previews, or fixing search indexing.
---

# Next.js metadata and SEO

## When to use this skill

Use this skill when adding a route, improving social previews, fixing duplicate titles, or generating sitemaps and structured data.

## Rules

- Export `metadata` or `generateMetadata` from layouts and pages. Do not render `<title>` or meta tags manually in components.
- Set `metadataBase` once in the root layout. Relative canonical and Open Graph URLs resolve against it.
- `generateMetadata` receives the same params as the page, and those params are async in Next.js 16.
- Titles are absolute per page and templated per section. A page title should not repeat the site name twice.
- Canonical URLs must be absolute and match the indexed page. Paginated and filtered views need deliberate canonical rules.
- Generate Open Graph images with `ImageResponse` when they share data with the page.
- Add `sitemap.ts` and `robots.ts` as route files for dynamic inventories.

## Page metadata

```ts
// app/orders/[id]/page.tsx
import type { Metadata } from 'next';
import { getOrder } from '@/lib/orders';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const order = await getOrder(id);

  if (!order) return { title: 'Order not found' };

  return {
    title: `Order ${order.reference}`,
    description: `Status and details for order ${order.reference}.`,
    alternates: { canonical: `/orders/${order.id}` },
    openGraph: {
      title: `Order ${order.reference}`,
      description: `Status and details for order ${order.reference}.`,
      images: [`/orders/${order.id}/opengraph-image`],
    },
  };
}
```

## Root defaults

```ts
// app/layout.tsx
export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: {
    default: 'AgentForge',
    template: '%s · AgentForge',
  },
  description: 'Configure frameworks and generate agent context.',
};
```

## Dynamic OG image

```tsx
// app/orders/[id]/opengraph-image.tsx
import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return new ImageResponse(
    <div style={{ display: 'flex', fontSize: 64, background: '#0f172a', color: '#f8fafc' }}>
      Order {id}
    </div>,
    size,
  );
}
```

## Sitemap and robots

```ts
// app/sitemap.ts
import type { MetadataRoute } from 'next';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL ?? 'http://localhost:3000';
  return [{ url: base, changeFrequency: 'weekly', priority: 1 }];
}
```

## JSON-LD

```tsx
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
/>
```

Escape `<` in serialized JSON-LD or use a serializer that does; raw user text inside the script tag can break out.

## Gotchas

- `metadata` exports are not allowed in client components. Keep metadata in server components and layouts.
- Missing `metadataBase` produces localhost canonical URLs in production builds.
- A page-level `openGraph` export replaces inherited images unless you merge them explicitly.
- `noindex` on an accidentally shared layout de-indexes every child route.
- Test previews with a social debugger; local checks do not run crawler parsing.

## Review checklist

- Does every indexable page have a unique title and description?
- Is there exactly one canonical URL per page?
- Are OG images generated from real page data?
- Do sitemap and robots reflect the deployed origin?
- Is JSON-LD escaped and valid?
