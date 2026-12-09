from pathlib import Path
from typing import Any, Generator, List

import pytest
from fastapi.testclient import TestClient

from app import cache, config, news, push, security
from app.main import app


@pytest.fixture(autouse=True)
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "alerts_pulse.db"))
    monkeypatch.setattr(config, "API_SECRET_KEY", "")
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MINUTE", 60)
    monkeypatch.setattr(config, "VAPID_PUBLIC_KEY", "pub-test")
    monkeypatch.setattr(config, "VAPID_PRIVATE_KEY", "priv-test")
    monkeypatch.setattr(config, "ALERT_EVAL_INTERVAL_SECONDS", 0)
    cache.clear()
    security.reset_rate_limit()
    yield
    cache.clear()
    security.reset_rate_limit()


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def test_cron_evaluate_hysteresis_and_multi_device_push(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    sent_messages: List[str] = []

    def fake_webpush(subscription_info: Any, data: str = "", **kwargs: Any) -> None:
        sent_messages.append(f"{subscription_info['endpoint']}:{data}")

    monkeypatch.setattr(push, "webpush", fake_webpush)

    # Subscribe 2 devices
    client.post(
        "/api/push/subscribe",
        json={"endpoint": "https://push.example/d1", "keys": {"p256dh": "k1", "auth": "a1"}},
    )
    client.post(
        "/api/push/subscribe",
        json={"endpoint": "https://push.example/d2", "keys": {"p256dh": "k2", "auth": "a2"}},
    )

    # Sync hot BTC asset (RSI 78 > 70) + active rule
    sync_payload = {
        "watchlist": [
            {
                "id": "btc",
                "symbol": "BTC/USDT",
                "name": "Bitcoin",
                "category": "crypto",
                "binanceSymbol": "BTCUSDT",
                "basePrice": 99000.0,
                "rsi14": 78.0,
                "sparkline": [95000.0, 99000.0],
            }
        ],
        "alerts": [
            {
                "id": "al-btc",
                "symbol": "BTC/USDT",
                "conditionLabel": "RSI (14) > 70",
                "rsiThreshold": 70.0,
                "rsiOperator": "gt",
                "active": True,
                "triggeredCount": 0,
            }
        ],
    }
    assert client.put("/api/sync", json=sync_payload).status_code == 200

    # 1st cron tick (refresh=false to test stored values deterministically): triggers & delivers 2 pushes
    r1 = client.post("/api/cron/evaluate?refresh=false")
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["evaluated"] == 1
    assert b1["triggered"] == 1
    assert b1["delivered"] == 2
    assert len(sent_messages) == 2

    # 2nd cron tick while RSI still 78: hysteresis prevents duplicate push
    r2 = client.post("/api/cron/evaluate?refresh=false")
    assert r2.json()["triggered"] == 0
    assert r2.json()["delivered"] == 0
    assert len(sent_messages) == 2

    # Cool down RSI to 55 -> re-arms rule without triggering
    sync_payload["watchlist"][0]["rsi14"] = 55.0
    sync_payload["alerts"][0]["triggeredCount"] = 1
    client.put("/api/sync", json=sync_payload)
    r3 = client.post("/api/cron/evaluate?refresh=false")
    assert r3.json()["triggered"] == 0

    # Cross back above 70 -> triggers again!
    sync_payload["watchlist"][0]["rsi14"] = 74.5
    client.put("/api/sync", json=sync_payload)
    r4 = client.post("/api/cron/evaluate?refresh=false")
    assert r4.json()["triggered"] == 1
    assert r4.json()["delivered"] == 2
    assert len(sent_messages) == 4

    synced = client.get("/api/sync").json()
    assert synced["alerts"][0]["triggeredCount"] == 2
    assert synced["alerts"][0]["lastTriggeredAt"] is not None


def test_cron_evaluate_sentiment_filter_and_auth(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(config, "API_SECRET_KEY", "cron-secret")
    assert client.post("/api/cron/evaluate?refresh=false").status_code == 401

    headers = {"X-API-Key": "cron-secret"}
    monkeypatch.setattr(news, "get_news", lambda symbols, limit=20: [])

    payload = {
        "watchlist": [
            {
                "id": "nvda",
                "symbol": "NVDA",
                "name": "NVIDIA",
                "category": "actions",
                "basePrice": 145.0,
                "rsi14": 60.0,
            }
        ],
        "alerts": [
            {
                "id": "al-nvda",
                "symbol": "NVDA",
                "conditionLabel": "Prix >= 140 + news haussière",
                "targetPrice": 140.0,
                "targetPriceOperator": "gte",
                "sentimentFilter": "haussier",
                "active": True,
                "triggeredCount": 0,
            }
        ],
    }
    client.put("/api/sync", json=payload, headers=headers)

    # No bullish news -> blocked by sentimentFilter
    res_blocked = client.post("/api/cron/evaluate?refresh=false", headers=headers)
    assert res_blocked.status_code == 200
    assert res_blocked.json()["triggered"] == 0

    # Matching bullish news -> triggers
    from app.models import NewsItem

    monkeypatch.setattr(
        news,
        "get_news",
        lambda symbols, limit=20: [
            NewsItem(
                id="n1",
                title="NVDA rally",
                source="Desk",
                publishedAt="Il y a 2 min",
                relatedSymbols=["NVDA"],
                sentiment="haussier",
                impactScore=80,
                summary="s",
                url="https://example.com",
            )
        ],
    )
    res_ok = client.post("/api/cron/evaluate?refresh=false", headers=headers)
    assert res_ok.json()["triggered"] == 1
