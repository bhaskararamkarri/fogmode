"""Step Functions parallel branch handler for alternative onward trains."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from aws_lambda_powertools import Logger
from aws_lambda_powertools.utilities.typing import LambdaContext

from fogmode.alt_finder import find_alternatives
from fogmode.models import SEAT_AVAILABILITY_DISCLAIMER

logger = Logger(service="fogmode-alt-finder")


def compute_recovery_alternatives(event: dict[str, Any]) -> dict[str, Any]:
    """Compute feasible onward alternatives for a recovery workflow execution."""
    eta_1 = datetime.fromisoformat(event["eta_1_ist"])
    res = find_alternatives(
        junction_code=event["junction_code"],
        target_station=event["to_station"],
        eta_1=eta_1,
        effective_mtt_minutes=int(event.get("effective_mtt_minutes", 15)),
        original_leg2_train_no=event.get("leg2_train_no"),
        original_leg2_duration_minutes=event.get("leg2_duration_minutes"),
        max_results=5,
    )
    return res.model_dump(mode="json")


@logger.inject_lambda_context(log_event=False)
def lambda_handler(event: dict[str, Any], context: LambdaContext) -> dict[str, Any]:
    """AWS Lambda entrypoint for Step Functions alt_finder branch."""
    try:
        return compute_recovery_alternatives(event)
    except Exception as exc:
        logger.warning("Alternative lookup degraded", extra={"error": str(exc)})
        return {
            "junction_code": event.get("junction_code", ""),
            "target_station": event.get("to_station", ""),
            "cluster_stations": [],
            "alternatives": [],
            "seat_disclaimer": SEAT_AVAILABILITY_DISCLAIMER,
            "error": str(exc),
        }
