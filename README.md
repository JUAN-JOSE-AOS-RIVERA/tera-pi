# Epictenes

**Epictenes** is a hands-free voice emotional wellness and meditation companion for adults. Each session offers a calm, distraction-free voice check-in, two or three practical daily guidelines, a brief guided breathing pause, and dosed Stoic reflections when appropriate.

> **Wellbeing & Safety Notice:** Epictenes is an emotional wellbeing companion — it is **not** a licensed psychologist, therapist, or medical device (EU MDR 2017/745) and never diagnoses. If you are in crisis in Spain, call **024** (Línea de atención a la conducta suicida) or **112** (24h, free).

---

## Repository Structure

```text
.
├── DESIGN.md                  # Epictenes Sanctuary design system (synced from Stitch 17396247796266600574)
├── frontend/                  # Angular 22 + Tailwind CSS v4 mobile-first SPA (epictenes-web)
├── backend/                   # Python 3.12 + FastAPI + SQLAlchemy 2.0 + Alembic + Fernet encryption
├── elevenlabs/                # Voice agent config (agent.json, prompt.md, tools, deploy & risk battery)
├── docs/                      # Product vision, crisis protocol, ADRs (001–004), and VPS infra runbooks
├── deploy/                    # Systemd units & production deploy scripts
├── spike/                     # Original ADR-001 voice spike harness
└── docker-compose.yml         # Local Percona Server 8.4 (MySQL) database
```

---

## Prerequisites

