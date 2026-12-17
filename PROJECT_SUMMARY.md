# Fog Mode — Complete Project Summary & Verification Report

**Project:** Fog Mode — Intelligent Train Connection Protection System (AWS Winter Hacks – Bharat Builds)
**Status:** Phases 1–5 Complete & Verified Locally; AWS CLI Authenticated & SSM Secret Stored (`ap-southeast-2`)
**Last Updated:** 2026-12-17 IST

---

## 1. Executive Summary

Fog Mode protects multi-leg Indian Railways passengers (`Leg 1 -> Interchange Junction -> Leg 2`) from missing onward connections due to winter fog or operational delays—preventing 100% fare forfeiture after IRCTC's **4-hour pre-departure cancellation cutoff** (unlinked PNRs) or missing the **3-hour post-arrival TDR filing window** (linked PNRs).

Unlike single-train delay trackers, Fog Mode combines:
- A static Indian Railways backbone (`8,992` stations including `CSMT`/`PRYJ` aliases and `5,208` trains) with zero DynamoDB read cost.
- A deterministic `Asia/Kolkata` (IST) connection-risk engine incorporating junction platform counts, same-platform vs cross-platform penalties, NSG-1 crowd/redevelopment surge penalties, and telemetry age (`FRESH`, `AGING`, `DEGRADED`, `STALE`).
- An autonomous serverless recovery pipeline (EventBridge Scheduler -> sparse DynamoDB `GSI1` worker -> Standard Step Functions parallel branches -> anti-spam & conditional-write dedup lock -> Amazon SNS Email + In-App Alerts Center).
- A client-side Next.js 15 App Router dashboard with an interactive Demo Fog & Telemetry Simulator and strict honesty guarantees.

---

## 2. End-to-End Architecture

```mermaid
flowchart LR
    UI["Next.js 15 App Router (AWS Amplify Hosting)"] -->|Client-side HTTPS| APIGW["API Gateway HTTP API (20 req/s, 40 burst)"]
    APIGW --> JAPI["JourneyApiFunction (Python 3.12 ARM64)"]
    JAPI --> DDB["DynamoDB FogModeCore (PK/SK, Sparse GSI1, GSI2, TTL)"]
    JAPI --> SSM["SSM Parameter Store (/fogmode/railcore_api_key)"]
    EBS["EventBridge Scheduler (rate 5m Asia/Kolkata)"] --> MON["MonitorWorkerFunction"]
    MON -->|Query GSI1 + 300s LIVE_CACHE| DDB
    MON -->|Only on worsening or >=20m jump| SFN["FogModeRecoveryStateMachine (Standard)"]
    SFN --> ALT["AltFinderFunction"]
    SFN --> WTH["WeatherContextFunction (Open-Meteo 15m cache)"]
    ALT --> DISP["AlertDispatchFunction (Dedup lock + Optional Nova Lite)"]
    WTH --> DISP
    DISP --> SNS["Amazon SNS Email"]
    DISP --> DDB
```

---

## 3. Complete Repository & File Inventory

### Root Configuration & Documentation
- [GEMINI.md](GEMINI.md) — Persistent project constitution (architecture, FinOps, honesty, risk formula, API & UI rules).
- [README.md](README.md) — Setup, deterministic formula, local demo walkthrough, and AWS SAM/Amplify deployment guide.
- [amplify.yml](amplify.yml) — AWS Amplify Hosting monorepo build specification (`appRoot: frontend`, `.next` artifacts).
- [.gitignore](.gitignore) — Excludes `.venv/`, `node_modules/`, `.next/`, `.aws-sam/`, `.env*` (except `.env.example`), `data/raw/`, `.vscode/`, and `.playwright-mcp/`.
- [.vscode/settings.json](.vscode/settings.json) — Local-only (gitignored) VS Code interpreter (`backend/.venv/Scripts/python.exe`) and CloudFormation YAML custom tags.

### Data Preprocessing (`scripts/`)
- [scripts/build_railway_backbone.py](scripts/build_railway_backbone.py) — Downloads/reads `prasenjit-27/Indian-Railway-Data` (`8,990` stations, `5,208` trains), maps `CSMT`/`CSTM` and `PRYJ`/`ALD` aliases, enriches major junctions (`HWH` 23, `SDAH` 21, `CSMT` 18, `MAS` 17, `NDLS` 16, `ADI`/`KGP` 12, `BZA`/`SC`/`CNB`/`PRYJ`/`PNBE` 10, `KYN`/`ET` 8, `BRC` 7; `SC` `+5m` redevelopment surge, NSG-1 hubs `+3m`), and generates `backend/fogmode/data/railway_backbone.json.gz` (`2,951,687` bytes).

