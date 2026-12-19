"""Journey API AWS Lambda handler (API Gateway HTTP API v2 + AWS Lambda Powertools)."""

from __future__ import annotations

import os
import uuid
from datetime import date, datetime
from typing import Any, Literal

import boto3
from aws_lambda_powertools import Logger
from aws_lambda_powertools.event_handler import APIGatewayHttpResolver, CORSConfig, Response
from aws_lambda_powertools.event_handler.exceptions import (
    BadRequestError,
    NotFoundError,
)
from aws_lambda_powertools.utilities.typing import LambdaContext
from pydantic import BaseModel, Field, ValidationError

from fogmode.adapters.telemetry import (
    LiveRailAdapter,
    SimulatedFogAdapter,
    SimulationOverrides,
    TelemetrySnapshot,
)
from fogmode.alt_finder import find_alternatives
from fogmode.backbone import (
    find_trains_between,
    get_station,
    get_train_leg_schedule,
    get_zone_stations,
    list_zones,
    load_backbone,
    search_stations,
)
from fogmode.db import FogModeRepository
from fogmode.handlers.alert_dispatch import dispatch_alert
from fogmode.handlers.weather_context import evaluate_weather_context
from fogmode.models import (
    IST,
    LegStatus,
    NotificationChannel,
    RiskClassification,
    RiskInput,
)
from fogmode.risk_engine import evaluate_connection_risk, to_ist_epoch_minutes

logger = Logger(service="fogmode-journey-api")

REFRESH_COOLDOWN_SECONDS = 60

_DEFAULT_HANDLER: Any | None = None


class PreferencesPayload(BaseModel):
    email: str | None = None
    channels: list[NotificationChannel] = Field(
        default_factory=lambda: [NotificationChannel.EMAIL, NotificationChannel.IN_APP]
    )
    notify_on_at_risk: bool = True
    notify_on_high_risk: bool = True
    notify_on_missed: bool = True


class CreateJourneyPayload(BaseModel):
    user_id: str = Field(default="demo-user", min_length=1, max_length=128)
    mode: Literal["LIVE", "DEMO"] = "DEMO"
    linked_pnr: bool = False
    travel_date: date
    leg1_train_no: str = Field(min_length=1, max_length=20)
    from_station: str = Field(min_length=2, max_length=8)
    junction_station: str = Field(min_length=2, max_length=8)
    leg2_train_no: str = Field(min_length=1, max_length=20)
    to_station: str = Field(min_length=2, max_length=8)
    same_platform_confirmed: bool = False
    monitoring_active: bool = True
    preferences: PreferencesPayload = Field(default_factory=PreferencesPayload)
    demo_overrides: SimulationOverrides | None = None


class RefreshPayload(BaseModel):
    delay_1_minutes: int | None = Field(default=None, ge=0, le=1440)
    data_age_minutes: int | None = Field(default=None, ge=0, le=1440)
    leg1_status: LegStatus | None = None
    same_platform_confirmed: bool | None = None
    visibility_meters: int | None = Field(default=None, ge=0, le=50000)


class PatchPreferencesPayload(BaseModel):
    monitoring_active: bool | None = None
    linked_pnr: bool | None = None
    same_platform_confirmed: bool | None = None
    email: str | None = None
    channels: list[NotificationChannel] | None = None
    notify_on_at_risk: bool | None = None
    notify_on_high_risk: bool | None = None
    notify_on_missed: bool | None = None


def _evaluate_for_journey(
    junction_code: str,
    sched_arr_1: datetime,
    sched_dep_2: datetime,
    junction_platforms: int,
    same_platform_confirmed: bool,
    crowd_penalty: int,
    snap: TelemetrySnapshot,
) -> dict[str, Any]:
    breakdown = evaluate_connection_risk(
        RiskInput(
            junction_code=junction_code,
            sched_arr_1=sched_arr_1,
            delay_1_minutes=snap.delay_1_minutes,
            sched_dep_2=sched_dep_2,
            junction_platforms=junction_platforms,
            same_platform_confirmed=same_platform_confirmed,
            crowd_penalty_override=crowd_penalty,
            data_age_minutes=snap.data_age_minutes,
            leg1_status=snap.leg1_status,
        )
    )
    return breakdown.model_dump(mode="json")


