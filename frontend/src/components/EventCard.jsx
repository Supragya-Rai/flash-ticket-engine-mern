import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Zap, Flame, Users } from 'lucide-react';
import { formatCurrency, formatDate, statusColor } from '../utils/format';
import CountdownTimer from './CountdownTimer';

export default function EventCard({ event }) {
  const now = Date.now();
  const start = new Date(event.flashSaleStart).getTime();
  const end = new Date(event.flashSaleEnd).getTime();

  let saleState = 'ENDED';
  if (event.status === 'sold_out' || event.availableTickets <= 0) saleState = 'SOLD_OUT';
  else if (now < start) saleState = 'UPCOMING';
  else if (now >= start && now <= end) saleState = 'LIVE';

  const soldPct =
    event.totalTickets > 0
      ? Math.min(100, Math.round(((event.totalTickets - event.availableTickets) / event.totalTickets) * 100))
      : 0;

  return (
    <Link to={`/events/${event._id}`} className="card-hover overflow-hidden flex flex-col group">
      <div className="relative h-48 overflow-hidden bg-slate-800">
        <img
          src={event.poster || 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=1200&q=80'}
          alt={event.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span className={`badge backdrop-blur-md ${statusColor(saleState)}`}>
            {saleState === 'LIVE' && <Zap className="h-3 w-3" />}
            {saleState === 'SOLD_OUT' ? 'Sold Out' : saleState === 'LIVE' ? 'LIVE DROP' : saleState}
          </span>
          {event.isTrending && (
            <span className="badge bg-rose-500/80 text-white backdrop-blur-md">
              <Flame className="h-3 w-3" /> Trending
            </span>
          )}
        </div>
        {event.waitingRoomEnabled && (
          <span className="absolute top-3 right-3 badge bg-slate-900/80 text-amber-300 border border-amber-500/30 backdrop-blur-md">
            <Users className="h-3 w-3" /> Queue
          </span>
        )}
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <span className="badge bg-white/15 text-white backdrop-blur-md border border-white/15">
            {event.category}
          </span>
          {saleState === 'UPCOMING' && <CountdownTimer targetDate={event.flashSaleStart} compact />}
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <h3 className="font-bold text-slate-900 dark:text-white text-base line-clamp-2 group-hover:text-indigo-500 transition-colors">
          {event.title}
        </h3>

        <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <p className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
            <span>{formatDate(event.eventDate)}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span className="truncate">
              {event.venue}, {event.city}
            </span>
          </p>
        </div>

        {/* Inventory meter */}
        <div className="mt-4">
          <div className="flex justify-between text-[11px] font-medium mb-1">
            <span className={event.availableTickets <= 10 ? 'text-rose-500 font-semibold' : 'text-slate-500 dark:text-slate-400'}>
              {event.availableTickets} / {event.totalTickets} left
            </span>
            <span className="text-slate-400">{soldPct}% claimed</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                soldPct >= 85 ? 'bg-rose-500' : soldPct >= 50 ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${soldPct}%` }}
            />
          </div>
        </div>

        <div className="mt-auto pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Starting at</p>
            <p className="font-mono font-bold text-lg text-slate-900 dark:text-white">
              {formatCurrency(event.ticketPrice, event.currency)}
            </p>
          </div>
          <span className="btn-primary py-2 px-3.5 text-xs">
            {saleState === 'SOLD_OUT' ? 'View Details' : 'Book Now'}
          </span>
        </div>
      </div>
    </Link>
  );
}
