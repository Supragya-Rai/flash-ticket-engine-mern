import React, { useEffect, useState } from 'react';
import { getCountdownParts } from '../utils/format';

export default function CountdownTimer({ targetDate, label, compact = false, onComplete }) {
  const [parts, setParts] = useState(() => getCountdownParts(targetDate));

  useEffect(() => {
    const id = setInterval(() => {
      const next = getCountdownParts(targetDate);
      setParts(next);
      if (next.totalMs <= 0) {
        clearInterval(id);
        if (onComplete) onComplete();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [targetDate, onComplete]);

  if (parts.totalMs <= 0) return null;

  if (compact) {
    return (
      <span className="font-mono text-xs font-semibold tabular-nums text-amber-500">
        {parts.days > 0 ? `${parts.days}d ` : ''}
        {String(parts.hours).padStart(2, '0')}:
        {String(parts.minutes).padStart(2, '0')}:
        {String(parts.seconds).padStart(2, '0')}
      </span>
    );
  }

  const units = [
    { val: parts.days, lbl: 'Days' },
    { val: parts.hours, lbl: 'Hrs' },
    { val: parts.minutes, lbl: 'Min' },
    { val: parts.seconds, lbl: 'Sec' },
  ];

  return (
    <div>
      {label && <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">{label}</p>}
      <div className="flex items-center gap-2">
        {units.map((u) => (
          <div
            key={u.lbl}
            className="flex flex-col items-center justify-center rounded-xl bg-slate-900/90 dark:bg-slate-800/90 border border-slate-700/80 px-3 py-2 min-w-[54px]"
          >
            <span className="font-mono text-lg font-bold tabular-nums text-amber-400 leading-none">
              {String(u.val).padStart(2, '0')}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">{u.lbl}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