def create_app_handler(
    repo: FogModeRepository,
    ssm_client: Any,
    live_adapter: LiveRailAdapter | None = None,
    sim_adapter: SimulatedFogAdapter | None = None,
) -> Any:
    """Build an injectable APIGatewayHttpResolver Lambda handler."""
    cors_origin = os.getenv("AMPLIFY_ORIGIN", "http://localhost:3000")
    cors = CORSConfig(
        allow_origin=cors_origin,
        extra_origins=["http://localhost:3000"],
        allow_headers=["Content-Type", "Authorization", "X-User-Id"],
    )
    app = APIGatewayHttpResolver(cors=cors)

    rail_live = live_adapter or LiveRailAdapter(
        repo=repo,
        ssm_client=ssm_client,
        ssm_param_name=os.getenv("RAILCORE_SSM_PARAM", "/fogmode/railcore_api_key"),
        base_url=os.getenv("RAILCORE_BASE_URL", "https://ir.railcore.tech/v1"),
    )
    rail_sim = sim_adapter or SimulatedFogAdapter()

    @app.get("/v1/health")
    def health() -> dict[str, Any]:
        meta = load_backbone()["meta"]
        return {
            "status": "ok",
            "service": "fogmode",
            "region": os.getenv("AWS_REGION", "ap-south-1"),
            "station_count": meta["station_count"],
            "train_count": meta["train_count"],
            "zone_count": meta.get("zone_count", len(load_backbone().get("zones", {}))),
        }

    @app.get("/v1/zones")
    def zones_list() -> dict[str, Any]:
        zones = list_zones()
        data = load_backbone()
        unverified_count = sum(1 for s in data["stations"].values() if s.get("zone") == "UNVERIFIED")
        technical_count = sum(1 for s in data["stations"].values() if s.get("zone") == "TECHNICAL")
        return {
            "zone_count": len(zones),
            "verified_station_count": sum(z.station_count for z in zones),
            "unverified_station_count": unverified_count,
            "technical_station_count": technical_count,
            "zones": [z.model_dump(mode="json") for z in zones],
        }

    @app.get("/v1/zones/<zone_code>")
    def zone_detail(zone_code: str) -> dict[str, Any]:
        q = app.current_event.get_query_string_value("q", default_value="") or ""
        limit_raw = app.current_event.get_query_string_value("limit", default_value="100") or "100"
        offset_raw = app.current_event.get_query_string_value("offset", default_value="0") or "0"
        try:
            limit = max(1, min(int(limit_raw), 250))
            offset = max(0, int(offset_raw))
        except ValueError as exc:
            raise BadRequestError("limit and offset must be integers") from exc
        zone_info, total, stations = get_zone_stations(zone_code, query=q, limit=limit, offset=offset)
        if zone_info is None:
            raise NotFoundError(f"Zone '{zone_code}' not found.")
        return {
            "zone": zone_info.model_dump(mode="json"),
            "query": q,
            "total_stations": total,
            "offset": offset,
            "limit": limit,
            "stations": [s.model_dump(mode="json") for s in stations],
        }

    @app.get("/v1/stations/search")
    def stations_search() -> dict[str, Any]:
        q = app.current_event.get_query_string_value("q", default_value="") or ""
        limit_raw = app.current_event.get_query_string_value("limit", default_value="10") or "10"
        connected_from = (
            app.current_event.get_query_string_value("from", default_value=None) or None
        )
        connected_to = (
            app.current_event.get_query_string_value("to", default_value=None) or None
        )
        zone_filter = (
            app.current_event.get_query_string_value("zone", default_value=None) or None
        )
        date_str = app.current_event.get_query_string_value("date", default_value=None)
        try:
            limit = max(1, min(int(limit_raw), 50))
        except ValueError as exc:
            raise BadRequestError("limit must be an integer") from exc
        parsed_date: date | None = None
        if date_str:
            try:
                parsed_date = date.fromisoformat(date_str)
            except ValueError as exc:
                raise BadRequestError("Query parameter 'date' must be YYYY-MM-DD.") from exc
        hits = search_stations(
            q,
            limit=limit,
            connected_from=connected_from,
            connected_to=connected_to,
            travel_date=parsed_date,
            zone=zone_filter,
        )
        return {
            "query": q,
            "connected_from": connected_from,
            "connected_to": connected_to,
            "zone": zone_filter,
            "stations": [s.model_dump(mode="json") for s in hits],
        }

    @app.get("/v1/trains/between")
    def trains_between() -> dict[str, Any]:
        frm = app.current_event.get_query_string_value("from", default_value="") or ""
        to = app.current_event.get_query_string_value("to", default_value="") or ""
        date_str = app.current_event.get_query_string_value("date", default_value=None)
        if not frm or not to:
            raise BadRequestError("Query parameters 'from' and 'to' are required.")
        parsed_date: date | None = None
        if date_str:
            try:
                parsed_date = date.fromisoformat(date_str)
            except ValueError as exc:
                raise BadRequestError("Query parameter 'date' must be YYYY-MM-DD.") from exc
        trains = find_trains_between(frm, to, travel_date=parsed_date)
        return {
            "from": frm.upper(),
            "to": to.upper(),
            "date": date_str,
            "trains": [t.model_dump(mode="json") for t in trains],
        }

    @app.post("/v1/journeys")
    def create_journey() -> Response:
        try:
            raw_body = app.current_event.json_body or {}
            payload = CreateJourneyPayload.model_validate(raw_body)
        except ValidationError as exc:
            raise BadRequestError(str(exc)) from exc

        from_code = payload.from_station.upper()
        junc_code = payload.junction_station.upper()
        to_code = payload.to_station.upper()

        leg1_res = get_train_leg_schedule(
            payload.leg1_train_no, from_code, junc_code, payload.travel_date
        )
        if not leg1_res:
            raise BadRequestError(
                f"Train {payload.leg1_train_no} does not connect {from_code} -> {junc_code}."
            )
        leg1_sum, leg1_dep, leg1_arr = leg1_res

        # Leg 2 departs junction on leg1_arr's date (or next day if early morning after late arrival)
        leg2_res = get_train_leg_schedule(
            payload.leg2_train_no, junc_code, to_code, leg1_arr.date()
        )
        if not leg2_res:
            raise BadRequestError(
                f"Train {payload.leg2_train_no} does not connect {junc_code} -> {to_code}."
            )
        leg2_sum, leg2_dep, leg2_arr = leg2_res
        if leg2_dep < leg1_arr:
            from datetime import timedelta

            leg2_res_next = get_train_leg_schedule(
                payload.leg2_train_no,
                junc_code,
                to_code,
                leg1_arr.date() + timedelta(days=1),
            )
            if leg2_res_next:
                leg2_sum, leg2_dep, leg2_arr = leg2_res_next

        junc_info = get_station(junc_code)
        platforms = junc_info.platforms if junc_info else 3
        crowd_penalty = junc_info.crowd_penalty if junc_info else 0

        if payload.mode == "DEMO":
            snap = rail_sim.get_train_telemetry(
                leg1_sum.train_no,
                payload.travel_date.isoformat(),
                overrides=payload.demo_overrides or SimulationOverrides(),
            )
        else:
            if payload.demo_overrides is not None:
                raise BadRequestError("demo_overrides are allowed only in DEMO mode.")
            snap = rail_live.get_train_telemetry(
                leg1_sum.train_no, payload.travel_date.isoformat()
            )

        risk_dict = _evaluate_for_journey(
            junction_code=junc_code,
            sched_arr_1=leg1_arr,
            sched_dep_2=leg2_dep,
            junction_platforms=platforms,
            same_platform_confirmed=payload.same_platform_confirmed,
            crowd_penalty=crowd_penalty,
            snap=snap,
        )

        now = datetime.now(IST)
        journey_id = uuid.uuid4().hex[:12]
        ttl_epoch = int(leg2_arr.timestamp()) + 48 * 3600

        record = {
            "journey_id": journey_id,
            "user_id": payload.user_id,
            "mode": payload.mode,
            "linked_pnr": payload.linked_pnr,
            "monitoring_active": payload.monitoring_active,
            "travel_date": payload.travel_date.isoformat(),
            "junction_code": junc_code,
            "junction_name": junc_info.name if junc_info else junc_code,
            "junction_platforms": platforms,
            "junction_nsg1": junc_info.nsg1 if junc_info else False,
            "same_platform_confirmed": payload.same_platform_confirmed,
            "crowd_penalty": crowd_penalty,
            "leg1": {
                **leg1_sum.model_dump(mode="json"),
                "sched_dep_ist": leg1_dep.isoformat(),
                "sched_arr_ist": leg1_arr.isoformat(),
            },
            "leg2": {
                **leg2_sum.model_dump(mode="json"),
                "sched_dep_ist": leg2_dep.isoformat(),
                "sched_arr_ist": leg2_arr.isoformat(),
                "duration_minutes": to_ist_epoch_minutes(leg2_arr)
                - to_ist_epoch_minutes(leg2_dep),
            },
            "telemetry": snap.model_dump(mode="json"),
            "risk": risk_dict,
            "weather": evaluate_weather_context(
                station_code=junc_code,
                repo=repo,
                simulated_visibility_meters=(
                    payload.demo_overrides.visibility_meters
                    if payload.mode == "DEMO" and payload.demo_overrides
                    else None
                ),
            ),
            "preferences": payload.preferences.model_dump(mode="json"),
            "demo_overrides": (
                (payload.demo_overrides or SimulationOverrides()).model_dump(mode="json")
                if payload.mode == "DEMO"
                else None
            ),
            "last_manual_refresh_epoch": 0,
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
            "expires_at": ttl_epoch,
        }
        saved = repo.put_journey(record)
        logger.info("Journey created", extra={"journey_id": journey_id, "mode": payload.mode})
        return Response(
            status_code=201,
            content_type="application/json",
            body=saved,
        )

    @app.get("/v1/journeys")
    def list_journeys() -> dict[str, Any]:
        user_id = app.current_event.get_query_string_value("user_id", default_value="demo-user") or "demo-user"
        status_filter = app.current_event.get_query_string_value("status", default_value=None)
        journeys = repo.list_user_journeys(user_id=user_id, status_filter=status_filter)
        return {"user_id": user_id, "journeys": journeys}

    @app.get("/v1/journeys/<journey_id>")
    def get_journey(journey_id: str) -> dict[str, Any]:
        journey = repo.get_journey(journey_id)
        if not journey:
            raise NotFoundError(f"Journey {journey_id} not found.")
        return journey

    @app.post("/v1/journeys/<journey_id>/refresh")
    def refresh_journey(journey_id: str) -> Response | dict[str, Any]:
        journey = repo.get_journey(journey_id)
        if not journey:
            raise NotFoundError(f"Journey {journey_id} not found.")

        raw_body = {}
        if app.current_event.body:
            try:
                raw_body = app.current_event.json_body or {}
            except Exception as exc:
                raise BadRequestError("Invalid JSON body.") from exc

        try:
            payload = RefreshPayload.model_validate(raw_body)
        except ValidationError as exc:
            raise BadRequestError(str(exc)) from exc

        has_override = any(
            v is not None
            for v in (
                payload.delay_1_minutes,
                payload.data_age_minutes,
                payload.leg1_status,
                payload.same_platform_confirmed,
                payload.visibility_meters,
            )
        )

        if journey["mode"] != "DEMO" and has_override:
            raise BadRequestError("Simulation overrides are accepted only in DEMO mode.")

        now = datetime.now(IST)
        now_epoch = int(now.timestamp())
        last_refresh = int(journey.get("last_manual_refresh_epoch", 0))
        if not has_override and (now_epoch - last_refresh) < REFRESH_COOLDOWN_SECONDS:
            retry_after = REFRESH_COOLDOWN_SECONDS - (now_epoch - last_refresh)
            return Response(
                status_code=429,
                content_type="application/json",
                body={
                    "error": "Refresh cooldown active (60s).",
                    "retry_after_seconds": retry_after,
                },
            )

        if journey["mode"] == "DEMO":
            prev_ov = SimulationOverrides.model_validate(journey.get("demo_overrides") or {})
            ov = SimulationOverrides(
                delay_1_minutes=(
                    payload.delay_1_minutes
                    if payload.delay_1_minutes is not None
                    else prev_ov.delay_1_minutes
                ),
                data_age_minutes=(
                    payload.data_age_minutes
                    if payload.data_age_minutes is not None
                    else prev_ov.data_age_minutes
                ),
                leg1_status=payload.leg1_status or prev_ov.leg1_status,
                same_platform_confirmed=(
                    payload.same_platform_confirmed
                    if payload.same_platform_confirmed is not None
                    else prev_ov.same_platform_confirmed
                ),
                visibility_meters=(
                    payload.visibility_meters
                    if payload.visibility_meters is not None
                    else prev_ov.visibility_meters
                ),
            )
            if payload.same_platform_confirmed is not None:
                journey["same_platform_confirmed"] = payload.same_platform_confirmed
            journey["demo_overrides"] = ov.model_dump(mode="json")
            snap = rail_sim.get_train_telemetry(
                journey["leg1"]["train_no"],
                journey["travel_date"],
                overrides=ov,
            )
        else:
            snap = rail_live.get_train_telemetry(
                journey["leg1"]["train_no"],
                journey["travel_date"],
                fallback_previous=journey.get("telemetry"),
            )

        sched_arr_1 = datetime.fromisoformat(journey["leg1"]["sched_arr_ist"])
        sched_dep_2 = datetime.fromisoformat(journey["leg2"]["sched_dep_ist"])
        prev_risk = RiskClassification(journey["risk"]["risk_status"])
        prev_delay = int(journey.get("telemetry", {}).get("delay_1_minutes", 0))

        journey["telemetry"] = snap.model_dump(mode="json")
        journey["risk"] = _evaluate_for_journey(
            junction_code=journey["junction_code"],
            sched_arr_1=sched_arr_1,
            sched_dep_2=sched_dep_2,
            junction_platforms=int(journey.get("junction_platforms", 3)),
            same_platform_confirmed=bool(journey.get("same_platform_confirmed", False)),
            crowd_penalty=int(journey.get("crowd_penalty", 0)),
            snap=snap,
        )
        sim_vis = (
            (journey.get("demo_overrides") or {}).get("visibility_meters")
            if journey["mode"] == "DEMO"
            else None
        )
        journey["weather"] = evaluate_weather_context(
            station_code=journey["junction_code"],
            repo=repo,
            simulated_visibility_meters=int(sim_vis) if sim_vis is not None else None,
        )
        journey["last_manual_refresh_epoch"] = now_epoch
        journey["updated_at"] = now.isoformat()
        saved = repo.put_journey(journey)

        # In DEMO mode, record deduplicated in-app alert when risk escalates or triggers recovery
        if journey["mode"] == "DEMO" and journey.get("monitoring_active", True):
            new_risk = RiskClassification(saved["risk"]["risk_status"])
            if new_risk != prev_risk or (snap.delay_1_minutes - prev_delay) >= 20:
                alts = find_alternatives(
                    junction_code=journey["junction_code"],
                    target_station=journey["leg2"]["to_station"],
                    eta_1=datetime.fromisoformat(saved["risk"]["eta_1"]),
                    effective_mtt_minutes=int(saved["risk"]["effective_mtt_minutes"]),
                    original_leg2_train_no=journey["leg2"]["train_no"],
                    original_leg2_duration_minutes=journey["leg2"].get("duration_minutes"),
                    max_results=3,
                )
                dispatch_alert(
                    payload={
                        "journey_id": journey_id,
                        "user_id": journey["user_id"],
                        "junction_code": journey["junction_code"],
                        "leg1_train_no": journey["leg1"]["train_no"],
                        "leg2_train_no": journey["leg2"]["train_no"],
                        "previous_risk": prev_risk.value,
                        "new_risk": new_risk.value,
                        "previous_delay_minutes": prev_delay,
                        "delay_1_minutes": snap.delay_1_minutes,
                        "net_buffer_minutes": saved["risk"]["net_buffer_minutes"],
                        "leg1_status": snap.leg1_status.value,
                        "linked_pnr": journey.get("linked_pnr", False),
                        "last_alert_epoch": journey.get("last_alert_epoch"),
                        "preferences": {
                            **(journey.get("preferences") or {}),
                            "channels": [NotificationChannel.IN_APP.value],
                        },
                        "dedup_key": f"{journey_id}-{new_risk.value}-{now.strftime('%Y%m%d%H')}",
                        "alternatives": [a.model_dump(mode="json") for a in alts.alternatives],
                    },
                    repo=repo,
                    sns_client=None,
                    sns_topic_arn=None,
                )
                saved = repo.get_journey(journey_id) or saved

        return saved

    @app.get("/v1/journeys/<journey_id>/alternatives")
    def get_alternatives(journey_id: str) -> dict[str, Any]:
        journey = repo.get_journey(journey_id)
        if not journey:
            raise NotFoundError(f"Journey {journey_id} not found.")
        eta_1 = datetime.fromisoformat(journey["risk"]["eta_1"])
        eff_mtt = int(journey["risk"]["effective_mtt_minutes"])
        res = find_alternatives(
            junction_code=journey["junction_code"],
            target_station=journey["leg2"]["to_station"],
            eta_1=eta_1,
            effective_mtt_minutes=eff_mtt,
            original_leg2_train_no=journey["leg2"]["train_no"],
            original_leg2_duration_minutes=journey["leg2"].get("duration_minutes"),
        )
        return res.model_dump(mode="json")

    @app.patch("/v1/journeys/<journey_id>/preferences")
    def patch_preferences(journey_id: str) -> dict[str, Any]:
        journey = repo.get_journey(journey_id)
        if not journey:
            raise NotFoundError(f"Journey {journey_id} not found.")
        try:
            raw_body = app.current_event.json_body or {}
            payload = PatchPreferencesPayload.model_validate(raw_body)
        except ValidationError as exc:
            raise BadRequestError(str(exc)) from exc

        if payload.monitoring_active is not None:
            journey["monitoring_active"] = payload.monitoring_active
        if payload.linked_pnr is not None:
            journey["linked_pnr"] = payload.linked_pnr
        if payload.same_platform_confirmed is not None:
            journey["same_platform_confirmed"] = payload.same_platform_confirmed

        prefs = dict(journey.get("preferences") or {})
        for field in ("email", "notify_on_at_risk", "notify_on_high_risk", "notify_on_missed"):
            val = getattr(payload, field)
            if val is not None:
                prefs[field] = val
        if payload.channels is not None:
            prefs["channels"] = [c.value for c in payload.channels]
        journey["preferences"] = prefs

        # Re-evaluate risk if platform assumption changed
        if payload.same_platform_confirmed is not None:
            snap = TelemetrySnapshot.model_validate(journey["telemetry"])
            journey["risk"] = _evaluate_for_journey(
                junction_code=journey["junction_code"],
                sched_arr_1=datetime.fromisoformat(journey["leg1"]["sched_arr_ist"]),
                sched_dep_2=datetime.fromisoformat(journey["leg2"]["sched_dep_ist"]),
                junction_platforms=int(journey.get("junction_platforms", 3)),
                same_platform_confirmed=bool(journey["same_platform_confirmed"]),
                crowd_penalty=int(journey.get("crowd_penalty", 0)),
                snap=snap,
            )

        journey["updated_at"] = datetime.now(IST).isoformat()
        return repo.put_journey(journey)

    @app.delete("/v1/journeys/<journey_id>")
    def delete_journey(journey_id: str) -> dict[str, Any]:
        deleted = repo.delete_journey(journey_id)
        if not deleted:
            raise NotFoundError(f"Journey {journey_id} not found.")
        return {"journey_id": journey_id, "deleted": True}

    @app.get("/v1/alerts")
    def list_alerts() -> dict[str, Any]:
        user_id = app.current_event.get_query_string_value("user_id", default_value="demo-user") or "demo-user"
        alerts = repo.list_user_alerts(user_id=user_id, limit=50)
        return {"user_id": user_id, "alerts": alerts}

    @app.get("/v1/monitor/status")
    def monitor_status() -> dict[str, Any]:
        user_id = app.current_event.get_query_string_value("user_id", default_value="demo-user") or "demo-user"
        last_sweep = repo.get_last_sweep()
        active = repo.list_active_polling_journeys()
        user_journeys = repo.list_user_journeys(user_id=user_id)
        return {
            "last_sweep": last_sweep,
            "active_polling_count": len(active),
            "user_journeys": user_journeys,
        }

    def _handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
        return app.resolve(event, context)

    return _handler


def _get_default_handler() -> Any:
    global _DEFAULT_HANDLER
    if _DEFAULT_HANDLER is None:
        table_name = os.getenv("TABLE_NAME", "FogModeCore")
        dynamodb = boto3.resource("dynamodb")
        ssm = boto3.client("ssm")
        repo = FogModeRepository(dynamodb.Table(table_name))
        _DEFAULT_HANDLER = create_app_handler(repo=repo, ssm_client=ssm)
    return _DEFAULT_HANDLER


@logger.inject_lambda_context(log_event=False)
def lambda_handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """AWS Lambda entrypoint."""
    return _get_default_handler()(event, context)
