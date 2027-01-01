import React, { useEffect, useState } from 'react';
import { User, Save, CreditCard } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, statusColor } from '../utils/format';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [payments, setPayments] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/payments/history').then((res) => setPayments(res.data.data || [])).catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/users/profile', { name, phone });
      await refreshProfile();
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
            <User className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{user?.name}</h1>
            <p className="text-sm text-slate-500">{user?.email} · <span className="uppercase font-mono text-indigo-400">{user?.role}</span></p>
          </div>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Full Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" required />
          </div>
          <div>
            <label className="label">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      <div className="card p-6 space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-indigo-400" /> Payment History
        </h2>
        {payments.length === 0 ? (
          <p className="text-sm text-slate-500">No payment transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Booking</th>
                  <th className="py-2.5 pr-4">Order ID</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td className="py-3 pr-4 font-mono text-xs">{p.booking?.bookingCode || '—'}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-400">{p.razorpayOrderId}</td>
                    <td className="py-3 pr-4 font-mono font-semibold">{formatCurrency(p.amount, p.currency)}</td>
                    <td className="py-3 pr-4"><span className={`badge ${statusColor(p.status)}`}>{p.status}</span></td>
                    <td className="py-3 text-xs text-slate-500">{formatDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
