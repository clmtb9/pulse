import { describe, expect, it } from 'vitest';
import {
  buildAlertRuleInput,
  checkAlertCondition,
  evaluateAlerts,
  inferConditionKind,
  matchesSentimentFilter,
  resolvePriceOperator,
  resolveRsiOperator
} from './alertService';
import { MarketNewsItem, SmartAlertRule, WatchAsset } from '../types/trading';

const asset = (over: Partial<WatchAsset> = {}): WatchAsset => ({
  id: 'btc',
  symbol: 'BTC/USDT',
  name: 'Bitcoin',
  category: 'crypto',
  basePrice: 100,
  change24hPct: 0,
  rsi14: 50,
  sma20DistPct: 0,
  sparkline: [1, 2],
  lastUpdated: 'x',
  ...over
});

const rule = (over: Partial<SmartAlertRule> = {}): SmartAlertRule => ({
  id: 'r1',
  symbol: 'BTC/USDT',
  conditionLabel: 'test',
  active: true,
  triggeredCount: 0,
  ...over
});

const newsItem = (over: Partial<MarketNewsItem> = {}): MarketNewsItem => ({
  id: 'n1',
  title: 't',
  source: 's',
  publishedAt: 'x',
  relatedSymbols: ['BTC/USDT'],
  sentiment: 'haussier',
  impactScore: 80,
  summary: 's',
  url: 'u',
  ...over
});

describe('operators', () => {
  it('uses explicit operators', () => {
    expect(resolveRsiOperator(rule({ rsiOperator: 'lt', rsiThreshold: 80 }))).toBe('lt');
    expect(resolvePriceOperator(rule({ targetPriceOperator: 'lte' }))).toBe('lte');
  });

  it('infers legacy operators from label', () => {
    expect(resolveRsiOperator(rule({ conditionLabel: 'RSI (14) < 55', rsiThreshold: 55 }))).toBe('lt');
    expect(resolveRsiOperator(rule({ conditionLabel: 'RSI (14) > 70', rsiThreshold: 70 }))).toBe('gt');
    expect(resolvePriceOperator(rule({ conditionLabel: 'Prix \u2264 10' }))).toBe('lte');
    expect(resolvePriceOperator(rule({ conditionLabel: 'Prix \u2265 10' }))).toBe('gte');
  });

  it('falls back on threshold when label is ambiguous', () => {
    expect(resolveRsiOperator(rule({ conditionLabel: 'x', rsiThreshold: 30 }))).toBe('lt');
    expect(resolveRsiOperator(rule({ conditionLabel: 'x', rsiThreshold: 70 }))).toBe('gt');
  });
});

describe('checkAlertCondition', () => {
  it('matches RSI above / below', () => {
    const r = rule({ rsiThreshold: 70, rsiOperator: 'gt' });
    expect(checkAlertCondition(r, asset({ rsi14: 71 })).matched).toBe(true);
    expect(checkAlertCondition(r, asset({ rsi14: 70 })).matched).toBe(false);
    const l = rule({ rsiThreshold: 30, rsiOperator: 'lt' });
    expect(checkAlertCondition(l, asset({ rsi14: 29 })).matched).toBe(true);
    expect(checkAlertCondition(l, asset({ rsi14: 30 })).matched).toBe(false);
  });

  it('matches price gte / lte (inclusive)', () => {
    const g = rule({ targetPrice: 100, targetPriceOperator: 'gte' });
    expect(checkAlertCondition(g, asset({ basePrice: 100 })).matched).toBe(true);
    expect(checkAlertCondition(g, asset({ basePrice: 99.9 })).matched).toBe(false);
    const l = rule({ targetPrice: 100, targetPriceOperator: 'lte' });
    expect(checkAlertCondition(l, asset({ basePrice: 100 })).matched).toBe(true);
    expect(checkAlertCondition(l, asset({ basePrice: 100.1 })).matched).toBe(false);
  });

  it('requires both RSI and price when both set', () => {
    const r = rule({ rsiThreshold: 60, rsiOperator: 'gt', targetPrice: 100, targetPriceOperator: 'gte' });
    expect(checkAlertCondition(r, asset({ rsi14: 70, basePrice: 120 })).matched).toBe(true);
    expect(checkAlertCondition(r, asset({ rsi14: 70, basePrice: 90 })).matched).toBe(false);
    expect(checkAlertCondition(r, asset({ rsi14: 50, basePrice: 120 })).matched).toBe(false);
  });

  it('never matches without thresholds or with non-finite thresholds', () => {
    expect(checkAlertCondition(rule(), asset()).matched).toBe(false);
    expect(checkAlertCondition(rule({ rsiThreshold: NaN }), asset()).matched).toBe(false);
  });
});

