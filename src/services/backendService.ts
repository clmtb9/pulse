import {
  WatchAsset,
  MarketNewsItem,
  InvestmentIdea,
  HorizonProfile,
  RiskTolerance,
  SmartAlertRule
} from '../types/trading';

const RAW_API_URL = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  ?.VITE_API_URL;
export const API_URL = RAW_API_URL ? RAW_API_URL.replace(/\/+$/, '') : '';
export const backendEnabled = API_URL.length > 0;

function buildHeaders(apiKey?: string, withJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  if (apiKey && apiKey.trim()) headers['X-API-Key'] = apiKey.trim();
  return headers;
}

async function apiGet<T>(path: string, apiKey?: string): Promise<T | null> {
  if (!backendEnabled) return null;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      headers: buildHeaders(apiKey),
      signal: AbortSignal.timeout(8000)
    });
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
      headers: buildHeaders(undefined, true),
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

export async function fetchVapidPublicKey(): Promise<string | null> {
  const res = await apiGet<{ publicKey?: string }>('/api/push/vapid-public-key');
  return res?.publicKey || null;
}

export async function registerPushOnBackend(
  sub: PushSubscriptionJSON,
  apiKey?: string
): Promise<{ ok: boolean; status?: number }> {
  if (!backendEnabled || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return { ok: false };
  }
  try {
    const res = await fetch(`${API_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: buildHeaders(apiKey, true),
      body: JSON.stringify({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }
      }),
      signal: AbortSignal.timeout(8000)
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function unregisterPushOnBackend(
  endpoint: string,
  apiKey?: string
): Promise<boolean> {
  if (!backendEnabled || !endpoint) return false;
  try {
    const res = await fetch(`${API_URL}/api/push/unsubscribe`, {
      method: 'POST',
      headers: buildHeaders(apiKey, true),
      body: JSON.stringify({ endpoint }),
      signal: AbortSignal.timeout(8000)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendTestPushOnBackend(
  endpoint?: string,
  apiKey?: string
): Promise<boolean> {
  if (!backendEnabled) return false;
  try {
    const res = await fetch(`${API_URL}/api/push/test`, {
      method: 'POST',
      headers: buildHeaders(apiKey, true),
      body: JSON.stringify({
        title: 'Pulse · Test Web Push',
        body: 'Abonnement multi-appareils opérationnel.',
        endpoint
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { delivered?: number };
    return (data.delivered ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function syncStateToBackend(
  watchlist: WatchAsset[],
  alerts: SmartAlertRule[],
  apiKey?: string
): Promise<boolean> {
  if (!backendEnabled) return false;
  try {
    const res = await fetch(`${API_URL}/api/sync`, {
      method: 'PUT',
      headers: buildHeaders(apiKey, true),
      body: JSON.stringify({ watchlist, alerts }),
      signal: AbortSignal.timeout(8000)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchSyncedAlertsFromBackend(
  apiKey?: string
): Promise<SmartAlertRule[] | null> {
  const res = await apiGet<{ alerts?: SmartAlertRule[] }>('/api/sync', apiKey);
  return res?.alerts ?? null;
}
