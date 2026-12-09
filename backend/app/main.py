import asyncio
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from . import alerts as alerts_svc
from . import config, db, security
from . import ideas as ideas_svc
from . import news as news_svc
from . import push as push_svc
from . import quotes as quotes_svc
from .models import (
    CronEvaluateResponse,
    Idea,
    IdeaBatchRequest,
    NewsItem,
    PushSubscription,
    PushTestRequest,
    PushUnsubscribeRequest,
    Quote,
    SyncedAlertRule,
    SyncedAsset,
    SyncPayload,
    SyncStateResponse,
)


async def _scheduler_loop(interval: int) -> None:
    while True:
        await asyncio.sleep(interval)
        try:
            await run_in_threadpool(alerts_svc.evaluate_synced_alerts, True, False)
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    task: Optional[asyncio.Task[None]] = None
    if config.ALERT_EVAL_INTERVAL_SECONDS > 0:
        task = asyncio.create_task(_scheduler_loop(config.ALERT_EVAL_INTERVAL_SECONDS))
    try:
        yield
    finally:
        if task is not None:
            task.cancel()


app = FastAPI(title="Pulse API", version="0.3.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "X-API-Key"],
)

ProtectedDeps = [Depends(security.rate_limit), Depends(security.require_api_key)]


def _split(raw: Optional[str]) -> List[str]:
    return [s.strip() for s in (raw or "").split(",") if s.strip()]


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {
        "ok": True,
        "gemini": bool(config.GEMINI_API_KEY),
        "push": push_svc.enabled(),
        "authRequired": bool(config.API_SECRET_KEY),
        "subscriptions": db.count_subscriptions(),
        "schedulerSeconds": config.ALERT_EVAL_INTERVAL_SECONDS,
    }


@app.get("/api/news", response_model=List[NewsItem])
async def news(
    symbols: Optional[str] = Query(None), limit: int = Query(20, ge=1, le=50)
) -> List[NewsItem]:
    return await run_in_threadpool(news_svc.get_news, _split(symbols), limit)


@app.get("/api/quotes", response_model=List[Quote])
async def quotes(symbols: str = Query(..., min_length=1)) -> List[Quote]:
    syms = _split(symbols)
    if not syms:
        raise HTTPException(400, "symbols required")
    return await run_in_threadpool(quotes_svc.get_quotes, syms)


@app.post(
    "/api/ideas/batch",
    response_model=List[Idea],
    dependencies=[Depends(security.rate_limit)],
)
async def ideas_batch(req: IdeaBatchRequest) -> List[Idea]:
    return await run_in_threadpool(ideas_svc.generate_ideas, req)


@app.get("/api/push/vapid-public-key")
def vapid_public_key() -> Dict[str, str]:
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    return {"publicKey": config.VAPID_PUBLIC_KEY}


@app.post("/api/push/subscribe", status_code=204, dependencies=ProtectedDeps)
def push_subscribe(sub: PushSubscription) -> None:
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    push_svc.subscribe(sub)


@app.post("/api/push/unsubscribe", status_code=204, dependencies=ProtectedDeps)
def push_unsubscribe(sub: PushUnsubscribeRequest) -> None:
    push_svc.unsubscribe(sub.endpoint)


@app.post("/api/push/test", dependencies=ProtectedDeps)
async def push_test(req: PushTestRequest) -> Dict[str, int]:
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    delivered = await run_in_threadpool(
        push_svc.send, req.title, req.body, req.endpoint
    )
    return {"delivered": delivered}


@app.get("/api/sync", response_model=SyncStateResponse, dependencies=ProtectedDeps)
def get_sync() -> SyncStateResponse:
    watchlist_raw, alerts_raw, updated_at = db.load_sync()
    return SyncStateResponse(
        watchlist=[SyncedAsset.model_validate(a) for a in watchlist_raw],
        alerts=[SyncedAlertRule.model_validate(r) for r in alerts_raw],
        updatedAt=updated_at,
    )


@app.put("/api/sync", response_model=SyncStateResponse, dependencies=ProtectedDeps)
def put_sync(payload: SyncPayload) -> SyncStateResponse:
    updated_at = db.save_sync(
        [a.model_dump() for a in payload.watchlist],
        [r.model_dump() for r in payload.alerts],
    )
    return SyncStateResponse(
        watchlist=payload.watchlist,
        alerts=payload.alerts,
        updatedAt=updated_at,
    )


@app.post(
    "/api/cron/evaluate",
    response_model=CronEvaluateResponse,
    dependencies=ProtectedDeps,
)
async def cron_evaluate(
    refresh: bool = Query(True), force: bool = Query(False)
) -> CronEvaluateResponse:
    return await run_in_threadpool(alerts_svc.evaluate_synced_alerts, refresh, force)
