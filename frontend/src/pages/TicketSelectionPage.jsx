import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, ShieldCheck, Zap } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency, generateIdempotencyKey } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

export default function TicketSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [event, setEvent] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);
  const [idempotencyKey] = useState(() => generateIdempotencyKey());
  const queueToken =
    location.state?.queueAdmissionToken || sessionStorage.getItem(`queue_token_${id}`) || null;

  useEffect(() => {
    api
      .get(`/events/${id}`)
      .then((res) => setEvent(res.data.data.event))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleReserve = async () => {
    setReserving(true);
    try {
      const headers = { 'Idempotency-Key': idempotencyKey };
      if (queueToken) headers['X-Queue-Token'] = queueToken;

      const res = await api.post(
        '/bookings',
        { eventId: id, quantity, idempotencyKey, queueAdmissionToken: queueToken || undefined },
        { headers }
      );
      const booking = res.data.data.booking;
      toast.success('Tickets atomically reserved for 5 minutes!');
      navigate(`/checkout/${booking._id}`);
    } catch (err) {
      const code = err?.response?.data?.error?.code;
      toast.error(getErrorMessage(err, 'Could not reserve tickets'));
      if (code === 'QUEUE_TOKEN_REQUIRED' || code === 'QUEUE_TOKEN_INVALID' || code === 'QUEUE_ADMISSION_EXPIRED') {
        navigate(`/events/${id}/waiting-room`);
      }
    } finally {
      setReserving(false);
    }
  };

  if (loading) return <PageLoader />;
  if (!event) return null;

  const maxAllowed = Math.min(event.maxTicketsPerUser, event.availableTickets);
  const total = event.ticketPrice * quantity;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Link to={`/events/${id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-indigo-500">
        <ArrowLeft className="h-4 w-4" /> Back to Event
      </Link>

      <div className="card p-6 sm:p-8 space-y-6">
        <div>
          <span className="badge bg-amber-500/15 text-amber-500 border border-amber-500/30 mb-2">
            Step 1 of 2 · Atomic Seat Hold
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{event.title}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {event.venue}, {event.city} · {event.availableTickets} tickets available right now
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">General Flash Pass</p>
            <p className="text-sm text-slate-500">
              {formatCurrency(event.ticketPrice, event.currency)} per ticket · Max {event.maxTicketsPerUser} per user
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              className="btn-secondary p-2.5"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="font-mono text-xl font-bold w-8 text-center">{quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(maxAllowed || 1, q + 1))}
              disabled={quantity >= maxAllowed}
              className="btn-secondary p-2.5"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/50 p-5 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Tickets ({quantity} × {formatCurrency(event.ticketPrice, event.currency)})</span>
            <span className="font-mono font-semibold">{formatCurrency(total, event.currency)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Idempotency Key</span>
            <span className="font-mono text-xs text-slate-400">{idempotencyKey.slice(0, 18)}…</span>
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-700 text-base font-bold">
            <span>Total Payable</span>
            <span className="font-mono text-amber-500">{formatCurrency(total, event.currency)}</span>
          </div>
        </div>

        <button
          onClick={handleReserve}
          disabled={reserving || maxAllowed <= 0}
          className="btn-flash w-full py-3.5 text-base"
        >
          {reserving ? (
            'Acquiring atomic lock...'
          ) : (
            <>
              <Zap className="h-4 w-4 fill-current" /> Reserve {quantity} Ticket(s) & Continue
            </>
          )}
        </button>

        <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          Protected by Redis Lua atomic reservation & duplicate-request idempotency
        </p>
      </div>
    </div>
  );
}
