"""SQLite persistence (stdlib only). Path from DATABASE_PATH (default ./data/pulse.db)."""

import json
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Set, Tuple

_lock = threading.Lock()

_SCHEMA = """
CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint   TEXT PRIMARY KEY,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS synced_watchlist (
    id         TEXT PRIMARY KEY,
    pos        INTEGER NOT NULL,
    symbol     TEXT NOT NULL,
    payload    TEXT NOT NULL,
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS synced_alerts (
    id           TEXT PRIMARY KEY,
    pos          INTEGER NOT NULL,
    symbol       TEXT NOT NULL,
    active       INTEGER NOT NULL,
    is_triggered INTEGER NOT NULL DEFAULT 0,
    payload      TEXT NOT NULL,
    updated_at   REAL NOT NULL
);
"""


def db_path() -> Path:
    return Path(os.getenv("DATABASE_PATH", "./data/pulse.db"))


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _lock:
        conn = sqlite3.connect(path)
        conn.row_factory = sqlite3.Row
        try:
            conn.executescript(_SCHEMA)
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def add_subscription(endpoint: str, p256dh: str, auth: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) "
            "VALUES (?, ?, ?, ?) "
            "ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth",
            (endpoint, p256dh, auth, time.time()),
        )


def remove_subscription(endpoint: str) -> None:
    with connect() as c:
        c.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint,))


def list_subscriptions() -> List[Dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT endpoint, p256dh, auth FROM push_subscriptions ORDER BY created_at"
        ).fetchall()
    return [
        {"endpoint": r["endpoint"], "keys": {"p256dh": r["p256dh"], "auth": r["auth"]}}
        for r in rows
    ]


def count_subscriptions() -> int:
    with connect() as c:
        row = c.execute("SELECT COUNT(*) AS n FROM push_subscriptions").fetchone()
    return int(row["n"]) if row else 0


def save_sync(watchlist: List[Dict[str, Any]], alerts: List[Dict[str, Any]]) -> float:
    now = time.time()
    with connect() as c:
        prev_rows = c.execute(
            "SELECT id, is_triggered, payload FROM synced_alerts"
        ).fetchall()
        prev_triggered: Dict[str, Tuple[int, str]] = {
            r["id"]: (int(r["is_triggered"]), str(r["payload"])) for r in prev_rows
        }

        c.execute("DELETE FROM synced_watchlist")
        for idx, asset in enumerate(watchlist):
            c.execute(
                "INSERT INTO synced_watchlist (id, pos, symbol, payload, updated_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (asset["id"], idx, asset["symbol"], json.dumps(asset), now),
            )

        c.execute("DELETE FROM synced_alerts")
        for idx, rule in enumerate(alerts):
            serialized = json.dumps(rule)
            prev = prev_triggered.get(rule["id"])
            # Preserve hysteresis state only if rule stayed active and thresholds didn't change
            keep_triggered = 0
            if prev and rule.get("active", True):
                old_rule = json.loads(prev[1])
                same_cond = (
                    old_rule.get("symbol") == rule.get("symbol")
                    and old_rule.get("rsiThreshold") == rule.get("rsiThreshold")
                    and old_rule.get("rsiOperator") == rule.get("rsiOperator")
                    and old_rule.get("targetPrice") == rule.get("targetPrice")
                    and old_rule.get("targetPriceOperator") == rule.get("targetPriceOperator")
                    and old_rule.get("sentimentFilter") == rule.get("sentimentFilter")
                )
                if same_cond:
                    keep_triggered = prev[0]
            c.execute(
                "INSERT INTO synced_alerts (id, pos, symbol, active, is_triggered, payload, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    rule["id"],
                    idx,
                    rule["symbol"],
                    1 if rule.get("active", True) else 0,
                    keep_triggered,
                    serialized,
                    now,
                ),
            )
    return now


def load_sync() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Optional[float]]:
    with connect() as c:
        w_rows = c.execute(
            "SELECT payload, updated_at FROM synced_watchlist ORDER BY pos"
        ).fetchall()
        a_rows = c.execute(
            "SELECT payload, updated_at FROM synced_alerts ORDER BY pos"
        ).fetchall()
    watchlist = [json.loads(r["payload"]) for r in w_rows]
    alerts = [json.loads(r["payload"]) for r in a_rows]
    timestamps = [float(r["updated_at"]) for r in (*w_rows, *a_rows)]
    updated_at = max(timestamps) if timestamps else None
    return watchlist, alerts, updated_at


def get_triggered_ids() -> Set[str]:
    with connect() as c:
        rows = c.execute(
            "SELECT id FROM synced_alerts WHERE is_triggered = 1 AND active = 1"
        ).fetchall()
    return {str(r["id"]) for r in rows}


def update_alerts_after_eval(
    alerts: List[Dict[str, Any]],
    triggered_ids: Set[str],
    watchlist: Optional[List[Dict[str, Any]]] = None,
) -> None:
    now = time.time()
    with connect() as c:
        if watchlist is not None:
            for asset in watchlist:
                c.execute(
                    "UPDATE synced_watchlist SET payload = ?, updated_at = ? WHERE id = ?",
                    (json.dumps(asset), now, asset["id"]),
                )
        for rule in alerts:
            is_trig = 1 if rule["id"] in triggered_ids and rule.get("active", True) else 0
            c.execute(
                "UPDATE synced_alerts SET is_triggered = ?, payload = ?, updated_at = ? WHERE id = ?",
                (is_trig, json.dumps(rule), now, rule["id"]),
            )
