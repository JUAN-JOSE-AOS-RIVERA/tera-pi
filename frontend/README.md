# Epictenes Frontend (Angular 22 · Epictenes Sanctuary)

Responsive mobile-first web app built with **Angular 22** (standalone components, Vitest, ESLint) and **Tailwind CSS v4**, implementing the **Epictenes Sanctuary** design system from [../DESIGN.md](../DESIGN.md) (Stitch project `17396247796266600574`).

## Quick Start

```bash
cd frontend
npm install        # Install dependencies (use npm.cmd on restricted Windows PowerShell)
npm start          # Dev server at http://localhost:4200 (API: http://localhost:8090)
```

## Commands

```bash
npm start                  # Development server (http://localhost:4200)
npm run build              # Production SPA build -> dist/epictenes-web (API: https://api.tera-pi.pygmalion.cloud)
npm run lint               # ESLint (angular-eslint)
npm test -- --watch=false  # Run Vitest unit tests once
```

## Folder Structure

```text
frontend/
├── src/
│   ├── environments/
│   │   ├── environment.ts              # Production: https://api.tera-pi.pygmalion.cloud
│   │   └── environment.development.ts  # Local:      http://localhost:8090
│   ├── styles.css                      # Epictenes Sanctuary tokens (34 dark/light colors, type, spacing, motion)
│   └── app/
│       ├── core/services/
│       │   ├── api.service.ts          # HttpOnly cookie (`withCredentials`) + JSON API client (ADR-004)
│       │   ├── theme.service.ts        # Evening/Sunlit/Auto theme, orb style, text scale, breathing motion
│       │   ├── preferences.service.ts  # Companion tone, pace, silence pause, chime, auto-save, live captions
│       │   ├── sanctuary-store.service.ts # Reactive state store for Home, History, Profile, and Memories
│       │   └── audio-state.service.ts  # Global voice-output mute toggle
│       ├── shared/ui/
│       │   ├── badge.ts                # Canonical Badge (`numeric`, `dot`, `status`)
│       │   ├── button.ts               # Canonical Button (`primary`, `secondary`, `icon`, `caution`)
│       │   ├── typography.ts           # Canonical Typography primitives
│       │   └── voice-orb.ts            # Breathing concentric voice orb (`concentric`, `still-halo`, `sage-core`)
│       ├── layout/
│       │   └── shell.ts                # Sticky top bar + persistent 4-tab bottom navigation
│       └── features/
│           ├── auth/                   # Login, Register (15+ char + 18+/GDPR consents), Forgot Password, Verify Email
│           ├── home/                   # Home Dashboard (SSA-51)
│           ├── session/                # Hands-free Voice Session (SSA-28)
│           ├── history/                # Session History with filters, bookmarks & editable notes (SSA-52)
│           └── settings/               # Settings Menu, Profile (SSA-53/31), Aspect (SSA-54), Configuration (SSA-55), Account (SSA-56/35/36)
└── angular.json
```

## Design System Rules (`DESIGN.md`)

- **Dark Mode Default (`Evening`):** Forest Charcoal `#111412` ground, Botanical Sage `#9CD2BC` primary, Coastal Teal `#8DD2DB` secondary; adaptive `Sunlit` light mode (`#F9FAF6` / `#215545` / `#1A6870`).
- **Strictly No Red:** Error, alert, and destructive states (`Delete account`, memory removal, validation alerts) use warm amber/ochre (`#F2BF5C` dark / `#7D5700` light).
- **Fonts:** `Cormorant Garamond` (display/headings), `PT Sans` (body/labels), `Spline Sans Mono` (tabular `MM:SS` timers), and `Material Symbols Outlined`.
- **Motion:** 4-second breathing cadence (`orb-breathe`) animating only `transform` and `opacity`, honoring `prefers-reduced-motion` and the `Aspect` breathing toggle.
