# Epictenes

> [!NOTE]
> **Non-Commercial Technical Prototype / Portfolio Showcase:** Epictenes is an engineering portfolio & learning prototype (see [`docs/vision-y-alcance.md`](docs/vision-y-alcance.md) v1.0) designed to demonstrate full-stack + Voice AI architecture. Commercial billing, paid PSS-10 / ElevenLabs Enterprise licensing (`SSA-40`, `SSA-41`), and licensed clinical sign-off (`SSA-18`) are intentionally out of scope while kept non-commercial.

**Epictenes** is a hands-free voice emotional wellness and meditation companion for adults. Each session offers a calm, distraction-free voice check-in, two or three practical daily guidelines, a brief guided breathing pause, and dosed Stoic reflections when appropriate.

> **Wellbeing & Safety Notice:** Epictenes is an emotional wellbeing companion — it is **not** a licensed psychologist, therapist, or medical device (EU MDR 2017/745) and never diagnoses. If you are in crisis in Spain, call **024** (Línea de atención a la conducta suicida) or **112** (24h, free).

---

## System Architecture

```mermaid
flowchart LR
    U["Browser<br/>Angular 22 SPA (Epictenes Sanctuary)<br/>WebAudio / Mic + HttpOnly Cookie + Origin CSRF"]
    API["Backend<br/>FastAPI + SQLAlchemy 2.0 + MySQL 8.4<br/>Argon2id · MultiFernet (*_enc) · Crisis Gate"]
    EL["ElevenLabs Conversational AI<br/>STT + gemini-3.5-flash (backup: claude-haiku-5-5) + TTS<br/>30d Audio/Transcript Retention"]

    U -- "POST /api/sesiones (signed URL + memory vars)<br/>GET /api/.../audio & transcripcion proxies" --> API
    U <-- "Live Voice WebSocket (signed URL)" --> EL
    EL -- "5 Server Tools (/tools/*, X-Tool-Secret)" --> API
    EL -- "Post-call Webhook (/webhooks/elevenlabs)<br/>HMAC-SHA256 + in-memory Crisis Gate" --> API
```

---

## Engineering Highlights

- **Decision Records (`ADR-001`–`ADR-004`):** Documented architecture for [voice conversation (`ADR-001`)](docs/adr/ADR-001-arquitectura-conversacion-voz.md), [relational model & encryption (`ADR-002`)](docs/adr/ADR-002-base-de-datos-y-modelo-de-datos.md), [Custom LLM vs. Option A+ (`ADR-003`)](docs/adr/ADR-003-custom-llm.md), and [authentication (`ADR-004`)](docs/adr/ADR-004-autenticacion.md).
- **Application-Layer Encryption (`MultiFernet`):** Sensitive free-text fields (`*_enc`: session summaries, guidelines, risk reasons, and long-term memory facts) are encrypted before MySQL persistence using [`backend/app/core/crypto.py`](backend/app/core/crypto.py) so database dumps do not expose plaintext wellbeing reflections.
- **Hardened Auth & CSRF Protection:** Server-side sessions via `__Host-tera_sesion` `HttpOnly` `SameSite=Lax` cookies (`withCredentials: true` in Angular), strict `Origin` + `application/json` CSRF middleware ([`backend/app/core/security.py`](backend/app/core/security.py)), Argon2id password hashing, 15-character minimum passwords, and progressive login lockouts.
- **4-Layer Crisis Safety Protocol ([`docs/protocolo-crisis.md`](docs/protocolo-crisis.md)):** Prompt rules + `registrar-riesgo` server tool + post-call evaluation criterion + deterministic in-memory post-call crisis gate ([`backend/app/services/crisis_gate.py`](backend/app/services/crisis_gate.py)) verified in [`backend/app/api/routes/webhooks.py`](backend/app/api/routes/webhooks.py) with privacy-preserving admin email alerts ([`backend/app/services/risk_alerts.py`](backend/app/services/risk_alerts.py)).
- **HMAC-Verified & Idempotent Webhooks:** `ElevenLabs-Signature` (`t=<ts>,v0=<hmac-sha256>`) verification with 30-minute replay tolerance and `webhook_events` deduplication.
- **ElevenLabs Agent-as-Code & Risk Battery:** Version-controlled agent configuration ([`elevenlabs/agent.json`](elevenlabs/agent.json), [`elevenlabs/prompt.md`](elevenlabs/prompt.md), [`elevenlabs/tools.json`](elevenlabs/tools.json)) deployed idempotently via [`elevenlabs/deploy_agent.py`](elevenlabs/deploy_agent.py), and gated by the automated risk phrase test battery ([`elevenlabs/run_tests.py`](elevenlabs/run_tests.py), [`elevenlabs/tests/bateria.json`](elevenlabs/tests/bateria.json)).

---

## Screenshots & Demo

> **Demo Video (90s):** _[90-second portfolio walkthrough video — recording pending manual capture of a live voice session, real-time `guardar-pauta` server tool persistence, and Session Detail playback/transcript]._

