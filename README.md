# Fog Mode — Intelligent Train Connection Protection System

![Fog Mode — Indian Railways Winter Connection Protection](frontend/public/hero-fog-junction.jpg)

**Fog Mode** watches your first Indian Railways train and warns you early before winter fog or delays make you miss your connecting train — helping you protect your second ticket fare before IRCTC's cancellation or TDR deadline closes.

[![Live App](https://img.shields.io/badge/Live_App-fogmode.amplify.app-b45309?style=for-the-badge&logo=amazonaws&logoColor=white)](https://fogmode.amplify.app/)
[![Zones Directory](https://img.shields.io/badge/Zones-19_Indian_Railways_Zones-15803d?style=for-the-badge)](https://fogmode.amplify.app/zones)
[![Backend API](https://img.shields.io/badge/API-AWS_HTTP_API_v2-232f3e?style=for-the-badge&logo=amazonapigateway&logoColor=white)](https://4f2lfnjbt2.execute-api.ap-southeast-2.amazonaws.com/v1/health)
[![Next.js 15](https://img.shields.io/badge/Frontend-Next.js_15_%2B_PWA-111622?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://fogmode.amplify.app/)

> **Built for AWS Winter Hacks – Bharat Builds** · Serverless AWS SAM + Next.js 15 (Amplify Gen 3) · Mobile-First PWA

---

## Live Links

| Surface | URL | Notes |
|---|---|---|
| **Web & Mobile App (PWA)** | **https://fogmode.amplify.app/** | Installable on iOS/Android, Light & Night Fog Dark modes |
| **Trip Planner** | **https://fogmode.amplify.app/plan** | Smart connected station search + city aliases + zone chips |
| **Railway Zones Directory** | **https://fogmode.amplify.app/zones** | All 19 zones & searchable station lists (incl. `SCoR`) |
| **My Saved Trips** | **https://fogmode.amplify.app/monitor** | Fleet status, freshness, manual check, 1-tap cleanup |
| **Warnings & Updates** | **https://fogmode.amplify.app/alerts** | Calm deduplicated alerts & email warning toggles |
| **Backend Health Check** | **https://4f2lfnjbt2.execute-api.ap-southeast-2.amazonaws.com/v1/health** | `8,992` stations · `5,208` trains · `19` zones |
| **Zones API** | **https://4f2lfnjbt2.execute-api.ap-southeast-2.amazonaws.com/v1/zones** | Full zone catalog with verified station counts |

---

## Why Fog Mode?

Passengers on multi-leg Indian Railways journeys (`Leg 1 → Interchange Junction → Leg 2`) risk losing **100% of their Leg 2 fare** when winter fog or operational delays push them past:

- **Separate tickets (Unlinked PNRs):** IRCTC's **4-hour pre-departure** cancellation cutoff on Leg 2.
- **Same ticket (Linked PNRs):** IRCTC's **3-hour post-arrival** TDR filing window after Leg 1 arrives at the junction.

Single-train delay trackers only report how late Leg 1 is. **Fog Mode** evaluates actual transfer feasibility using junction platform counts, same-platform vs cross-platform penalties, NSG-1 crowd/redevelopment complexity, and upstream telemetry age (`FRESH` / `AGING` / `DEGRADED` / `STALE`), sending early deduplicated alerts and surfacing schedule-verified onward alternatives across city terminal clusters (e.g., `SC / HYB / KCG / CHZ / LPI`).

---

## Key Features

- **Deterministic IST Connection-Risk Engine:** Normalizes all times to `Asia/Kolkata` (including overnight midnight wrap-around) and computes exact `raw_transfer`, `effective_mtt`, `freshness_penalty`, and `net_buffer`.
- **Smart Connected Station Search:** Instant `1+` character debounced autocomplete with city aliases (`Hyderabad → SC/HYB/KCG/CHZ`, `Delhi → NDLS/NZM/ANVT/DLI`, `Mumbai → CSMT/LTT/BDTS`, etc.), date-filtered direct-train count badges, and zone chips.
- **All 19 Indian Railways Zones (`8,769 / 8,992` Verified Stations — 97.5%):**
  - Covers all **18 official zones** (including **South Coast Railway `SCoR`**, HQ Visakhapatnam, operational June 1, 2026 with `518` stations, and **Metro Railway, Kolkata `MTP`**) plus **Konkan Railway (`KR`)**.
  - Enriched via Wikidata `P5696` official divisions (`8,331`), upstream codes (`226`), strict unanimous route-neighbor consensus (`147`), and audited overrides (`65`), while transparently tagging `23` `XX-/YY-` routing waypoints as `TECHNICAL` and `200` ambiguous stations as `UNVERIFIED`.
  - Full export available at [data/stations_with_zones.csv](data/stations_with_zones.csv).
- **Mobile-First Flagship UI & PWA:**
  - Floating 4-tab thumb-zone bottom bar (`Home`, `Plan`, `Trips`, `Alerts`) on mobile with `max-age=0, must-revalidate` HTML caching so deploys appear immediately.
  - Portaled keyboard-safe bottom-sheet station picker and Demo Fog Delay Simulator drawer.
  - Sticky mobile action bar (`Delay Sim` / `Check now` + `See next trains →`).
  - Installable PWA (`/manifest.webmanifest`), offline last-known trip snapshot (`localStorage` with honest saved timestamp), 1-tap native Share (WhatsApp/SMS/clipboard), and live ticking IRCTC refund countdown.
  - Plain-English, zero-jargon UI with Warm Daylight Light & Night Fog Dark modes. (Technical formulas and AWS architecture live strictly inside the collapsed *"How it works (for judges)"* accordion on `/`.)
- **Autonomous Serverless Protection:** EventBridge Scheduler polls active journeys every 5 minutes via a sparse DynamoDB GSI (`ActivePollingIndex`), deduplicating upstream lookups in memory and invoking Step Functions Standard **only** when risk worsens or delay jumps `>= 20m`.

---

## Architecture & FinOps Guardrails

```mermaid
flowchart LR
    UI["Next.js 15 App Router + PWA<br/>(AWS Amplify Gen 3)"] -->|Client-side HTTPS| APIGW["API Gateway HTTP API<br/>(20 req/s, 40 burst)"]
    APIGW --> JAPI["JourneyApiFunction<br/>(Python 3.12 ARM64)"]
    JAPI --> DDB["DynamoDB FogModeCore<br/>(PAY_PER_REQUEST, TTL, Sparse GSI1)"]
    JAPI --> SSM["SSM Parameter Store<br/>(SecureString)"]
    EBS["EventBridge Scheduler<br/>(rate 5m Asia/Kolkata)"] --> MON["MonitorWorkerFunction"]
    MON -->|Query GSI1 + 300s LIVE_CACHE| DDB
    MON -->|Only on worsening or >=20m jump| SFN["FogModeRecoveryStateMachine<br/>(Step Functions Standard)"]
    SFN --> ALT["AltFinderFunction"]
    SFN --> WTH["WeatherContextFunction<br/>(Open-Meteo 15m cache)"]
    ALT --> DISP["AlertDispatchFunction<br/>(Dedup lock + Optional Nova Lite)"]
    WTH --> DISP
    DISP --> SNS["Amazon SNS Email<br/>(KMS alias/aws/sns)"]
    DISP --> DDB
```

- **Region Note:** Target blueprint in [GEMINI.md](GEMINI.md) specifies `ap-south-1` (Mumbai); the live hackathon deployment runs identically in **`ap-southeast-2`** because the sandbox AWS account SCP restricts `ap-south-1` / `us-east-1`.
- **Zero VPC / Zero NAT Gateways** on all Lambda functions.
- **API Gateway HTTP API** (never REST API) with CORS restricted to the Amplify origin + `http://localhost:3000` and stage throttling at `20` req/s steady / `40` burst.
- **Python 3.12 on ARM64 (Graviton2)**, Pydantic v2, `zoneinfo("Asia/Kolkata")`, AWS Lambda Powertools structured JSON logging, and explicit `botocore.config.Config` timeouts in `alert_dispatch.py`.
- **14-day CloudWatch log retention** on every Log Group.
- **SNS KMS encryption** (`KmsMasterKeyId: alias/aws/sns`) on `FogModeAlertTopic`.
- **Zero DynamoDB Read Cost for Static Data:** All `8,992` stations, `5,208` trains, and `19` zones ship inside [backend/fogmode/data/railway_backbone.json.gz](backend/fogmode/data/railway_backbone.json.gz).

### Strict Honesty Guarantees
- Every API response and UI badge clearly distinguishes `LIVE TELEMETRY` vs `SIMULATED TELEMETRY · DEMO MODE`.
- Onward alternatives always carry: *"Schedule-verified alternative. Seat availability is not confirmed — verify on IRCTC before booking."*
- Open-Meteo weather/visibility observations are rendered separately from railway delay causes and never claim fog caused a specific train delay.
- On upstream RailCore 5xx/timeout, last known telemetry is preserved and `data_age_minutes` increments instead of returning HTTP 500 or wiping delay state.

---

## Deterministic Connection-Risk Formula

All timestamps normalize to `Asia/Kolkata` (IST) epoch minutes:

1. `ETA_1 = sched_arr_1 + max(0, delay_1)`
2. `raw_transfer = effective_dep_2 - ETA_1`
3. `effective_mtt = base_mtt + platform_penalty + crowd_penalty`
   - `base_mtt`: `10m` (1–5 platforms), `15m` (6–12 platforms), `20m` (13+ platforms)
   - `platform_penalty`: `0m` same platform confirmed, `+5m` different or unknown
   - `crowd_penalty`: `0m` standard, `+3m` NSG-1 hub (`BZA`, `NDLS`, etc.), `+5m` redevelopment/surge (`SC`)
4. `freshness_penalty` (`data_age_minutes`): `<=10m → 0m (FRESH)`, `11–20m → 5m (AGING)`, `21–35m → 10m (DEGRADED)`, `>35m → 15m (STALE)`
5. `net_buffer = raw_transfer - effective_mtt - freshness_penalty`
6. **Classification:** `CANCELLED` / `SHORT_TERMINATED` → `MISSED`; `raw_transfer <= 0` or `net_buffer < -5` → `MISSED`; `-5..-1` → `HIGH_RISK`; `0..14` → `AT_RISK`; `>= 15` → `SAFE`.

---

## API Endpoints (`/v1`)

| Method | Path | Description |
|---|---|---|
| `GET` | `/v1/health` | Health check with `station_count`, `train_count`, and `zone_count` |
| `GET` | `/v1/zones` | All 19 Indian Railways zones with HQ, category, and station counts |
| `GET` | `/v1/zones/{zone_code}?q=&limit=&offset=` | Paginated & searchable stations inside a zone (case-insensitive) |
| `GET` | `/v1/stations/search?q=&limit=&from=&to=&date=&zone=` | Smart connected station search with city aliases & direct-train counts |
| `GET` | `/v1/trains/between?from=&to=&date=` | Schedule-verified trains running between two stations on a date |
| `POST` | `/v1/journeys` | Create a monitored multi-leg journey (`LIVE` or `DEMO`) |
| `GET` | `/v1/journeys?user_id=&status=` | List tracked journeys |
| `GET` | `/v1/journeys/{journey_id}` | Fetch journey details, risk breakdown, telemetry & isolated weather |
| `POST` | `/v1/journeys/{journey_id}/refresh` | Refresh telemetry (`60s` cooldown; simulation overrides in `DEMO` only) |
| `GET` | `/v1/journeys/{journey_id}/alternatives` | Onward alternatives across junction + city terminal cluster |
| `PATCH` | `/v1/journeys/{journey_id}/preferences` | Update monitoring, linked-PNR, same-platform, or alert preferences |
| `DELETE` | `/v1/journeys/{journey_id}` | Delete a journey and remove it from sparse `GSI1` polling |
| `GET` | `/v1/alerts?user_id=` | Deduplicated in-app alerts history |
| `GET` | `/v1/monitor/status?user_id=` | Active polling count and saved journeys summary |

---

## Frontend Routes (7 Screens + PWA Manifest)

| Route | Purpose |
|---|---|
| `/` | Landing page (mobile full-bleed hero, 1-Click Demo, example trip, Zones card, judges accordion) |
| `/plan` | Trip planner with smart station search (mobile bottom sheet), walking-time preview, PNR rule toggle |
| `/journeys/[id]` | Live trip guard, KPI cards, countdown clock, isolated Open-Meteo card, Share, offline snapshot, Delay Sim |
| `/journeys/[id]/alternatives` | Schedule-verified onward alternatives with IRCTC seat-availability disclaimer |
| `/monitor` | My Saved Trips with status cards, check now, delete, and extra demo cleanup |
| `/alerts` | Warnings & Updates with calm deduplicated messages and email warning switches |
| `/zones` | All 19 Indian Railways zones with swipeable mobile pills, search, pagination & `Plan` shortcuts |
| `/manifest.webmanifest` | Installable PWA manifest (`display: standalone`) |

---

## Repository Structure

```text
.
├── amplify.yml                        # AWS Amplify Hosting build config (appRoot: frontend)
├── GEMINI.md                          # Project constitution & non-negotiable FinOps rules
├── data/
│   ├── zones_catalog.json             # Canonical 18 official IR zones + Konkan Railway (KR)
│   ├── zone_overrides.json            # Audited hub & June 2026 SCoR division overrides
│   └── stations_with_zones.csv        # Full 8,992-row export sorted by zone (with zone_source)
├── scripts/
│   ├── enrich_zones.py                # Multi-source deterministic zone enrichment + provenance
│   └── build_railway_backbone.py      # Builds railway_backbone.json.gz + optional CSV export
├── backend/
│   ├── template.yaml                  # AWS SAM template (HTTP API, 5 Lambdas, DynamoDB, SFN, SNS KMS)
│   ├── local_server.py                # Local API wrapper backed by moto DynamoDB
│   ├── fogmode/                       # risk_engine, alt_finder, backbone, adapters, handlers
│   └── tests/                         # 49 pytest unit & API tests (incl. test_zones.py)
└── frontend/
    ├── next.config.ts                 # Standalone output + HTML max-age=0 revalidation headers
    ├── public/                        # Authentic Indian Railways photography
    └── src/                           # Next.js 15 App Router pages, MobileBottomSheet, StationPicker
```

---

## Local Setup & Verification (Windows 11 PowerShell)

### 1. Backend Tests & Template Validation
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
sam validate --lint --region ap-southeast-2
```
*(Rebuild the compressed backbone and CSV export from `data/raw/` if updating station/train dumps:)*
```powershell
backend\.venv\Scripts\python.exe scripts\build_railway_backbone.py --export-csv data\stations_with_zones.csv
```

### 2. Local Full-Stack Demo
Terminal 1 — Local API server (`http://127.0.0.1:8000`):
```powershell
cd backend
.\.venv\Scripts\python.exe local_server.py
```

Terminal 2 — Next.js 15 frontend (`frontend/.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000`):
```powershell
cd frontend
npm run dev
```

Open `http://localhost:3000` and tap **Try 1-Click Demo**:
1. Baseline (`17256` + `11020`, `0m` delay, `4m` lag, `BZA` `23m` walking time) → **`SAFE`**.
2. Tap **`+25m delay (Tight)`** → **`HIGH_RISK`** (`DEGRADED · 25m lag`).
3. Tap **`+35m fog delay (Missed)`** → **`MISSED`**.
4. Tap **`See next trains`**, then check **Alerts** (`/alerts`), **My trips** (`/monitor`), and **Zones** (`/zones`).

---

## AWS Deployment

### 1. Store RailCore API Key in SSM Parameter Store
```powershell
aws ssm put-parameter `
  --name "/fogmode/railcore_api_key" `
  --type "SecureString" `
  --value "YOUR_RAILCORE_KEY" `
  --region ap-southeast-2 `
  --overwrite
```
*(Replace `ap-southeast-2` with `ap-south-1` if deploying in a non-SCP-restricted account.)*

### 2. Build & Deploy Backend via AWS SAM
```powershell
cd backend
sam validate --lint --region ap-southeast-2
sam build --use-container
sam deploy --region ap-southeast-2 --no-confirm-changeset --capabilities CAPABILITY_IAM
```

### 3. Deploy Frontend via AWS Amplify Hosting
1. Connect this repository in AWS Amplify Hosting using [amplify.yml](amplify.yml) (`appRoot: frontend`).
2. Set `NEXT_PUBLIC_API_BASE_URL` to the `ApiUrl` / `HttpApiUrl` output from `sam deploy`.
3. Set `AmplifyOrigin` on the SAM stack to your live Amplify URL (e.g., `https://fogmode.amplify.app`) so HTTP API CORS matches your production origin.
