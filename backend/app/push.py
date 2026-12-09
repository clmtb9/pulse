import json
import threading
from pathlib import Path
from typing import Dict, Optional

from pywebpush import WebPushException, webpush

from .config import VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT
from .models import PushSubscription

_FILE = Path(__file__).resolve().parent.parent / "subscriptions.json"
_lock = threading.Lock()


def _load() -> Dict[str, dict]:
    if not _FILE.exists():
        return {}
    try:
        return json.loads(_FILE.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def _save(data: Dict[str, dict]) -> None:
    _FILE.write_text(json.dumps(data), "utf-8")


def enabled() -> bool:
    return bool(VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)


def subscribe(sub: PushSubscription) -> None:
    with _lock:
        data = _load()
        data[sub.endpoint] = sub.model_dump()
        _save(data)


def unsubscribe(endpoint: str) -> None:
    with _lock:
        data = _load()
        data.pop(endpoint, None)
        _save(data)


def send(title: str, body: str, endpoint: Optional[str] = None) -> int:
    """Send a push to one endpoint or all. Returns number delivered. Prunes dead subscriptions."""
    if not enabled():
        return 0
    with _lock:
        subs = _load()
    targets = [subs[endpoint]] if endpoint and endpoint in subs else ([] if endpoint else list(subs.values()))
    payload = json.dumps({"title": title, "body": body})
    delivered = 0
    dead = []
    for s in targets:
        try:
            webpush(
                subscription_info=s,
                data=payload,
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims={"sub": VAPID_SUBJECT},
            )
            delivered += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in (404, 410):
                dead.append(s["endpoint"])
        except Exception:
            pass
    for ep in dead:
        unsubscribe(ep)
    return delivered
