---
name: "Pastel Board"
description: "An airy, glassmorphic pastel design system for an interactive mini-Miro whiteboard with daylight-to-twilight gradients and soft lavender shadows."
---

## Overview

> ⚠️ **Исходный документ.** Реализация использует Tailwind 3 + `@lemon/themes`, 5 пресетов
> стиля и тёмную тему `midnight-ink`. Актуально: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md),
> [`docs/ADAPTATION.md`](./docs/ADAPTATION.md).

**Pastel Board** is an airy, calm, and tactile visual collaboration system designed for a bounded interactive whiteboard. Rather than an overwhelming infinite void with heavy toolbars, it frames ideation inside a serene daylight-to-twilight canvas where frosted-glass notes float lightly over a subtle grid and pastel horizon.

The aesthetic blends **high-craft glassmorphism** with **editorial minimalism**: generous whitespace, pill-shaped floating controls, ultra-clean geometric sans-serif typography, and soft diffused lavender shadows.

## Colors

The palette pairs a soft daylight-to-twilight canvas gradient (warm cream-yellow to airy sky-mint to dreamy lavender) with crisp ink-slate typography and pastel semantic accents for tags, statuses, and note categories.

- **Primary:** Deep violet (`#630ED4`) and soft violet container (`#7C3AED`) for primary actions such as "+ Заметка" and active filter states.
- **Canvas Gradient:** Left-to-right daylight-to-twilight sweep (`canvas-cream` `#FEFCE8` → `canvas-mint` `#F0F9FF` → `canvas-lavender` `#EDE9FE`).
- **Pastel Accents:** Soft, high-legibility pastel fills for tags, color dots, and status badges (`pastel-lavender`, `pastel-mint`, `pastel-peach`, `pastel-sky`, `pastel-lemon`, `pastel-rose`), each paired with a deep, accessible `on-pastel-*` ink color.

```yaml
colors:
  canvas-cream: "#FEFCE8"
  canvas-mint: "#F0F9FF"
  canvas-lavender: "#EDE9FE"
  pastel-lavender: "#EDE9FE"
  on-pastel-lavender: "#4C1D95"
  pastel-mint: "#DCFCE7"
  on-pastel-mint: "#14532D"
  pastel-peach: "#FFEDD5"
  on-pastel-peach: "#7C2D12"
  pastel-sky: "#E0F2FE"
  on-pastel-sky: "#0C4A6E"
  pastel-lemon: "#FEF9C3"
  on-pastel-lemon: "#713F12"
  pastel-rose: "#FCE7F3"
  on-pastel-rose: "#831843"
  light:
    primary: "#630ED4"
    on-primary: "#FFFFFF"
    primary-container: "#7C3AED"
    on-primary-container: "#EDE0FF"
    secondary: "#6A4FA0"
    on-secondary: "#FFFFFF"
    secondary-container: "#C4A7FF"
    on-secondary-container: "#523787"
    tertiary: "#7D3D00"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#A15100"
    on-tertiary-container: "#FFE0CD"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8FAFC"
    on-background: "#1D1A24"
    surface: "#FFFFFF"
    surface-dim: "#DFD7E6"
    surface-bright: "#FEF7FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F9F1FF"
    surface-container: "#F3EBFA"
    surface-container-high: "#EDE5F4"
    surface-container-highest: "#E8DFEE"
    on-surface: "#1D1A24"
    surface-variant: "#E9DEF4"
    on-surface-variant: "#4A4455"
    outline: "#7B7487"
    outline-variant: "#CCC3D8"
```

## Typography

Ultra-clean geometric sans-serif hierarchy using **Plus Jakarta Sans** for board titles and card headings, **Inter** for crisp multi-line note bodies and UI controls, and **Spline Sans Mono** for inline task IDs and code snippets.

```yaml
typography:
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.3px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application is framed as a **bounded desktop viewport (1440×900)** with generous outer breathing room around a centered, rounded-3xl interactive board container. A strict 4px/8px spacing rhythm keeps floating pills, note cards, and composer popovers airy and uncluttered.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Depth is achieved through **translucent glassmorphism** and **soft diffused lavender/warm shadows**—never heavy dark borders or harsh Material elevations:

- **Floating Pill Bar & Composer Popover:** Frosted white glass (`rgba(255, 255, 255, 0.86)`) with `backdrop-filter: blur(18px)`, `1px solid rgba(255, 255, 255, 0.9)`, and a diffused shadow (`0 12px 32px -8px rgba(109, 40, 217, 0.12)`).
- **Message Note Cards:** Frosted white glass (`rgba(255, 255, 255, 0.88)`) with `backdrop-filter: blur(16px)`, a delicate pastel gradient border tint, and a soft ambient shadow (`0 10px 28px -6px rgba(99, 14, 212, 0.08)`).
- **Visual Pin Anchor:** A sleek 1.5px vertical stem extending below each note card to a crisp hollow circle anchor point on the canvas grid.

## Shapes

Soft, approachable geometry centered on pill shapes for controls/tags and generous `18px`–`24px` corners for cards and the bounded canvas frame.

```yaml
rounded:
  sm: 6px
  DEFAULT: 12px
  md: 18px
  lg: 24px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel weightless and responsive: subtle hover lift (`translateY(-2px)`), smooth filter transitions, and a gentle pulsing cursor dot next to the active quick-note composer.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language & Tone:** Natural, concise Russian workspace copy—friendly, direct, and free of corporate jargon.
- **Card Copy:** Crisp 2–3 line notes with bold task highlights and inline code tokens (e.g., `LT-1`), plus short 1–2 word hashtag pills (`#идеи`, `#задачи`, `#ссылки`).
- **Action Labels:** Clear, compact verb phrases (`+ Заметка`, `Добавить`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
