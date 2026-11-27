import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../components/layouts/PublicLayout';

const NotFound = () => (
  <PublicLayout>
    <div className="max-w-xl mx-auto px-6 py-28 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="text-3xl font-bold mt-2">Page not found</h1>
      <p className="text-muted mt-2">The page you're looking for doesn't exist or has moved.</p>
      <div className="flex justify-center gap-2 mt-6"><Link to="/" className="btn-secondary">Home</Link><Link to="/dashboard" className="btn-primary">Dashboard</Link></div>
    </div>
  </PublicLayout>
);

export default NotFound;
