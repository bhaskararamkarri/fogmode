# Fog Mode — Intelligent Train Connection Protection System

**AWS Winter Hacks – Bharat Builds** · Multi-leg Indian Railways connection risk protection built strictly for `ap-south-1` (Mumbai) with deterministic IST transfer math, telemetry freshness penalties, autonomous Step Functions recovery, and strict honesty guarantees.

---

## Why Fog Mode?

Indian Railways passengers on multi-leg journeys (`Leg 1 -> Interchange Junction -> Leg 2`) risk losing **100% of their Leg 2 fare** when delays push them past:
- **Unlinked PNRs:** IRCTC's **4-hour pre-departure** cancellation cutoff on Leg 2.
- **Linked PNRs:** IRCTC's **3-hour post-arrival** TDR filing window after Leg 1 reaches the interchange.

Single-train delay trackers only report how late Leg 1 is. **Fog Mode** evaluates actual transfer feasibility using junction platform counts, same-platform vs cross-platform penalties, NSG-1 crowd/redevelopment complexity, and upstream telemetry age (`FRESH` / `AGING` / `DEGRADED` / `STALE`), sending early deduplicated alerts and surfacing schedule-verified onward alternatives across city terminal clusters (e.g., `SC / HYB / KCG / CHZ / LPI`).

---

## Architecture (`ap-south-1` Serverless + FinOps Guardrails)

```mermaid
flowchart LR
    UI["Next.js 15 App Router (AWS Amplify Hosting)"] -->|Client-side HTTPS| APIGW["API Gateway HTTP API (20 req/s, 40 burst)"]
    APIGW --> JAPI["JourneyApiFunction (Python 3.12 ARM64)"]
    JAPI --> DDB["DynamoDB FogModeCore (PAY_PER_REQUEST, TTL, Sparse GSI1)"]
    JAPI --> SSM["SSM Parameter Store (SecureString)"]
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

### Non-Negotiable Cost & Security Controls
- **Region:** Strictly `ap-south-1` for all AWS resources.
- **Zero VPC / Zero NAT Gateways:** No Lambda function attaches to a VPC.
- **API Gateway HTTP API:** Used instead of REST API, with strict CORS (`AmplifyOrigin` + `http://localhost:3000`) and `20` req/s steady / `40` burst stage throttling.
- **Compute:** Python 3.12 on `arm64` (Graviton2) with Pydantic v2, `zoneinfo("Asia/Kolkata")`, and AWS Lambda Powertools structured JSON logging.
- **CloudWatch Retention:** **14-day retention** configured on every Lambda, HTTP API, and Step Functions Log Group.
- **Sparse DynamoDB Index:** `ActivePollingIndex` (`GSI1`) is populated **only** while `monitoring_active == true` and automatically removed when paused/disabled.
- **Client-Side Frontend Fetching:** Next.js 15 fetches live APIs client-side from `NEXT_PUBLIC_API_BASE_URL` to prevent SSR compute billing spikes.
- **Secrets:** RailCore API key stored in AWS SSM Parameter Store (`SecureString` at `/fogmode/railcore_api_key`).

### Strict Honesty Guarantees
- Explicit provenance on every API response and UI badge: `LIVE TELEMETRY` vs `SIMULATED TELEMETRY · DEMO MODE`.
- Alternative trains always display: `"Schedule-verified alternative. Seat availability is not confirmed — verify on IRCTC before booking."`
- Open-Meteo weather/visibility observations are rendered separately from railway delay causes and never claim fog caused a specific train delay.
- On upstream RailCore 5xx/timeout, last known telemetry is preserved and `data_age_minutes` increments instead of returning HTTP 500 or wiping delay state.

---

## Deterministic Connection-Risk Formula

All timestamps normalize to `Asia/Kolkata` (IST) epoch minutes (handling midnight wrap-around):

