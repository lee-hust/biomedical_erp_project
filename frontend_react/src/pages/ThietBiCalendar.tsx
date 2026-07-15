import React, { useEffect, useMemo, useState } from 'react';
import { thietBiApi } from '../api/thietbi';
import type { CalendarEvent } from '../api/thietbi';
import { PageHeader } from '../components/ui/PageHeader';
import { KpiCard } from '../components/dashboard/KpiCard';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function isoDay(d: Date): string {
  return d.toISOString().split('T')[0];
}

function eventDot(loai: string, trangThai?: string) {
  const t = (trangThai || '').toLowerCase();
  if (loai === 'Sửa chữa') return 'bg-red-500';
  if (t.includes('hoàn thành')) return 'bg-emerald-500';
  if (t.includes('đang')) return 'bg-purple-500';
  if (t.includes('lên lịch') || t.includes('chờ')) return 'bg-amber-500';
  return 'bg-blue-500';
}

export const ThietBiCalendarPage: React.FC = () => {
  const today = new Date();
  const [cursor, setCursor] = useState<Date>(new Date(today.getFullYear(), today.getMonth(), 1));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [focusDay, setFocusDay] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    thietBiApi
      .calendarAll()
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  const byDay = useMemo(() => {
    const m: Record<string, CalendarEvent[]> = {};
    for (const e of events) {
      if (!e.ngay_iso) continue;
      (m[e.ngay_iso] ??= []).push(e);
    }
    return m;
  }, [events]);

  const kpis = useMemo(() => {
    const total = events.length;
    const done = events.filter((e) => (e.trang_thai || '').toLowerCase().includes('hoàn thành')).length;
    const pending = events.filter((e) => {
      const t = (e.trang_thai || '').toLowerCase();
      return t.includes('đang') || t.includes('lên lịch') || t.includes('chờ');
    }).length;
    const repairs = events.filter((e) => e.loai === 'Sửa chữa').length;
    return { total, done, pending, repairs };
  }, [events]);

  const start = startOfMonth(cursor);
  const total = daysInMonth(cursor);
  // Monday-first offset
  const leadingBlanks = (start.getDay() + 6) % 7;

  const cells: (Date | null)[] = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= total; d++) cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), d));
  while (cells.length % 7 !== 0) cells.push(null);

  const focusedEvents = focusDay ? byDay[focusDay] || [] : [];

  return (
    <>
      <PageHeader
        title="Lịch bảo trì & sửa chữa"
        subtitle="Theo dõi và điều phối kế hoạch bảo trì định kỳ toàn hệ thống"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Tổng sự kiện" value={kpis.total} icon="fa-clipboard-list" tone="blue" />
        <KpiCard label="Đã hoàn thành" value={kpis.done} icon="fa-circle-check" tone="emerald" />
        <KpiCard label="Đang tiến hành" value={kpis.pending} icon="fa-arrows-spin" tone="purple" />
        <KpiCard label="Số ca sửa chữa" value={kpis.repairs} icon="fa-screwdriver-wrench" tone="red" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() =>
                setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))
              }
              className="w-9 h-9 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-center"
            >
              <i className="fa-solid fa-chevron-left text-xs"></i>
            </button>
            <div className="text-center">
              <h2 className="text-lg font-black text-gray-900 dark:text-slate-100">
                Tháng {cursor.getMonth() + 1} / {cursor.getFullYear()}
              </h2>
              <button
                onClick={() =>
                  setCursor(new Date(today.getFullYear(), today.getMonth(), 1))
                }
                className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 hover:underline cursor-pointer mt-1"
              >
                Về tháng hiện tại
              </button>
            </div>
            <button
              onClick={() =>
                setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))
              }
              className="w-9 h-9 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-center"
            >
              <i className="fa-solid fa-chevron-right text-xs"></i>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
            {WEEKDAYS.map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} className="min-h-[80px]"></div>;
              const key = isoDay(d);
              const dayEvents = byDay[key] || [];
              const isToday = key === isoDay(today);
              const isFocus = key === focusDay;
              return (
                <button
                  key={i}
                  onClick={() => setFocusDay(dayEvents.length ? key : null)}
                  disabled={!dayEvents.length}
                  className={`min-h-[80px] p-1.5 rounded-lg border text-left transition text-xs relative ${
                    isFocus
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30 ring-2 ring-blue-500/30'
                      : isToday
                      ? 'border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20'
                      : 'border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40'
                  } ${dayEvents.length ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  <div className={`text-[11px] font-bold ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-slate-300'}`}>
                    {d.getDate()}
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {dayEvents.slice(0, 3).map((e) => (
                      <div key={e.id + e.loai} className="flex items-center gap-1 truncate">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${eventDot(e.loai, e.trang_thai)}`}></span>
                        <span className="text-[9px] font-semibold text-gray-600 dark:text-slate-400 truncate">
                          {e.ten_thiet_bi}
                        </span>
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-[9px] text-blue-600 dark:text-blue-400 font-bold">
                        +{dayEvents.length - 3} khác
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {loading && (
            <p className="text-center text-xs text-gray-400 mt-4">
              <i className="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải sự kiện...
            </p>
          )}
        </div>

        <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-black text-gray-800 dark:text-slate-100 border-b border-gray-100 dark:border-slate-700 pb-3">
            {focusDay ? `Sự kiện ngày ${new Date(focusDay).toLocaleDateString('vi-VN')}` : 'Chọn 1 ngày để xem chi tiết'}
          </h3>

          {focusDay && focusedEvents.length > 0 ? (
            <div className="mt-3 space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {focusedEvents.map((e) => (
                <div
                  key={e.id + e.loai}
                  className="p-3 rounded-xl border border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold text-white ${
                        e.loai === 'Sửa chữa' ? 'bg-red-500' : 'bg-blue-500'
                      }`}
                    >
                      {e.loai}
                    </span>
                    <span className="text-[10px] font-semibold text-gray-500 dark:text-slate-400">
                      {e.trang_thai}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-bold text-gray-900 dark:text-slate-100 truncate">
                    {e.ten_thiet_bi}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">{e.noi_dung}</p>
                  {(e.ky_thuat_vien || e.ten_khoa) && (
                    <p className="text-[10px] text-gray-400 mt-1.5 flex flex-wrap gap-3">
                      {e.ky_thuat_vien && (
                        <span>
                          <i className="fa-solid fa-user-gear mr-1"></i>
                          {e.ky_thuat_vien}
                        </span>
                      )}
                      {e.ten_khoa && (
                        <span>
                          <i className="fa-solid fa-hospital mr-1"></i>
                          {e.ten_khoa}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-center italic text-gray-400 py-6 text-xs">
              {loading ? 'Đang tải...' : 'Click vào ngày có chấm màu trên lịch.'}
            </p>
          )}
        </div>
      </div>
    </>
  );
};
