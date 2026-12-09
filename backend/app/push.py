import json
from typing import Any, Dict, List, Optional

from pywebpush import WebPushException, webpush

from . import config, db
from .models import PushSubscription


def enabled() -> bool:
    return bool(config.VAPID_PUBLIC_KEY and config.VAPID_PRIVATE_KEY)


def subscribe(sub: PushSubscription) -> None:
    db.add_subscription(sub.endpoint, sub.keys.p256dh, sub.keys.auth)


def unsubscribe(endpoint: str) -> None:
    db.remove_subscription(endpoint)


def send(title: str, body: str, endpoint: Optional[str] = None) -> int:
    """Send push to one endpoint or all devices; prunes 404/410 dead subscriptions."""
    if not enabled():
        return 0
    subs = db.list_subscriptions()
    if endpoint:
        subs = [s for s in subs if s["endpoint"] == endpoint]
    payload = json.dumps({"title": title, "body": body})
    delivered = 0
    dead: List[str] = []
    for s in subs:
        info: Dict[str, Any] = s
        try:
            webpush(
                subscription_info=info,
                data=payload,
                vapid_private_key=config.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": config.VAPID_SUBJECT},
            )
            delivered += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in (404, 410):
                dead.append(s["endpoint"])
        except Exception:
            pass
    for ep in dead:
        db.remove_subscription(ep)
    return delivered
