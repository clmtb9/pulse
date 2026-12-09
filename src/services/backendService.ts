import { WatchAsset, MarketNewsItem, InvestmentIdea, HorizonProfile, RiskTolerance } from '../types/trading';

const RAW_API_URL = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  ?.VITE_API_URL;
export const API_URL = RAW_API_URL ? RAW_API_URL.replace(/\/+$/, '') : '';
export const backendEnabled = API_URL.length > 0;

async function apiGet<T>(path: string): Promise<T | null> {
  if (!backendEnabled) return null;
  try {
    const res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface BackendQuote {
  symbol: string;
  price: number;
  change24hPct: number;
  rsi14: number | null;
  sparkline: number[];
}

export async function fetchBackendNews(symbols: string[]): Promise<MarketNewsItem[] | null> {
  const q = symbols.length ? `?symbols=${encodeURIComponent(symbols.join(','))}` : '';
  const data = await apiGet<MarketNewsItem[]>(`/api/news${q}`);
  return data && data.length > 0 ? data : null;
}

export async function mergeBackendQuotes(assets: WatchAsset[]): Promise<WatchAsset[]> {
  const targets = assets.filter((a) => !a.binanceSymbol);
  if (!backendEnabled || targets.length === 0) return assets;

  const quotes = await apiGet<BackendQuote[]>(
    `/api/quotes?symbols=${encodeURIComponent(targets.map((a) => a.symbol).join(','))}`
  );
  if (!quotes) return assets;

  const bySymbol = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));
  const nowLabel = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return assets.map((asset) => {
    const q = bySymbol.get(asset.symbol.toUpperCase());
    if (!q || asset.binanceSymbol) return asset;
    return {
      ...asset,
      basePrice: q.price,
      change24hPct: q.change24hPct,
      rsi14: q.rsi14 ?? asset.rsi14,
      sparkline: q.sparkline.length >= 2 ? q.sparkline : asset.sparkline,
      lastUpdated: `Backend · ${nowLabel}`
    };
  });
}

export async function fetchBackendIdeas(
  news: MarketNewsItem[],
  assets: WatchAsset[],
  horizon: HorizonProfile,
  riskTolerance: RiskTolerance
): Promise<InvestmentIdea[] | null> {
  if (!backendEnabled) return null;
  try {
    const res = await fetch(`${API_URL}/api/ideas/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        news: news.slice(0, 10),
        assets: assets.map((a) => ({
          symbol: a.symbol,
          name: a.name,
          basePrice: a.basePrice,
          change24hPct: a.change24hPct,
          rsi14: a.rsi14
        })),
        horizon,
        riskTolerance
      }),
      signal: AbortSignal.timeout(35000)
    });
    if (!res.ok) return null;
    return (await res.json()) as InvestmentIdea[];
  } catch {
    return null;
  }
}
