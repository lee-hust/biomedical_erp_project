import React from 'react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

type Tone = 'blue' | 'emerald' | 'teal' | 'red' | 'amber' | 'rose' | 'purple' | 'cyan';

const toneMap: Record<Tone, { icon: string; textCritical?: string }> = {
  blue:    { icon: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40' },
  emerald: { icon: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' },
  teal:    { icon: 'text-teal-500 bg-teal-50 dark:bg-teal-950/40' },
  red:     { icon: 'text-red-500 bg-red-50 dark:bg-red-950/40', textCritical: 'text-red-600 dark:text-red-400' },
  amber:   { icon: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40', textCritical: 'text-amber-600 dark:text-amber-400' },
  rose:    { icon: 'text-red-600 bg-red-100 dark:bg-red-950/60', textCritical: 'text-rose-600 dark:text-rose-400' },
  purple:  { icon: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40' },
  cyan:    { icon: 'text-cyan-500 bg-cyan-50 dark:bg-cyan-950/40' },
};

interface KpiCardProps {
  label: string;
  value: number;
  icon: string;
  tone: Tone;
  decimals?: number;
  suffix?: string;
  critical?: boolean;
  warning?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  icon,
  tone,
  decimals = 0,
  suffix,
  critical,
  warning,
}) => {
  const animated = useAnimatedNumber(value);
  const tm = toneMap[tone];
  const glow = critical
    ? 'ring-2 ring-red-500/40 shadow-red-500/10'
    : warning
    ? 'ring-2 ring-amber-500/30 shadow-amber-500/10'
    : '';

  const valueColor =
    (critical || warning) && tm.textCritical
      ? tm.textCritical
      : 'text-gray-900 dark:text-white';

  const formatted =
    decimals > 0
      ? animated.toFixed(decimals).replace('.', ',')
      : Math.round(animated).toLocaleString('vi-VN');

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-4 shadow-sm transition ${glow}`}
    >
      <div className="flex justify-between items-start">
        <span
          className={`text-sm font-extrabold uppercase tracking-wider ${
            (critical || warning) && tm.textCritical
              ? tm.textCritical
              : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          {label}
        </span>
        <span className={`p-2 rounded-lg text-base ${tm.icon}`}>
          <i className={`fa-solid ${icon}`}></i>
        </span>
      </div>
      <h3 className={`text-3xl font-black mt-3 ${valueColor}`}>
        {formatted}
        {suffix && (
          <span className="text-sm font-bold text-gray-400 dark:text-gray-500 ml-1">{suffix}</span>
        )}
      </h3>
    </div>
  );
};
