import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Zap,
  Sun,
  Moon,
  Ticket,
  LayoutDashboard,
  ShieldCheck,
  User,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSocket } from '../context/SocketContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
    setOpen(false);
  };

  const navClass = ({ isActive }) =>
    `text-sm font-medium transition-colors px-3 py-1.5 rounded-lg ${
      isActive
        ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-amber-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <div className="leading-tight">
            <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
              Flash<span className="text-amber-500">Ticket</span>
            </span>
            <span className="hidden sm:block text-[10px] font-mono uppercase tracking-widest text-slate-400">
              Engine v1.0
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          <NavLink to="/events" className={navClass}>
            Events
          </NavLink>
          {user && (
            <NavLink to="/my-bookings" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <Ticket className="h-3.5 w-3.5" /> My Bookings
              </span>
            </NavLink>
          )}
          {user && (user.role === 'organizer' || user.role === 'admin') && (
            <NavLink to="/organizer" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <LayoutDashboard className="h-3.5 w-3.5" /> Organizer
              </span>
            </NavLink>
          )}
          {user && user.role === 'admin' && (
            <NavLink to="/admin" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" /> Admin
              </span>
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <div
            title={connected ? 'Real-time Socket.IO connected' : 'Real-time reconnecting'}
            className={`hidden sm:flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
            }`}
          >
            {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {connected ? 'LIVE' : 'OFFLINE'}
          </div>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 transition"
              >
                <User className="h-4 w-4 text-indigo-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[110px] truncate">
                  {user.name}
                </span>
                <span className="badge bg-indigo-500/15 text-indigo-400 text-[10px] uppercase">{user.role}</span>
              </Link>
              <button
                onClick={handleLogout}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-500 hover:border-rose-500/30 transition"
                title="Log out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link to="/login" className="btn-secondary py-2 px-3.5 text-xs">
                Log in
              </Link>
              <Link to="/register" className="btn-primary py-2 px-3.5 text-xs">
                Get Started
              </Link>
            </div>
          )}

          <button
            onClick={() => setOpen((o) => !o)}
            className="md:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-2 animate-fade-in">
          <Link to="/events" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">
            Events
          </Link>
          {user && (
            <>
              <Link to="/my-bookings" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">
                My Bookings
              </Link>
              <Link to="/profile" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">
                Profile ({user.role})
              </Link>
              {(user.role === 'organizer' || user.role === 'admin') && (
                <Link to="/organizer" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">
                  Organizer Dashboard
                </Link>
              )}
              {user.role === 'admin' && (
                <Link to="/admin" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900">
                  Admin Dashboard
                </Link>
              )}
              <button onClick={handleLogout} className="w-full text-left px-3 py-2 rounded-lg text-rose-500 hover:bg-rose-500/10">
                Log out
              </button>
            </>
          )}
          {!user && (
            <div className="flex gap-2 pt-2">
              <Link to="/login" onClick={() => setOpen(false)} className="btn-secondary flex-1">
                Log in
              </Link>
              <Link to="/register" onClick={() => setOpen(false)} className="btn-primary flex-1">
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
