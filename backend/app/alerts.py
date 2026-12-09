"""Server-side alert evaluation engine + market refresh + Web Push dispatch."""

import re
import time
from typing import Dict, List, Optional, Set, Tuple

import httpx

from . import db
from . import news as news_svc
from . import push as push_svc
from . import quotes as quotes_svc
from .models import (
    CronEvaluateResponse,
    CronTriggerDetail,
    NewsItem,
    PriceOp,
    RsiOp,
    SyncedAlertRule,
    SyncedAsset,
)

_LT_RX = re.compile(r"<|sous|inf[eé]rieur|survente", re.I)
_GT_RX = re.compile(r">|au-dessus|sup[eé]rieur|surachat", re.I)
_PRICE_LTE_RX = re.compile(r"<|sous|inf[eé]rieur|≤", re.I)


def resolve_rsi_operator(rule: SyncedAlertRule) -> RsiOp:
    if rule.rsiOperator in ("gt", "lt"):
        return rule.rsiOperator
    if _LT_RX.search(rule.conditionLabel):
        return "lt"
    if _GT_RX.search(rule.conditionLabel):
        return "gt"
    return "lt" if (rule.rsiThreshold if rule.rsiThreshold is not None else 50) <= 45 else "gt"


def resolve_price_operator(rule: SyncedAlertRule) -> PriceOp:
    if rule.targetPriceOperator in ("gte", "lte"):
        return rule.targetPriceOperator
    if _PRICE_LTE_RX.search(rule.conditionLabel):
        return "lte"
    return "gte"


def matches_sentiment_filter(
    rule: SyncedAlertRule, asset: SyncedAsset, news: Optional[List[NewsItem]]
) -> bool:
    if not rule.sentimentFilter or news is None:
        return True
    sym = asset.symbol.upper()
    return any(
        n.sentiment == rule.sentimentFilter
        and any(s.upper() == sym for s in n.relatedSymbols)
        for n in news
    )


def check_alert_condition(
    rule: SyncedAlertRule, asset: SyncedAsset, news: Optional[List[NewsItem]] = None
) -> Tuple[bool, str]:
    has_rsi = rule.rsiThreshold is not None
    has_price = rule.targetPrice is not None
    if not has_rsi and not has_price:
        return False, ""

    reasons: List[str] = []

    if has_rsi and rule.rsiThreshold is not None:
        op = resolve_rsi_operator(rule)
        ok = asset.rsi14 > rule.rsiThreshold if op == "gt" else asset.rsi14 < rule.rsiThreshold
        if not ok:
            return False, ""
        sym_op = ">" if op == "gt" else "<"
        reasons.append(f"RSI(14) {asset.rsi14:.1f} {sym_op} {rule.rsiThreshold:g}")

    if has_price and rule.targetPrice is not None:
        op_p = resolve_price_operator(rule)
        ok = (
            asset.basePrice >= rule.targetPrice
            if op_p == "gte"
            else asset.basePrice <= rule.targetPrice
        )
        if not ok:
            return False, ""
        sym_p = "≥" if op_p == "gte" else "≤"
        reasons.append(f"Prix {asset.basePrice:.2f} {sym_p} {rule.targetPrice:.2f}")

    if not matches_sentiment_filter(rule, asset, news):
        return False, ""
    if rule.sentimentFilter and news is not None:
        reasons.append(f"actualité {rule.sentimentFilter}")

    return True, " · ".join(reasons)


def _refresh_binance_asset(asset: SyncedAsset) -> SyncedAsset:
    if not asset.binanceSymbol:
        return asset
    try:
        r = httpx.get(
            f"https://api.binance.com/api/v3/ticker/24hr?symbol={asset.binanceSymbol}",
            timeout=4.5,
        )
        r.raise_for_status()
        data = r.json()
        price = float(data["lastPrice"])
        pct = float(data.get("priceChangePercent", asset.change24hPct))
        if price <= 0:
            return asset
        spark = [*(asset.sparkline[-14:] if asset.sparkline else []), round(price, 2)]
        computed_rsi = quotes_svc.rsi14(spark)
        return asset.model_copy(
            update={
                "basePrice": round(price, 2),
                "change24hPct": round(pct, 2),
                "rsi14": computed_rsi if computed_rsi is not None else asset.rsi14,
                "sparkline": spark,
                "lastUpdated": "Serveur · " + time.strftime("%H:%M"),
            }
        )
    except Exception:
        return asset


