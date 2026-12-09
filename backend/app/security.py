import hmac
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional

from fastapi import Header, HTTPException, Request

from . import config

_hits: Dict[str, Deque[float]] = defaultdict(deque)


def require_api_key(x_api_key: Optional[str] = Header(default=None)) -> None:
    """Enforce the shared secret when API_SECRET_KEY is set (optional in local dev)."""
    secret = config.API_SECRET_KEY
    if not secret:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key, secret):
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


def _client_key(request: Request) -> str:
    # Behind Cloudflare the real client IP is in CF-Connecting-IP.
    return (
        request.headers.get("cf-connecting-ip")
        or (request.client.host if request.client else "unknown")
    )


def rate_limit(request: Request) -> None:
    limit = config.RATE_LIMIT_PER_MINUTE
    if limit <= 0:
        return
    now = time.monotonic()
    bucket = _hits[_client_key(request)]
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(status_code=429, detail="Too many requests")
    bucket.append(now)


def reset_rate_limit() -> None:
    _hits.clear()
