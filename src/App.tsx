import { useEffect, useState, useCallback } from 'react';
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
  refreshWatchlistPrices,
  analyzeNewsWithOptionalGemini
} from './services/marketService';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { BriefingView } from './components/BriefingView';
import { IdeasView } from './components/IdeasView';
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
  const [watchlist, setWatchlist] = useLocalStorage<WatchAsset[]>('pulse_watchlist_v1', INITIAL_WATCHLIST);
  const [news] = useLocalStorage<MarketNewsItem[]>('pulse_news_v1', INITIAL_NEWS);
  const [ideas, setIdeas] = useLocalStorage<InvestmentIdea[]>('pulse_ideas_v1', INITIAL_IDEAS);
  const [alerts, setAlerts] = useLocalStorage<SmartAlertRule[]>('pulse_alerts_v1', INITIAL_ALERTS);
  const [prefs, setPrefs] = useLocalStorage<UserPreferences>('pulse_prefs_v1', DEFAULT_PREFS);

  const [liveConnected, setLiveConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.themeMode === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', prefs.themeMode);
    }
  }, [prefs.themeMode]);

  const handleRefreshMarket = useCallback(async () => {
    setIsRefreshing(true);
    const res = await refreshWatchlistPrices(watchlist);
    setWatchlist(res.assets);
    setLiveConnected(res.liveConnected);
    setIsRefreshing(false);
    showToast(res.liveConnected ? 'Cotations crypto mises à jour' : 'Données de veille actualisées');
  }, [watchlist, setWatchlist, showToast]);

  useEffect(() => {
    refreshWatchlistPrices(watchlist).then((res) => {
      setWatchlist(res.assets);
      setLiveConnected(res.liveConnected);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateIdeaFromNews = async (newsItem: MarketNewsItem) => {
    const targetAsset =
      watchlist.find((a) => newsItem.relatedSymbols.includes(a.symbol)) || watchlist[0];
    if (!targetAsset) return;

    showToast('Analyse du scénario en cours…');
    const created = await analyzeNewsWithOptionalGemini(
      newsItem,
      targetAsset,
      prefs.horizon,
      prefs.riskTolerance,
      prefs.geminiApiKey
    );
    setIdeas((prev) => [created, ...prev]);
    setActiveTab('pistes');
    showToast(`Nouvelle piste ajoutée sur ${targetAsset.symbol}`);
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

    setWatchlist((prev) => [newAsset, ...prev]);
    showToast(`${symbol} ajouté à la watchlist`);
  };

  const handleToggleAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((al) => (al.id === id ? { ...al, active: !al.active } : al))
    );
  };

  const handleCreateAlert = (
    symbol: string,
    conditionLabel: string,
    rsiThreshold?: number
  ) => {
    const rule: SmartAlertRule = {
      id: `al-${Date.now()}`,
      symbol,
      conditionLabel,
      rsiThreshold,
      active: true,
      triggeredCount: 0
    };
    setAlerts((prev) => [rule, ...prev]);
    showToast(`Alerte créée sur ${symbol}`);
  };

  const handleResetDemoData = () => {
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

        {activeTab === 'pistes' && <IdeasView ideas={ideas} />}

        {activeTab === 'watchlist' && (
          <WatchlistView watchlist={watchlist} onAddAsset={handleAddAsset} />
        )}

        {activeTab === 'alertes' && (
          <AlertsView
            alerts={alerts}
            watchlist={watchlist}
            onToggleAlert={handleToggleAlert}
            onCreateAlert={handleCreateAlert}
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
