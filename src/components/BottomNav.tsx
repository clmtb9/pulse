import React from 'react';
import { Newspaper, Compass, Star, Bell } from 'lucide-react';
import { TabId } from '../types/trading';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  activeAlertsCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  activeAlertsCount
}) => {
  const items: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'briefing', label: 'Briefing', icon: <Newspaper size={18} strokeWidth={2} /> },
    { id: 'pistes', label: 'Pistes', icon: <Compass size={18} strokeWidth={2} /> },
    { id: 'watchlist', label: 'Watchlist', icon: <Star size={18} strokeWidth={2} /> },
    {
      id: 'alertes',
      label: 'Alertes',
      icon: <Bell size={18} strokeWidth={2} />,
      badge: activeAlertsCount
    }
  ];

  return (
    <nav className="pulse-nav" aria-label="Navigation principale">
      <div className="pulse-nav-inner">
        {items.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`pulse-nav-item ${isActive ? 'pulse-nav-item--active' : ''}`}
            >
              {item.icon}
              <span className="tabular">
                {item.label}
                {typeof item.badge === 'number' && item.badge > 0 ? ` (${item.badge})` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
