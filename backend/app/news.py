import hashlib
import re
import time
from datetime import datetime, timezone
from typing import List, Set

import feedparser

from . import config
from .cache import cached
from .models import NewsItem, Sentiment

BULL = re.compile(
    r"\b(surge|rally|rall(y|ies)|gain|jump|soar|record|beat|upgrade|inflow|approve|bull|rise|rises|climb|hausse|bond|reprise)\b",
    re.I,
)
BEAR = re.compile(
    r"\b(plunge|drop|fall|falls|slump|crash|miss|downgrade|outflow|ban|hack|bear|lawsuit|probe|cut|baisse|chute|recul)\b",
    re.I,
)
SYMBOL_HINTS = {
    "BTC/USDT": re.compile(r"\b(bitcoin|btc)\b", re.I),
    "ETH/USDT": re.compile(r"\b(ethereum|ether|eth)\b", re.I),
    "NVDA": re.compile(r"\b(nvidia|nvda)\b", re.I),
    "MSFT": re.compile(r"\b(microsoft|msft)\b", re.I),
    "NDX": re.compile(r"\b(nasdaq|ndx)\b", re.I),
}
STRIP_TAGS = re.compile(r"<[^>]+>")


def _sentiment(text: str) -> Sentiment:
    bull = len(BULL.findall(text))
    bear = len(BEAR.findall(text))
    if bull > bear:
        return "haussier"
    if bear > bull:
        return "baissier"
    return "neutre"


def _relative(ts: float) -> str:
    delta = max(0, int(time.time() - ts))
    if delta < 3600:
        return f"Il y a {max(1, delta // 60)} min"
    if delta < 86400:
        return f"Il y a {delta // 3600} h"
    return f"Il y a {delta // 86400} j"


def _impact(text: str, ts: float, symbols: List[str]) -> int:
    score = 55 + 8 * min(len(symbols), 3)
    score += 4 * min(len(BULL.findall(text)) + len(BEAR.findall(text)), 4)
    age_h = max(0.0, (time.time() - ts) / 3600)
    score -= int(min(age_h, 24) / 2)
    return max(40, min(95, score))


def _fetch() -> List[NewsItem]:
    items: List[NewsItem] = []
    seen: Set[str] = set()
    for url in config.RSS_FEEDS:
        try:
            feed = feedparser.parse(url)
        except Exception:
            continue
        source = str(feed.feed.get("title") or url.split("/")[2])[:40]
        for entry in feed.entries[:15]:
            title = str(entry.get("title") or "").strip()
            link = str(entry.get("link") or "")
            if not title or not link or link in seen:
                continue
            seen.add(link)
            raw_summary = str(entry.get("summary", "") or "")
            summary = STRIP_TAGS.sub("", raw_summary).strip()[:280] or title
            parsed = entry.get("published_parsed") or entry.get("updated_parsed")
            ts = time.mktime(parsed) if parsed else time.time()
            text = f"{title} {summary}"
            symbols = [s for s, rx in SYMBOL_HINTS.items() if rx.search(text)]
            items.append(
                NewsItem(
                    id="n-" + hashlib.sha1(link.encode()).hexdigest()[:10],
                    title=title,
                    source=source,
                    publishedAt=_relative(ts),
                    relatedSymbols=symbols,
                    sentiment=_sentiment(text),
                    impactScore=_impact(text, ts, symbols),
                    summary=summary,
                    url=link,
                    publishedTs=ts,
                )
            )
    items.sort(key=lambda i: i.publishedTs, reverse=True)
    return items


def get_news(symbols: List[str], limit: int = 20) -> List[NewsItem]:
    items: List[NewsItem] = cached("news", config.NEWS_TTL_SECONDS, _fetch)
    if symbols:
        wanted = {s.upper() for s in symbols}
        filtered = [
            i for i in items if wanted & {s.upper() for s in i.relatedSymbols}
        ]
        items = filtered or items
    return items[:limit]


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()
