# PHS CDP — Setup Guide

> **Unified CDP & Marketing Workspace** for Phu Hung Securities  
> RudderStack + Mautic + Custom BFF + UI

> Demo UI: https://phs-cdp.web.app

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Clone & Configure](#2-clone--configure)
3. [Start Docker](#3-start-docker)
4. [Setup Mautic (required, first time only)](#4-setup-mautic-required-first-time-only)
5. [System Health Check](#5-system-health-check)
6. [Access the Application](#6-access-the-application)
7. [Send Test Events via RudderStack](#7-send-test-events-via-rudderstack)
8. [Common Commands](#8-common-commands)
9. [Troubleshooting](#9-troubleshooting)
10. [System Architecture](#10-system-architecture)

---

## 1. System Requirements

| Component | Minimum Version | Notes |
|---|---|---|
| Docker Desktop | 24+ | Windows / macOS / Linux |
| Docker Compose | v2.20+ | Bundled with Docker Desktop |
| Available RAM | **8 GB** | 4 GB minimum for lab use |
| Disk Space | 10 GB free | For images + data volumes |
| OS | Windows 10/11, macOS 12+, Ubuntu 20.04+ | |

> **Windows:** Use PowerShell (not Command Prompt). WSL2 must be enabled.

---

## 2. Clone & Configure

### 2.1 Clone the repository

```powershell
# Windows PowerShell
git clone <repo-url> D:\project\phs-cdp
cd D:\project\phs-cdp
```

```bash
# Linux / macOS
git clone <repo-url> ~/project/phs-cdp
cd ~/project/phs-cdp
```

### 2.2 Create the `.env` file

```powershell
# Windows
Copy-Item .env.example .env
```

```bash
# Linux / macOS
cp .env.example .env
```

### 2.3 Fill in credentials in `.env`

Open `.env` and **replace** all `CHANGE_ME_*` values:

```env
# ── Mautic MySQL ─────────────────────────────────────────────
MYSQL_PASSWORD=your_mautic_db_password        # ← CHANGE THIS

# ── Mautic App ───────────────────────────────────────────────
MAUTIC_PASSWORD=your_mautic_admin_password    # ← CHANGE THIS

# ── CDP Profile Store ─────────────────────────────────────────
CDP_DB_PASSWORD=your_cdp_db_password          # ← REQUIRED (will fail if empty)

# ── BFF App ──────────────────────────────────────────────────
JWT_SECRET=your_jwt_secret_min_32_chars       # ← CHANGE THIS (minimum 32 characters)
RUDDERSTACK_WEBHOOK_SECRET=your_webhook_secret # ← CHANGE THIS
```

> ⚠️ **Do NOT commit the `.env` file to git.** It is already listed in `.gitignore`.

**The following values can be kept as defaults:**

```env
RS_DB_USER=rudder
RS_DB_PASSWORD=rudderpassword
RS_DB_NAME=jobsdb
RS_PORT=8082
RS_ADMIN_PASSWORD=PHS@Rudder2024!
MYSQL_ROOT_PASSWORD=mauticroot
MYSQL_DB=mautic
MYSQL_USER=mautic
MAUTIC_PORT=8081
MAUTIC_USERNAME=phs_admin
CDP_DB_USER=cdp
CDP_DB_NAME=cdp_profiles
BFF_PORT=3001
NODE_ENV=production
UI_PORT=8811
USE_MOCK=false
RATE_LIMIT_MAX_REQUESTS=500
CORS_ORIGINS=http://localhost:8811,http://100.117.24.87:8811
```

> **Note on CORS_ORIGINS:** Replace `100.117.24.87` with your actual server IP if deploying on a dedicated server.

---

## 3. Start Docker

### 3.1 Start all services

```powershell
# Windows PowerShell
cd D:\project\phs-cdp
docker compose up -d
```

```bash
# Linux / macOS
cd ~/project/phs-cdp
docker compose up -d
```

### 3.2 Check status (wait ~60 seconds)

```powershell
docker compose ps
```

Expected output:

```
NAME              STATUS
rs_postgres       running (healthy)
rs_transformer    running
rs_backend        running
mautic_mysql      running (healthy)
mautic            running
cdp_postgres      running (healthy)
phs_cdp_bff       running
phs_cdp_ui        running
```

> **First startup** may take 2–5 minutes to download Docker images (~2 GB).

### 3.3 View logs if there are errors

```powershell
# View all logs
docker compose logs -f

# View logs for a specific service
docker compose logs -f phs-cdp-bff
docker compose logs -f rudder-server
docker compose logs -f mautic
```

---

## 4. Setup Mautic (required, first time only)

> **This is the only step that requires manual interaction.** Mautic 5 does not support automatic admin user creation via Docker environment variables.

### 4.1 Open the browser

Navigate to: **http://localhost:8081**

> If Mautic is not ready yet, wait 1–2 more minutes and refresh.

### 4.2 Complete the setup wizard

Mautic will display a 3-step installation wizard on first run:

**Step 1 — Database (auto-filled):**

Mautic reads from env variables automatically. Just click **Next**.

**Step 2 — Admin User:**

| Field | Value |
|---|---|
| First Name | PHS |
| Last Name | Admin |
| Username | `phs_admin` ← must match `MAUTIC_USERNAME` in .env |
| Email | admin@phs.vn |
| Password | ← must match `MAUTIC_PASSWORD` in .env |

**Step 3 — Finish:**

Click **Finish**. Mautic will redirect to the login page.

### 4.3 Log in to Mautic

- Username: `phs_admin`
- Password: the value of `MAUTIC_PASSWORD` in your `.env`

### 4.4 Enable the Mautic API

1. Go to **Settings** (gear icon in the top right)
2. Select **Configuration**
3. Click the **API Settings** tab
4. Enable **Enable HTTP basic auth?** → set to **Yes**
5. Click **Apply** → **Save**

> If the API is not enabled, the BFF will show `mautic: "degraded"` in the system health check.

---

## 5. System Health Check

Use **PowerShell** (Windows) or **curl** (Linux/macOS):

### 5.1 BFF Health Check

```powershell
# Windows PowerShell
Invoke-RestMethod -Uri "http://localhost:3001/health"
```

```bash
# Linux / macOS
curl http://localhost:3001/health | jq .
```

Expected response:

```json
{
  "status": "ok",
  "service": "phs-cdp-bff",
  "version": "1.0.0",
  "mode": "LIVE",
  "integrations": {
    "mautic": { "url": "http://mautic:80", "status": "connected" },
    "rudderstack": { "url": "http://rudder-server:8080", "status": "connected" }
  }
}
```

### 5.2 Dashboard API (live data)

```powershell
# Windows PowerShell
Invoke-RestMethod -Uri "http://localhost:3001/api/dashboard" -Headers @{"X-PHS-Role"="admin"} | ConvertTo-Json -Depth 5
```

```bash
# Linux / macOS
curl -H "X-PHS-Role: admin" http://localhost:3001/api/dashboard | jq .
```

Expected response — `mode: "live"` and `rudderstack: "connected"`:

```json
{
  "systemHealth": {
    "rudderstack": "connected",
    "mautic": "connected",
    "cdpDatabase": "connected",
    "overallStatus": "healthy"
  },
  "recentActivity": {
    "source": "rudderstack"
  },
  "mode": "live"
}
```

### 5.3 RudderStack Events

```powershell
# Windows PowerShell
Invoke-RestMethod -Uri "http://localhost:3001/api/events/stats" -Headers @{"X-PHS-Role"="admin"}
Invoke-RestMethod -Uri "http://localhost:3001/api/events/health" -Headers @{"X-PHS-Role"="admin"}
```

```bash
# Linux / macOS
curl -H "X-PHS-Role: admin" http://localhost:3001/api/events/stats | jq .
curl -H "X-PHS-Role: admin" http://localhost:3001/api/events/health | jq .
```

### 5.4 List events from RudderStack Postgres

```powershell
# Windows PowerShell
Invoke-RestMethod -Uri "http://localhost:3001/api/events?limit=10" -Headers @{"X-PHS-Role"="admin"} | ConvertTo-Json -Depth 5
```

```bash
# Linux / macOS
curl -H "X-PHS-Role: admin" "http://localhost:3001/api/events?limit=10" | jq .
```

---

## 6. Access the Application

| Application | URL | Notes |
|---|---|---|
| **PHS CDP UI** | http://localhost:8811 | Main Marketing UI |
| **BFF API** | http://localhost:3001 | Backend API |
| **Mautic** | http://localhost:8081 | Mautic admin (internal use) |
| **RudderStack Data Plane** | http://localhost:8082 | Receives events from SDK |

> **Production:** Replace `localhost` with your actual IP address or domain.

---

## 7. Send Test Events via RudderStack

The RudderStack Data Plane runs on port **8082** (mapped from container port 8080).

### 7.1 Identify event

```powershell
# Windows PowerShell
$body = @{
    writeKey = "phs_Javascript_mwd0djfl"
    userId = "test-user-001"
    type = "identify"
    traits = @{
        name = "Nguyen Van A"
        email = "nguyenvana@email.com"
        lifecycle_stage = "active_investor"
    }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8082/v1/identify" -Method Post -Body $body -ContentType "application/json"
```

```bash
# Linux / macOS
curl -X POST http://localhost:8082/v1/identify \
  -H "Content-Type: application/json" \
  -d '{
    "writeKey": "phs_Javascript_mwd0djfl",
    "userId": "test-user-001",
    "type": "identify",
    "traits": {
      "name": "Nguyen Van A",
      "email": "nguyenvana@email.com",
      "lifecycle_stage": "active_investor"
    }
  }'
```

### 7.2 Track event

```powershell
# Windows PowerShell
$body = @{
    writeKey = "phs_Javascript_mwd0djfl"
    userId = "test-user-001"
    type = "track"
    event = "Product Viewed"
    properties = @{
        product_name = "Margin"
        product_category = "investment"
        page_url = "https://phs.vn/margin"
    }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8082/v1/track" -Method Post -Body $body -ContentType "application/json"
```

```bash
# Linux / macOS
curl -X POST http://localhost:8082/v1/track \
  -H "Content-Type: application/json" \
  -d '{
    "writeKey": "phs_Javascript_mwd0djfl",
    "userId": "test-user-001",
    "type": "track",
    "event": "Product Viewed",
    "properties": {
      "product_name": "Margin",
      "product_category": "investment",
      "page_url": "https://phs.vn/margin"
    }
  }'
```

### 7.3 Verify the event was received

```powershell
# Windows PowerShell — wait 5-10 seconds then check
Invoke-RestMethod -Uri "http://localhost:3001/api/events/stats" -Headers @{"X-PHS-Role"="admin"}
```

---

## 8. Common Commands

### Start / Stop

```bash
# Start all services
docker compose up -d

# Stop all services (preserves data)
docker compose down

# Stop and delete all data (full reset)
docker compose down -v

# Restart a single service
docker compose restart phs-cdp-bff
```

### Rebuild after code changes

```bash
# Rebuild BFF
docker compose build phs-cdp-bff
docker compose up -d phs-cdp-bff

# Rebuild UI
docker compose build phs-cdp-ui
docker compose up -d phs-cdp-ui

# Rebuild everything
docker compose build
docker compose up -d
```

### View logs

```bash
# Real-time BFF logs
docker compose logs -f phs-cdp-bff

# Last 100 lines from RudderStack
docker compose logs --tail=100 rudder-server

# All service logs
docker compose logs -f
```

### Direct Postgres access

```bash
# RudderStack DB — view events
docker exec -it rs_postgres psql -U rudder -d jobsdb -c "SELECT id, event_type, created_at FROM gw_jobs_1 ORDER BY created_at DESC LIMIT 10;"

# CDP DB — view customers
docker exec -it cdp_postgres psql -U cdp -d cdp_profiles -c "SELECT id, phs_account_id, lifecycle_stage FROM cdp_customers LIMIT 10;"
```

---

## 9. Troubleshooting

### 9.1 `CDP_DB_PASSWORD is required in .env`

**Cause:** The `.env` file has not been created, or `CDP_DB_PASSWORD` is still empty.

**Fix:**

```powershell
# Check if .env exists
Test-Path .env

# If not, create it from the example
Copy-Item .env.example .env
# Then open .env and fill in CDP_DB_PASSWORD
notepad .env
```

### 9.2 Mautic shows `degraded` in system health

**Cause 1:** The Mautic API has not been enabled.

→ Go to Mautic Settings → Configuration → API Settings → Enable HTTP basic auth

**Cause 2:** `MAUTIC_PASSWORD` in `.env` does not match the password set during the setup wizard.

→ Verify that the `MAUTIC_PASSWORD` in `.env` matches the password you entered during setup.

**Cause 3:** Mautic has not finished starting (takes 1–2 minutes).

```bash
docker compose logs mautic --tail=20
```

### 9.3 RudderStack is not receiving events

**Check:**

```bash
# BFF health check
curl -H "X-PHS-Role: admin" http://localhost:3001/api/events/health | jq .

# RudderStack logs
docker compose logs rudder-server --tail=30
```

**Common cause:** RudderStack needs 30–60 seconds after container startup to load `workspaceConfig`.

### 9.4 BFF fails to start

```bash
docker compose logs phs-cdp-bff --tail=30
```

Common errors:
- `CDP_DB_PASSWORD is required` → See section 9.1
- `Connection refused cdp-postgres` → `cdp-postgres` is not healthy yet, wait a bit longer
- `EADDRINUSE 3001` → Port 3001 is already in use by another process

### 9.5 UI does not load

```bash
# Check UI container
docker compose logs phs-cdp-ui

# Check if BFF is reachable
curl http://localhost:3001/health
```

If the UI loads but API calls fail with CORS errors: verify that `CORS_ORIGINS` in `.env` includes the URL you are using.

### 9.6 Full reset (deletes all data)

> ⚠️ **This action permanently deletes all data and cannot be undone.**

```bash
docker compose down -v
docker compose up -d
# Then redo Step 4 (Mautic setup wizard)
```

---

## 10. System Architecture

### Docker Services

| Service | Container | Port | Description |
|---|---|---|---|
| `rudder-postgres` | `rs_postgres` | — (internal) | RudderStack database |
| `rudder-transformer` | `rs_transformer` | — (internal) | Transformation processor |
| `rudder-server` | `rs_backend` | **8082** | RudderStack Data Plane |
| `mautic-mysql` | `mautic_mysql` | — (internal) | Mautic database |
| `mautic` | `mautic` | **8081** | Marketing automation engine |
| `cdp-postgres` | `cdp_postgres` | — (internal, secured) | CDP Profile Store |
| `phs-cdp-bff` | `phs_cdp_bff` | **3001** | Backend For Frontend (API) |
| `phs-cdp-ui` | `phs_cdp_ui` | **8811** | Marketing Workspace UI |

### Data Flow

```
Web / Mobile / Server
      │ SDK events
      ▼
RudderStack Data Plane (8082)
      │ Stored in gw_jobs_1
      ▼
rudder-postgres (5432, internal)
      │
      ▼
BFF RudderStackAdapter ──── BFF MauticAdapter
      │ Events / Profiles        │ Audiences / Segments
      └──────────┬───────────────┘
                 ▼
           BFF API (3001)
                 │
                 ▼
         PHS CDP UI (8811)
```

### RudderStack Configuration

```
phs-cdp/
└── rudderstack/
    └── workspaceConfig.json    ← Sources, destinations, write keys
```

**Default Write Key:** `phs_Javascript_mwd0djfl`  
**Data Plane URL:** `http://localhost:8082` (external) / `http://rudder-server:8080` (internal Docker network)

### Identity Resolution

The BFF includes a full identity resolution engine (`IdentityResolutionService.js`) that stitches anonymous visitors to known customers using a **3-tier identifier hierarchy**.

**Tier 1 — Permanent merge keys** (always merge profiles)

| Identifier | Description |
|---|---|
| `c360_customer_id` | CDP customer identifier — canonical Tier-1 key used by all UI and webhook layers |
| `national_id_hash` | SHA-256 of CCCD/CMND/Passport — raw value is never stored |

> **Note:** The internal service layer uses `phs_account_id` as an alias for `c360_customer_id` for backward compatibility. All external interfaces (UI, webhook, API) use `c360_customer_id` exclusively.

**Tier 2 — Weak / pre-account merge keys** (merge only before a Tier-1 identifier exists)

| Identifier | Description |
|---|---|
| `phone` | Mobile phone number (E.164 format) |
| `email` | Email address |
| `idfa` / `idfv` | iOS Advertising ID / Vendor ID |
| `gaid` | Google Advertising ID |
| `app_user_id` | Internal app user identifier |
| `xpro_user_id` | XPro platform user ID |
| `zalo_id` | Zalo social platform ID |
| `cloudgo_contact_id` | CloudGO CRM contact ID |

**Tier 3 — Track-only** (never used as a merge key)

| Identifier | Description |
|---|---|
| `anonymous_id` | RudderStack `anonymous_id` — links events to a session, never merges profiles |

**Resolution flow:**

```
Incoming event with identifiers
        │
        ▼
Tier 1 match? ──YES──→ Permanent merge → update profile
        │ NO
        ▼
Tier 2 match (pre-account profile only)? ──YES──→ Merge if no Tier-1 yet
        │ NO
        ▼
Tier 3 (anonymous_id) match?
   ├── Still anonymous shell? ──YES──→ Stitch history → promote to known customer
   └── Already known customer? ──────→ Track event only, do not re-merge
        │ NO MATCH
        ▼
Create new profile
```

**Anonymous → Known stitching:** When an `anonymous_id` that belongs to an anonymous shell arrives together with a known customer identifier, the shell's full event history is transferred to the known customer profile and the shell is removed.

**Confidence scores** are stored on each event:
- Tier 1 match → `95`
- Tier 2 match → `70`
- Tier 3 only → `20`
- No match → `0`

**Security note:** Raw `national_id` values are hashed with SHA-256 before storage. The plaintext value is never persisted anywhere in the system.

---

### Security

- `cdp-postgres` does **NOT** expose a port externally — only the BFF can connect to it
- Credentials exist only in `.env` and Docker env — they never appear in frontend code
- BFF uses the `X-PHS-Role` header for provisional RBAC authorization
- PII is masked before being sent to external activation channels
- National ID is stored as SHA-256 hash only — raw CCCD/CMND values are never persisted

---

## Development Roadmap

### Next Implementation Priorities

1. **Customer 360** — Merge RudderStack event timeline into customer profiles
2. **Identity Graph** — Wire `getIdentities()` from RudderStack
3. **Audience Builder** — Sync segments to Mautic
4. **Data Quality** — Monitor event completeness from RudderStack

### Directory Structure

```
phs-cdp/
├── .env                        ← Credentials (DO NOT commit)
├── .env.example                ← Template
├── docker-compose.yml
├── deploy.sh                   ← Server deploy script
├── restart-cdp.ps1             ← Windows quick-restart script
├── README.md                   ← This file
├── rudderstack/
│   └── workspaceConfig.json    ← Sources, destinations, write keys
├── scripts/                    ← DB migration & ops helper scripts
│   ├── apply-migration-*.sh
│   ├── rebuild-bff.sh
│   ├── reset-db.sh
│   └── ...
├── phs-cdp-bff/
│   ├── Dockerfile
│   ├── package.json
│   ├── workspaceConfig.json    ← Copy used inside BFF Docker context
│   └── src/
│       ├── server.js
│       ├── adapters/
│       │   ├── RudderStackAdapter.js
│       │   └── MauticAdapter.js
│       ├── routes/
│       │   ├── dashboard.js
│       │   ├── events.js
│       │   ├── customers.js
│       │   ├── audiences.js
│       │   ├── campaigns.js
│       │   ├── journeys.js
│       │   └── ...
│       ├── services/
│       │   ├── AudienceService.js
│       │   ├── CustomerService.js
│       │   └── IdentityResolutionService.js
│       ├── mock/               ← Synthetic data (USE_MOCK=true)
│       └── db/
│           └── init/
│               ├── 001_schema.sql
│               ├── 002_c360_alignment.sql
│               └── 003_identity_and_events_upgrade.sql
└── phs-cdp-ui/
    ├── Dockerfile
    ├── nginx.conf
    ├── index.html
    ├── 404.html
    ├── assets/                 ← Logo and static assets
    ├── css/                    ← Design system styles
    ├── phs_cdp/                ← All HTML pages (dashboard, customers, ...)
    └── js/
        ├── api.js              ← PHSAPI global object (all pages use this)
        ├── config.js           ← API base URL config
        ├── main.js
        ├── components/         ← Reusable UI components
        ├── pages/              ← Page-specific JS modules
        ├── data/               ← Mock/static data modules
        └── services/
```

---

*This document is current as of CDP Phase 1 — RudderStack Integration complete.*
