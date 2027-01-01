import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Calendar, MapPin, ShieldCheck, Users, Zap, ArrowLeft, Radio } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, statusColor } from '../utils/format';
import CountdownTimer from '../components/CountdownTimer';
import { PageLoader } from '../components/Skeletons';

export default function EventDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const toast = useToast();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get(`/events/${id}`)
      .then((res) => setEvent(res.data.data.event))
      .catch((err) => setError(getErrorMessage(err, 'Event not found')))
      .finally(() => setLoading(false));
  }, [id]);

  // Subscribe to real-time inventory updates via Socket.IO
  useEffect(() => {
    if (!socket || !id) return;
    socket.emit('event:join', id);

    const onInventory = (payload) => {
      if (payload.eventId === id) {
        setEvent((prev) =>
          prev
            ? {
                ...prev,
                availableTickets: payload.availableTickets,
                reservedTickets: payload.reservedTickets,
                soldTickets: payload.soldTickets,
              }
            : prev
        );
      }
    };

    const onSoldOut = (payload) => {
      if (payload.eventId === id) {
        toast.warning('This event just sold out!');
      }
    };

    socket.on('inventory:updated', onInventory);
    socket.on('event:sold_out', onSoldOut);
    return () => {
      socket.emit('event:leave', id);
      socket.off('inventory:updated', onInventory);
      socket.off('event:sold_out', onSoldOut);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, id]);

  if (loading) return <PageLoader text="Loading event details..." />;
  if (error || !event) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <p className="text-rose-500 font-semibold">{error || 'Event not found'}</p>
        <Link to="/events" className="btn-secondary">Back to Events</Link>
      </div>
    );
  }

  const now = Date.now();
  const start = new Date(event.flashSaleStart).getTime();
  const end = new Date(event.flashSaleEnd).getTime();
  const isSoldOut = event.availableTickets <= 0 || event.status === 'sold_out';
  const saleState = isSoldOut ? 'SOLD_OUT' : now < start ? 'UPCOMING' : now <= end ? 'LIVE' : 'ENDED';
  const pct = event.totalTickets > 0 ? Math.round(((event.totalTickets - event.availableTickets) / event.totalTickets) * 100) : 0;

  const handleProceed = () => {
    if (event.waitingRoomEnabled) {
      navigate(`/events/${event._id}/waiting-room`);
    } else {
      navigate(`/events/${event._id}/select-tickets`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <Link to="/events" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-indigo-500">
        <ArrowLeft className="h-4 w-4" /> Back to Events
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left main content */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card overflow-hidden">
            <div className="relative h-72 sm:h-96 bg-slate-900">
              <img src={event.poster} alt={event.title} className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
              <div className="absolute top-4 left-4 flex gap-2">
                <span className={`badge backdrop-blur-md ${statusColor(saleState)}`}>{saleState}</span>
                <span className="badge bg-white/15 text-white backdrop-blur-md">{event.category}</span>
              </div>
              <div className="absolute bottom-5 left-5 right-5">
                <h1 className="text-2xl sm:text-4xl font-extrabold text-white">{event.title}</h1>
              </div>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-400 uppercase font-semibold">Event Date</p>
                    <p className="font-medium text-slate-900 dark:text-white">{formatDate(event.eventDate)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-400 uppercase font-semibold">Venue</p>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {event.venue}, {event.city}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">About This Event</h2>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {event.description}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right sticky booking card */}
        <div className="space-y-4">
          <div className="card p-6 space-y-5 sticky top-24">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Ticket Price</p>
                <p className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {formatCurrency(event.ticketPrice, event.currency)}
                </p>
              </div>
              <span className="badge bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                <Radio className="h-3 w-3 animate-pulse" /> Live
              </span>
            </div>

            {/* Live Inventory Breakdown */}
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/60 p-4 space-y-3">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-600 dark:text-slate-300">Live Inventory</span>
                <span className="font-mono text-amber-500">{event.availableTickets} remaining</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-indigo-500 to-amber-500 transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div>
                  <p className="font-mono text-sm font-bold text-emerald-500">{event.availableTickets}</p>
                  <p className="text-[10px] text-slate-400 uppercase">Available</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-bold text-amber-500">{event.reservedTickets || 0}</p>
                  <p className="text-[10px] text-slate-400 uppercase">Held</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-bold text-indigo-400">{event.soldTickets || 0}</p>
                  <p className="text-[10px] text-slate-400 uppercase">Sold</p>
                </div>
              </div>
            </div>

            {saleState === 'UPCOMING' && (
              <CountdownTimer targetDate={event.flashSaleStart} label="Flash Sale Starts In" />
            )}

            {saleState === 'LIVE' && (
              <CountdownTimer targetDate={event.flashSaleEnd} label="Flash Sale Ends In" />
            )}

            <button
              onClick={handleProceed}
              disabled={saleState !== 'LIVE'}
              className="btn-flash w-full py-3.5 text-base"
            >
              {saleState === 'SOLD_OUT'
                ? 'Sold Out'
                : saleState === 'UPCOMING'
                  ? 'Flash Sale Not Started'
                  : saleState === 'ENDED'
                    ? 'Sale Ended'
                    : event.waitingRoomEnabled
                      ? (
                        <>
                          <Users className="h-4 w-4" /> Enter Virtual Waiting Room
                        </>
                      )
                      : (
                        <>
                          <Zap className="h-4 w-4 fill-current" /> Select Tickets
                        </>
                      )}
            </button>

            <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                5-minute atomic hold once reserved via Redis Lua script
              </p>
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-400 shrink-0" />
                Max {event.maxTicketsPerUser} tickets per user
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
