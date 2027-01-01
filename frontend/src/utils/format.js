export function formatCurrency(amount, currency = 'INR') {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(dateStr, includeTime = true) {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr);
  const options = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  if (includeTime) {
    options.hour = '2-digit';
    options.minute = '2-digit';
  }
  return d.toLocaleDateString('en-IN', options);
}

export function getCountdownParts(targetDate) {
  const diff = Math.max(0, new Date(targetDate).getTime() - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { totalMs: diff, days, hours, minutes, seconds };
}

export function formatMMSS(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function statusColor(status) {
  const map = {
    CONFIRMED: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    SUCCESS: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    published: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    active: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    ADMITTED: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    LIVE: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30',
    PENDING: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20',
    AWAITING_PAYMENT: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20',
    WAITING: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20',
    UPCOMING: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20',
    draft: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/20',
    EXPIRED: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/20',
    CANCELLED: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    FAILED: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    sold_out: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    SOLD_OUT: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    suspended: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
    REFUNDED: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/20',
  };
  return map[status] || 'bg-slate-500/15 text-slate-500 border border-slate-500/20';
}

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
