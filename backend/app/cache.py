import time
from typing import Any, Callable, Dict, Tuple

_store: Dict[str, Tuple[float, Any]] = {}


def cached(key: str, ttl: float, producer: Callable[[], Any]) -> Any:
    """Return cached value if fresh, else compute, store and return it."""
    now = time.monotonic()
    hit = _store.get(key)
    if hit and now - hit[0] < ttl:
        return hit[1]
    value = producer()
    _store[key] = (now, value)
    return value


def clear() -> None:
    _store.clear()
