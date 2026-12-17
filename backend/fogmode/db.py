"""Single-table Amazon DynamoDB repository for FogModeCore."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any

from boto3.dynamodb.conditions import Attr, Key

from fogmode.models import IST, LegStatus


def _to_ddb(val: Any) -> Any:
    if isinstance(val, float):
        return Decimal(str(val))
    if isinstance(val, dict):
        return {k: _to_ddb(v) for k, v in val.items() if v is not None}
    if isinstance(val, list):
        return [_to_ddb(v) for v in val]
    return val


def _from_ddb(val: Any) -> Any:
    if isinstance(val, Decimal):
        return int(val) if val == int(val) else float(val)
    if isinstance(val, dict):
        return {k: _from_ddb(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_from_ddb(v) for v in val]
    return val


def ensure_table_schema(dynamodb_resource: Any, table_name: str = "FogModeCore") -> Any:
    """Create the FogModeCore table in local/moto environments if it does not exist."""
    existing = [t.name for t in dynamodb_resource.tables.all()]
    if table_name in existing:
        return dynamodb_resource.Table(table_name)
    table = dynamodb_resource.create_table(
        TableName=table_name,
        KeySchema=[
            {"AttributeName": "PK", "KeyType": "HASH"},
            {"AttributeName": "SK", "KeyType": "RANGE"},
        ],
        AttributeDefinitions=[
            {"AttributeName": "PK", "AttributeType": "S"},
            {"AttributeName": "SK", "AttributeType": "S"},
            {"AttributeName": "GSI1PK", "AttributeType": "S"},
            {"AttributeName": "GSI1SK", "AttributeType": "S"},
            {"AttributeName": "GSI2PK", "AttributeType": "S"},
            {"AttributeName": "GSI2SK", "AttributeType": "S"},
        ],
        GlobalSecondaryIndexes=[
            {
                "IndexName": "ActivePollingIndex",
                "KeySchema": [
                    {"AttributeName": "GSI1PK", "KeyType": "HASH"},
                    {"AttributeName": "GSI1SK", "KeyType": "RANGE"},
                ],
                "Projection": {"ProjectionType": "ALL"},
            },
            {
                "IndexName": "UserJourneysIndex",
                "KeySchema": [
                    {"AttributeName": "GSI2PK", "KeyType": "HASH"},
                    {"AttributeName": "GSI2SK", "KeyType": "RANGE"},
                ],
                "Projection": {"ProjectionType": "ALL"},
            },
        ],
        BillingMode="PAY_PER_REQUEST",
    )
    table.wait_until_exists()
    return table


class FogModeRepository:
    """Data-access layer for FogModeCore single-table DynamoDB."""

    def __init__(self, table: Any) -> None:
        self._table = table

    @staticmethod
    def _journey_keys(journey_id: str) -> dict[str, str]:
        return {"PK": f"JOURNEY#{journey_id}", "SK": "META"}

    def put_journey(self, journey: dict[str, Any]) -> dict[str, Any]:
        jid = journey["journey_id"]
        user_id = journey["user_id"]
        created_at = journey["created_at"]
        sched_arr_1 = journey["leg1"]["sched_arr_ist"]

        item = {
            **self._journey_keys(jid),
            "entity_type": "JOURNEY",
            "GSI2PK": f"USER#{user_id}",
            "GSI2SK": f"{created_at}#{jid}",
            **journey,
        }
        # Sparse ActivePollingIndex: populate ONLY when monitoring_active is True
        if journey.get("monitoring_active", False):
            item["GSI1PK"] = "ACTIVE#POLL"
            item["GSI1SK"] = f"{sched_arr_1}#{jid}"
        else:
            item.pop("GSI1PK", None)
            item.pop("GSI1SK", None)

        self._table.put_item(Item=_to_ddb(item))
        return _from_ddb(item)

    def get_journey(self, journey_id: str) -> dict[str, Any] | None:
        resp = self._table.get_item(Key=self._journey_keys(journey_id))
        item = resp.get("Item")
        return _from_ddb(item) if item else None

    def list_user_journeys(
        self, user_id: str, status_filter: str | None = None
    ) -> list[dict[str, Any]]:
        kwargs: dict[str, Any] = {
            "IndexName": "UserJourneysIndex",
            "KeyConditionExpression": Key("GSI2PK").eq(f"USER#{user_id}"),
            "ScanIndexForward": False,
        }
        if status_filter:
            kwargs["FilterExpression"] = Attr("risk.risk_status").eq(status_filter.upper())

        items: list[dict[str, Any]] = []
        while True:
            resp = self._table.query(**kwargs)
            items.extend(_from_ddb(i) for i in resp.get("Items", []))
            last_key = resp.get("LastEvaluatedKey")
            if not last_key:
                break
            kwargs["ExclusiveStartKey"] = last_key
        return items

    def list_active_polling_journeys(self) -> list[dict[str, Any]]:
        kwargs: dict[str, Any] = {
            "IndexName": "ActivePollingIndex",
            "KeyConditionExpression": Key("GSI1PK").eq("ACTIVE#POLL"),
        }
        items: list[dict[str, Any]] = []
        while True:
            resp = self._table.query(**kwargs)
            items.extend(_from_ddb(i) for i in resp.get("Items", []))
            last_key = resp.get("LastEvaluatedKey")
            if not last_key:
                break
            kwargs["ExclusiveStartKey"] = last_key
        return items

    def delete_journey(self, journey_id: str) -> bool:
        existing = self.get_journey(journey_id)
        if not existing:
            return False
        self._table.delete_item(Key=self._journey_keys(journey_id))
        return True

    def get_live_cache(self, train_no: str, travel_date: str) -> dict[str, Any] | None:
        resp = self._table.get_item(
            Key={"PK": f"LIVE_CACHE#{train_no}#{travel_date}", "SK": "TELEMETRY"}
        )
        item = resp.get("Item")
        return _from_ddb(item) if item else None

    def put_live_cache(
        self,
        train_no: str,
        travel_date: str,
        delay_1_minutes: int,
        leg1_status: LegStatus,
        data_age_minutes: int,
        observed_at_ist: datetime,
        last_upstream_ok_at_ist: datetime,
        fresh_until_epoch: int,
        expires_at_epoch: int,
        platform: str | None = None,
    ) -> dict[str, Any]:
        item = {
            "PK": f"LIVE_CACHE#{train_no}#{travel_date}",
            "SK": "TELEMETRY",
            "entity_type": "LIVE_CACHE",
            "train_no": train_no,
            "travel_date": travel_date,
            "delay_1_minutes": delay_1_minutes,
            "leg1_status": leg1_status.value,
            "data_age_minutes": data_age_minutes,
            "observed_at_ist": observed_at_ist.astimezone(IST).isoformat(),
            "last_upstream_ok_at_ist": last_upstream_ok_at_ist.astimezone(IST).isoformat(),
            "fresh_until_epoch": fresh_until_epoch,
            "expires_at": expires_at_epoch,
            "platform": platform,
        }
        self._table.put_item(Item=_to_ddb(item))
        return _from_ddb(item)

    def get_weather_cache(self, station_code: str) -> dict[str, Any] | None:
        resp = self._table.get_item(
            Key={"PK": f"WEATHER_CACHE#{station_code.upper()}", "SK": "OPEN_METEO"}
        )
        item = resp.get("Item")
        return _from_ddb(item) if item else None

    def put_weather_cache(
        self,
        station_code: str,
        payload: dict[str, Any],
        fresh_until_epoch: int,
        expires_at_epoch: int,
    ) -> dict[str, Any]:
        item = {
            "PK": f"WEATHER_CACHE#{station_code.upper()}",
            "SK": "OPEN_METEO",
            "entity_type": "WEATHER_CACHE",
            "station_code": station_code.upper(),
            "payload": payload,
            "fresh_until_epoch": fresh_until_epoch,
            "expires_at": expires_at_epoch,
        }
        self._table.put_item(Item=_to_ddb(item))
        return _from_ddb(item)

    def acquire_dedup_lock(self, dedup_key: str, expires_at_epoch: int) -> bool:
        """Atomically acquire an alert dedup lock using attribute_not_exists(dedup_key)."""
        try:
            self._table.put_item(
                Item=_to_ddb(
                    {
                        "PK": f"DEDUP#{dedup_key}",
                        "SK": "LOCK",
                        "dedup_key": dedup_key,
                        "expires_at": expires_at_epoch,
                    }
                ),
                ConditionExpression=Attr("dedup_key").not_exists(),
            )
            return True
        except self._table.meta.client.exceptions.ConditionalCheckFailedException:
            return False

    def put_alert_record(self, user_id: str, alert_record: dict[str, Any]) -> dict[str, Any]:
        created_at = alert_record["created_at"]
        alert_id = alert_record["alert_id"]
        item = {
            "PK": f"USER#{user_id}",
            "SK": f"ALERT#{created_at}#{alert_id}",
            "entity_type": "ALERT",
            **alert_record,
        }
        self._table.put_item(Item=_to_ddb(item))
        return _from_ddb(item)

    def list_user_alerts(self, user_id: str, limit: int = 50) -> list[dict[str, Any]]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(f"USER#{user_id}")
            & Key("SK").begins_with("ALERT#"),
            ScanIndexForward=False,
            Limit=limit,
        )
        return [_from_ddb(i) for i in resp.get("Items", [])]

    def set_last_sweep(self, sweep_info: dict[str, Any]) -> dict[str, Any]:
        item = {
            "PK": "SYSTEM#MONITOR",
            "SK": "LAST_SWEEP",
            "entity_type": "SYSTEM",
            **sweep_info,
        }
        self._table.put_item(Item=_to_ddb(item))
        return _from_ddb(item)

    def get_last_sweep(self) -> dict[str, Any] | None:
        resp = self._table.get_item(Key={"PK": "SYSTEM#MONITOR", "SK": "LAST_SWEEP"})
        item = resp.get("Item")
        return _from_ddb(item) if item else None
