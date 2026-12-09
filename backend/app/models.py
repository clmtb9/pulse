from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Sentiment = Literal["haussier", "baissier", "neutre"]
Horizon = Literal["day", "swing", "long"]
Risk = Literal["prudent", "equilibre", "dynamique"]


class NewsItem(BaseModel):
    id: str
    title: str
    source: str
    publishedAt: str
    relatedSymbols: List[str]
    sentiment: Sentiment
    impactScore: int
    summary: str
    url: str


class Quote(BaseModel):
    symbol: str
    price: float
    change24hPct: float
    rsi14: Optional[float] = None
    sparkline: List[float]


class AssetIn(BaseModel):
    symbol: str
    name: str
    basePrice: float
    change24hPct: float = 0
    rsi14: float = 50


class IdeaBatchRequest(BaseModel):
    news: List[NewsItem] = Field(max_length=10)
    assets: List[AssetIn] = Field(max_length=30)
    horizon: Horizon = "swing"
    riskTolerance: Risk = "equilibre"


class Idea(BaseModel):
    id: str
    symbol: str
    assetName: str
    stance: Sentiment
    horizon: Horizon
    riskLevel: Risk
    confidencePct: int
    title: str
    thesis: str
    invalidation: str
    triggerCondition: str
    linkedNewsId: str
    createdAt: str


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscription(BaseModel):
    endpoint: str
    keys: PushKeys


class PushTestRequest(BaseModel):
    title: str = "Pulse"
    body: str = "Notification de test"
    endpoint: Optional[str] = None
