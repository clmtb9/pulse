import { useEffect, useState, useCallback, useRef } from 'react';
import {
  TabId,
  WatchAsset,
  MarketNewsItem,
  InvestmentIdea,
  SmartAlertRule,
  UserPreferences,
  AssetCategory
} from './types/trading';
import {
  INITIAL_WATCHLIST,
  INITIAL_NEWS,
  INITIAL_IDEAS,
  INITIAL_ALERTS
} from './data/mockMarketData';
import { useLocalStorage } from './hooks/useLocalStorage';
import {
  computeRsi14,
  refreshWatchlistPrices,
  generateIdeaFromNews
} from './services/marketService';
import {
  backendEnabled,
  fetchBackendNews,
  fetchSyncedAlertsFromBackend,
  mergeBackendQuotes,
  syncStateToBackend
} from './services/backendService';
import {
  detectWebPushState,
  subscribeDeviceToWebPush,
  triggerDeviceTestPush,
  unsubscribeDeviceFromWebPush,
  WebPushState
} from './services/pushService';
import {
  AlertRuleInput,
  BrowserNotificationState,
  dispatchAlertNotifications,
  evaluateAlerts,
  getNotificationPermission,
  requestNotificationPermission
} from './services/alertService';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { BriefingView } from './components/BriefingView';
import { IdeasView, IdeaUpdateInput } from './components/IdeasView';
import { WatchlistView } from './components/WatchlistView';
import { AlertsView } from './components/AlertsView';
import { SettingsModal } from './components/SettingsModal';