def refresh_synced_assets(
    assets: List[SyncedAsset], refresh_remote: bool = True
) -> List[SyncedAsset]:
    if not refresh_remote or not assets:
        return assets

    non_crypto = [a.symbol for a in assets if not a.binanceSymbol]
    quote_map = {q.symbol.upper(): q for q in quotes_svc.get_quotes(non_crypto)} if non_crypto else {}
    now_label = "Serveur · " + time.strftime("%H:%M")

    refreshed: List[SyncedAsset] = []
    for asset in assets:
        if asset.binanceSymbol:
            refreshed.append(_refresh_binance_asset(asset))
            continue
        q = quote_map.get(asset.symbol.upper())
        if not q:
            refreshed.append(asset)
            continue
        refreshed.append(
            asset.model_copy(
                update={
                    "basePrice": q.price,
                    "change24hPct": q.change24hPct,
                    "rsi14": q.rsi14 if q.rsi14 is not None else asset.rsi14,
                    "sparkline": q.sparkline if len(q.sparkline) >= 2 else asset.sparkline,
                    "lastUpdated": now_label,
                }
            )
        )
    return refreshed


def evaluate_synced_alerts(
    refresh_remote: bool = True, force: bool = False
) -> CronEvaluateResponse:
    watchlist_raw, alerts_raw, _ = db.load_sync()
    if not alerts_raw:
        return CronEvaluateResponse(evaluated=0, triggered=0, delivered=0)

    assets = refresh_synced_assets(
        [SyncedAsset.model_validate(a) for a in watchlist_raw],
        refresh_remote=refresh_remote,
    )
    rules = [SyncedAlertRule.model_validate(r) for r in alerts_raw]
    triggered_ids: Set[str] = db.get_triggered_ids()

    need_news = any(r.active and r.sentimentFilter for r in rules)
    news: Optional[List[NewsItem]] = (
        news_svc.get_news([a.symbol for a in assets]) if need_news else None
    )

    asset_map: Dict[str, SyncedAsset] = {a.symbol.upper(): a for a in assets}
    triggered_at = "Aujourd'hui, " + time.strftime("%H:%M")

    updated_rules: List[SyncedAlertRule] = []
    details: List[CronTriggerDetail] = []
    evaluated = 0

    for rule in rules:
        if not rule.active:
            triggered_ids.discard(rule.id)
            updated_rules.append(rule)
            continue

        asset = asset_map.get(rule.symbol.upper())
        if not asset:
            updated_rules.append(rule)
            continue

        evaluated += 1
        matched, reason = check_alert_condition(rule, asset, news)
        if not matched:
            triggered_ids.discard(rule.id)
            updated_rules.append(rule)
            continue

        if rule.id not in triggered_ids or force:
            triggered_ids.add(rule.id)
            next_rule = rule.model_copy(
                update={
                    "triggeredCount": rule.triggeredCount + 1,
                    "lastTriggeredAt": triggered_at,
                }
            )
            updated_rules.append(next_rule)
            details.append(
                CronTriggerDetail(
                    ruleId=next_rule.id,
                    symbol=asset.symbol,
                    reason=reason,
                    triggeredAt=triggered_at,
                )
            )
        else:
            updated_rules.append(rule)

    db.update_alerts_after_eval(
        [r.model_dump() for r in updated_rules],
        triggered_ids,
        [a.model_dump() for a in assets],
    )

    delivered = 0
    if details and push_svc.enabled():
        if len(details) == 1:
            d = details[0]
            title = f"Pulse · Alerte {d.symbol}"
            body = d.reason
        else:
            title = f"Pulse · {len(details)} alertes déclenchées"
            body = " | ".join(f"{d.symbol} : {d.reason}" for d in details)
        delivered = push_svc.send(title, body)

    return CronEvaluateResponse(
        evaluated=evaluated,
        triggered=len(details),
        delivered=delivered,
        details=details,
    )
