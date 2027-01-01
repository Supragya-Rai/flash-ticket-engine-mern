import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Clock, Download, ArrowRight } from 'lucide-react';
import api from '../services/api';
import { formatCurrency } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

export default function PaymentStatusPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/bookings/${bookingId}`)
      .then((res) => setBooking(res.data.data.booking))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bookingId]);

  const downloadPdf = async () => {
    const res = await api.get(`/bookings/${bookingId}/ticket`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ticket-${booking.bookingCode}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (loading) return <PageLoader text="Verifying booking status..." />;
  if (!booking) return null;

  const confirmed = booking.status === 'CONFIRMED';
  const failed = ['FAILED', 'EXPIRED', 'CANCELLED'].includes(booking.status);

  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      <div className="card p-8 text-center space-y-5">
        <div
          className={`mx-auto h-16 w-16 rounded-full flex items-center justify-center ${
            confirmed ? 'bg-emerald-500/15 text-emerald-500' : failed ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-500'
          }`}
        >
          {confirmed ? <CheckCircle2 className="h-9 w-9" /> : failed ? <XCircle className="h-9 w-9" /> : <Clock className="h-9 w-9" />}
        </div>

        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {confirmed ? 'Booking Confirmed!' : failed ? `Booking ${booking.status}` : 'Payment Pending'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {confirmed
              ? 'Your tickets are permanently confirmed and ready to download.'
              : failed
                ? 'Your reservation could not be completed. Released tickets return to inventory.'
                : 'Awaiting verified payment confirmation from Razorpay.'}
          </p>
        </div>

        <div className="rounded-xl bg-slate-100 dark:bg-slate-800/60 p-4 text-left text-sm space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-500">Event</span>
            <span className="font-semibold truncate max-w-[200px]">{booking.event?.title}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Booking Code</span>
            <span className="font-mono font-bold">{booking.bookingCode}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Total Amount</span>
            <span className="font-mono font-semibold">{formatCurrency(booking.totalAmount, booking.currency)}</span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {confirmed && (
            <button onClick={downloadPdf} className="btn-primary w-full py-3">
              <Download className="h-4 w-4" /> Download Ticket PDF
            </button>
          )}
          <Link to={`/bookings/${booking._id}`} className="btn-secondary w-full py-2.5">
            View Booking Details <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
