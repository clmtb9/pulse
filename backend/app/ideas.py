import json
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx

from . import config
from .models import AssetIn, Idea, IdeaBatchRequest, NewsItem


def _now_label() -> str:
    return "Aujourd'hui, " + time.strftime("%H:%M")


def _pick_asset(news: NewsItem, assets: List[AssetIn]) -> Optional[AssetIn]:
    for a in assets:
        if a.symbol in news.relatedSymbols:
            return a
    return assets[0] if assets else None


def _heuristic(news: NewsItem, asset: AssetIn, req: IdeaBatchRequest) -> Idea:
    conf = min(88, max(58, round(news.impactScore * 0.85)))
    sign = "+" if asset.change24hPct >= 0 else ""
    return Idea(
        id=f"idea-srv-{news.id}-{asset.symbol}",
        symbol=asset.symbol,
        assetName=asset.name,
        stance=news.sentiment,
        horizon=req.horizon,
        riskLevel=req.riskTolerance,
        confidencePct=conf,
        title=f"Piste issue de l'actualité ({news.source}) sur {asset.symbol}",
        thesis=(
            f"{news.summary} RSI (14) à {asset.rsi14:.1f}, "
            f"variation {sign}{asset.change24hPct:.2f} %."
        ),
        invalidation=(
            "Invalider si le prix franchit un seuil clé à contre-sens "
            "ou si la nouvelle est contredite par le marché."
        ),
        triggerCondition=(
            "Confirmation par maintien au-dessus du support immédiat."
            if news.sentiment == "haussier"
            else "Observation de la réaction des volumes avant toute décision."
        ),
        linkedNewsId=news.id,
        createdAt=_now_label(),
    )


def _prompt(req: IdeaBatchRequest, pairs: List[Tuple[NewsItem, AssetIn]]) -> str:
    lines = [
        "Tu es un assistant d'analyse de marché. Produis des pistes d'exploration objectives "
        "(jamais un ordre d'achat/vente personnalisé).",
        f"Profil: horizon={req.horizon}, risque={req.riskTolerance}.",
        "Pour chaque couple (index i), réponds avec un objet JSON: "
        "{i, title, thesis, triggerCondition, invalidation, confidencePct (50-90)}.",
        "Réponds UNIQUEMENT par un tableau JSON valide.",
    ]
    for i, (n, a) in enumerate(pairs):
        lines.append(
            f"[{i}] Actif {a.symbol} ({a.name}) prix={a.basePrice} "
            f"var24h={a.change24hPct}% RSI14={a.rsi14}. "
            f"News ({n.source}): {n.title} — {n.summary}"
        )
    return "\n".join(lines)


def _gemini(prompt: str) -> Optional[List[Any]]:
    if not config.GEMINI_API_KEY:
        return None
    try:
        r = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{config.GEMINI_MODEL}:generateContent",
            headers={"x-goog-api-key": config.GEMINI_API_KEY},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json"},
            },
            timeout=30,
        )
        r.raise_for_status()
        text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
        data = json.loads(text)
        return data if isinstance(data, list) else None
    except Exception:
        return None


def generate_ideas(req: IdeaBatchRequest) -> List[Idea]:
    pairs: List[Tuple[NewsItem, AssetIn]] = []
    for n in req.news:
        a = _pick_asset(n, req.assets)
        if a:
            pairs.append((n, a))
    if not pairs:
        return []

    ai = _gemini(_prompt(req, pairs)) or []
    by_index: Dict[int, Dict[str, Any]] = {
        int(x.get("i", -1)): x for x in ai if isinstance(x, dict)
    }

    ideas: List[Idea] = []
    for i, (n, a) in enumerate(pairs):
        base = _heuristic(n, a, req)
        g = by_index.get(i)
        if g:
            try:
                base = base.model_copy(
                    update={
                        "id": f"idea-ai-{n.id}-{a.symbol}",
                        "title": str(g.get("title") or base.title),
                        "thesis": str(g.get("thesis") or base.thesis),
                        "triggerCondition": str(
                            g.get("triggerCondition") or base.triggerCondition
                        ),
                        "invalidation": str(g.get("invalidation") or base.invalidation),
                        "confidencePct": max(
                            50, min(90, int(g.get("confidencePct") or base.confidencePct))
                        ),
                    }
                )
            except (TypeError, ValueError):
                pass
        ideas.append(base)
    return ideas
