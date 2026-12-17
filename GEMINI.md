# Fog Mode — Project Constitution & Non-Negotiable Architecture Rules

**Project:** Fog Mode — Intelligent Train Connection Protection System (AWS Winter Hacks – Bharat Builds)
**Environment:** Windows 11 + VS Code / Antigravity
**Execution Rule:** Build strictly phase-by-phase (Phases 1 to 5). Run automated verification after each phase and obtain user approval before moving to the next phase or deploying to AWS.

---

## 1. Domain Mission & Honesty Guarantees

- **Problem:** Indian Railways passengers on multi-leg journeys miss their connecting train due to winter fog or operational delays and risk losing 100% of the Leg 2 fare after IRCTC's 4-hour pre-departure cancellation cutoff (unlinked PNRs) or missing the 3-hour post-arrival TDR filing window (linked PNRs).
- **Core Differentiator:** Deterministic multi-leg connection risk engine (`Leg 1 -> Interchange Junction -> Leg 2`) with Minimum Transfer Time (MTT) modeling + telemetry freshness penalties, early deduplicated alerting, and schedule-verified onward alternatives.
- **Strict Provenance & Honesty Rules:**
  - Every API response and UI badge MUST clearly state provenance: `LIVE TELEMETRY` vs `SIMULATED TELEMETRY · DEMO MODE`.
  - NEVER claim confirmed seat availability on alternative trains; always display: `"Schedule-verified alternative. Seat availability is not confirmed — verify on IRCTC before booking."`
  - Always render Open-Meteo weather/visibility observations separately from railway delay causes (NEVER assert fog caused a specific train delay).
  - On upstream RailCore 5xx/timeout, NEVER return HTTP 500 or wipe last known delay — preserve last known telemetry and increment `data_age_minutes`.

---

## 2. Non-Negotiable AWS Architecture & FinOps Guardrails

- **AWS Region:** Strictly `ap-south-1` (Asia Pacific – Mumbai) for ALL AWS resources.
- **Infrastructure as Code:** AWS SAM (`backend/template.yaml`) with least-privilege IAM roles per Lambda function.
- **NO VPC / NO NAT Gateways:** NEVER attach Lambda functions to a VPC or create NAT Gateways.
- **CloudWatch Logs:** Set **14-day retention** on every CloudWatch Log Group.
- **API Layer:** Amazon API Gateway **HTTP API** (NEVER REST API):
  - CORS restricted to the Amplify Hosting URL + `http://localhost:3000`.
  - Stage throttling: `20` req/s steady, `40` burst.
- **Compute:**
  - Python 3.12 on AWS Lambda (`arm64` / Graviton2).
  - Pydantic v2, `zoneinfo("Asia/Kolkata")`, AWS Lambda Powertools structured JSON logging.
- **Frontend:**
  - Next.js 15 (App Router) + React + TypeScript + Tailwind CSS + Recharts + Lucide icons.
  - Deployed to AWS Amplify Hosting.
  - Fetch live data **client-side** from `NEXT_PUBLIC_API_BASE_URL` to avoid SSR compute billing spikes.
- **Database:** Single-table Amazon DynamoDB (`FogModeCore`):
  - Keys: `PK`, `SK`
  - `GSI1` (`ActivePollingIndex`): sparse index populated **ONLY** while `monitoring_active == true`
  - `GSI2` (`UserJourneysIndex`)
  - TTL attribute: `expires_at`
- **Secrets & Security:**
  - Store external API keys in AWS SSM Parameter Store (`SecureString`), e.g. `/fogmode/railcore_api_key`.
  - NEVER hardcode keys in source code, `.env` tracked in Git, or frontend code.
  - NEVER ask the user to paste credentials or API keys into chat; provide exact PowerShell `aws configure` or `aws ssm put-parameter` commands instead.

---

## 3. Autonomous Monitoring, Orchestration & Notifications

- **Polling Loop:** Amazon EventBridge Scheduler (`rate(5 minutes)`, timezone `Asia/Kolkata`, max retries `2`) triggers `monitor_worker_lambda`.
- **Worker Logic (`monitor_worker_lambda`):**
  - Queries `GSI1` (`ActivePollingIndex`).
  - Deduplicates unique `(train_no, travel_date)` upstream lookups in memory.
  - Caches live telemetry in DynamoDB for `300s` (`LIVE_CACHE`).
  - Evaluates deterministic connection risk.
- **Recovery Orchestration (`FogModeRecoveryStateMachine`):**
  - AWS Step Functions (**Standard**).
  - Triggered **ONLY** when risk worsens OR delay jumps `>= 20` min while already `AT_RISK` / `HIGH_RISK`.
  - Deterministic execution name: `{journey_id}-{new_risk}-{hour_bucket}` for exactly-once idempotency.
  - NEVER use Step Functions for the 5-minute polling loop.
  - Parallel branches with retries + `Catch` fallbacks:
    1. `alt_finder_lambda` (alternative onward trains)
    2. `weather_context_lambda` (Open-Meteo visibility & fog context)
  - Final state: `alert_dispatch_lambda`:
    - Optional Amazon Bedrock `amazon.nova-lite-v1:0` 3-sentence briefing (if enabled).
    - DynamoDB conditional-write dedup lock (`attribute_not_exists(dedup_key)`).
    - Amazon SNS publish.
