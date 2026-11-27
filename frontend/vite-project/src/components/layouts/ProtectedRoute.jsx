import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useUser } from '../../context/userContext';
import { PageLoader } from '../ui';
import { postAuthPath } from '../utils/helper';

// Client-side gate for UX only; every API route enforces authentication on the server.
export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useUser();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export function GuestRoute({ children }) {
  const { user, loading } = useUser();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={postAuthPath(user, location.state?.from)} replace />;
  return children;
}
