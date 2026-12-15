# Epictenes · Backend

API en **Python 3.12 + FastAPI**. Cumple cuatro funciones principales (ver [ADR-001](../docs/adr/ADR-001-arquitectura-conversacion-voz.md), [ADR-002](../docs/adr/ADR-002-base-de-datos-y-modelo-de-datos.md) y [ADR-004](../docs/adr/ADR-004-autenticacion.md)):

1. **Gestiona cuentas y sesiones de usuario:** registro con consentimientos RGPD explícitos, verificación de email, login con cookie `__Host-tera_sesion` (web) o token Bearer (móvil), recuperación de contraseña, exportación y borrado completo de cuenta.
2. **Inicia sesiones de voz:** crea la sesión, pide a ElevenLabs una *signed URL* (WebSocket) o *conversation token* (WebRTC) y entrega al cliente la memoria de sesiones anteriores como variables dinámicas.
3. **Atiende las server tools** que el agente llama durante la conversación (ánimo, guardar/revisar pautas, escalas, riesgo).
4. **Recibe el webhook post-llamada**, firmado con HMAC, y guarda el resumen cifrado y los datos extraídos (nunca el audio ni la transcripción).

## Estructura

```text
backend/
├── app/
│   ├── main.py              # crea la app FastAPI, CORS, guarda Origin/JSON y registra las rutas
│   ├── core/
│   │   ├── config.py        # configuración y validaciones de producción desde .env
│   │   ├── crypto.py        # cifrado de campos sensibles (MultiFernet)
│   │   └── security.py      # firma HMAC del webhook, secreto de tools y protección CSRF
│   ├── db/
│   │   ├── models.py        # tablas (SQLAlchemy 2)
│   │   └── session.py       # conexión y sesión por petición
│   ├── api/
│   │   ├── deps.py          # dependencias comunes (usuario actual, verificado, sesión de voz)
│   │   └── routes/          # auth, health, progress, sessions, tools, webhooks
│   ├── services/
│   │   ├── auth_emails.py   # plantillas de verificación y restablecimiento
│   │   ├── auth_tokens.py   # sesiones y tokens de un solo uso (SHA-256)
│   │   ├── crisis_gate.py   # texto fijo del protocolo de crisis (024 / 112)
│   │   ├── elevenlabs.py    # signed URL, token WebRTC y audio de sesión
│   │   ├── email/           # consola (local) y Brevo Transactional Email (producción)
│   │   ├── memory.py        # memoria → variables dinámicas del agente
│   │   ├── passwords.py     # Argon2id y reglas de contraseñas + HIBP (ADR-004, regla 6)
│   │   ├── professional_help.py # reglas para sugerir ayuda profesional
│   │   ├── risk_alerts.py   # aviso al administrador de cada evento de riesgo (SSA-16)
│   │   └── scales.py        # PHQ-9, GAD-7, PSS-10: validación y puntuación
│   └── tasks/
│       ├── purge.py         # limpieza diaria de sesiones y tokens caducados
│       └── risk_events.py   # CLI para listar y marcar eventos de riesgo en la VPS
├── migrations/              # migraciones de Alembic
├── tests/                   # tests con SQLite en memoria (no necesitan MySQL)
├── .env.example             # plantilla de configuración
└── pyproject.toml / uv.lock # dependencias (gestionadas con uv)
```

La base de datos de desarrollo **no está aquí**: es el `docker-compose.yml` de la raíz del repo (Percona Server 8.4, el mismo motor que CloudPanel en la VPS), con sus contraseñas en el `.env` de la raíz.

```text
tera-pi/
├── docker-compose.yml   # Percona 8.4 local (puerto 127.0.0.1:3306)
├── .env                 # MYSQL_ROOT_PASSWORD y MYSQL_PASSWORD (solo local, no va a git)
├── deploy/              # unidades systemd y scripts de despliegue en la VPS
├── elevenlabs/          # prompt, tools, configuración y despliegue del agente de voz
├── backend/
└── frontend/            # SPA Angular 22 (https://tera-pi.pygmalion.cloud)
```