- **Notification Channels & Anti-Spam Rules:**
  - Channel abstraction: `EMAIL | IN_APP | SMS_DLT_READY` (MVP uses Amazon SNS Email + DynamoDB In-App Alerts Center; NO India SMS due to TRAI DLT registration constraints).
  - Anti-spam triggers:
    - Upward risk escalation, OR
    - `>= 20m` delay jump with `30m` cooldown, OR
    - Cancellation / diversion bypass, OR
    - Recovery alert ONLY when `net_buffer >= +22m` (`7m` hysteresis above `SAFE` threshold of `+15m`).

---

## 4. Data Sources

- **Static Railway Backbone (Zero DynamoDB Read Cost):**
  - Source: `prasenjit-27/Indian-Railway-Data` (`stations.json` 8,990+ stations, `trains.json` 5,208+ trains) stored in `data/` and preprocessed into a compact read-only artifact bundled with backend Lambdas.
  - Major junction platform counts & NSG-1 complexity enrichment:
    - `HWH` (23), `SDAH` (21), `CSMT` (18), `MAS` (17), `NDLS` (16), `ADI` / `KGP` (12), `BZA` / `SC` / `CNB` / `PRYJ` / `PNBE` (10), `KYN` / `ET` (8), `BRC` (7).
- **Live Telemetry (`TrainDataAdapter`):**
  - `LiveRailAdapter`: RailCore API, key from SSM Parameter Store, `5s` timeout, `5-min` DynamoDB cache (`LIVE_CACHE`).
  - `SimulatedFogAdapter`: Demo Simulation Mode allowing interactive delay, telemetry lag, and visibility overrides.
- **Weather & Fog Context:**
  - Open-Meteo (`https://api.open-meteo.com/v1/forecast`, free, no key, `hourly=visibility,weather_code`, WMO `45` = Fog, `48` = Depositing rime fog), `3s` timeout, `15-min` DynamoDB cache (`WEATHER_CACHE`).

---

## 5. Exact Deterministic Connection-Risk Engine

All timestamps normalized to IST (`Asia/Kolkata`) epoch minutes, correctly handling overnight midnight wrap-around.

- `ETA_1 = sched_arr_1 + max(0, delay_1)`
- `raw_transfer = dep_2 - ETA_1` (use Leg 2 scheduled departure unless officially rescheduled)
- `effective_mtt = base_mtt + platform_penalty + crowd_penalty`
  - `base_mtt`: `10m` (1–5 platforms), `15m` (6–12 platforms), `20m` (13+ platforms)
  - `platform_penalty`: `0m` if same platform confirmed, `+5m` if different or unknown
  - `crowd_penalty`: `0m` standard, `+3m` NSG-1 major hub (e.g., `BZA`, `NDLS`), `+5m` peak surge or redevelopment (e.g., `SC`)
- `freshness_penalty` from `data_age_minutes`:
  - `<= 10m`: `0m` (`FRESH`)
  - `11–20m`: `5m` (`AGING`)
  - `21–35m`: `10m` (`DEGRADED`)
  - `> 35m`: `15m` (`STALE`)
- `net_buffer = raw_transfer - effective_mtt - freshness_penalty`
- **Classification:**
  - If Leg 1 is `CANCELLED` or `SHORT_TERMINATED` before junction -> `MISSED`
  - Else if `raw_transfer <= 0` or `net_buffer < -5` -> `MISSED`
  - Else if `-5 <= net_buffer <= -1` -> `HIGH_RISK`
  - Else if `0 <= net_buffer <= 14` -> `AT_RISK`
  - Else (`net_buffer >= 15`) -> `SAFE`

---

## 6. API Contract & Frontend Screens

- **Backend Endpoints (`/v1`):**
  - `GET /v1/stations/search?q=&limit=`
  - `GET /v1/trains/between?from=&to=&date=`
  - `POST /v1/journeys`
  - `GET /v1/journeys?user_id=&status=`
  - `GET /v1/journeys/{journey_id}`
  - `POST /v1/journeys/{journey_id}/refresh` (`60s` cooldown; accepts simulation overrides only in Demo Mode)
  - `GET /v1/journeys/{journey_id}/alternatives` (junction + city cluster e.g. `SC/HYB/KCG/CHZ`, sorted by feasible margin & earliest arrival)
  - `PATCH /v1/journeys/{journey_id}/preferences`
  - `DELETE /v1/journeys/{journey_id}`
  - `GET /v1/health`
- **Frontend Screens (6 routes, Dark & Light themes, Aviation/Rail Ops aesthetic):**
  - `/` — Landing Page (3-step flow + `"Plan Protected Journey"` + 1-click `"Launch GNT -> BZA -> SC Fog Demo"`)
  - `/plan` — Journey Planner (autocomplete, date, train selector, auto MTT preview, Linked-PNR toggle for 4h cutoff vs 3h TDR, `LIVE` vs `DEMO SIMULATION` switch, alert preferences)
  - `/journeys/[id]` — Journey Dashboard (KPI strip, Risk badge, Provenance/Freshness badge, vertical timeline, isolated Open-Meteo card, Recovery & IRCTC Refund Clock, Demo Simulator drawer in Demo Mode only)
  - `/alerts` — Alerts Center (alert history, dedup status, inline preference controls)
  - `/journeys/[id]/alternatives` — Alternative Journey Page (time comparisons, extra travel duration delta, rationale, permanent seat-availability disclaimer)
  - `/monitor` — Monitoring Dashboard (fleet table, last EventBridge sweep timestamp, freshness badges, manual refresh)
