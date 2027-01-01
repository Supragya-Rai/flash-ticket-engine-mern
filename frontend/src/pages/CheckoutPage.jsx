import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Clock, CreditCard, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatMMSS } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    api
      .get(`/bookings/${bookingId}`)
      .then((res) => {
        const b = res.data.data.booking;
        setBooking(b);
        setRemainingMs(Math.max(0, new Date(b.expiresAt).getTime() - Date.now()));
        if (b.status === 'CONFIRMED') {
          navigate(`/payment-status/${b._id}`, { replace: true });
        }
      })
      .catch((err) => setErrorMsg(getErrorMessage(err)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  useEffect(() => {
    if (!booking?.expiresAt) return;
    const t = setInterval(() => {
      setRemainingMs(Math.max(0, new Date(booking.expiresAt).getTime() - Date.now()));
    }, 1000);
    return () => clearInterval(t);
  }, [booking]);

  const handlePay = async () => {
    setErrorMsg('');
    setPaying(true);
    try {
      const orderRes = await api.post('/payments/create-order', { bookingId });
      const order = orderRes.data.data;

      const loaded = await loadRazorpayScript();
      if (!loaded) {
        throw new Error('Could not load Razorpay checkout SDK. Check your internet connection.');
      }

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Flash Ticket Engine',
        description: `${order.eventTitle} (${order.bookingCode})`,
        order_id: order.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#4f46e5' },
        handler: async (response) => {
          try {
            await api.post('/payments/verify', {
              bookingId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            toast.success('Payment verified and booking confirmed!');
            navigate(`/payment-status/${bookingId}?status=success`);
          } catch (verifyErr) {
            toast.error(getErrorMessage(verifyErr, 'Payment signature verification failed'));
            navigate(`/payment-status/${bookingId}?status=failed`);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        toast.error(resp.error?.description || 'Payment failed');
        setPaying(false);
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to initialize Razorpay payment'));
      setPaying(false);
    }
  };

  const handleRelease = async () => {
    try {
      await api.post(`/bookings/${bookingId}/cancel`, { reason: 'User left checkout' });
      toast.info('Reservation released and tickets returned to inventory.');
      navigate('/events');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <PageLoader text="Loading reservation..." />;
  if (!booking) {
    return <div className="max-w-xl mx-auto py-20 px-4 text-center text-rose-500">{errorMsg || 'Booking not found'}</div>;
  }

  const isExpired = remainingMs <= 0 || booking.status === 'EXPIRED' || booking.status === 'CANCELLED';

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Hold Countdown Banner */}
      <div
        className={`card p-4 flex items-center justify-between border ${
          isExpired
            ? 'border-rose-500/40 bg-rose-500/10'
            : remainingMs < 60000
              ? 'border-rose-500/40 bg-rose-500/10'
              : 'border-amber-500/40 bg-amber-500/10'
        }`}
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          {isExpired ? (
            <AlertTriangle className="h-5 w-5 text-rose-500" />
          ) : (
            <Clock className="h-5 w-5 text-amber-500 animate-pulse" />
          )}
          <span className={isExpired ? 'text-rose-500' : 'text-amber-600 dark:text-amber-400'}>
            {isExpired ? 'Reservation Expired' : 'Tickets held for you — complete payment within'}
          </span>
        </div>
        {!isExpired && (
          <span className="font-mono text-xl font-extrabold text-amber-500 tabular-nums">
            {formatMMSS(remainingMs)}
          </span>
        )}
      </div>

      <div className="card p-6 sm:p-8 space-y-6">
        <div>
          <span className="badge bg-indigo-500/15 text-indigo-500 mb-2">Step 2 of 2 · Secure Checkout</span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{booking.event?.title}</h1>
          <p className="text-sm text-slate-500 mt-1">
            Booking Code: <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{booking.bookingCode}</span>
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 text-sm text-rose-500">
            {errorMsg}
          </div>
        )}

        <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/60 p-5 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Venue</span>
            <span className="font-medium text-right">{booking.event?.venue}, {booking.event?.city}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Quantity</span>
            <span className="font-mono font-semibold">{booking.quantity} ticket(s)</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Unit Price</span>
            <span className="font-mono">{formatCurrency(booking.unitPrice, booking.currency)}</span>
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-700 text-base font-bold">
            <span>Total Due</span>
            <span className="font-mono text-emerald-500">{formatCurrency(booking.totalAmount, booking.currency)}</span>
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={handlePay}
            disabled={paying || isExpired}
            className="btn-primary w-full py-3.5 text-base"
          >
            <CreditCard className="h-5 w-5" />
            {paying ? 'Opening Razorpay...' : `Pay ${formatCurrency(booking.totalAmount, booking.currency)} with Razorpay`}
          </button>

          {!isExpired && (
            <button onClick={handleRelease} className="btn-secondary w-full text-xs">
              Cancel Hold & Release Tickets
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-xs text-slate-500 pt-2">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-emerald-500" /> Razorpay Test Mode
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" /> HMAC-SHA256 Server Verification
          </span>
        </div>
      </div>
    </div>
  );
}
