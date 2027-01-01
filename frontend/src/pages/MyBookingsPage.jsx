import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Calendar, ArrowRight } from 'lucide-react';
import api from '../services/api';
import { formatCurrency, formatDate, statusColor } from '../utils/format';
import { PageLoader, EmptyState } from '../components/Skeletons';

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/bookings/my')
      .then((res) => setBookings(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader text="Loading your bookings..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">My Bookings</h1>
          <p className="text-sm text-slate-500 mt-1">Manage active holds, confirmed passes, and ticket PDFs.</p>
        </div>
        <Link to="/events" className="btn-primary text-xs">Browse Events</Link>
      </div>

      {bookings.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No bookings yet"
          description="Grab tickets to an upcoming concert, conference, or match to see them here."
          action={<Link to="/events" className="btn-flash">Explore Live Drops</Link>}
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div key={b._id} className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <img
                  src={b.event?.poster || 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=400'}
                  alt={b.event?.title}
                  className="h-20 w-24 rounded-xl object-cover bg-slate-800 shrink-0 hidden sm:block"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${statusColor(b.status)}`}>{b.status}</span>
                    <span className="font-mono text-xs text-slate-400">{b.bookingCode}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white">{b.event?.title || 'Event'}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" /> {formatDate(b.event?.eventDate)} · {b.event?.city}
                  </p>
                  <p className="text-xs font-mono text-slate-400">
                    {b.quantity} ticket(s) · {formatCurrency(b.totalAmount, b.currency)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {['PENDING', 'AWAITING_PAYMENT'].includes(b.status) && (
                  <Link to={`/checkout/${b._id}`} className="btn-flash py-2 px-3.5 text-xs">
                    Complete Payment
                  </Link>
                )}
                <Link to={`/bookings/${b._id}`} className="btn-secondary py-2 px-3.5 text-xs">
                  Details <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
