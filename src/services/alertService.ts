import {
  AlertConditionKind,
  MarketNewsItem,
  SmartAlertRule,
  WatchAsset
} from '../types/trading';

export interface AlertRuleInput {
  symbol: string;
  conditionLabel: string;
  rsiThreshold?: number;
  rsiOperator?: 'gt' | 'lt';
  targetPrice?: number;
  targetPriceOperator?: 'gte' | 'lte';
}

export function inferConditionKind(rule: SmartAlertRule): {
  kind: AlertConditionKind;
  threshold: string;
} {
  if (typeof rule.targetPrice === 'number' && Number.isFinite(rule.targetPrice)) {
    const op = resolvePriceOperator(rule);
    return {
      kind: op === 'lte' ? 'price_lte' : 'price_gte',
      threshold: String(rule.targetPrice)
    };
  }
  const op = resolveRsiOperator(rule);
  return {
    kind: op === 'lt' ? 'rsi_lt' : 'rsi_gt',
    threshold: String(rule.rsiThreshold ?? 70)
  };
}

export function buildAlertRuleInput(
  symbol: string,
  kind: AlertConditionKind,
  threshold: number,
  customLabel?: string
): AlertRuleInput {
  const formattedThreshold = threshold.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const defaultLabels: Record<AlertConditionKind, string> = {
    rsi_gt: `RSI (14) > ${formattedThreshold}`,
    rsi_lt: `RSI (14) < ${formattedThreshold}`,
    price_gte: `Prix ≥ ${formattedThreshold}`,
    price_lte: `Prix ≤ ${formattedThreshold}`
  };
  const conditionLabel = customLabel?.trim() || defaultLabels[kind];

  if (kind === 'rsi_gt' || kind === 'rsi_lt') {
    return {
      symbol,
      conditionLabel,
      rsiThreshold: threshold,
      rsiOperator: kind === 'rsi_gt' ? 'gt' : 'lt'
    };
  }

  return {
    symbol,
    conditionLabel,
    targetPrice: threshold,
    targetPriceOperator: kind === 'price_gte' ? 'gte' : 'lte'
  };
}

export interface AlertTriggerEvent {
  rule: SmartAlertRule;
  asset: WatchAsset;
  reason: string;
  triggeredAt: string;
}

export type BrowserNotificationState = NotificationPermission | 'unsupported';

export function resolveRsiOperator(rule: SmartAlertRule): 'gt' | 'lt' {
  if (rule.rsiOperator === 'gt' || rule.rsiOperator === 'lt') {
    return rule.rsiOperator;
  }
  const label = rule.conditionLabel;
  if (/<|sous|inf[eé]rieur|survente/i.test(label)) return 'lt';
  if (/>|au-dessus|sup[eé]rieur|surachat/i.test(label)) return 'gt';
  return (rule.rsiThreshold ?? 50) <= 45 ? 'lt' : 'gt';
}

export function resolvePriceOperator(rule: SmartAlertRule): 'gte' | 'lte' {
  if (rule.targetPriceOperator === 'gte' || rule.targetPriceOperator === 'lte') {
    return rule.targetPriceOperator;
  }
  const label = rule.conditionLabel;
  if (/<|sous|inf[eé]rieur|≤/i.test(label)) return 'lte';
  return 'gte';
}

export function matchesSentimentFilter(
  rule: SmartAlertRule,
  asset: WatchAsset,
  news?: MarketNewsItem[]
): boolean {
  // Backward compatible: no filter, or no news context provided -> filter ignored.
  if (!rule.sentimentFilter || news === undefined) return true;
  const symbol = asset.symbol.toUpperCase();
  return news.some(
    (n) =>
      n.sentiment === rule.sentimentFilter &&
      n.relatedSymbols.some((s) => s.toUpperCase() === symbol)
  );
}

