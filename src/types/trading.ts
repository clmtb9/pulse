export type AssetCategory = 'crypto' | 'actions' | 'indices';
export type SentimentLabel = 'haussier' | 'baissier' | 'neutre';
export type HorizonProfile = 'day' | 'swing' | 'long';
export type RiskTolerance = 'prudent' | 'equilibre' | 'dynamique';
export type TabId = 'briefing' | 'pistes' | 'watchlist' | 'alertes';

export interface WatchAsset {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  binanceSymbol?: string;
  basePrice: number;
  change24hPct: number;
  rsi14: number;
  sma20DistPct: number;
  sparkline: number[];
  lastUpdated: string;
}

export interface MarketNewsItem {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  relatedSymbols: string[];
  sentiment: SentimentLabel;
  impactScore: number;
  summary: string;
  url: string;
}

export interface InvestmentIdea {
  id: string;
  symbol: string;
  assetName: string;
  stance: SentimentLabel;
  horizon: HorizonProfile;
  riskLevel: RiskTolerance;
  confidencePct: number;
  title: string;
  thesis: string;
  invalidation: string;
  triggerCondition: string;
  linkedNewsId: string;
  createdAt: string;
}

export type AlertConditionKind = 'rsi_gt' | 'rsi_lt' | 'price_gte' | 'price_lte';

export interface SmartAlertRule {
  id: string;
  symbol: string;
  conditionLabel: string;
  targetPrice?: number;
  targetPriceOperator?: 'gte' | 'lte';
  rsiThreshold?: number;
  rsiOperator?: 'gt' | 'lt';
  sentimentFilter?: SentimentLabel;
  active: boolean;
  triggeredCount: number;
  lastTriggeredAt?: string;
}

export interface UserPreferences {
  horizon: HorizonProfile;
  riskTolerance: RiskTolerance;
  themeMode: 'system' | 'dark' | 'light';
  alertsEnabled: boolean;
  geminiApiKey?: string;
  apiSecretKey?: string;
}
