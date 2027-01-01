import React from 'react';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500 to-amber-500 flex items-center justify-center text-white">
            <Zap className="h-4 w-4 fill-current" />
          </div>
          <span className="font-bold text-slate-900 dark:text-white text-sm">Flash Ticket Engine</span>
          <span className="text-xs text-slate-400">· Atomic Redis Lua + BullMQ + Razorpay</span>
        </div>
        <div className="flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
          <Link to="/events" className="hover:text-indigo-500">Browse Events</Link>
          <Link to="/my-bookings" className="hover:text-indigo-500">My Bookings</Link>
          <Link to="/organizer" className="hover:text-indigo-500">Organizers</Link>
          <span>© {new Date().getFullYear()} Flash Ticket Engine</span>
        </div>
      </div>
    </footer>
  );
}
