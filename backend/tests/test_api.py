from pathlib import Path
from types import SimpleNamespace
from typing import Any, Generator

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from pywebpush import WebPushException

from app import cache, config, news, push, quotes, security
from app.main import app


@pytest.fixture(autouse=True)
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "test_pulse.db"))
    monkeypatch.setattr(config, "API_SECRET_KEY", "")
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MINUTE", 60)
    monkeypatch.setattr(config, "VAPID_PUBLIC_KEY", "pub-test-key")
    monkeypatch.setattr(config, "VAPID_PRIVATE_KEY", "priv-test-key")
    monkeypatch.setattr(config, "GEMINI_API_KEY", "")
    cache.clear()
    security.reset_rate_limit()
    yield
    cache.clear()
    security.reset_rate_limit()


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def test_health_and_cors(client: TestClient) -> None:
    r = client.get("/api/health", headers={"Origin": "https://clmtb9.github.io"})
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") == "https://clmtb9.github.io"
    body = r.json()
    assert body["ok"] is True
    assert body["push"] is True
    assert body["subscriptions"] == 0


def test_quotes_mocked(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeTicker:
        def __init__(self, sym: str) -> None:
            self.sym = sym

        def history(self, period: str, interval: str) -> pd.DataFrame:
            closes = [100.0 + i for i in range(20)]
            return pd.DataFrame({"Close": closes})

    monkeypatch.setattr(quotes.yf, "Ticker", FakeTicker)
    r = client.get("/api/quotes?symbols=NVDA,NDX")
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 2
    assert data[0]["symbol"] == "NVDA"
    assert data[0]["price"] == 119.0
    assert data[0]["rsi14"] == 75.0
    assert len(data[0]["sparkline"]) == 12


def test_news_sorted_and_excludes_internal_ts(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(config, "RSS_FEEDS", ["https://feed.example/rss"])

    def fake_parse(url: str) -> Any:
        return SimpleNamespace(
            feed={"title": "MockWire"},
            entries=[
                {
                    "title": "Nvidia falls on downgrade",
                    "link": "https://feed.example/older",
                    "summary": "<p>Bear drop</p>",
                    "published_parsed": (2026, 12, 9, 10, 0, 0, 0, 0, 0),
                },
                {
                    "title": "Bitcoin surge and record inflow",
                    "link": "https://feed.example/newer",
                    "summary": "BTC rally",
                    "published_parsed": (2026, 12, 9, 12, 0, 0, 0, 0, 0),
                },
            ],
        )

    monkeypatch.setattr(news.feedparser, "parse", fake_parse)
    r = client.get("/api/news")
    assert r.status_code == 200
    items = r.json()
    assert len(items) == 2
    assert items[0]["url"] == "https://feed.example/newer"
    assert items[0]["sentiment"] == "haussier"
    assert "BTC/USDT" in items[0]["relatedSymbols"]
    assert "publishedTs" not in items[0]
    assert items[1]["sentiment"] == "baissier"

    filtered = client.get("/api/news?symbols=NVDA").json()
    assert len(filtered) == 1
    assert filtered[0]["url"] == "https://feed.example/older"


def test_ideas_batch_heuristic_fallback(client: TestClient) -> None:
    payload = {
        "news": [
            {
                "id": "n1",
                "title": "BTC inflow",
                "source": "Desk",
                "publishedAt": "Il y a 5 min",
                "relatedSymbols": ["BTC/USDT"],
                "sentiment": "haussier",
                "impactScore": 82,
                "summary": "Flux entrants soutenus.",
                "url": "https://example.com/1",
            }
        ],
        "assets": [
            {
                "symbol": "BTC/USDT",
                "name": "Bitcoin",
                "basePrice": 96000,
                "change24hPct": 2.5,
                "rsi14": 61.0,
            }
        ],
        "horizon": "swing",
        "riskTolerance": "equilibre",
    }
    r = client.post("/api/ideas/batch", json=payload)
    assert r.status_code == 200
    ideas = r.json()
    assert len(ideas) == 1
    assert ideas[0]["symbol"] == "BTC/USDT"
    assert ideas[0]["stance"] == "haussier"
    assert ideas[0]["triggerCondition"]
    assert ideas[0]["invalidation"]


def test_push_multi_device_sqlite_and_dead_pruning(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert client.get("/api/push/vapid-public-key").json() == {"publicKey": "pub-test-key"}

    sub1 = {"endpoint": "https://push.example/dev1", "keys": {"p256dh": "k1", "auth": "a1"}}
    sub2 = {"endpoint": "https://push.example/dev2", "keys": {"p256dh": "k2", "auth": "a2"}}

    assert client.post("/api/push/subscribe", json=sub1).status_code == 204
    assert client.post("/api/push/subscribe", json=sub2).status_code == 204
    assert client.get("/api/health").json()["subscriptions"] == 2

    def fake_webpush(subscription_info: Any, **kwargs: Any) -> None:
        if subscription_info["endpoint"].endswith("dev2"):
            resp = SimpleNamespace(status_code=410)
            raise WebPushException("Gone", response=resp)

    monkeypatch.setattr(push, "webpush", fake_webpush)
    res = client.post("/api/push/test", json={"title": "T", "body": "B"})
    assert res.status_code == 200
    assert res.json() == {"delivered": 1}
    # dev2 pruned after 410
    assert client.get("/api/health").json()["subscriptions"] == 1

    assert client.post("/api/push/unsubscribe", json={"endpoint": sub1["endpoint"]}).status_code == 204
    assert client.get("/api/health").json()["subscriptions"] == 0


def test_sync_roundtrip_and_auth_and_rate_limit(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(config, "API_SECRET_KEY", "topsecret")

    # Missing or wrong key -> 401
    assert client.get("/api/sync").status_code == 401
    assert client.get("/api/sync", headers={"X-API-Key": "wrong"}).status_code == 401

    headers = {"X-API-Key": "topsecret"}
    payload = {
        "watchlist": [
            {
                "id": "btc",
                "symbol": "BTC/USDT",
                "name": "Bitcoin",
                "category": "crypto",
                "binanceSymbol": "BTCUSDT",
                "basePrice": 96000,
                "rsi14": 62.0,
            }
        ],
        "alerts": [
            {
                "id": "al-1",
                "symbol": "BTC/USDT",
                "conditionLabel": "RSI (14) > 70",
                "rsiThreshold": 70,
                "rsiOperator": "gt",
                "active": True,
                "triggeredCount": 0,
            }
        ],
    }
    put_res = client.put("/api/sync", json=payload, headers=headers)
    assert put_res.status_code == 200
    assert put_res.json()["updatedAt"] is not None

    get_res = client.get("/api/sync", headers=headers)
    assert get_res.status_code == 200
    assert len(get_res.json()["watchlist"]) == 1
    assert get_res.json()["alerts"][0]["id"] == "al-1"

    # Rate limit enforcement
    security.reset_rate_limit()
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MINUTE", 2)
    assert client.get("/api/sync", headers=headers).status_code == 200
    assert client.get("/api/sync", headers=headers).status_code == 200
    assert client.get("/api/sync", headers=headers).status_code == 429