describe('sentimentFilter', () => {
  const r = rule({ rsiThreshold: 50, rsiOperator: 'gt', sentimentFilter: 'haussier' });

  it('is ignored when no filter or no news context (backward compatible)', () => {
    expect(matchesSentimentFilter(rule(), asset(), [])).toBe(true);
    expect(matchesSentimentFilter(r, asset(), undefined)).toBe(true);
    expect(checkAlertCondition(r, asset({ rsi14: 60 })).matched).toBe(true);
  });

  it('requires a related news with the same sentiment', () => {
    const a = asset({ rsi14: 60 });
    expect(checkAlertCondition(r, a, [newsItem()]).matched).toBe(true);
    expect(checkAlertCondition(r, a, [newsItem({ sentiment: 'baissier' })]).matched).toBe(false);
    expect(checkAlertCondition(r, a, [newsItem({ relatedSymbols: ['NVDA'] })]).matched).toBe(false);
    expect(checkAlertCondition(r, a, []).matched).toBe(false);
  });

  it('matches symbols case-insensitively', () => {
    expect(
      matchesSentimentFilter(r, asset(), [newsItem({ relatedSymbols: ['btc/usdt'] })])
    ).toBe(true);
  });
});

describe('evaluateAlerts', () => {
  const hot = asset({ rsi14: 80 });
  const rules = (): SmartAlertRule[] => [rule({ rsiThreshold: 70, rsiOperator: 'gt' })];

  it('triggers once then stays silent while condition holds (hysteresis)', () => {
    const active = new Set<string>();
    const first = evaluateAlerts(rules(), [hot], active);
    expect(first.triggered).toHaveLength(1);
    expect(first.updatedAlerts[0].triggeredCount).toBe(1);
    expect(first.updatedAlerts[0].lastTriggeredAt).toBeTruthy();

    const second = evaluateAlerts(first.updatedAlerts, [hot], active);
    expect(second.triggered).toHaveLength(0);
    expect(second.updatedAlerts[0].triggeredCount).toBe(1);
  });

  it('re-arms after condition clears', () => {
    const active = new Set<string>();
    const first = evaluateAlerts(rules(), [hot], active);
    const cooled = evaluateAlerts(first.updatedAlerts, [asset({ rsi14: 40 })], active);
    expect(cooled.triggered).toHaveLength(0);
    expect(active.has('r1')).toBe(false);
    const again = evaluateAlerts(cooled.updatedAlerts, [hot], active);
    expect(again.triggered).toHaveLength(1);
    expect(again.updatedAlerts[0].triggeredCount).toBe(2);
  });

  it('force re-triggers while condition holds', () => {
    const active = new Set<string>();
    const first = evaluateAlerts(rules(), [hot], active);
    const forced = evaluateAlerts(first.updatedAlerts, [hot], active, { force: true });
    expect(forced.triggered).toHaveLength(1);
  });

  it('ignores paused rules and clears their state', () => {
    const active = new Set<string>(['r1']);
    const res = evaluateAlerts([rule({ active: false, rsiThreshold: 70, rsiOperator: 'gt' })], [hot], active);
    expect(res.triggered).toHaveLength(0);
    expect(active.has('r1')).toBe(false);
  });

  it('ignores rules whose asset is missing and matches symbol case-insensitively', () => {
    const missing = evaluateAlerts([rule({ symbol: 'ZZZ', rsiThreshold: 70, rsiOperator: 'gt' })], [hot], new Set());
    expect(missing.triggered).toHaveLength(0);
    const ci = evaluateAlerts([rule({ symbol: 'btc/usdt', rsiThreshold: 70, rsiOperator: 'gt' })], [hot], new Set());
    expect(ci.triggered).toHaveLength(1);
  });

  it('does not mutate input rules', () => {
    const input = rules();
    evaluateAlerts(input, [hot], new Set());
    expect(input[0].triggeredCount).toBe(0);
  });

  it('applies sentimentFilter through options.news', () => {
    const filtered = [rule({ rsiThreshold: 70, rsiOperator: 'gt', sentimentFilter: 'haussier' })];
    expect(evaluateAlerts(filtered, [hot], new Set(), { news: [] }).triggered).toHaveLength(0);
    expect(evaluateAlerts(filtered, [hot], new Set(), { news: [newsItem()] }).triggered).toHaveLength(1);
    expect(evaluateAlerts(filtered, [hot], new Set()).triggered).toHaveLength(1);
  });
});

describe('rule builders', () => {
  it('builds RSI and price inputs with default labels', () => {
    const rsi = buildAlertRuleInput('BTC/USDT', 'rsi_lt', 30);
    expect(rsi).toMatchObject({ rsiThreshold: 30, rsiOperator: 'lt' });
    expect(rsi.conditionLabel).toContain('RSI (14) <');
    const price = buildAlertRuleInput('BTC/USDT', 'price_gte', 100, '  Mon seuil ');
    expect(price).toMatchObject({ targetPrice: 100, targetPriceOperator: 'gte', conditionLabel: 'Mon seuil' });
  });

  it('round-trips through inferConditionKind', () => {
    const r = rule({ targetPrice: 50, targetPriceOperator: 'lte' });
    expect(inferConditionKind(r)).toEqual({ kind: 'price_lte', threshold: '50' });
    expect(inferConditionKind(rule({ rsiThreshold: 30, rsiOperator: 'lt' }))).toEqual({
      kind: 'rsi_lt',
      threshold: '30'
    });
  });
});