const DEFAULT_PREFS: UserPreferences = {
  horizon: 'swing',
  riskTolerance: 'equilibre',
  themeMode: 'dark',
  alertsEnabled: true
};

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('briefing');
  const [watchlist, setWatchlist] = useLocalStorage<WatchAsset[]>(
    'pulse_watchlist_v1',
    INITIAL_WATCHLIST
  );
  const [news, setNews] = useLocalStorage<MarketNewsItem[]>('pulse_news_v1', INITIAL_NEWS);
  const [ideas, setIdeas] = useLocalStorage<InvestmentIdea[]>('pulse_ideas_v1', INITIAL_IDEAS);
  const [alerts, setAlerts] = useLocalStorage<SmartAlertRule[]>(
    'pulse_alerts_v1',
    INITIAL_ALERTS
  );
  const [prefs, setPrefs] = useLocalStorage<UserPreferences>('pulse_prefs_v1', DEFAULT_PREFS);

  const [liveConnected, setLiveConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [alertPreselectedSymbol, setAlertPreselectedSymbol] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<BrowserNotificationState>(
    () => getNotificationPermission()
  );
  const [webPushState, setWebPushState] = useState<WebPushState>('unsubscribed');
  const [webPushEndpoint, setWebPushEndpoint] = useState<string | undefined>(undefined);
  const [webPushBusy, setWebPushBusy] = useState(false);

  const activeTriggeredIdsRef = useRef<Set<string>>(new Set());
  const alertsRef = useRef(alerts);
  const prefsRef = useRef(prefs);
  const watchlistRef = useRef(watchlist);
  const newsRef = useRef(news);

  useEffect(() => {
    newsRef.current = news;
  }, [news]);

  useEffect(() => {
    detectWebPushState().then((res) => {
      setWebPushState(res.state);
      setWebPushEndpoint(res.endpoint);
    });
  }, []);

  useEffect(() => {
    if (!backendEnabled) return;
    fetchSyncedAlertsFromBackend(prefsRef.current.apiSecretKey).then((remoteAlerts) => {
      if (!remoteAlerts || remoteAlerts.length === 0) return;
      const remoteById = new Map(remoteAlerts.map((r) => [r.id, r]));
      setAlerts((prev) =>
        prev.map((local) => {
          const remote = remoteById.get(local.id);
          if (!remote || remote.triggeredCount <= local.triggeredCount) return local;
          return {
            ...local,
            triggeredCount: remote.triggeredCount,
            lastTriggeredAt: remote.lastTriggeredAt ?? local.lastTriggeredAt
          };
        })
      );
    });
  }, [setAlerts]);

  useEffect(() => {
    if (!backendEnabled) return;
    const t = window.setTimeout(() => {
      syncStateToBackend(watchlist, alerts, prefs.apiSecretKey);
    }, 600);
    return () => window.clearTimeout(t);
  }, [watchlist, alerts, prefs.apiSecretKey]);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const raw = prefs as unknown as Record<string, unknown>;
    if ('geminiApiKey' in raw) {
      const cleaned: UserPreferences = {
        horizon: prefs.horizon,
        riskTolerance: prefs.riskTolerance,
        themeMode: prefs.themeMode,
        alertsEnabled: prefs.alertsEnabled,
        ...(prefs.apiSecretKey ? { apiSecretKey: prefs.apiSecretKey } : {})
      };
      setPrefs(cleaned);
    }
  }, [prefs, setPrefs]);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.themeMode === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', prefs.themeMode);
    }
  }, [prefs.themeMode]);

  const runAlertEvaluation = useCallback(
    (nextAssets: WatchAsset[], options?: { force?: boolean; quietIfNone?: boolean }): number => {
      const { updatedAlerts, triggered } = evaluateAlerts(
        alertsRef.current,
        nextAssets,
        activeTriggeredIdsRef.current,
        { force: options?.force, news: newsRef.current }
      );

      if (triggered.length > 0) {
        alertsRef.current = updatedAlerts;
        setAlerts(updatedAlerts);

        if (prefsRef.current.alertsEnabled) {
          const toastText =
            triggered.length === 1
              ? `Alerte ${triggered[0].asset.symbol} · ${triggered[0].reason}`
              : `${triggered.length} alertes déclenchées (${triggered
                  .map((ev) => ev.asset.symbol)
                  .join(', ')})`;
          showToast(toastText);
          dispatchAlertNotifications(triggered, true);
        } else if (options?.force) {
          showToast(
            `${triggered.length} signal(s) détecté(s) (notifications désactivées dans les réglages)`
          );
        }
        return triggered.length;
      }

      if (!options?.quietIfNone) {
        showToast("Aucun nouveau seuil d'alerte franchi");
      }
      return 0;
    },
    [setAlerts, showToast]
  );

  const handleRequestNotificationPermission = useCallback(async () => {
    const nextPerm = await requestNotificationPermission();
    setNotificationPermission(nextPerm);
    if (nextPerm === 'granted') {
      showToast('Notifications système activées');
    } else if (nextPerm === 'denied') {
      showToast('Notifications système refusées par le navigateur');
    }
  }, [showToast]);

  const handleToggleWebPush = useCallback(async () => {
    setWebPushBusy(true);
    if (webPushState === 'subscribed') {
      const res = await unsubscribeDeviceFromWebPush(prefsRef.current.apiSecretKey);
      if (res.ok) {
        setWebPushState('unsubscribed');
        setWebPushEndpoint(undefined);
      }
      showToast(res.message);
      setWebPushBusy(false);
      return;
    }

    const res = await subscribeDeviceToWebPush(prefsRef.current.apiSecretKey);
    setNotificationPermission(getNotificationPermission());
    if (res.ok) {
      setWebPushState('subscribed');
      setWebPushEndpoint(res.endpoint);
      await syncStateToBackend(
        watchlistRef.current,
        alertsRef.current,
        prefsRef.current.apiSecretKey
      );
    }
    showToast(res.message);
    setWebPushBusy(false);
  }, [webPushState, showToast]);

  const handleTestWebPush = useCallback(async () => {
    setWebPushBusy(true);
    const ok = await triggerDeviceTestPush(webPushEndpoint, prefsRef.current.apiSecretKey);
    showToast(ok ? 'Notification Push de test envoyée' : "Échec de l'envoi du Push de test");
    setWebPushBusy(false);
  }, [webPushEndpoint, showToast]);

  const loadMarket = useCallback(async () => {
    const binance = await refreshWatchlistPrices(watchlistRef.current);
    const merged = await mergeBackendQuotes(binance.assets);
    const backendLive = merged.some((a, i) => a !== binance.assets[i]);
    return { assets: merged, liveConnected: binance.liveConnected || backendLive };
  }, []);

  const loadNews = useCallback(async () => {
    const fresh = await fetchBackendNews(watchlistRef.current.map((a) => a.symbol));
    if (fresh) setNews(fresh);
  }, [setNews]);

  const handleRefreshMarket = useCallback(async () => {
    setIsRefreshing(true);
    const [res] = await Promise.all([loadMarket(), loadNews()]);
    watchlistRef.current = res.assets;
    setWatchlist(res.assets);
    setLiveConnected(res.liveConnected);
    setIsRefreshing(false);

    const triggeredCount = runAlertEvaluation(res.assets, { quietIfNone: true });
    if (triggeredCount === 0 || !prefsRef.current.alertsEnabled) {
      showToast(res.liveConnected ? 'Cotations mises à jour' : 'Données de veille actualisées');
    }
  }, [loadMarket, loadNews, setWatchlist, runAlertEvaluation, showToast]);

  useEffect(() => {
    let active = true;

    const syncMarket = async () => {
      const res = await loadMarket();
      if (!active) return;
      watchlistRef.current = res.assets;
      setWatchlist(res.assets);
      setLiveConnected(res.liveConnected);
      runAlertEvaluation(res.assets, { quietIfNone: true });
    };

    syncMarket();
    loadNews();
    const intervalId = window.setInterval(syncMarket, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [loadMarket, loadNews, setWatchlist, runAlertEvaluation]);

  const handleGenerateIdeaFromNews = async (newsItem: MarketNewsItem) => {
    const targetAsset =
      watchlist.find((a) => newsItem.relatedSymbols.includes(a.symbol)) || watchlist[0];
    if (!targetAsset) return;

    showToast('Analyse du scénario en cours…');
    const created = await generateIdeaFromNews(
      newsItem,
      targetAsset,
      prefs.horizon,
      prefs.riskTolerance
    );
    setIdeas((prev) => [created, ...prev]);
    setActiveTab('pistes');
    showToast(`Nouvelle piste ajoutée sur ${targetAsset.symbol}`);
  };

  const handleUpdateIdea = (id: string, updates: IdeaUpdateInput) => {
    setIdeas((prev) =>
      prev.map((idea) => (idea.id === id ? { ...idea, ...updates } : idea))
    );
    showToast('Scénario mis à jour');
  };

  const handleDeleteIdea = (id: string) => {
    setIdeas((prev) => prev.filter((idea) => idea.id !== id));
    showToast('Scénario supprimé');
  };

  const handleAddAsset = (
    symbol: string,
    name: string,
    category: AssetCategory,
    price: number
  ) => {
    const normalizedBinance =
      category === 'crypto' ? symbol.replace('/', '').toUpperCase() : undefined;

    const newAsset: WatchAsset = {
      id: `${symbol.toLowerCase()}-${Date.now()}`,
      symbol,
      name,
      category,
      binanceSymbol: normalizedBinance,
      basePrice: price,
      change24hPct: 0,
      rsi14: 50,
      sma20DistPct: 0,
      sparkline: [price * 0.99, price * 0.995, price * 0.992, price * 0.998, price],
      lastUpdated: 'Ajouté à la watchlist'
    };

    const nextWatchlist = [newAsset, ...watchlist];
    watchlistRef.current = nextWatchlist;
    setWatchlist(nextWatchlist);
    showToast(`${symbol} ajouté à la watchlist`);
  };

  const handleUpdateAsset = (
    id: string,
    updates: { name: string; category: AssetCategory; basePrice: number }
  ) => {
    const nowLabel = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const nextWatchlist = watchlist.map((asset) => {
      if (asset.id !== id) return asset;
      const priceChanged = updates.basePrice !== asset.basePrice;
      const nextSparkline = priceChanged
        ? [...asset.sparkline.slice(-11), Number(updates.basePrice.toFixed(2))]
        : asset.sparkline;
      const nextChangePct =
        priceChanged && asset.basePrice > 0
          ? Number((((updates.basePrice - asset.basePrice) / asset.basePrice) * 100).toFixed(2))
          : asset.change24hPct;
      const nextRsi = computeRsi14(nextSparkline, asset.rsi14);

      return {
        ...asset,
        name: updates.name,
        category: updates.category,
        binanceSymbol:
          updates.category === 'crypto'
            ? asset.binanceSymbol || asset.symbol.replace('/', '').toUpperCase()
            : undefined,
        basePrice: Number(updates.basePrice.toFixed(2)),
        change24hPct: nextChangePct,
        rsi14: nextRsi,
        sparkline: nextSparkline,
        lastUpdated: `Modifié · ${nowLabel}`
      };
    });

    watchlistRef.current = nextWatchlist;
    setWatchlist(nextWatchlist);
    const updatedAsset = nextWatchlist.find((a) => a.id === id);
    const triggeredCount = runAlertEvaluation(nextWatchlist, { quietIfNone: true });
    if (triggeredCount === 0 || !prefsRef.current.alertsEnabled) {
      showToast(updatedAsset ? `${updatedAsset.symbol} mis à jour` : 'Actif mis à jour');
    }
  };

  const handleDeleteAsset = (id: string) => {
    const target = watchlist.find((a) => a.id === id);
    const nextWatchlist = watchlist.filter((a) => a.id !== id);
    watchlistRef.current = nextWatchlist;
    setWatchlist(nextWatchlist);
    if (target) {
      showToast(`${target.symbol} retiré de la watchlist`);
    }
  };

  const handleToggleAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((al) => {
        if (al.id !== id) return al;
        const nextActive = !al.active;
        if (nextActive) {
          activeTriggeredIdsRef.current.delete(id);
        }
        return { ...al, active: nextActive };
      })
    );
  };

  const handleCreateAlert = (ruleInput: AlertRuleInput) => {
    const rule: SmartAlertRule = {
      id: `al-${Date.now()}`,
      symbol: ruleInput.symbol,
      conditionLabel: ruleInput.conditionLabel,
      rsiThreshold: ruleInput.rsiThreshold,
      rsiOperator: ruleInput.rsiOperator,
      targetPrice: ruleInput.targetPrice,
      targetPriceOperator: ruleInput.targetPriceOperator,
      active: true,
      triggeredCount: 0
    };
    const nextAlerts = [rule, ...alerts];
    alertsRef.current = nextAlerts;
    setAlerts(nextAlerts);
    const triggeredCount = runAlertEvaluation(watchlistRef.current, { quietIfNone: true });
    if (triggeredCount === 0 || !prefsRef.current.alertsEnabled) {
      showToast(`Alerte créée sur ${rule.symbol}`);
    }
  };

  const handleUpdateAlert = (id: string, updates: AlertRuleInput) => {
    activeTriggeredIdsRef.current.delete(id);
    const nextAlerts = alerts.map((al) =>
      al.id === id
        ? {
            ...al,
            symbol: updates.symbol,
            conditionLabel: updates.conditionLabel,
            rsiThreshold: updates.rsiThreshold,
            rsiOperator: updates.rsiOperator,
            targetPrice: updates.targetPrice,
            targetPriceOperator: updates.targetPriceOperator
          }
        : al
    );
    alertsRef.current = nextAlerts;
    setAlerts(nextAlerts);
    const triggeredCount = runAlertEvaluation(watchlistRef.current, { quietIfNone: true });
    if (triggeredCount === 0 || !prefsRef.current.alertsEnabled) {
      showToast("Règle d'alerte mise à jour");
    }
  };

  const handleDeleteAlert = (id: string) => {
    activeTriggeredIdsRef.current.delete(id);
    setAlerts((prev) => prev.filter((al) => al.id !== id));
    showToast("Règle d'alerte supprimée");
  };

  const handleEvaluateNow = () => {
    runAlertEvaluation(watchlistRef.current, { force: true, quietIfNone: false });
  };

  const handleCreateAlertForSymbol = (symbol: string) => {
    setAlertPreselectedSymbol(symbol);
    setActiveTab('alertes');
  };

  const handleResetDemoData = () => {
    activeTriggeredIdsRef.current.clear();
    setWatchlist(INITIAL_WATCHLIST);
    setIdeas(INITIAL_IDEAS);
    setAlerts(INITIAL_ALERTS);
    setPrefs(DEFAULT_PREFS);
    showToast('Données initiales restaurées');
  };

  const activeAlertsCount = alerts.filter((a) => a.active).length;

  return (
    <div className="pulse-shell">
      <Header liveConnected={liveConnected} onOpenSettings={() => setSettingsOpen(true)} />

      <main className="pulse-main">
        {activeTab === 'briefing' && (
          <BriefingView
            news={news}
            watchlist={watchlist}
            horizon={prefs.horizon}
            riskTolerance={prefs.riskTolerance}
            isRefreshing={isRefreshing}
            onRefresh={handleRefreshMarket}
            onGenerateIdeaFromNews={handleGenerateIdeaFromNews}
          />
        )}

        {activeTab === 'pistes' && (
          <IdeasView
            ideas={ideas}
            onUpdateIdea={handleUpdateIdea}
            onDeleteIdea={handleDeleteIdea}
          />
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            watchlist={watchlist}
            alerts={alerts}
            ideas={ideas}
            onAddAsset={handleAddAsset}
            onUpdateAsset={handleUpdateAsset}
            onDeleteAsset={handleDeleteAsset}
            onCreateAlertForSymbol={handleCreateAlertForSymbol}
          />
        )}

        {activeTab === 'alertes' && (
          <AlertsView
            alerts={alerts}
            watchlist={watchlist}
            alertsEnabled={prefs.alertsEnabled}
            preselectedSymbol={alertPreselectedSymbol}
            onClearPreselectedSymbol={() => setAlertPreselectedSymbol(null)}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            webPushState={webPushState}
            webPushBusy={webPushBusy}
            onToggleWebPush={handleToggleWebPush}
            onToggleAlert={handleToggleAlert}
            onCreateAlert={handleCreateAlert}
            onUpdateAlert={handleUpdateAlert}
            onDeleteAlert={handleDeleteAlert}
            onEvaluateNow={handleEvaluateNow}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeAlertsCount={activeAlertsCount}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={setPrefs}
        onResetDemoData={handleResetDemoData}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        webPushState={webPushState}
        webPushBusy={webPushBusy}
        onToggleWebPush={handleToggleWebPush}
        onTestWebPush={handleTestWebPush}
      />

      {toastMessage && (
        <div className="pulse-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
