import { describe, expect, it, vi } from 'vitest';
import {
  computeRsi14,
  generateHeuristicIdeaFromNews,
  generateIdeaFromNews
} from './marketService';
import { InvestmentIdea, MarketNewsItem, WatchAsset } from '../types/trading';

const sampleAsset: WatchAsset = {
  id: 'btc',
  symbol: 'BTC/USDT',
  name: 'Bitcoin',
  category: 'crypto',
  basePrice: 96000,
  change24hPct: 2.4,
  rsi14: 61.2,
  sma20DistPct: 3.0,
  sparkline: [94000, 96000],
  lastUpdated: 'x'
};

const sampleNews: MarketNewsItem = {
  id: 'n1',
  title: 'Flux positifs ETF',
  source: 'Desk',
  publishedAt: 'Il y a 10 min',
  relatedSymbols: ['BTC/USDT'],
  sentiment: 'haussier',
  impactScore: 80,
  summary: 'Entrées nettes soutenues.',
  url: 'https://example.com'
};

describe('marketService', () => {
  it('computes RSI14 or returns fallback when < 15 closes', () => {
    expect(computeRsi14([100, 102, 101], 54.5)).toBe(54.5);
    const rising = Array.from({ length: 16 }, (_, i) => 100 + i);
    expect(computeRsi14(rising, 50)).toBe(75);
  });

  it('uses backend /api/ideas/batch result when backend is enabled and reachable', async () => {
    const remoteIdea: InvestmentIdea = {
      id: 'idea-ai-n1-BTC/USDT',
      symbol: 'BTC/USDT',
      assetName: 'Bitcoin',
      stance: 'haussier',
      horizon: 'swing',
      riskLevel: 'equilibre',
      confidencePct: 78,
      title: 'Scénario serveur Gemini',
      thesis: 'Thèse serveur.',
      triggerCondition: 'Maintien support.',
      invalidation: 'Cassure creux.',
      linkedNewsId: 'n1',
      createdAt: "Aujourd'hui, 21:00"
    };
    const fakeFetcher = vi.fn().mockResolvedValue([remoteIdea]);

    const res = await generateIdeaFromNews(
      sampleNews,
      sampleAsset,
      'swing',
      'equilibre',
      fakeFetcher,
      true
    );
    expect(fakeFetcher).toHaveBeenCalledOnce();
    expect(res.title).toBe('Scénario serveur Gemini');
    expect(res.id.startsWith('idea-ai-n1-BTC/USDT-')).toBe(true);
  });

  it('falls back to local heuristic when backend is unreachable or disabled', async () => {
    const failingFetcher = vi.fn().mockResolvedValue(null);
    const res = await generateIdeaFromNews(
      sampleNews,
      sampleAsset,
      'long',
      'prudent',
      failingFetcher,
      true
    );
    expect(failingFetcher).toHaveBeenCalledOnce();
    expect(res.symbol).toBe('BTC/USDT');
    expect(res.horizon).toBe('long');
    expect(res.riskLevel).toBe('prudent');
    expect(res.triggerCondition.length).toBeGreaterThan(5);
    expect(res.invalidation.length).toBeGreaterThan(5);

    const localOnly = generateHeuristicIdeaFromNews(
      sampleNews,
      sampleAsset,
      'day',
      'dynamique'
    );
    expect(localOnly.horizon).toBe('day');
    expect(localOnly.riskLevel).toBe('dynamique');
  });
});
