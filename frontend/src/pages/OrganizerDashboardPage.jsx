import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCurrency, statusColor } from '../utils/format';
import { PageLoader } from '../components/Skeletons';

const CATEGORIES = ['Concert', 'Tech Conference', 'Sports', 'Comedy', 'Theater', 'Festival', 'Workshop', 'Other'];

const initialForm = {
  title: '',
  description: '',
  poster: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200&q=80',
  category: 'Concert',
  venue: '',
  city: '',
  eventDate: '',
  ticketPrice: 1999,
  totalTickets: 100,
  flashSaleStart: '',
  flashSaleEnd: '',
  maxTicketsPerUser: 4,
  status: 'published',
  waitingRoomEnabled: false,
};

export default function OrganizerDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .get('/analytics/organizer')
      .then((res) => setData(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/events', form);
      toast.success('Event created and Redis inventory initialized!');
      setShowForm(false);
      setForm(initialForm);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const togglePublish = async (ev) => {
    try {
      const action = ev.status === 'published' ? 'unpublish' : 'publish';
      await api.post(`/events/${ev._id}/${action}`);
      toast.success(`Event ${action}ed`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this event?')) return;
    try {
      await api.delete(`/events/${id}`);
      toast.success('Event deleted');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <PageLoader text="Loading organizer studio..." />;

  const summary = data?.summary || {};
  const events = data?.events || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Organizer Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Create flash sales, control inventory, and monitor ticket velocity.</p>
        </div>
        <button onClick={() => setShowForm((s) => !s)} className="btn-flash">
          <Plus className="h-4 w-4" /> {showForm ? 'Close Form' : 'Create Flash Event'}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Revenue', val: formatCurrency(summary.totalRevenue || 0) },
          { label: 'My Events', val: summary.totalEvents || 0 },
          { label: 'Tickets Sold', val: summary.ticketsSold || 0 },
          { label: 'Sell-Through Rate', val: `${summary.sellThroughRate || 0}%` },
        ].map((k) => (
          <div key={k.label} className="card p-5">
            <p className="text-xs text-slate-400 uppercase font-semibold">{k.label}</p>
            <p className="font-mono text-2xl font-extrabold mt-1 text-slate-900 dark:text-white">{k.val}</p>
          </div>
        ))}
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="card p-6 space-y-4">
          <h2 className="text-lg font-bold">New Event & Flash Sale Schedule</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="label">Title</label>
              <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className="label">Description</label>
              <textarea className="input min-h-[80px]" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <label className="label">Category</label>
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Poster URL</label>
              <input className="input" value={form.poster} onChange={(e) => setForm({ ...form, poster: e.target.value })} />
            </div>
            <div>
              <label className="label">Venue</label>
              <input className="input" required value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
            </div>
            <div>
              <label className="label">City</label>
              <input className="input" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="label">Event Date & Time</label>
              <input type="datetime-local" className="input" required value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
            </div>
            <div>
              <label className="label">Ticket Price (INR)</label>
              <input type="number" min="0" className="input" required value={form.ticketPrice} onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })} />
            </div>
            <div>
              <label className="label">Total Tickets</label>
              <input type="number" min="1" className="input" required value={form.totalTickets} onChange={(e) => setForm({ ...form, totalTickets: e.target.value })} />
            </div>
            <div>
              <label className="label">Max Tickets Per User</label>
              <input type="number" min="1" max="20" className="input" required value={form.maxTicketsPerUser} onChange={(e) => setForm({ ...form, maxTicketsPerUser: e.target.value })} />
            </div>
            <div>
              <label className="label">Flash Sale Start</label>
              <input type="datetime-local" className="input" required value={form.flashSaleStart} onChange={(e) => setForm({ ...form, flashSaleStart: e.target.value })} />
            </div>
            <div>
              <label className="label">Flash Sale End</label>
              <input type="datetime-local" className="input" required value={form.flashSaleEnd} onChange={(e) => setForm({ ...form, flashSaleEnd: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer md:col-span-2">
              <input
                type="checkbox"
                checked={form.waitingRoomEnabled}
                onChange={(e) => setForm({ ...form, waitingRoomEnabled: e.target.checked })}
                className="rounded border-slate-500"
              />
              Enable Virtual Waiting Room for this flash drop
            </label>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? 'Creating...' : 'Create Event'}
          </button>
        </form>
      )}

      {/* Sales chart */}
      {events.length > 0 && (
        <div className="card p-6">
          <h2 className="text-base font-bold flex items-center gap-2 mb-4">
            <BarChart3 className="h-5 w-5 text-indigo-400" /> Inventory Breakdown by Event
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={events.slice(0, 8).map((e) => ({ name: e.title.slice(0, 18), Sold: e.soldTickets, Available: e.availableTickets }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                <Bar dataKey="Sold" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Available" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Events table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="p-4">Event</th>
              <th className="p-4">Status</th>
              <th className="p-4">Inventory</th>
              <th className="p-4">Revenue</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
            {events.map((ev) => (
              <tr key={ev._id}>
                <td className="p-4">
                  <p className="font-semibold text-slate-900 dark:text-white">{ev.title}</p>
                  <p className="text-xs text-slate-400">{ev.city} · {ev.category}</p>
                </td>
                <td className="p-4"><span className={`badge ${statusColor(ev.status)}`}>{ev.status}</span></td>
                <td className="p-4 font-mono text-xs">{ev.availableTickets} / {ev.totalTickets} left</td>
                <td className="p-4 font-mono font-semibold text-emerald-500">{formatCurrency(ev.revenue || 0)}</td>
                <td className="p-4 text-right space-x-2">
                  <button onClick={() => togglePublish(ev)} className="btn-secondary py-1.5 px-2.5 text-xs" title="Toggle publish">
                    {ev.status === 'published' ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button onClick={() => handleDelete(ev._id)} className="btn-danger py-1.5 px-2.5 text-xs" title="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
