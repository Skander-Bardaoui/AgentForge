---
name: "AgentForge Enterprise UI"
description: "Clean, restrained, enterprise-grade desktop design system for AgentForge developer productivity and AI agent scaffolding."
---

## Overview

AgentForge is an enterprise-grade desktop developer productivity application for configuring frameworks, verifying local toolchains, scaffolding projects, and generating AI coding agent context and skills. The visual language is crisp, trustworthy, and restrained—inspired by Stripe Dashboard, Vercel, and Atlassian.

- **Style:** Corporate / Modern Minimalism. Flat surfaces separated by 1px hairline borders, generous 24px card padding, and a strict 8px spacing grid.
- **Restraint:** No gradients, no decorative illustrations, no emojis, and no glassmorphism or backdrop blur. Subtle elevation (`0 1px 2px rgba(15,23,42,0.06)`) is reserved for cards, modals, and drawers.

## Colors

The palette pairs a cool slate canvas (`#F8FAFC`) and crisp white surfaces (`#FFFFFF`) with a single deep blue interactive accent (`#1D4ED8`). Semantic colors (green, amber, red) are strictly reserved for status indicators, badges, and alerts—never used decoratively. A matching dark theme is supported via `light:` and `dark:` token pairs.

- **Primary Accent:** Deep blue `#1D4ED8` (`#1E40AF` hover, `#EFF6FF` active tint) for primary actions, active stepper states, and selected cards.
- **Neutrals:** `#0F172A` primary text, `#64748B` secondary text, `#E2E8F0` hairline borders, `#F1F5F9` table headers and subtle fills.
- **Status:** Green `#16A34A`, amber `#D97706`, and red `#DC2626`, paired with soft tinted container backgrounds (`#F0FDF4`, `#FFFBEB`, `#FEF2F2`) and high-contrast foreground text.

```yaml
colors:
  primary-hover: "#1E40AF"
  success: "#16A34A"
  success-container: "#F0FDF4"
  on-success-container: "#15803D"
  warning: "#D97706"
  warning-container: "#FFFBEB"
  on-warning-container: "#B45309"
  error: "#DC2626"
  error-container: "#FEF2F2"
  on-error-container: "#B91C1C"
  terminal-bg: "#0F172A"
  terminal-text: "#E2E8F0"
  terminal-muted: "#94A3B8"
  terminal-border: "#1E293B"
  light:
    background: "#F8FAFC"
    on-background: "#0F172A"
    surface: "#FFFFFF"
    on-surface: "#0F172A"
    surface-container: "#F1F5F9"
    on-surface-container: "#0F172A"
    on-surface-variant: "#64748B"
    outline: "#E2E8F0"
    outline-strong: "#CBD5E1"
    primary: "#1D4ED8"
    on-primary: "#FFFFFF"
    primary-container: "#EFF6FF"
    on-primary-container: "#1E40AF"
  dark:
    background: "#0B1120"
    on-background: "#F8FAFC"
    surface: "#0F172A"
    on-surface: "#F8FAFC"
    surface-container: "#1E293B"
    on-surface-container: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    outline: "#334155"
    outline-strong: "#475569"
    primary: "#3B82F6"
    on-primary: "#0B1120"
    primary-container: "#172554"
    on-primary-container: "#DBEAFE"
```

## Typography

AgentForge uses **Inter** across all UI headings, body copy, and controls, paired with **JetBrains Mono** exclusively for CLI commands, version numbers, file paths, and installation logs.

Icons: Lucide

- **Headings:** Semibold `24px` (page title), `20px` (section heading), and `16px` (card/panel title).
- **Body & Captions:** Regular `14px` for body text and form labels, `12px` for captions, breadcrumbs, and badges.
- **Monospace:** `13px` JetBrains Mono for terminal logs, CLI previews, and detected tool versions.
- **Icons:** Lucide style, `1.5px` stroke width, `18px–20px` sizing, slate color (`#64748B` / `on-surface-variant`) by default.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  caption:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a `1440×900` desktop application viewport using a persistent app shell:
- **Top Header:** `56px` height, white surface, `1px` bottom border (`#E2E8F0`).
- **Left Vertical Progress Rail:** `260px` width, white surface, `1px` right border (`#E2E8F0`), housing the 5-step vertical stepper and selected framework summary card.
- **Main Content Area:** Centered container (`max-width: 1100px`) on the `#F8FAFC` canvas with `32px` outer padding, `24px` card padding, and a sticky `64px` footer action bar (`1px` top border).
- **Spacing Scale:** Strict `8px` grid (`4px` half-step for micro-gaps inside badges and icon-text pairs).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 32px
```

## Elevation & Depth

Hierarchy is established through crisp `1px` borders (`#E2E8F0`) and subtle surface contrast (`#F8FAFC` canvas vs `#FFFFFF` cards) rather than heavy drop shadows. Cards use a restrained `0 1px 2px rgba(15,23,42,0.06)` shadow. Modals (`480px`) and slide-over drawers (`480px`) sit above a neutral `rgba(15,23,42,0.35)` scrim with a clean `1px` border.

## Shapes

Consistent, restrained corner radii distinguish interactive controls from structural containers:
- **Cards, inputs, tables, and modals:** `8px` (`rounded-DEFAULT` / `rounded-md`).
- **Buttons, badges, and segmented controls:** `6px` (`rounded-btn`).
- **Step indicator circles and status dots:** `9999px` (`rounded-full`).

```yaml
rounded:
  sm: 4px
  btn: 6px
  DEFAULT: 8px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and immediate—`120ms ease-out` for hover borders, background tints, and button states; `200ms cubic-bezier(0.2, 0, 0, 1)` for modals and drawers. Only `opacity`, `color`, `background-color`, `border-color`, and `transform` are animated. No decorative looping animations; only active installation step spinners rotate.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, technical, and precise—written for senior software engineers. No marketing fluff, no exclamation marks, and no buzzwords.
- **Capitalization:** Sentence case for all headings, labels, table headers, and button actions (`Select a framework`, `Install missing tools`, `Run command`).
- **Clarity:** Status badges use concise one- or two-word labels (`Environment ready`, `2 tools missing`, `Installed`, `Missing`, `Outdated`). Error states always pair a clear diagnosis with a concrete recovery action (`Retry step`, `Re-check`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
