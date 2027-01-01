import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Zap, ShieldCheck, Cpu, Users, ArrowRight, Flame, CalendarClock, Activity } from 'lucide-react';
import api from '../services/api';
import EventCard from '../components/EventCard';
import { EventCardSkeleton } from '../components/Skeletons';

export default function LandingPage() {
  const [trending, setTrending] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/events/trending'), api.get('/events/upcoming')])
      .then(([tRes, uRes]) => {
        setTrending(tRes.data.data || []);
        setUpcoming(uRes.data.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const features = [
    {
      icon: Zap,
      title: 'Atomic Redis Lua Reservations',
      desc: 'Zero overselling under 1,000+ concurrent buyers. Single-step atomic inventory checks, decrements, and per-user caps.',
    },
    {
      icon: Users,
      title: 'Fair Virtual Waiting Room',
      desc: 'Redis sorted-set queueing with BullMQ batch admission and signed JWT admission tokens that prevent queue bypass.',
    },
    {
      icon: ShieldCheck,
      title: 'Verified Razorpay Payments',
      desc: 'HMAC-SHA256 backend signature verification, raw-body idempotent webhooks, and guarded booking state transitions.',
    },
    {
      icon: Activity,
      title: 'Real-Time Live Telemetry',
      desc: 'Socket.IO broadcasts instant seat availability, sold-out alerts, reservation expirations, and admin engine metrics.',
    },
  ];

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800/80 grid-bg">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 relative">
          <div className="max-w-3xl">
            <span className="badge bg-amber-500/15 text-amber-500 border border-amber-500/30 mb-6 py-1 px-3">
              <Zap className="h-3.5 w-3.5 fill-current" /> Zero Overselling · Sub-10ms Atomic Holds
            </span>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Flash-Sale Ticketing Engineered for{' '}
              <span className="bg-gradient-to-r from-indigo-500 via-violet-500 to-amber-500 bg-clip-text text-transparent">
                Peak Traffic Spikes
              </span>
            </h1>
            <p className="mt-6 text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Book concerts, stadium finals, and live tech summits with confidence. Powered by Redis Lua atomic reservations,
              BullMQ expiration workers, virtual waiting rooms, and real-time Socket.IO inventory sync.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/events" className="btn-flash py-3 px-6 text-base">
                Explore Live Drops <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register" className="btn-secondary py-3 px-6 text-base">
                Create Free Account
              </Link>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Reservation Hold', val: '5 MIN', sub: 'Auto-release via BullMQ' },
              { label: 'Overselling Target', val: '0', sub: 'Atomic Lua enforcement' },
              { label: 'Payment Security', val: 'HMAC-256', sub: 'Backend-verified only' },
              { label: 'Live Broadcast', val: 'Socket.IO', sub: 'Instant availability sync' },
            ].map((stat) => (
              <div key={stat.label} className="card p-5 backdrop-blur-md">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">{stat.val}</p>
                <p className="mt-1 text-[11px] text-indigo-500 dark:text-indigo-400">{stat.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trending Drops */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-500">
              <Flame className="h-4 w-4" /> Hot Right Now
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Trending Flash Sales
            </h2>
          </div>
          <Link to="/events?sort=trending" className="text-sm font-semibold text-indigo-500 hover:text-indigo-400 inline-flex items-center gap-1">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading
            ? [1, 2, 3].map((n) => <EventCardSkeleton key={n} />)
            : trending.length > 0
              ? trending.map((ev) => <EventCard key={ev._id} event={ev} />)
              : (
                <div className="col-span-full card p-10 text-center text-slate-500">
                  No published events yet. Run the seed script or create one from the Organizer Dashboard.
                </div>
              )}
        </div>
      </section>

      {/* Architecture Highlights */}
      <section className="border-y border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-500">
              <Cpu className="h-4 w-4" /> Systems Engineering
            </span>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
              Built Like a Production Ticketing Core
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f) => (
              <div key={f.title} className="card p-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white">{f.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming Events */}
      {upcoming.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex items-end justify-between mb-8">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-500">
                <CalendarClock className="h-4 w-4" /> Coming Soon
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Upcoming Events
              </h2>
            </div>
            <Link to="/events" className="text-sm font-semibold text-indigo-500 hover:text-indigo-400 inline-flex items-center gap-1">
              Browse catalog <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {upcoming.slice(0, 4).map((ev) => <EventCard key={ev._id} event={ev} />)}
          </div>
        </section>
      )}
    </div>
  );
}
