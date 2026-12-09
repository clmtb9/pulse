import { WatchAsset, MarketNewsItem, InvestmentIdea, HorizonProfile, RiskTolerance } from '../types/trading';

export function computeRsi14(closes: number[], fallbackRsi: number): number {
  if (closes.length < 15) return fallbackRsi;
  let gains = 0;
  let losses = 0;
  const slice = closes.slice(-15);
  for (let i = 1; i < slice.length; i++) {
    const diff = slice[i] - slice[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  if (losses === 0) return 75;
  const avgGain = gains / 14;
  const avgLoss = losses / 14;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}

export async function refreshWatchlistPrices(assets: WatchAsset[]): Promise<{
  assets: WatchAsset[];
  liveConnected: boolean;
}> {
  let anyLive = false;

  const updated = await Promise.all(
    assets.map(async (asset) => {
      if (!asset.binanceSymbol) {
        return asset;
      }
      try {
        const res = await fetch(
          `https://api.binance.com/api/v3/ticker/24hr?symbol=${asset.binanceSymbol}`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (!res.ok) return asset;
        const data = await res.json();
        const price = Number(data.lastPrice);
        const pct = Number(data.priceChangePercent);
        if (!Number.isFinite(price) || price <= 0) return asset;

        anyLive = true;
        const nextSparkline = [...asset.sparkline.slice(1), Number(price.toFixed(2))];
        const nextRsi = computeRsi14(nextSparkline, asset.rsi14);
        const nowLabel = new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit'
        });

        return {
          ...asset,
          basePrice: Number(price.toFixed(2)),
          change24hPct: Number.isFinite(pct) ? Number(pct.toFixed(2)) : asset.change24hPct,
          rsi14: nextRsi,
          sparkline: nextSparkline,
          lastUpdated: `En direct · ${nowLabel}`
        };
      } catch {
        return asset;
      }
    })
  );

  return { assets: updated, liveConnected: anyLive };
}

export function generateHeuristicIdeaFromNews(
  news: MarketNewsItem,
  asset: WatchAsset,
  horizon: HorizonProfile,
  riskTolerance: RiskTolerance
): InvestmentIdea {
  const confidenceBase = Math.min(88, Math.max(58, Math.round(news.impactScore * 0.85)));
  const nowLabel = new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit'
  });

  return {
    id: `idea-${Date.now()}`,
    symbol: asset.symbol,
    assetName: asset.name,
    stance: news.sentiment,
    horizon,
    riskLevel: riskTolerance,
    confidencePct: confidenceBase,
    title: `Piste issue de l'actualité (${news.source}) sur ${asset.symbol}`,
    thesis: `${news.summary} Côté technique, l'actif affiche un RSI (14) de ${asset.rsi14.toFixed(1)} et une variation de ${asset.change24hPct >= 0 ? '+' : ''}${asset.change24hPct.toFixed(2)} %.`,
    invalidation:
      'Invalider le scénario si le prix franchit un seuil clé à contre-sens ou si la nouvelle est contredite par le marché.',
    triggerCondition:
      news.sentiment === 'haussier'
        ? 'Confirmation par maintien au-dessus du support immédiat.'
        : 'Observation de la réaction des volumes avant toute décision.',
    linkedNewsId: news.id,
    createdAt: `Aujourd'hui, ${nowLabel}`
  };
}

export async function analyzeNewsWithOptionalGemini(
  news: MarketNewsItem,
  asset: WatchAsset,
  horizon: HorizonProfile,
  riskTolerance: RiskTolerance,
  apiKey?: string
): Promise<InvestmentIdea> {
  if (!apiKey || !apiKey.trim()) {
    return generateHeuristicIdeaFromNews(news, asset, horizon, riskTolerance);
  }

  try {
    const prompt = [
      "Tu es un assistant d'analyse de marché. Produis une piste d'exploration objective (pas un ordre financier personnalisé).",
      `Actif: ${asset.symbol} (${asset.name}), prix: ${asset.basePrice}, var 24h: ${asset.change24hPct}%, RSI14: ${asset.rsi14}.`,
      `Actualité (${news.source}): ${news.title} — ${news.summary}`,
      `Profil: horizon=${horizon}, risque=${riskTolerance}.`,
      'Réponds UNIQUEMENT en JSON valide avec les clés: title, thesis, triggerCondition, invalidation, confidencePct (entier 50-90).'
    ].join('\n');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    if (!response.ok) {
      return generateHeuristicIdeaFromNews(news, asset, horizon, riskTolerance);
    }

    const json = await response.json();
    const rawText: string | undefined =
      json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return generateHeuristicIdeaFromNews(news, asset, horizon, riskTolerance);
    }

    const parsed = JSON.parse(rawText);
    const nowLabel = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });

    return {
      id: `idea-ai-${Date.now()}`,
      symbol: asset.symbol,
      assetName: asset.name,
      stance: news.sentiment,
      horizon,
      riskLevel: riskTolerance,
      confidencePct: Number(parsed.confidencePct) || 72,
      title: String(parsed.title || `Analyse IA — ${asset.symbol}`),
      thesis: String(parsed.thesis || news.summary),
      triggerCondition: String(parsed.triggerCondition || 'Validation technique à surveiller.'),
      invalidation: String(parsed.invalidation || 'Invalidation sur cassure de structure.'),
      linkedNewsId: news.id,
      createdAt: `Aujourd'hui, ${nowLabel}`
    };
  } catch {
    return generateHeuristicIdeaFromNews(news, asset, horizon, riskTolerance);
  }
}