### Backend (`backend/`)
- [backend/template.yaml](backend/template.yaml) — AWS SAM template defining:
  - `FogModeCoreTable` (`PAY_PER_REQUEST`, SSE, `ActivePollingIndex` `GSI1`, `UserJourneysIndex` `GSI2`, TTL `expires_at`)
  - `FogModeHttpApi` (`AWS::Serverless::HttpApi`, restricted CORS, `20` req/s rate / `40` burst throttling)
  - `JourneyApiFunction`, `MonitorWorkerFunction`, `AltFinderFunction`, `WeatherContextFunction`, `AlertDispatchFunction` (`python3.12`, `arm64`, zero VPC/NAT, least-privilege IAM)
  - `FogModeRecoveryStateMachine` (`STANDARD`, parallel `FindAlternatives` + `FetchWeatherContext` with `Retry` & `Catch` fallbacks -> `DispatchAlert`)
  - `MonitorFiveMinSchedule` (`rate(5 minutes)`, `Asia/Kolkata`, max retries `2`)
  - `FogModeAlertTopic` + conditional `FogModeAlertEmailSubscription`
  - 7 CloudWatch Log Groups, all configured with **14-day retention**
- [backend/fogmode/models.py](backend/fogmode/models.py) — Pydantic v2 schemas (`RiskClassification`, `FreshnessTier`, `LegStatus`, `TelemetryProvenance`, `NotificationChannel`, `RiskInput`, `RiskBreakdown`, `AlternativeTrain`, `AlternativeSearchResult`, `SEAT_AVAILABILITY_DISCLAIMER`).
- [backend/fogmode/risk_engine.py](backend/fogmode/risk_engine.py) — IST (`ZoneInfo("Asia/Kolkata")`) normalization, overnight midnight wrap-around, MTT + platform + crowd + freshness penalties, deterministic risk classification.
- [backend/fogmode/backbone.py](backend/fogmode/backbone.py) — In-memory cached loader for `railway_backbone.json.gz`, station search, alias resolution, and weekday-aware train schedule lookup.
- [backend/fogmode/alt_finder.py](backend/fogmode/alt_finder.py) — City-cluster onward alternative finder (`SC/HYB/KCG/CHZ/LPI`, `CSMT/DR/LTT/...`, `NDLS/DLI/NZM/...`, etc.) sorted by safe margin and earliest arrival with permanent seat disclaimer.
- [backend/fogmode/db.py](backend/fogmode/db.py) — `FogModeRepository` (`FogModeCore` CRUD, sparse `ActivePollingIndex` maintenance, `LIVE_CACHE`, `WEATHER_CACHE`, atomic `DEDUP` locks via `Attr("dedup_key").not_exists()`, alert history, `LAST_SWEEP` metadata).
- [backend/fogmode/adapters/telemetry.py](backend/fogmode/adapters/telemetry.py) — `TrainDataAdapter`, `SimulatedFogAdapter`, and `LiveRailAdapter` targeting `https://ir.railcore.tech/v1/trains/{train_no}/live` with `X-RailCore-Key` header (read from SSM `/fogmode/railcore_api_key` with `$env:RAILCORE_API_KEY` local fallback), `5s` timeout, `300s` `LIVE_CACHE`, and stale telemetry preservation on 5xx/timeout.
- [backend/fogmode/handlers/journey_api.py](backend/fogmode/handlers/journey_api.py) — HTTP API Lambda handler implementing all `/v1` routes (`/v1/health`, `/v1/stations/search`, `/v1/trains/between`, `/v1/journeys`, `/v1/journeys/{journey_id}`, `/v1/journeys/{journey_id}/refresh` with 60s live cooldown, `/v1/journeys/{journey_id}/alternatives`, `/v1/journeys/{journey_id}/preferences`, `DELETE /v1/journeys/{journey_id}`, `/v1/alerts`, `/v1/monitor/status`).
- [backend/fogmode/handlers/monitor_worker.py](backend/fogmode/handlers/monitor_worker.py) — 5-minute EventBridge Scheduler worker with in-memory `(train_no, travel_date)` dedup and deterministic Step Functions execution naming `{journey_id}-{new_risk}-{hour_bucket}`.
- [backend/fogmode/handlers/alt_finder_handler.py](backend/fogmode/handlers/alt_finder_handler.py) — Step Functions alternative-finder task handler.
- [backend/fogmode/handlers/weather_context.py](backend/fogmode/handlers/weather_context.py) — Open-Meteo `3s`-timeout, `15m` `WEATHER_CACHE`, WMO `45`/`48` fog detection, and isolated meteorological notice.
- [backend/fogmode/handlers/alert_dispatch.py](backend/fogmode/handlers/alert_dispatch.py) — Anti-spam evaluator (`+22m` recovery hysteresis, `30m` delay-jump cooldown, operational bypass), DynamoDB dedup lock, optional `amazon.nova-lite-v1:0` briefing with deterministic fallback, SNS Email + In-App dispatch.
- [backend/local_server.py](backend/local_server.py) — Local HTTP development server wrapping `journey_api.create_app_handler` and `moto` DynamoDB on `127.0.0.1:8000`.
- **Tests (`backend/tests/`):**
  - [backend/tests/test_risk_engine.py](backend/tests/test_risk_engine.py) (`24` tests)
  - [backend/tests/test_alt_finder.py](backend/tests/test_alt_finder.py) (`7` tests)
  - [backend/tests/test_telemetry_adapter.py](backend/tests/test_telemetry_adapter.py) (`5` tests)
  - [backend/tests/test_journey_api.py](backend/tests/test_journey_api.py) (`3` tests)
  - [backend/tests/test_monitor_and_alerts.py](backend/tests/test_monitor_and_alerts.py) (`5` tests)

