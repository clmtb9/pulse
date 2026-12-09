from typing import List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from . import ideas as ideas_svc
from . import news as news_svc
from . import push as push_svc
from . import quotes as quotes_svc
from .config import CORS_ORIGINS, GEMINI_API_KEY, VAPID_PUBLIC_KEY
from .models import (
    Idea,
    IdeaBatchRequest,
    NewsItem,
    PushSubscription,
    PushTestRequest,
    Quote,
)

app = FastAPI(title="Pulse API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def _split(raw: Optional[str]) -> List[str]:
    return [s.strip() for s in (raw or "").split(",") if s.strip()]


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "gemini": bool(GEMINI_API_KEY),
        "push": push_svc.enabled(),
    }


@app.get("/api/news", response_model=List[NewsItem])
async def news(symbols: Optional[str] = Query(None), limit: int = Query(20, ge=1, le=50)):
    return await run_in_threadpool(news_svc.get_news, _split(symbols), limit)


@app.get("/api/quotes", response_model=List[Quote])
async def quotes(symbols: str = Query(..., min_length=1)):
    syms = _split(symbols)
    if not syms:
        raise HTTPException(400, "symbols required")
    return await run_in_threadpool(quotes_svc.get_quotes, syms)


@app.post("/api/ideas/batch", response_model=List[Idea])
async def ideas_batch(req: IdeaBatchRequest):
    return await run_in_threadpool(ideas_svc.generate_ideas, req)


@app.get("/api/push/vapid-public-key")
def vapid_public_key():
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    return {"publicKey": VAPID_PUBLIC_KEY}


@app.post("/api/push/subscribe", status_code=204)
def push_subscribe(sub: PushSubscription):
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    push_svc.subscribe(sub)


@app.post("/api/push/unsubscribe", status_code=204)
def push_unsubscribe(sub: PushSubscription):
    push_svc.unsubscribe(sub.endpoint)


@app.post("/api/push/test")
async def push_test(req: PushTestRequest):
    if not push_svc.enabled():
        raise HTTPException(503, "Web Push not configured")
    delivered = await run_in_threadpool(push_svc.send, req.title, req.body, req.endpoint)
    return {"delivered": delivered}
