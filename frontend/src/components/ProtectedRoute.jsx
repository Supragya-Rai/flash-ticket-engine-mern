import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './Skeletons';

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader text="Checking session..." />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center">
        <div className="card p-10 space-y-3">
          <h2 className="text-2xl font-bold text-rose-500">Access Restricted</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your account role (<span className="font-mono font-semibold">{user.role}</span>) does not have permission to view this page.
          </p>
        </div>
      </div>
    );
  }
  return children;
}
