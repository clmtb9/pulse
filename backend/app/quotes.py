from functools import partial
from typing import List, Optional

import yfinance as yf

from . import config
from .cache import cached
from .models import Quote

# Pulse symbol -> Yahoo ticker
ALIASES = {"NDX": "^NDX", "SPX": "^GSPC"}


def to_yahoo(symbol: str) -> str:
    s = symbol.upper()
    if s in ALIASES:
        return ALIASES[s]
    if "/" in s:
        base, quote = s.split("/", 1)
        quote = "USD" if quote in ("USDT", "USDC") else quote
        return f"{base}-{quote}"
    return s


def rsi14(closes: List[float]) -> Optional[float]:
    if len(closes) < 15:
        return None
    window = closes[-15:]
    gains = losses = 0.0
    for prev, cur in zip(window, window[1:]):
        diff = cur - prev
        if diff >= 0:
            gains += diff
        else:
            losses -= diff
    if losses == 0:
        return 75.0
    rs = (gains / 14) / (losses / 14)
    return round(100 - 100 / (1 + rs), 1)


def _quote(symbol: str) -> Optional[Quote]:
    try:
        hist = yf.Ticker(to_yahoo(symbol)).history(period="1mo", interval="1d")
        closes = [float(c) for c in hist["Close"].dropna().tolist()]
    except Exception:
        return None
    if len(closes) < 2:
        return None
    price = closes[-1]
    prev = closes[-2]
    change = (price - prev) / prev * 100 if prev else 0.0
    return Quote(
        symbol=symbol,
        price=round(price, 2),
        change24hPct=round(change, 2),
        rsi14=rsi14(closes),
        sparkline=[round(c, 2) for c in closes[-12:]],
    )


def get_quotes(symbols: List[str]) -> List[Quote]:
    out: List[Quote] = []
    for sym in symbols[:30]:
        q: Optional[Quote] = cached(
            f"quote:{sym.upper()}", config.QUOTES_TTL_SECONDS, partial(_quote, sym)
        )
        if q is not None:
            out.append(q)
    return out