export function checkAlertCondition(
  rule: SmartAlertRule,
  asset: WatchAsset,
  news?: MarketNewsItem[]
): { matched: boolean; reason: string } {
  const hasRsi = typeof rule.rsiThreshold === 'number' && Number.isFinite(rule.rsiThreshold);
  const hasPrice = typeof rule.targetPrice === 'number' && Number.isFinite(rule.targetPrice);

  if (!hasRsi && !hasPrice) {
    return { matched: false, reason: '' };
  }

  const reasons: string[] = [];

  if (hasRsi && rule.rsiThreshold !== undefined) {
    const op = resolveRsiOperator(rule);
    const ok = op === 'gt' ? asset.rsi14 > rule.rsiThreshold : asset.rsi14 < rule.rsiThreshold;
    if (!ok) return { matched: false, reason: '' };
    reasons.push(
      `RSI(14) ${asset.rsi14.toFixed(1)} ${op === 'gt' ? '>' : '<'} ${rule.rsiThreshold}`
    );
  }

  if (hasPrice && rule.targetPrice !== undefined) {
    const op = resolvePriceOperator(rule);
    const ok = op === 'gte' ? asset.basePrice >= rule.targetPrice : asset.basePrice <= rule.targetPrice;
    if (!ok) return { matched: false, reason: '' };
    const formattedPrice = asset.basePrice.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    const formattedTarget = rule.targetPrice.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    reasons.push(`Prix ${formattedPrice} ${op === 'gte' ? '≥' : '≤'} ${formattedTarget}`);
  }

  if (!matchesSentimentFilter(rule, asset, news)) {
    return { matched: false, reason: '' };
  }
  if (rule.sentimentFilter && news !== undefined) {
    reasons.push(`actualité ${rule.sentimentFilter}`);
  }

  return { matched: true, reason: reasons.join(' · ') };
}

export function evaluateAlerts(
  alerts: SmartAlertRule[],
  assets: WatchAsset[],
  activeTriggeredIds: Set<string>,
  options?: { force?: boolean; news?: MarketNewsItem[] }
): { updatedAlerts: SmartAlertRule[]; triggered: AlertTriggerEvent[] } {
  const nowLabel = new Date().toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit'
  });
  const triggeredAt = `Aujourd'hui, ${nowLabel}`;
  const triggered: AlertTriggerEvent[] = [];

  const assetMap = new Map<string, WatchAsset>();
  for (const asset of assets) {
    assetMap.set(asset.symbol.toUpperCase(), asset);
  }

  const updatedAlerts = alerts.map((rule) => {
    if (!rule.active) {
      activeTriggeredIds.delete(rule.id);
      return rule;
    }

    const asset = assetMap.get(rule.symbol.toUpperCase());
    if (!asset) return rule;

    const { matched, reason } = checkAlertCondition(rule, asset, options?.news);
    if (!matched) {
      activeTriggeredIds.delete(rule.id);
      return rule;
    }

    if (!activeTriggeredIds.has(rule.id) || options?.force) {
      activeTriggeredIds.add(rule.id);
      const updatedRule: SmartAlertRule = {
        ...rule,
        triggeredCount: rule.triggeredCount + 1,
        lastTriggeredAt: triggeredAt
      };
      triggered.push({
        rule: updatedRule,
        asset,
        reason,
        triggeredAt
      });
      return updatedRule;
    }

    return rule;
  });

  return { updatedAlerts, triggered };
}

export function getNotificationPermission(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function dispatchAlertNotifications(
  events: AlertTriggerEvent[],
  alertsEnabled: boolean
): void {
  if (!alertsEnabled || events.length === 0) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title =
    events.length === 1
      ? `Pulse · Alerte ${events[0].asset.symbol}`
      : `Pulse · ${events.length} alertes déclenchées`;

  const body =
    events.length === 1
      ? `${events[0].reason} (${events[0].rule.conditionLabel})`
      : events.map((ev) => `${ev.asset.symbol} : ${ev.reason}`).join(' | ');

  const icon =
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href || 'icons/icon-192.svg';

  try {
    new Notification(title, {
      body,
      icon,
      tag: events.length === 1 ? `pulse-alert-${events[0].rule.id}` : 'pulse-alerts-batch'
    });
  } catch {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon,
            tag: events.length === 1 ? `pulse-alert-${events[0].rule.id}` : 'pulse-alerts-batch'
          })
        )
        .catch(() => {});
    }
  }
}