## Endpoints

| Método | Ruta | Quién la llama | Protección |
| --- | --- | --- | --- |
| GET | `/health` | Monitorización | Pública |
| GET | `/health/db` | Monitorización | Pública |
| POST | `/api/auth/registro` | Frontend / App | Pública. Envía email de verificación |
| POST | `/api/auth/verificar-email` | Frontend | Token del enlace |
| POST | `/api/auth/reenviar-verificacion` | Frontend / App | Sesión. Máximo 3 por hora |
| POST | `/api/auth/login` | Frontend / App | Pública. Crea cookie `__Host-tera_sesion` (o Bearer en móvil). 5 fallos bloquean |
| POST | `/api/auth/logout` | Frontend / App | Cierra la sesión actual |
| GET | `/api/auth/me` | Frontend / App | Sesión activa |
| POST | `/api/auth/olvide-contrasena` | Frontend / App | Pública. Respuesta idéntica exista o no la cuenta |
| POST | `/api/auth/restablecer-contrasena` | Frontend | Token del enlace. Cierra todas las sesiones |
| GET | `/api/sesiones` | Frontend / App | Sesión activa |
| POST | `/api/sesiones` | Frontend / App | Sesión con email verificado |
| GET | `/api/sesiones/{id}/audio` | Frontend / App | Sesión activa (propietario) |
| GET | `/api/progreso` | Frontend / App | Sesión activa |
| GET | `/api/pautas` | Frontend / App | Sesión activa |
| PATCH | `/api/pautas/{id}` | Frontend / App | Sesión activa (propietario) |
| GET | `/api/meditaciones` | Frontend / App | Sesión activa |
| POST | `/api/cuenta/exportar` | Frontend / App | Sesión activa + confirmación de contraseña |
| POST | `/api/cuenta/eliminar` | Frontend / App | Sesión activa + confirmación de contraseña |
| POST | `/tools/registrar-animo` | Agente de ElevenLabs | Cabecera `X-Tool-Secret` |
| POST | `/tools/guardar-pauta` | Agente de ElevenLabs | Cabecera `X-Tool-Secret` |
| POST | `/tools/revisar-pauta` | Agente de ElevenLabs | Cabecera `X-Tool-Secret` |
| POST | `/tools/registrar-respuesta-escala` | Agente de ElevenLabs | Cabecera `X-Tool-Secret` |
| POST | `/tools/registrar-riesgo` | Agente de ElevenLabs | Cabecera `X-Tool-Secret` |
| POST | `/webhooks/elevenlabs` | ElevenLabs (post-llamada) | Firma HMAC `ElevenLabs-Signature` |

Todas las peticiones que modifican datos en `/api/*` exigen un `Origin` incluido en `CORS_ORIGINS` y cuerpo JSON (`Content-Type: application/json`, enviando `{}` si no hay datos; ADR-004, regla 2). En local, la documentación interactiva está en <http://localhost:8090/docs>; en producción está desactivada (`404`).

---

## Puesta en marcha en local (Windows, PowerShell)

