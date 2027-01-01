import React, { useEffect, useState } from 'react';
import {
  Activity,
  Users,
  Calendar,
  Ticket,
  DollarSign,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, statusColor } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function AdminDashboardPage() {
  const { socket } = useSocket();
  const toast = useToast();

  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [timeseries, setTimeseries] = useState([]);
  const [categories, setCategories] = useState([]);
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [livePerf, setLivePerf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, ts, cat, u, e, b, p] = await Promise.all([
        api.get('/analytics/admin/overview'),
        api.get('/analytics/admin/timeseries?days=14'),
        api.get('/analytics/admin/categories'),
        api.get('/admin/users'),
        api.get('/admin/events'),
        api.get('/admin/bookings'),
        api.get('/admin/payments'),
      ]);
      setOverview(ov.data.data);
      setLivePerf(ov.data.data?.performance);
      setTimeseries(ts.data.data || []);
      setCategories(cat.data.data || []);
      setUsers(u.data.data || []);
      setEvents(e.data.data || []);
      setBookings(b.data.data || []);
      setPayments(p.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!socket) return;
    socket.emit('admin:subscribe');
    const onMetrics = (snap) => setLivePerf(snap);
    socket.on('admin:metrics', onMetrics);
    return () => socket.off('admin:metrics', onMetrics);
  }, [socket]);

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await api.post('/admin/reconcile');
      toast.success(`Reconciled ${res.data.data.checkedEvents} event(s), fixed ${res.data.data.reconciledCount} drift(s).`);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReconciling(false);
    }
  };

  const toggleUserStatus = async (u) => {
    const next = u.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${u._id}/status`, { status: next });
      toast.success(`User marked ${next}`);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const toggleEventStatus = async (ev) => {
    const next = ev.status === 'suspended' ? 'published' : 'suspended';
    try {
      await api.patch(`/admin/events/${ev._id}/status`, { status: next });
      toast.success(`Event marked ${next}`);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <PageLoader text="Loading admin command center..." />;

  const kpis = [
    { label: 'Total Users', val: overview?.totalUsers || 0, icon: Users, color: 'text-indigo-400' },
    { label: 'Total Events', val: overview?.totalEvents || 0, icon: Calendar, color: 'text-sky-400' },
    { label: 'Tickets Sold', val: overview?.ticketsSold || 0, icon: Ticket, color: 'text-amber-400' },
    { label: 'Total Revenue', val: formatCurrency(overview?.totalRevenue || 0), icon: DollarSign, color: 'text-emerald-400' },
  ];

  const tabs = ['overview', 'users', 'events', 'bookings', 'payments'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Admin Command Center</h1>
          <p className="text-sm text-slate-500 mt-1">Platform-wide revenue, live engine telemetry, and Redis/Mongo reconciliation.</p>
        </div>
        <button onClick={handleReconcile} disabled={reconciling} className="btn-secondary">
          <RefreshCw className={`h-4 w-4 ${reconciling ? 'animate-spin' : ''}`} />
          Reconcile Inventory
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize transition ${
              tab === t
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((k) => (
              <div key={k.label} className="card p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase text-slate-400 font-semibold">{k.label}</p>
                  <p className="font-mono text-2xl font-extrabold mt-1 text-slate-900 dark:text-white">{k.val}</p>
                </div>
                <k.icon className={`h-8 w-8 ${k.color} opacity-80`} />
              </div>
            ))}
          </div>

          {/* Live Engine Telemetry */}
          <div className="card p-6">
            <h2 className="text-base font-bold flex items-center gap-2 mb-4">
              <Activity className="h-5 w-5 text-emerald-400" /> Live Booking Engine Telemetry
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: 'Active Holds', val: overview?.activeReservations || 0 },
                { label: 'Remaining Tickets', val: overview?.remainingTickets || 0 },
                { label: 'API Req / Sec', val: livePerf?.requestsPerSecond ?? 0 },
                { label: 'Concurrent Req', val: livePerf?.concurrentRequests ?? 0 },
                { label: 'Avg Latency', val: `${livePerf?.avgResponseTimeMs ?? 0}ms` },
                { label: 'Booking Success', val: `${livePerf?.bookingSuccessRate ?? 100}%` },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-slate-100 dark:bg-slate-800/60 p-3.5">
                  <p className="text-[10px] uppercase text-slate-400 font-semibold">{m.label}</p>
                  <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-0.5">{m.val}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
              <span>Total Bookings: <strong className="font-mono">{overview?.totalBookings || 0}</strong></span>
              <span>Successful Payments: <strong className="font-mono text-emerald-500">{overview?.successfulPayments || 0}</strong></span>
              <span>Failed Payments: <strong className="font-mono text-rose-500">{overview?.failedPayments || 0}</strong></span>
              <span>Booking Failures: <strong className="font-mono text-amber-500">{livePerf?.bookingFailures ?? 0}</strong></span>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card p-6 lg:col-span-2">
              <h3 className="font-bold mb-4">Revenue & Confirmed Bookings (14 Days)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeseries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                    <Area type="monotone" dataKey="revenue" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} name="Revenue (INR)" />
                    <Area type="monotone" dataKey="confirmed" stroke="#10b981" fill="#10b981" fillOpacity={0.15} name="Confirmed Orders" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card p-6">
              <h3 className="font-bold mb-4">Tickets Sold by Category</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categories} dataKey="events" nameKey="category" innerRadius={50} outerRadius={80} paddingAngle={4}>
                      {categories.map((entry, idx) => (
                        <Cell key={entry.category} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="p-4 font-medium">{u.name}</td>
                  <td className="p-4 font-mono text-xs text-slate-400">{u.email}</td>
                  <td className="p-4"><span className="badge bg-indigo-500/15 text-indigo-400 uppercase">{u.role}</span></td>
                  <td className="p-4"><span className={`badge ${statusColor(u.status)}`}>{u.status}</span></td>
                  <td className="p-4 text-right">
                    <button onClick={() => toggleUserStatus(u)} className={u.status === 'active' ? 'btn-danger py-1.5 px-3 text-xs' : 'btn-secondary py-1.5 px-3 text-xs'}>
                      {u.status === 'active' ? <><Ban className="h-3.5 w-3.5" /> Suspend</> : <><CheckCircle2 className="h-3.5 w-3.5" /> Activate</>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'events' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Event</th>
                <th className="p-4">Organizer</th>
                <th className="p-4">Status</th>
                <th className="p-4">Inventory</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {events.map((ev) => (
                <tr key={ev._id}>
                  <td className="p-4 font-medium">{ev.title}</td>
                  <td className="p-4 text-xs text-slate-400">{ev.organizer?.email}</td>
                  <td className="p-4"><span className={`badge ${statusColor(ev.status)}`}>{ev.status}</span></td>
                  <td className="p-4 font-mono text-xs">{ev.availableTickets} / {ev.totalTickets}</td>
                  <td className="p-4 text-right">
                    <button onClick={() => toggleEventStatus(ev)} className="btn-secondary py-1.5 px-3 text-xs">
                      <ShieldAlert className="h-3.5 w-3.5" /> {ev.status === 'suspended' ? 'Restore' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Code</th>
                <th className="p-4">User</th>
                <th className="p-4">Event</th>
                <th className="p-4">Qty / Amount</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {bookings.map((b) => (
                <tr key={b._id}>
                  <td className="p-4 font-mono text-xs font-bold">{b.bookingCode}</td>
                  <td className="p-4 text-xs text-slate-400">{b.user?.email}</td>
                  <td className="p-4 text-xs max-w-[220px] truncate">{b.event?.title}</td>
                  <td className="p-4 font-mono text-xs">{b.quantity} · {formatCurrency(b.totalAmount, b.currency)}</td>
                  <td className="p-4"><span className={`badge ${statusColor(b.status)}`}>{b.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payments' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Order ID</th>
                <th className="p-4">User</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Status</th>
                <th className="p-4">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {payments.map((p) => (
                <tr key={p._id}>
                  <td className="p-4 font-mono text-xs">{p.razorpayOrderId}</td>
                  <td className="p-4 text-xs text-slate-400">{p.user?.email}</td>
                  <td className="p-4 font-mono font-semibold">{formatCurrency(p.amount, p.currency)}</td>
                  <td className="p-4"><span className={`badge ${statusColor(p.status)}`}>{p.status}</span></td>
                  <td className="p-4 text-xs text-slate-500">{formatDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