### Frontend (`frontend/`)
- [frontend/src/lib/types.ts](frontend/src/lib/types.ts) & [frontend/src/lib/api.ts](frontend/src/lib/api.ts) — Typed client-side API layer reading `NEXT_PUBLIC_API_BASE_URL`.
- [frontend/src/components/OpsShell.tsx](frontend/src/components/OpsShell.tsx) & [frontend/src/components/Badges.tsx](frontend/src/components/Badges.tsx) — Aviation/Rail Ops Dark & Light theme shell plus `RiskBadge`, `FreshnessBadge`, and `ProvenanceBadge`.
- **6 App Router Routes:**
  1. `/` — [frontend/src/app/page.tsx](frontend/src/app/page.tsx) (Landing Page + 1-click `"Launch GNT -> BZA -> SC Fog Demo"`)
  2. `/plan` — [frontend/src/app/plan/page.tsx](frontend/src/app/plan/page.tsx) (Journey Planner, station autocomplete, train selector, Auto MTT Preview, Linked-PNR toggle, `LIVE` vs `DEMO SIM`)
  3. `/journeys/[id]` — [frontend/src/app/journeys/[id]/page.tsx](frontend/src/app/journeys/%5Bid%5D/page.tsx) (KPI strip, Recharts Buffer Deduction chart, IST timeline, isolated Open-Meteo Weather card, Recovery & IRCTC Refund Clock, Demo Simulator drawer)
  4. `/journeys/[id]/alternatives` — [frontend/src/app/journeys/[id]/alternatives/page.tsx](frontend/src/app/journeys/%5Bid%5D/alternatives/page.tsx) (City-cluster alternatives + permanent seat-availability disclaimer)
  5. `/alerts` — [frontend/src/app/alerts/page.tsx](frontend/src/app/alerts/page.tsx) (Deduplicated alert history + inline polling controls)
  6. `/monitor` — [frontend/src/app/monitor/page.tsx](frontend/src/app/monitor/page.tsx) (Fleet table, last sweep timestamp, freshness badges, manual refresh & delete)

---

## 4. Verification Summary

| Check | Command / Tool | Observed Result |
|---|---|---|
| Backend unit & integration tests | `backend/.venv/Scripts/python.exe -m pytest -v` | **`44 passed in 10.90s`** (`0` failed, `0` skipped) |
| SAM / CloudFormation lint | `backend/.venv/Scripts/cfn-lint.exe template.yaml` | **Exit `0`** (`0` errors, `0` warnings) |
| Frontend TypeScript check | `npx tsc --noEmit` (in `frontend/`) | **Exit `0`** (`0` errors) |
| Frontend ESLint | `npm run lint` (in `frontend/`) | **Exit `0`** (`No ESLint warnings or errors`) |
| Frontend production build | `npm run build` (in `frontend/`) | **Exit `0`** (all 6 routes built) |
| Browser E2E (`GNT -> BZA -> SC`) | Playwright MCP (`http://localhost:3000` + `127.0.0.1:8000`) | Verified `SAFE (+32m)` -> `HIGH_RISK (-3m, 25m lag)` -> `MISSED (-13m, +35m delay)`, alternatives disclaimer, `/alerts` dedup ledger, `/monitor`, and `/plan` |
| AWS CLI Identity & SSM Secret | `aws sts get-caller-identity` & `aws ssm describe-parameters --region ap-southeast-2` | Account `740164135395`, `/fogmode/railcore_api_key` (`SecureString`, `Version: 2`) verified in `ap-southeast-2` |

---

## 5. Important Environment Notes & Next Steps

1. **AWS Region SCP on `Fresh Deploy` Sandbox Account (`740164135395`):**
   - `ap-south-1` is blocked by AWS Organizations SCP `p-39187dgd`; **`ap-southeast-2`** is enabled and verified for your SSM key and AWS CLI profile.
   - `backend/template.yaml` uses `${AWS::Region}` dynamically (including for optional Bedrock Nova Lite), so it deploys cleanly to `ap-southeast-2` (or `ap-south-1` on an unrestricted account).
2. **AWS SAM CLI (`sam`):**
   - `sam` is not yet installed locally. To deploy via SAM, install it with `winget install Amazon.SAM-CLI` (with Docker Desktop or Python 3.12 for `sam build --use-container`) and deploy from `backend/`.
3. **Run Locally Right Now (PowerShell):**
   - Terminal 1 (Backend):
     ```powershell
     cd backend
     .\.venv\Scripts\python.exe local_server.py
     ```
   - Terminal 2 (Frontend):
     ```powershell
     cd frontend
     npm run dev
     ```
   - Open `http://localhost:3000`.
