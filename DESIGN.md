---
name: "Epictenes Sanctuary"
description: "A calm, deep-charcoal and botanical-sage Dark Mode design system for a handsfree voice wellbeing assistant experience."
---

## Overview

Epictenes Sanctuary is built for quiet, unhurried self-reflection in low-light and evening environments. Drawing from **Minimalism** and **Tactile Cushioned** surfaces, the Dark Mode system pairs deep, forest-tinted charcoal grounds with botanical sage and coastal teal tones that soothe the eyes without harsh contrast or pure-black halation.

The primary focus is always a single centered voice orb that breathes with the conversation, framed by minimal status cues and generous touch targets for starting and stopping a session without visual clutter.

## Colors

The Dark Mode palette centers on a deep **Forest Charcoal** ground (`#111412` — never pure `#000000`) with **Botanical Sage** (`#9CD2BC`) as the primary active voice and action color, and **Coastal Teal** (`#8DD2DB`) as a calming secondary accent for restful states and secondary controls. Light-mode tokens remain available for adaptive contexts.

- **Primary:** Botanical sage (`#9CD2BC` dark / `#215545` light) used for the primary Start Session action and active voice presence.
- **Secondary:** Coastal teal (`#8DD2DB` dark / `#1A6870` light) used for calm resting indicators and subtle session accents.
- **Surfaces:** Layered cool-charcoal and soft-mist neutrals (`surface`, `surface-container-low`, `surface-container`) that create soft depth without harsh borders or glare.
- **Do's and Don'ts:** Never use red or any variation of red (crimson, scarlet, rose, coral, or terracotta) anywhere in the system—including for error, alert, or destructive states. Use warm amber/ochre (`error`) instead so the experience always remains calm and non-alarming.

```yaml
colors:
  light:
    primary: "#215545"
    on-primary: "#FFFFFF"
    primary-container: "#3B6E5C"
    on-primary-container: "#B7EED7"
    secondary: "#1A6870"
    on-secondary: "#FFFFFF"
    secondary-container: "#A8EEF7"
    on-secondary-container: "#236E76"
    tertiary: "#355C7D"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#4A7499"
    on-tertiary-container: "#EBF6FF"
    error: "#7D5700"
    on-error: "#FFFFFF"
    error-container: "#FFDEA6"
    on-error-container: "#5E4000"
    background: "#F9FAF6"
    on-background: "#1A1C1A"
    surface: "#F9FAF6"
    surface-dim: "#D9DAD7"
    surface-bright: "#F9FAF6"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F4F0"
    surface-container: "#EDEEEA"
    surface-container-high: "#E7E9E5"
    surface-container-highest: "#E2E3DF"
    on-surface: "#1A1C1A"
    surface-variant: "#DCE5DF"
    on-surface-variant: "#404944"
    outline: "#707974"
    outline-variant: "#C0C9C3"
    inverse-surface: "#2E312F"
    inverse-on-surface: "#F0F1ED"
    inverse-primary: "#9CD2BC"
  dark:
    primary: "#9CD2BC"
    on-primary: "#00382A"
    primary-container: "#3B6E5C"
    on-primary-container: "#B7EED7"
    secondary: "#8DD2DB"
    on-secondary: "#00363B"
    secondary-container: "#005C63"
    on-secondary-container: "#8CD1DA"
    tertiary: "#A8C8E6"
    on-tertiary: "#0D324D"
    tertiary-container: "#284763"
    on-tertiary-container: "#DCEEFF"
    error: "#F2BF5C"
    on-error: "#422C00"
    error-container: "#5E4000"
    on-error-container: "#FFDEA6"
    background: "#111412"
    on-background: "#E2E3DF"
    surface: "#111412"
    surface-dim: "#111412"
    surface-bright: "#373A37"
    surface-container-lowest: "#0C0F0D"
    surface-container-low: "#1A1C1A"
    surface-container: "#1E201E"
    surface-container-high: "#282B28"
    surface-container-highest: "#333533"
    on-surface: "#E2E3DF"
    surface-variant: "#404944"
    on-surface-variant: "#C0C9C3"
    outline: "#8A938E"
    outline-variant: "#404944"
    inverse-surface: "#E2E3DF"
    inverse-on-surface: "#2E312F"
    inverse-primary: "#356856"
```

## Typography

An editorial serif paired with a humanist sans-serif creates a calm, thoughtful voice. **Cormorant Garamond** brings warmth and literary poise to the Epictenes wordmark and reflective prompts, while **PT Sans** keeps status labels and session controls effortless to scan. **Spline Sans Mono** is reserved for tabular session timers.

```yaml
typography:
  display-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 44px
    fontWeight: 500
    lineHeight: 52px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Cormorant Garamond"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  title-md:
    fontFamily: "PT Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "PT Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "PT Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "PT Sans"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0.2px
  label-md:
    fontFamily: "PT Sans"
    fontSize: 13px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0.3px
  label-sm:
    fontFamily: "PT Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.5px
```

## Layout & Spacing

The layout uses a **Fluid Grid** on mobile (`390px` viewport) with generous `24px` horizontal page margins and a strict `8px` spacing rhythm. At least 60% of the viewport remains open breathing space around the central voice orb, keeping the screen calm and distraction-free.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth is communicated through **Tonal Layers** and **Soft Cushioned Elevation**. Concentric orb rings step gently through `surface-container-low` and `surface-variant` without harsh drop shadows. Primary pill actions use a subtle, warm diffused shadow to feel tactile and inviting without breaking the quiet atmosphere.

## Shapes

All interactive controls and the central voice orb embrace full circular and pill geometry (`rounded-full`) to eliminate sharp corners and create a soothing, organic silhouette. Supporting containers use generous `rounded-xl` or `rounded-2xl` radii.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion mimics slow, natural breathing. The voice orb expands and contracts on a gentle 4-second inhale/exhale cadence when a session is active, while button presses and state transitions settle smoothly within `200ms–400ms` using symmetric ease curves. Animations honor `prefers-reduced-motion` and animate only `transform` and `opacity`.

```yaml
motion:
  state-change:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-out
  orb-breathe:
    duration: 4000ms
    delay: 0ms
    timingFunction: ease-in-out
  surface-enter:
    duration: 320ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Warm, unhurried, and grounded — like a patient listener ("Take a breath. Tap to begin when you're ready."). Never clinical, urgent, or overly chatty.
- **Capitalisation:** Sentence case for all prompts, status cues, and button labels (`Start session`, `Stop session`).
- **Terminology:** Consistently refer to a conversation as a "session" and the voice state as "Ready to listen", "Listening", or "Session paused".
- **Button labels:** Clear verb-noun phrases (`Start session`, `Stop session`).
- **Numbers & timers:** Session duration uses `MM:SS` tabular monospace formatting (`00:00`, `04:12`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
