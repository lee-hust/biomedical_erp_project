import React from 'react';

interface Item {
  label: string;
  value: number;
}

interface TopListProps {
  title: string;
  badge: string;
  badgeTone: 'red' | 'emerald';
  items: Item[];
  emptyText: string;
  unit: string;
  moreLink?: { to: string; label: string };
  onLinkClick?: (to: string) => void;
}

const badgeColors = {
  red: 'bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400',
};

const bluePalette = ['bg-blue-600', 'bg-blue-500', 'bg-blue-400', 'bg-sky-400', 'bg-cyan-400'];
const greenPalette = ['bg-emerald-600', 'bg-emerald-500', 'bg-teal-500', 'bg-teal-400', 'bg-cyan-500'];

export const TopList: React.FC<TopListProps> = ({
  title,
  badge,
  badgeTone,
  items,
  emptyText,
  unit,
  moreLink,
  onLinkClick,
}) => {
  const max = items.length ? Math.max(...items.map((i) => i.value || 1)) : 1;
  const palette = badgeTone === 'red' ? bluePalette : greenPalette;
  const valueColor =
    badgeTone === 'red'
      ? 'text-red-500 dark:text-red-400'
      : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-full">
      <div>
        <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-700 pb-3">
          <h3 className="text-sm font-black text-gray-800 dark:text-slate-100">{title}</h3>
          <span
            className={`text-[10px] px-2 py-0.5 rounded font-bold ${badgeColors[badgeTone]}`}
          >
            {badge}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="text-center italic text-gray-400 py-4 text-xs">{emptyText}</p>
        ) : (
          <div className="mt-4 space-y-3.5 text-xs font-semibold">
            {items.map((it, i) => {
              const pct = Math.max(Math.round(((it.value || 0) / max) * 100), 15);
              const color = palette[i] || palette[palette.length - 1];
              return (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-gray-700 dark:text-slate-300">
                    <span
                      className="truncate pr-2 font-medium text-gray-900 dark:text-slate-200"
                      title={it.label}
                    >
                      {it.label}
                    </span>
                    <span className={`shrink-0 font-mono font-bold ${valueColor}`}>
                      {it.value.toLocaleString('vi-VN')} {unit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded bg-gray-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${color} rounded transition-all duration-700 ease-out`}
                      style={{ width: `${pct}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {moreLink && (
        <button
          type="button"
          onClick={() => onLinkClick?.(moreLink.to)}
          className="text-center text-[11px] font-bold text-blue-600 dark:text-blue-400 pt-3 border-t dark:border-slate-700/50 mt-4 block hover:underline cursor-pointer bg-transparent w-full"
        >
          {moreLink.label}
        </button>
      )}
    </div>
  );
};
