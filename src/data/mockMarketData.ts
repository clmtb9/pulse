import { WatchAsset, MarketNewsItem, InvestmentIdea, SmartAlertRule } from '../types/trading';

export const INITIAL_WATCHLIST: WatchAsset[] = [
  {
    id: 'btc',
    symbol: 'BTC/USDT',
    name: 'Bitcoin',
    category: 'crypto',
    binanceSymbol: 'BTCUSDT',
    basePrice: 96420.5,
    change24hPct: 2.84,
    rsi14: 61.4,
    sma20DistPct: 3.1,
    sparkline: [93200, 93850, 94100, 94920, 95400, 95980, 96420.5],
    lastUpdated: '09 déc. 18:45'
  },
  {
    id: 'eth',
    symbol: 'ETH/USDT',
    name: 'Ethereum',
    category: 'crypto',
    binanceSymbol: 'ETHUSDT',
    basePrice: 3642.8,
    change24hPct: 1.92,
    rsi14: 56.8,
    sma20DistPct: 1.8,
    sparkline: [3540, 3565, 3590, 3578, 3610, 3625, 3642.8],
    lastUpdated: '09 déc. 18:45'
  },
  {
    id: 'nvda',
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    category: 'actions',
    basePrice: 138.45,
    change24hPct: -1.15,
    rsi14: 68.2,
    sma20DistPct: 4.9,
    sparkline: [141.2, 140.8, 140.1, 139.6, 139.0, 138.7, 138.45],
    lastUpdated: 'Clôture US'
  },
  {
    id: 'msft',
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    category: 'actions',
    basePrice: 446.1,
    change24hPct: 0.76,
    rsi14: 49.5,
    sma20DistPct: -0.4,
    sparkline: [442.0, 443.1, 444.0, 443.5, 445.2, 445.8, 446.1],
    lastUpdated: 'Clôture US'
  },
  {
    id: 'ndx',
    symbol: 'NDX',
    name: 'Nasdaq 100',
    category: 'indices',
    basePrice: 21480.0,
    change24hPct: 0.54,
    rsi14: 54.1,
    sma20DistPct: 1.2,
    sparkline: [21290, 21310, 21365, 21390, 21420, 21455, 21480.0],
    lastUpdated: 'Séance en cours'
  }
];

export const INITIAL_NEWS: MarketNewsItem[] = [
  {
    id: 'n1',
    title: 'Flux nets positifs sur les ETF spot et reprise des volumes institutionnels',
    source: 'MacroWire Flux',
    publishedAt: 'Il y a 18 min',
    relatedSymbols: ['BTC/USDT', 'ETH/USDT'],
    sentiment: 'haussier',
    impactScore: 84,
    summary:
      'Les entrées nettes quotidiennes repassent en territoire positif sur plusieurs véhicules d\'investissement, soutenant la dynamique au-dessus de la moyenne mobile 20 périodes.',
    url: 'https://example.com/news/etf-flows'
  },
  {
    id: 'n2',
    title: 'Ralentissement de la pression sur les coûts d\'infrastructure cloud en entreprise',
    source: 'Tech & Cloud Desk',
    publishedAt: 'Il y a 44 min',
    relatedSymbols: ['MSFT', 'NVDA'],
    sentiment: 'haussier',
    impactScore: 76,
    summary:
      'Les enquêtes DSI indiquent une stabilisation des budgets matériels après un cycle d\'expansion rapide, avec une attention accrue sur le retour sur investissement logiciel.',
    url: 'https://example.com/news/cloud-capex'
  },
  {
    id: 'n3',
    title: 'Prudence des desks avant les statistiques d\'emploi et d\'inflation de la semaine',
    source: 'Rates & Liquidity',
    publishedAt: 'Il y a 1 h 12',
    relatedSymbols: ['NDX', 'NVDA'],
    sentiment: 'neutre',
    impactScore: 68,
    summary:
      'Les opérateurs réduisent l\'exposition directionnelle à court terme dans l\'attente des prochains chiffres macroéconomiques susceptibles d\'influencer la courbe des taux.',
    url: 'https://example.com/news/macro-rates'
  }
];