**Requisitos:** [uv](https://docs.astral.sh/uv/) y Docker Desktop.

```powershell
# 1. Instalar uv (una sola vez)
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"

# 2. Arrancar la base de datos (desde la RAÍZ del repo, no desde backend/)
cd C:\Users\juanj\Development\tera-pi
#    Si no existe el .env de la raíz: copy .env.example .env y pon dos contraseñas locales
docker compose up -d
docker compose ps          # espera a ver (healthy)

# 3. Entrar en backend e instalar dependencias (uv descarga Python 3.12 si no lo tienes)
cd backend
uv sync

# 4. Crear tu configuración local
copy .env.example .env
#    En DATABASE_URL pon como contraseña el valor de MYSQL_PASSWORD del .env de la raíz.
#    Rellena DATA_ENCRYPTION_KEY, TOOLS_SHARED_SECRET y CONSENT_VERSION (ej. 2026-12).
#    En local EMAIL_BACKEND=console muestra los enlaces de verificación en la consola.

# 5. Crear las tablas
uv run alembic upgrade head

# 6. Arrancar la API
uv run uvicorn app.main:app --reload --port 8090
```

Abre <http://localhost:8090/health/db>: si responde `{"status":"ok"}`, la API habla con la base de datos.

---

## Despliegue completo en la VPS (Backend + Base de Datos + Agente + Frontend + CI/CD)

Esta sección resume todos los pasos para levantar el sistema completo en la VPS de Hostinger con CloudPanel (ver detalle extendido en [Infra 01](../docs/infra/01-subdominios-y-sites.md), [Infra 02](../docs/infra/02-seguridad-servidor.md) e [Infra 03](../docs/infra/03-despliegue-backend.md)).

### Arquitectura en la VPS

| Pieza | Dominio / Destino | Usuario Linux / Servicio | Ruta en la VPS |
| --- | --- | --- | --- |
| **Frontend (Angular SPA)** | `https://tera-pi.pygmalion.cloud` | `pygmalion-tera-pi` (Static HTML) | `/home/pygmalion-tera-pi/htdocs/tera-pi.pygmalion.cloud` |
| **Backend (FastAPI)** | `https://api.tera-pi.pygmalion.cloud` | `pygmalion-api-tera-pi` (`tera-pi-api.service` en `127.0.0.1:8090`) | `/home/pygmalion-api-tera-pi/tera-pi/backend` (fuera de `htdocs`) |
| **Limpieza diaria** | Timer systemd (`04:30`) | `pygmalion-api-tera-pi` (`tera-pi-purge.timer`) | Ejecuta `python -m app.tasks.purge` |
| **Base de datos** | `127.0.0.1:3306` (Percona 8.4) | BD `terapi`, usuario `terapiapp` | Gestionada en CloudPanel (solo `localhost`) |

---

### Paso 1: Infraestructura previa en CloudPanel y DNS ([Infra 01](../docs/infra/01-subdominios-y-sites.md))

1. **DNS:** registros `A` para `tera-pi.pygmalion.cloud` y `api.tera-pi.pygmalion.cloud` apuntando a la IP de la VPS (`93.127.162.184`).
2. **Site Frontend:** crear site *Static HTML* `tera-pi.pygmalion.cloud` (usuario `pygmalion-tera-pi`). En la pestaña **Vhost**, asegurar dentro de `location /` el fallback de SPA:
   ```nginx
   try_files $uri $uri/ /index.html;
   ```
3. **Site Backend:** crear site *Python 3.12* `api.tera-pi.pygmalion.cloud` con puerto `8090` (usuario `pygmalion-api-tera-pi`).
   - En el **Vhost** de `api.tera-pi.pygmalion.cloud`, configurar `limit_req` por IP para `/api/auth/login`, `/api/auth/registro`, `/api/auth/olvide-contrasena` y `/api/auth/reenviar-verificacion` (20 req / 10 min, y 10 req / hora en `olvide-contrasena`, devolviendo `429`).
4. **SSL/TLS:** emitir certificado Let's Encrypt en ambos sites desde CloudPanel.
5. **Base de datos:** dentro del site del backend en CloudPanel, crear la base de datos `terapi` y el usuario `terapiapp` con contraseña larga (30+ caracteres). MySQL debe escuchar únicamente en `127.0.0.1` ([Infra 02](../docs/infra/02-seguridad-servidor.md)).
6. **Emails transaccionales (Brevo, servidores en la UE):** verificar el dominio `pygmalion.cloud` en Brevo (**Remitentes, dominios e IP → Dominios**, sin usar `tera-pi` como *branded subdomain* porque ese subdominio es el frontend), añadir el remitente `no-responder@pygmalion.cloud` y crear una **API Key** (`xkeysib-...`) con permiso exclusivo en *Emails transaccionales*.

---

### Paso 2: Clonar el repositorio en la VPS con Deploy Key (solo lectura)

Conéctate por SSH con tu usuario administrador y pasa al usuario del site del backend:

```bash
ssh juanjoadmin@93.127.162.184
sudo -iu pygmalion-api-tera-pi

# Generar deploy key de solo lectura para GitHub
ssh-keygen -t ed25519 -C "tera-pi VPS (solo lectura)" -f ~/.ssh/github_tera_pi -N ""
cat ~/.ssh/github_tera_pi.pub
```

1. En GitHub → repositorio `tera-pi` → **Settings → Deploy keys → Add deploy key**: pega la clave pública **sin** marcar *Allow write access*.
2. Configura SSH y clona el repositorio **fuera de `htdocs`** (en `/home/pygmalion-api-tera-pi/tera-pi`):

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
    IdentityFile ~/.ssh/github_tera_pi
    IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com   # comprueba la huella ED25519 de GitHub

cd ~
git clone git@github.com:juanjoseaosrivera/tera-pi.git
cd ~/tera-pi
git checkout main       # o develop si estás validando antes de pasar a main
```

---

### Paso 3: Instalar `uv` y dependencias del backend

Como `pygmalion-api-tera-pi` (sin `sudo`):

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
source ~/.local/bin/env

cd ~/tera-pi/backend
uv sync --frozen --no-dev
```

---

### Paso 4: Crear `/home/pygmalion-api-tera-pi/tera-pi/backend/.env`

Genera secretos **exclusivos de producción** y guárdalos en tu gestor de contraseñas (si se pierde `DATA_ENCRYPTION_KEY`, los datos cifrados en BD no se pueden recuperar):

```bash
cd ~/tera-pi/backend
.venv/bin/python -c "from cryptography.fernet import Fernet; print('DATA_ENCRYPTION_KEY=' + Fernet.generate_key().decode())"
.venv/bin/python -c "import secrets; print('TOOLS_SHARED_SECRET=' + secrets.token_urlsafe(32))"

install -m 600 /dev/null .env
nano .env
```

Rellena el `.env` de producción (ver la tabla completa de variables más abajo):

```ini
ENVIRONMENT=production
DATABASE_URL=mysql+pymysql://terapiapp:CONTRASEÑA_BD_CODIFICADA@127.0.0.1:3306/terapi?charset=utf8mb4

DATA_ENCRYPTION_KEY=CLAVE_FERNET_GENERADA
TOOLS_SHARED_SECRET=SECRETO_TOOLS_GENERADO

# En el primer arranque puedes poner "pendiente" hasta ejecutar deploy_agent.py en el Paso 6
ELEVENLABS_API_KEY=pendiente
ELEVENLABS_AGENT_ID=pendiente
ELEVENLABS_WEBHOOK_SECRET=pendiente

CORS_ORIGINS=https://tera-pi.pygmalion.cloud
CONSENT_VERSION=2026-12
FRONTEND_BASE_URL=https://tera-pi.pygmalion.cloud

EMAIL_BACKEND=brevo
EMAIL_FROM_ADDRESS=no-responder@pygmalion.cloud
EMAIL_FROM_NAME=Epictenes
BREVO_API_KEY=xkeysib-TU_BREVO_API_KEY

ADMIN_ALERT_EMAIL=TU_EMAIL_DE_ALERTAS

# Desactivado en producción real (las cuentas entran por /api/auth/login)
ALLOW_DEV_AUTH=false
```

Verifica permisos (`-rw-------` propiedad de `pygmalion-api-tera-pi`) y ejecuta las migraciones:

```bash
ls -l .env
.venv/bin/alembic upgrade head
.venv/bin/alembic current      # debe mostrar "(head)"
exit                           # volver a juanjoadmin
```

---

### Paso 5: Activar los servicios `systemd` (API + limpieza diaria)

Como `juanjoadmin`:

```bash
# 1. Servicio principal de FastAPI (uvicorn en 127.0.0.1:8090 con 2 workers)
sudo cp /home/pygmalion-api-tera-pi/tera-pi/deploy/tera-pi-api.service /etc/systemd/system/

# 2. Servicio y timer de purga diaria (04:30) de sesiones y tokens caducados
sudo cp /home/pygmalion-api-tera-pi/tera-pi/deploy/tera-pi-purge.service \
        /home/pygmalion-api-tera-pi/tera-pi/deploy/tera-pi-purge.timer /etc/systemd/system/

sudo systemd-analyze verify /etc/systemd/system/tera-pi-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now tera-pi-api
sudo systemctl enable --now tera-pi-purge.timer

systemctl status tera-pi-api --no-pager
systemctl list-timers tera-pi-purge.timer
curl -fsS http://127.0.0.1:8090/health/db
```

Desde tu PC puedes verificar que Nginx sirve la API por HTTPS y oculta `/docs`:

```powershell
curl.exe -s https://api.tera-pi.pygmalion.cloud/health/db
# {"status":"ok"}
```

---

### Paso 6: Desplegar el agente de ElevenLabs y completar el `.env`

1. En ElevenLabs → **Developers → API keys**, crea dos claves ([`elevenlabs/README.md`](../elevenlabs/README.md)):
   - `tera-pi-admin`: escritura en **ElevenAgents** y **Webhooks** (solo la usas en tu PC).
   - `tera-pi-backend`: permisos mínimos en **ElevenAgents** (va en `ELEVENLABS_API_KEY` de la VPS).
2. Desde tu PC, despliega el agente apuntando a `https://api.tera-pi.pygmalion.cloud` y pásale el **mismo** `TOOLS_SHARED_SECRET` del Paso 4:
   ```powershell
   cd C:\Users\juanj\Development\tera-pi\backend
   uv run python ..\elevenlabs\deploy_agent.py
   ```
3. Copia el `ELEVENLABS_AGENT_ID` y el `ELEVENLABS_WEBHOOK_SECRET` que imprime el script, actualiza los tres campos `ELEVENLABS_*` en `/home/pygmalion-api-tera-pi/tera-pi/backend/.env` de la VPS y reinicia:
   ```bash
   sudo systemctl restart tera-pi-api
   ```
4. Haz commit de `elevenlabs/state.json` si ha cambiado.

---

### Paso 7: Desplegar el Frontend Angular (`https://tera-pi.pygmalion.cloud`)

El frontend en producción apunta a `https://api.tera-pi.pygmalion.cloud` (`frontend/src/environments/environment.ts`). Tienes dos formas de publicarlo:

- **Automática con GitHub Actions** (recomendada, al hacer push a `main` o lanzar el workflow *Deploy to VPS*; ver Paso 8).
- **Manual desde tu PC (Windows PowerShell):**
  ```powershell
  # Asume un alias SSH "terapi" en ~/.ssh/config o pasa -SshHost juanjoadmin@93.127.162.184
  .\deploy\deploy-frontend.ps1 -SshHost juanjoadmin@93.127.162.184
  ```
  Esto compila `frontend/dist/epictenes-web/browser`, sube `epictenes-frontend.tar.gz` a `/tmp` y ejecuta en la VPS `deploy/deploy-frontend.sh`, dejando los estáticos en `/home/pygmalion-tera-pi/htdocs/tera-pi.pygmalion.cloud` con permisos `755`/`644` para `pygmalion-tera-pi`.

---

### Paso 8: Configurar el despliegue automático desde GitHub Actions (`.github/workflows/deploy.yml`)

Al hacer `push` a `main` (o ejecutar manualmente *Deploy to VPS* en GitHub Actions), el workflow:
1. Pasa Ruff + Pytest en `backend/` y ESLint + Vitest + `npm run build` en `frontend/`.
2. Sube `epictenes-frontend.tar.gz` por SCP a `/tmp/epictenes-frontend.tar.gz`.
3. Ejecuta por SSH **sin contraseña interactiva (`sudo -n`)**:
   - `sudo -n bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh main`
   - `sudo -n bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy-frontend.sh /tmp/epictenes-frontend.tar.gz`

Para que `sudo -n` funcione de forma segura en la VPS:

1. **(Recomendado) Crea una clave SSH dedicada para GitHub Actions** y añade su clave pública a `/home/juanjoadmin/.ssh/authorized_keys` (o a un usuario dedicado `githubdeploy`).
2. **Autoriza en `sudoers` únicamente esos dos scripts sin contraseña** en la VPS:
   ```bash
   sudo visudo -f /etc/sudoers.d/tera-pi-deploy
   ```
   Añade esta línea (sustituye `juanjoadmin` si usas un usuario dedicado):
   ```sudoers
   Cmnd_Alias TERAPI_DEPLOY = \
       /usr/bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh *, \
       /usr/bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh, \
       /usr/bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy-frontend.sh *, \
       /bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh *, \
       /bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh, \
       /bin/bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy-frontend.sh *

   juanjoadmin ALL=(root) NOPASSWD: TERAPI_DEPLOY
   ```
   Verifica permisos (`0440`):
   ```bash
   sudo chmod 440 /etc/sudoers.d/tera-pi-deploy
   ```
3. Añade los **Secrets** en GitHub (**Settings → Secrets and variables → Actions**), detallados en la siguiente sección.

---

### Siguientes despliegues manuales y operaciones habituales en la VPS

```bash
# Desplegar manualmente el backend desde una rama (main por defecto)
sudo bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy.sh main

# Ver logs de la API en tiempo real
sudo journalctl -u tera-pi-api -f

# Revisar y marcar eventos de riesgo (SSA-16)
sudo -u pygmalion-api-tera-pi /home/pygmalion-api-tera-pi/tera-pi/backend/.venv/bin/python \
  -m app.tasks.risk_events pendientes
```

---

## Referencia completa de variables de entorno y Secrets de GitHub

### 1. Backend en la VPS (`/home/pygmalion-api-tera-pi/tera-pi/backend/.env`)

#### Obligatorias en producción (`ENVIRONMENT=production`)

Si falta cualquiera de estas variables o no cumple la validación de `app/core/config.py`, **la API se niega a arrancar**:

| Variable | Valor en producción / Ejemplo | Descripción |
| --- | --- | --- |
| `ENVIRONMENT` | `production` | Activa validaciones estrictas de producción y desactiva `/docs` y `/openapi.json`. |
| `DATABASE_URL` | `mysql+pymysql://terapiapp:PASS@127.0.0.1:3306/terapi?charset=utf8mb4` | Cadena de conexión a Percona/MySQL local. Codifica caracteres especiales en `PASS` (`@`=`%40`, `:`=`%3A`, `/`=`%2F`, `%`=`%25`, `#`=`%23`). |
| `DATA_ENCRYPTION_KEY` | Clave Fernet (`44` caracteres base64) | Cifra resúmenes, pautas, notas y recuerdos. Admite varias claves separadas por comas para rotación (la primera cifra, todas descifran). |
| `ELEVENLABS_API_KEY` | Clave `tera-pi-backend` | API key de ElevenLabs con permisos mínimos (**ElevenAgents**) para pedir *signed URLs* / tokens WebRTC. |
| `ELEVENLABS_AGENT_ID` | `agent_...` | ID del agente devuelto por `elevenlabs/deploy_agent.py`. |
| `ELEVENLABS_WEBHOOK_SECRET` | `wsec_...` | Secreto HMAC del webhook post-llamada (mostrado una única vez al crear el webhook). |
| `TOOLS_SHARED_SECRET` | Token aleatorio (`secrets.token_urlsafe(32)`) | Secreto compartido que ElevenLabs envía en la cabecera `X-Tool-Secret` a `/tools/*`. |
| `CORS_ORIGINS` | `https://tera-pi.pygmalion.cloud` | Orígenes permitidos separados por comas (también validado como guarda CSRF en `/api/*`). |
| `CONSENT_VERSION` | `2026-12` | Versión vigente de los textos legales aceptados en el registro. |
| `FRONTEND_BASE_URL` | `https://tera-pi.pygmalion.cloud` | URL base para enlaces enviados por email (verificación y cambio de contraseña). En producción debe empezar por `https://`. |
| `EMAIL_BACKEND` | `brevo` | En producción es obligatorio `brevo` (`console` solo se permite en `local`). |
| `BREVO_API_KEY` | `xkeysib-...` | API key de Brevo con permiso exclusivo de *Emails transaccionales* (**SMTP & API → API Keys**). |
| `ADMIN_ALERT_EMAIL` | `tu-email@dominio.com` | Correo que recibe alertas sin datos clínicos por cada evento de riesgo (SSA-16). |

#### Opcionales en `backend/.env` (tienen valor por defecto)

| Variable | Valor por defecto | Descripción |
| --- | --- | --- |
| `EMAIL_FROM_ADDRESS` | `no-responder@pygmalion.cloud` | Remitente de los correos transaccionales (debe pertenecer al dominio autenticado `pygmalion.cloud`). |
| `EMAIL_FROM_NAME` | `Epictenes` | Nombre visible del remitente. |
| `ALLOW_DEV_AUTH` | `false` | Déjalo en `false` en producción. Si se activara temporalmente (`true`), exige `DEV_AUTH_ALLOWED_EMAILS` y `DEV_AUTH_TOKEN` (mín. 32 caracteres). |
| `MEMORY_PREVIOUS_SESSIONS` | `3` | Número de resúmenes de sesiones anteriores inyectados al agente. |
| `MEMORY_MAX_FACTS` | `10` | Máximo de recuerdos activos pasados al agente. |
| `MEMORY_RISK_DAYS` | `30` | Días durante los cuales un evento de riesgo previo mantiene el contexto de seguimiento en el agente. |

---

### 2. Raíz del repo (`.env`, solo para Docker en local)

No se usa en la VPS (la VPS usa el MySQL de CloudPanel):

| Variable | Uso |
| --- | --- |
| `MYSQL_ROOT_PASSWORD` | Contraseña de `root` del contenedor local `docker-compose.yml`. |
| `MYSQL_PASSWORD` | Contraseña del usuario `terapiapp` en el contenedor local. |

---

### 3. Secrets de GitHub Actions (`Settings → Secrets and variables → Actions`)

Usados por [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) para desplegar backend y frontend en la VPS (el workflow `ci.yml` no requiere ningún secret):

| Nombre del Secret | ¿Obligatorio? | Valor / Cómo obtenerlo |
| --- | --- | --- |
| `VPS_HOST` | **Sí** | IP o dominio de la VPS (`93.127.162.184`). |
| `VPS_USER` | **Sí** | Usuario SSH con permiso `sudo -n` sobre `deploy.sh` y `deploy-frontend.sh` (ej. `juanjoadmin` o `githubdeploy`). |
| `VPS_SSH_KEY` | **Sí** | Clave privada SSH completa en formato OpenSSH (`-----BEGIN OPENSSH PRIVATE KEY-----` … `-----END OPENSSH PRIVATE KEY-----`). |
| `VPS_PORT` | Opcional | Puerto SSH de la VPS (por defecto `22` si no se define). |
| `VPS_KNOWN_HOSTS` | Opcional (recomendado) | Salida de `ssh-keyscan -H 93.127.162.184` tras verificar que su huella ED25519 es `SHA256:jhb6tX2mqRPnqbAf8e1+HORwZAU7rtFrpkRMf0L0I+s`. Evita escanear la clave en caliente en cada despliegue. |

---

## Tests y calidad

```powershell
uv run pytest          # tests (usan SQLite en memoria, no requieren MySQL)
uv run ruff check .    # errores y malas prácticas
uv run ruff format .   # formato automático
```

## Migraciones de base de datos

Cada vez que cambies un modelo en `app/db/models.py`:

```powershell
uv run alembic revision --autogenerate -m "descripción del cambio"
# Revisa SIEMPRE el fichero generado en migrations/versions/ antes de aplicarlo
uv run alembic upgrade head
```