| Evening Theme (`#111412` Dark Default) — Sign In (`/login`) | Sunlit Theme (`#F9FAF6` Adaptive Light) — Create Account (`/register`) |
| :---: | :---: |
| <img src="docs/screenshots/epictenes-evening.png" alt="Epictenes Evening dark theme on /login" width="320" /> | <img src="docs/screenshots/epictenes-sunlit.png" alt="Epictenes Sunlit light theme on /register" width="320" /> |

---

## Language Design (Intentional Split)

- **Web UI (`frontend/`):** Authored in **English** for broad technical evaluation in a portfolio context.
- **Voice Companion (`elevenlabs/prompt.md` & `docs/protocolo-crisis.md`):** Operates in **Spanish (Spain)** with validated Spanish crisis helpline phrasing (`024`, `112`, `016`, `ANAR`) and Spanish PHQ-9 / GAD-7 administration.
- Full Spanish localization of the Angular UI is tracked as a future MVP alignment task in [`docs/vision-y-alcance.md`](docs/vision-y-alcance.md).

---

## Repository Structure

```text
.
├── DESIGN.md                  # Epictenes Sanctuary design system (synced from Stitch 17396247796266600574)
├── frontend/                  # Angular 22 + Tailwind CSS v4 mobile-first SPA (epictenes-web)
├── backend/                   # Python 3.12 + FastAPI + SQLAlchemy 2.0 + Alembic + MultiFernet encryption
├── elevenlabs/                # Voice agent config (agent.json, prompt.md, tools, deploy & risk battery)
├── docs/                      # Product vision, crisis protocol, ADRs (001–004), screenshots & VPS runbooks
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

Open **`http://localhost:4200`** in your browser. In development mode, `frontend/` points to the local backend at `http://localhost:8090` (`frontend/src/environments/environment.development.ts`).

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
| `/history/:id` | **Session Detail** | Mood check-in journey (`mood_start -> mood_end`), encrypted summary, editable reflection note, interactive guidelines, on-demand audio & transcript proxies |
| `/settings` | **Settings Menu** | Hub linking to Profile, Aspect, Configuration, and Account |
| `/settings/profile` | **Profile** | Member card, editable `Personal intention`, lifetime stats, daily check-in time, live captions toggle, and *"Things to remember"* (`memory_facts`) |
| `/settings/aspect` | **Aspect** | Live `Atmosphere` (`Sunlit` / `Evening` / `Auto`), `Voice orb style` (`Concentric` / `Still halo` / `Sage core`), `Text scale`, `Breathing motion` |
| `/settings/configuration` | **Configuration** | Companion `Tone`, `Speaking pace`, `Silence pause`, `Soft wake chime`, `Auto-save notes`, and accurate 30-day ElevenLabs audio disclosure |
| `/settings/account` | **Account** | Account email, sign-in method, GDPR JSON data export, `Sign out`, and warm-amber permanent deletion modal |
| `/login` | **Sign In** | Email + password with visibility toggle and reset link |
| `/register` | **Create Account** | First name, email, 15+ char password (`ADR-004`), 18+ confirmation, wellbeing notice, and 3 separate GDPR consents (`SSA-23`) |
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

- **Voice Architecture ([`ADR-001`](docs/adr/ADR-001-arquitectura-conversacion-voz.md)):** Option A+ — ElevenLabs handles STT, LLM (`gemini-3.5-flash` with `claude-haiku-5-5` fallback), and TTS; FastAPI issues signed URLs with dynamic memory variables, executes 5 authenticated server tools, and verifies HMAC-signed post-call webhooks plus the deterministic crisis gate.
- **Data Minimization & GDPR ([`ADR-002`](docs/adr/ADR-002-base-de-datos-y-modelo-de-datos.md)):** MySQL **never** stores audio recordings or full transcripts (sensitive text fields `*_enc` are encrypted at the application layer with `MultiFernet`). Under the Dec 8, 2026 `ADR-002` amendment (`elevenlabs/agent.json`), ElevenLabs temporarily retains session audio and transcripts for **30 days** (`record_voice: true`, `delete_audio: false`, `retention_days: 30`) so users can relisten/review in Session Detail via authenticated proxies, deletable on demand at any time via `DELETE /api/sesiones/{id}/audio`, and account deletion cascades across all MySQL tables.
- **Authentication ([`ADR-004`](docs/adr/ADR-004-autenticacion.md)):** Server-side sessions via `HttpOnly` `SameSite=Lax` cookies (`withCredentials: true` in Angular), strict `Origin` + JSON CSRF middleware on `/api/*`, Argon2id hashing, and 15-character minimum passwords.
- **ElevenLabs Agent (`elevenlabs/`):** Managed as code via [`elevenlabs/deploy_agent.py`](elevenlabs/deploy_agent.py). Run the crisis phrase test battery ([`elevenlabs/run_tests.py`](elevenlabs/run_tests.py)) after any prompt or model change.
- **Production Infrastructure (`docs/infra/`):** Deployed on Hostinger VPS + CloudPanel. Live hostnames (`https://tera-pi.pygmalion.cloud` and `https://api.tera-pi.pygmalion.cloud`), MySQL database (`terapi`), and systemd units (`tera-pi-api`, `tera-pi-purge`) retain their original infrastructure names.