1. `ETA_1 = sched_arr_1 + max(0, delay_1)`
2. `raw_transfer = effective_dep_2 - ETA_1`
3. `effective_mtt = base_mtt + platform_penalty + crowd_penalty`
   - `base_mtt`: `10m` (1–5 platforms), `15m` (6–12 platforms), `20m` (13+ platforms)
   - `platform_penalty`: `0m` same platform confirmed, `+5m` different or unknown
   - `crowd_penalty`: `0m` standard, `+3m` NSG-1 hub (`BZA`, `NDLS`, etc.), `+5m` redevelopment/surge (`SC`)
4. `freshness_penalty` (`data_age_minutes`): `<=10m -> 0m (FRESH)`, `11-20m -> 5m (AGING)`, `21-35m -> 10m (DEGRADED)`, `>35m -> 15m (STALE)`
5. `net_buffer = raw_transfer - effective_mtt - freshness_penalty`
6. **Classification:** `CANCELLED` / `SHORT_TERMINATED` -> `MISSED`; `raw_transfer <= 0` or `net_buffer < -5` -> `MISSED`; `-5..-1` -> `HIGH_RISK`; `0..14` -> `AT_RISK`; `>= 15` -> `SAFE`.

---

## Local Setup & Verification (Windows 11 PowerShell)

### 1. Backend Tests & Template Lint
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\cfn-lint.exe template.yaml
```

*(Optional: regenerate the compressed railway backbone artifact from `prasenjit-27/Indian-Railway-Data` if `data/raw/stations.json` and `data/raw/trains.json` are present:)*
```powershell
py -3.14 scripts/build_railway_backbone.py
```

### 2. Local Full-Stack Demo (`GNT -> BZA -> SC`)
Terminal 1 — Local API server (wraps `journey_api.create_app_handler` + `moto` DynamoDB):
```powershell
cd backend
.\.venv\Scripts\python.exe local_server.py
```

Terminal 2 — Next.js 15 frontend (`frontend/.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000`):
```powershell
cd frontend
npm run dev
```

Open `http://localhost:3000` and click **"Launch GNT -> BZA -> SC Fog Demo"**:
1. Initial baseline (`17256` + `11020`, `0m` delay, `4m` lag, `BZA` `23m` MTT): **`SAFE`** (`+32m` net buffer).
2. Click **`Inject +25m Lag (HIGH_RISK)`**: **`HIGH_RISK`** (`-3m` net buffer, `DEGRADED · 25m lag`).
3. Click **`Inject +35m Delay (MISSED)`**: **`MISSED`** (`-13m` net buffer).
4. Inspect **View Onward Alternatives**, **Alerts Center** (`/alerts`), and **Fleet Monitor** (`/monitor`).

---

## AWS Deployment (`ap-south-1`)

### 1. Store RailCore API Key in SSM Parameter Store
```powershell
aws ssm put-parameter `
  --name "/fogmode/railcore_api_key" `
  --type "SecureString" `
  --value "YOUR_RAILCORE_KEY" `
  --region ap-south-1 `
  --overwrite
```

### 2. Build & Deploy Backend via AWS SAM
```powershell
cd backend
sam validate --lint --region ap-south-1
sam build --use-container
sam deploy `
  --stack-name fogmode-dev `
  --region ap-south-1 `
  --capabilities CAPABILITY_IAM `
  --resolve-s3 `
  --parameter-overrides `
    EnvironmentName=dev `
    AmplifyOrigin=https://main.YOUR_APP_ID.amplifyapp.com `
    AlertEmail=you@example.com `
    EnableBedrockBriefing=false
```

### 3. Deploy Frontend via AWS Amplify Hosting
1. Connect your repository in AWS Amplify Hosting (`ap-south-1`), which uses [amplify.yml](file:///c:/Users/BHASKARARAM/OneDrive/Antigravity/winterhacks/amplify.yml) (`appRoot: frontend`).
2. Set the Amplify environment variable `NEXT_PUBLIC_API_BASE_URL` to the `HttpApiUrl` output from `sam deploy`.
3. Update `AmplifyOrigin` on the SAM stack to your live Amplify URL so HTTP API CORS matches your production origin.
