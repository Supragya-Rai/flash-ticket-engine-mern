import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, CalendarX } from 'lucide-react';
import api from '../services/api';
import EventCard from '../components/EventCard';
import { EventCardSkeleton, EmptyState } from '../components/Skeletons';

const CATEGORIES = ['All', 'Concert', 'Tech Conference', 'Sports', 'Comedy', 'Theater', 'Festival', 'Workshop', 'Other'];

export default function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [cities, setCities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || 'All',
    city: searchParams.get('city') || 'All',
    maxPrice: searchParams.get('maxPrice') || '',
    sort: searchParams.get('sort') || 'date_asc',
    page: Number(searchParams.get('page')) || 1,
  });

  useEffect(() => {
    api.get('/events/cities').then((res) => setCities(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const params = { page: filters.page, limit: 12, sort: filters.sort };
    if (filters.search) params.search = filters.search;
    if (filters.category && filters.category !== 'All') params.category = filters.category;
    if (filters.city && filters.city !== 'All') params.city = filters.city;
    if (filters.maxPrice) params.maxPrice = filters.maxPrice;

    api
      .get('/events', { params, signal: controller.signal })
      .then((res) => {
        setEvents(res.data.data || []);
        setPagination(res.data.meta || { page: 1, totalPages: 1, total: 0 });
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    setSearchParams(params, { replace: true });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? value : 1 }));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Live Events & Flash Drops</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Real-time inventory synced directly from Redis atomic counters.
        </p>
      </div>

      {/* Filters bar */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search events, artists, venues..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
            className="input pl-10"
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => updateFilter('category', e.target.value)}
          className="input"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
        <select value={filters.city} onChange={(e) => updateFilter('city', e.target.value)} className="input">
          <option value="All">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={filters.sort} onChange={(e) => updateFilter('sort', e.target.value)} className="input">
          <option value="date_asc">Soonest First</option>
          <option value="trending">Trending</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="newest">Newest Drops</option>
        </select>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Showing {events.length} of {pagination.total} events
        </span>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            placeholder="Max ₹ price"
            value={filters.maxPrice}
            onChange={(e) => updateFilter('maxPrice', e.target.value)}
            className="input py-1 px-2.5 text-xs w-28"
          />
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => <EventCardSkeleton key={n} />)}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarX}
          title="No matching events found"
          description="Try clearing your search query or choosing a different category or city."
          action={
            <button
              onClick={() => setFilters({ search: '', category: 'All', city: 'All', maxPrice: '', sort: 'date_asc', page: 1 })}
              className="btn-secondary"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((ev) => <EventCard key={ev._id} event={ev} />)}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            disabled={filters.page <= 1}
            onClick={() => updateFilter('page', filters.page - 1)}
            className="btn-secondary py-2 px-4 text-xs"
          >
            Previous
          </button>
          <span className="text-xs font-mono px-3 text-slate-500">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            disabled={filters.page >= pagination.totalPages}
            onClick={() => updateFilter('page', filters.page + 1)}
            className="btn-secondary py-2 px-4 text-xs"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