- **Frontend:** [Node.js LTS](https://nodejs.org/) (tested with `v26.14.0`) & npm `11+`
- **Backend:** Python `3.12` and [`uv`](https://docs.astral.sh/uv/)
- **Database (local):** Docker Desktop (for `docker-compose.yml` running Percona Server 8.4)

---

## Quick Start — Running Locally

### 1. Start the Frontend (`http://localhost:4200`)

```bash
cd frontend
npm install
npm start
```

> **Windows PowerShell note:** If script execution policy blocks `npm`, run `npm.cmd install` and `npm.cmd start` instead.

Open **`http://localhost:4200`** in your browser. In development mode, `frontend/` points to the local backend at `http://localhost:8090` (`src/environments/environment.development.ts`).

### 2. Start the Local Database (MySQL 8.4)

```bash
cp .env.example .env
docker compose up -d
```

Starts Percona Server 8.4 on `127.0.0.1:3306` (database `terapi`, user `terapiapp`, `utf8mb4`, UTC).

### 3. Start the Backend API (`http://localhost:8090`)

```bash
cd backend
cp .env.example .env
# Fill in DATABASE_URL, DATA_ENCRYPTION_KEY, ELEVENLABS_*, TOOLS_SHARED_SECRET
uv sync --frozen
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8090
```

- Health checks: `GET http://localhost:8090/health` and `GET http://localhost:8090/health/db`
- Interactive OpenAPI docs (local only): `http://localhost:8090/docs`

---

## Frontend Routes & Design System (`Epictenes Sanctuary`)

All 10 Stitch screens (`projects/17396247796266600574`) are implemented in `frontend/`:

| Route | Screen | Description |
| :--- | :--- | :--- |
| `/home` | **Home Dashboard** | Time-of-day sanctuary greeting, quick `Start session`, weekly stats, quiet streak, interactive `Daily grounding` prompts, latest reflection |
| `/session` | **Voice Session** | Centered breathing `VoiceOrb` (>=60% open space), `MM:SS` tabular timer, status pill, soft wake chime, ephemeral live captions, calm `024`/`112` bar |
| `/history` | **Session History** | `All` / `Saved` / `This week` filters, bookmarking, and cards linking to full session detail |
| `/history/:id` | **Session Detail** | Mood check-in journey (`mood_start -> mood_end`), encrypted summary, editable reflection note, interactive guidelines, Stoic takeaway, and optional meditation |
| `/settings` | **Settings Menu** | Hub linking to Profile, Aspect, Configuration, and Account |
| `/settings/profile` | **Profile** | Member card, editable `Personal intention`, lifetime stats, daily check-in time, live captions toggle, and *"Things to remember"* (`memory_facts`) |
| `/settings/aspect` | **Aspect** | Live `Atmosphere` (`Sunlit` / `Evening` / `Auto`), `Voice orb style` (`Concentric` / `Still halo` / `Sage core`), `Text scale`, `Breathing motion` |
| `/settings/configuration` | **Configuration** | Companion `Tone`, `Speaking pace`, `Silence pause`, `Soft wake chime`, `Auto-save notes`, and accurate GDPR audio disclosure |
| `/settings/account` | **Account** | Account email, sign-in method, GDPR JSON data export, `Sign out`, and warm-amber permanent deletion modal |
| `/login` | **Sign In** | Email + passphrase with visibility toggle and reset link |
| `/register` | **Create Account** | First name, email, 15+ char passphrase (`ADR-004`), 18+ confirmation, wellbeing notice, and 3 separate GDPR consents (`SSA-23`) |
| `/forgot-password` & `/verify-email` | **Auth Flows** | Single-use 30-min reset request and 24h email verification status |

### Core Visual Rules (`DESIGN.md`)
- **Dark Mode Default (`Evening`):** Forest Charcoal `#111412` ground (never pure `#000000`), Botanical Sage `#9CD2BC` primary, Coastal Teal `#8DD2DB` secondary. Adaptive **Light Mode (`Sunlit`)** uses `#F9FAF6` / `#215545` / `#1A6870`.
- **Strictly No Red:** Never use red, crimson, rose, coral, or terracotta anywhere — including errors, alerts, or destructive actions (`Delete account`). Use warm amber/ochre (`#F2BF5C` dark / `#7D5700` light).
- **Typography:** `Cormorant Garamond` (display & headings), `PT Sans` (body & labels), `Spline Sans Mono` (tabular `MM:SS` timers), and `Material Symbols Outlined`.
- **Motion:** `4000ms` ease-in-out breathing cadence animating only `transform` and `opacity`, honoring `prefers-reduced-motion` and the `Aspect` motion toggle.

---

## Testing, Linting & Building

### Frontend (`frontend/`)

```bash
cd frontend
npm run lint                  # ESLint (angular-eslint)
npm test -- --watch=false     # Vitest unit tests
npm run build                 # Production SPA bundle -> dist/epictenes-web/
```

### Backend (`backend/`)

```bash
cd backend
uv run ruff check .           # Python linter
uv run pytest                 # FastAPI, auth, scales, crisis gate & webhook tests
```

---

## Architecture, Privacy & Deployment Notes

- **Voice Architecture (`docs/adr/ADR-001-arquitectura-conversacion-voz.md`):** Option A — ElevenLabs handles STT, LLM, and TTS; FastAPI issues signed URLs with dynamic memory variables, executes 5 authenticated server tools, and verifies HMAC-signed post-call webhooks.
- **Data Minimization & GDPR (`docs/adr/ADR-002-base-de-datos-y-modelo-de-datos.md`):** MySQL **never** stores audio recordings or full transcripts (sensitive text fields `*_enc` are encrypted at the application layer with `MultiFernet`). Under the Dec 8, 2026 `ADR-002` amendment (`elevenlabs/agent.json`), ElevenLabs temporarily retains session audio and transcripts for **30 days** (`record_voice: true`, `delete_audio: false`, `retention_days: 30`) so users can relisten/review in Session Detail via authenticated proxies, deletable on demand at any time via `DELETE /api/sesiones/{id}/audio`, and account deletion cascades across all MySQL tables.
- **Authentication (`docs/adr/ADR-004-autenticacion.md`):** Server-side sessions via `HttpOnly` `SameSite=Lax` cookies (`withCredentials: true` in Angular), strict `Origin` + JSON CSRF middleware on `/api/*`, Argon2id hashing, and 15-character minimum passphrases.
- **ElevenLabs Agent (`elevenlabs/`):** Managed as code via `deploy_agent.py`. Run the crisis phrase test battery (`elevenlabs/run_tests.py`) after any prompt or model change.
- **Production Infrastructure (`docs/infra/`):** Deployed on Hostinger VPS + CloudPanel. Live hostnames (`https://tera-pi.pygmalion.cloud` and `https://api.tera-pi.pygmalion.cloud`), MySQL database (`terapi`), and systemd units (`tera-pi-api`, `tera-pi-purge`) retain their original infrastructure names.