export const INITIAL_IDEAS: InvestmentIdea[] = [
  {
    id: 'idea-1',
    symbol: 'BTC/USDT',
    assetName: 'Bitcoin',
    stance: 'haussier',
    horizon: 'swing',
    riskLevel: 'equilibre',
    confidencePct: 74,
    title: 'Scénario de poursuite sur repli contrôlé au-dessus du support récent',
    thesis:
      'La tendance de fond reste constructive avec un RSI autour de 61 (sans surachat extrême) et des flux entrants soutenus. Surveiller une stabilisation sur repli plutôt qu\'une poursuite à chaud sur pic.',
    invalidation: 'Clôture nette sous le dernier creux swing ou dégradation brutale des flux entrants.',
    triggerCondition: 'Rebond confirmé avec volume supérieur à la moyenne sur unité 4H.',
    linkedNewsId: 'n1',
    createdAt: 'Aujourd\'hui, 18:30'
  },
  {
    id: 'idea-2',
    symbol: 'NVDA',
    assetName: 'NVIDIA Corp.',
    stance: 'neutre',
    horizon: 'swing',
    riskLevel: 'prudent',
    confidencePct: 67,
    title: 'Attendre la respiration d\'un RSI élevé avant d\'envisager un point d\'entrée',
    thesis:
      'Malgré un environnement sectoriel porteur, le RSI proche de 68 et l\'écart à la moyenne mobile 20 périodes invitent à la discipline : un consolidé latéral réduirait le risque de mauvais timing.',
    invalidation: 'Cassure franche de la zone de consolidation avec expansion de volatilité.',
    triggerCondition: 'Retour du RSI sous 60 accompagné d\'une stabilisation des prix.',
    linkedNewsId: 'n2',
    createdAt: 'Aujourd\'hui, 17:50'
  },
  {
    id: 'idea-3',
    symbol: 'MSFT',
    assetName: 'Microsoft Corp.',
    stance: 'haussier',
    horizon: 'long',
    riskLevel: 'prudent',
    confidencePct: 79,
    title: 'Accumulation progressive sur zone neutre de momentum',
    thesis:
      'Le momentum technique neutre (RSI ~49,5) offre un profil lisible pour une approche progressive orientée qualité et résilience des marges.',
    invalidation: 'Changement structurel des fondamentaux ou perte d\'un support majeur plurimensuel.',
    triggerCondition: 'Paliers d\'accumulation échelonnés sur replis techniques.',
    linkedNewsId: 'n2',
    createdAt: 'Aujourd\'hui, 16:15'
  }
];

export const INITIAL_ALERTS: SmartAlertRule[] = [
  {
    id: 'al-1',
    symbol: 'BTC/USDT',
    conditionLabel: 'RSI (14) > 70 (surachat court terme)',
    rsiThreshold: 70,
    rsiOperator: 'gt',
    sentimentFilter: 'haussier',
    active: true,
    triggeredCount: 1,
    lastTriggeredAt: 'Hier, 21:10'
  },
  {
    id: 'al-2',
    symbol: 'NVDA',
    conditionLabel: 'RSI (14) < 55 (retour zone neutre)',
    rsiThreshold: 55,
    rsiOperator: 'lt',
    sentimentFilter: 'neutre',
    active: true,
    triggeredCount: 0
  },
  {
    id: 'al-3',
    symbol: 'ETH/USDT',
    conditionLabel: 'Prix >= 3 780 avec dynamique haussière',
    targetPrice: 3780,
    targetPriceOperator: 'gte',
    sentimentFilter: 'haussier',
    active: false,
    triggeredCount: 2,
    lastTriggeredAt: '06 déc. 14:20'
  }
];
