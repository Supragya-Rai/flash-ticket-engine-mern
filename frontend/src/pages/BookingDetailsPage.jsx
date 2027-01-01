import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, XCircle } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, statusColor } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

export default function BookingDetailsPage() {
  const { id } = useParams();
  const toast = useToast();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .get(`/bookings/${id}`)
      .then((res) => setBooking(res.data.data.booking))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const downloadPdf = async () => {
    const res = await api.get(`/bookings/${id}/ticket`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticket-${booking.bookingCode}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCancel = async () => {
    if (!window.confirm('Are you sure you want to cancel this booking?')) return;
    setCancelling(true);
    try {
      await api.post(`/bookings/${id}/cancel`, { reason: 'Customer cancelled from details page' });
      toast.success('Booking cancelled successfully');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <PageLoader />;
  if (!booking) return null;

  const canCancel = ['PENDING', 'AWAITING_PAYMENT', 'CONFIRMED'].includes(booking.status);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Link to="/my-bookings" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-indigo-500">
        <ArrowLeft className="h-4 w-4" /> Back to My Bookings
      </Link>

      <div className="card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className={`badge ${statusColor(booking.status)}`}>{booking.status}</span>
              <span className={`badge ${statusColor(booking.paymentStatus)}`}>Payment: {booking.paymentStatus}</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{booking.event?.title}</h1>
            <p className="font-mono text-sm text-slate-400 mt-1">{booking.bookingCode}</p>
          </div>
          <div className="flex gap-2">
            {booking.status === 'CONFIRMED' && (
              <button onClick={downloadPdf} className="btn-primary text-xs">
                <Download className="h-4 w-4" /> Download PDF
              </button>
            )}
            {canCancel && (
              <button onClick={handleCancel} disabled={cancelling} className="btn-danger text-xs">
                <XCircle className="h-4 w-4" /> {cancelling ? 'Cancelling...' : 'Cancel'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-100 dark:bg-slate-800/50 p-5 text-sm">
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Event Date</p>
            <p className="font-medium mt-0.5">{formatDate(booking.event?.eventDate)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Venue</p>
            <p className="font-medium mt-0.5">{booking.event?.venue}, {booking.event?.city}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Quantity</p>
            <p className="font-mono font-bold mt-0.5">{booking.quantity} ticket(s)</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Total Paid</p>
            <p className="font-mono font-bold text-emerald-500 mt-0.5">
              {formatCurrency(booking.totalAmount, booking.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Reservation ID</p>
            <p className="font-mono text-xs mt-0.5 break-all">{booking.reservationId}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase font-semibold">Idempotency Key</p>
            <p className="font-mono text-xs mt-0.5 break-all">{booking.idempotencyKey}</p>
          </div>
        </div>

        {booking.stateHistory?.length > 0 && (
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3">State Machine Audit Trail</h2>
            <div className="space-y-2">
              {booking.stateHistory.map((h, i) => (
                <div key={i} className="flex items-center justify-between text-xs rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2">
                  <span>
                    <span className="font-mono text-slate-400">{h.from || 'START'}</span> →{' '}
                    <span className="font-mono font-semibold text-indigo-400">{h.to}</span>{' '}
                    <span className="text-slate-500">({h.reason})</span>
                  </span>
                  <span className="font-mono text-slate-400">{formatDate(h.at)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
