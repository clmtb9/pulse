from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Sentiment = Literal["haussier", "baissier", "neutre"]
Horizon = Literal["day", "swing", "long"]
Risk = Literal["prudent", "equilibre", "dynamique"]
AssetCategory = Literal["crypto", "actions", "indices"]
RsiOp = Literal["gt", "lt"]
PriceOp = Literal["gte", "lte"]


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
    publishedTs: float = Field(default=0.0, exclude=True)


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


class PushUnsubscribeRequest(BaseModel):
    endpoint: str


class PushTestRequest(BaseModel):
    title: str = "Pulse"
    body: str = "Notification de test"
    endpoint: Optional[str] = None


class SyncedAsset(BaseModel):
    id: str
    symbol: str
    name: str
    category: AssetCategory = "actions"
    binanceSymbol: Optional[str] = None
    basePrice: float
    change24hPct: float = 0.0
    rsi14: float = 50.0
    sma20DistPct: float = 0.0
    sparkline: List[float] = Field(default_factory=list)
    lastUpdated: str = ""


class SyncedAlertRule(BaseModel):
    id: str
    symbol: str
    conditionLabel: str
    targetPrice: Optional[float] = None
    targetPriceOperator: Optional[PriceOp] = None
    rsiThreshold: Optional[float] = None
    rsiOperator: Optional[RsiOp] = None
    sentimentFilter: Optional[Sentiment] = None
    active: bool = True
    triggeredCount: int = 0
    lastTriggeredAt: Optional[str] = None


class SyncPayload(BaseModel):
    watchlist: List[SyncedAsset] = Field(default_factory=list, max_length=100)
    alerts: List[SyncedAlertRule] = Field(default_factory=list, max_length=100)


class SyncStateResponse(BaseModel):
    watchlist: List[SyncedAsset]
    alerts: List[SyncedAlertRule]
    updatedAt: Optional[float] = None


class CronTriggerDetail(BaseModel):
    ruleId: str
    symbol: str
    reason: str
    triggeredAt: str


class CronEvaluateResponse(BaseModel):
    evaluated: int
    triggered: int
    delivered: int
    details: List[CronTriggerDetail] = Field(default_factory=list)
