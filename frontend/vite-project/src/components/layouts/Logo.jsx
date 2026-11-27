import React from 'react';
import { Link } from 'react-router-dom';

const Logo = ({ to = '/', compact = false }) => (
  <Link to={to} className="inline-flex items-center gap-2 font-display font-extrabold text-lg text-fg" aria-label="CVibe home">
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#7c3aed" /><path d="M20.5 10.5a7 7 0 1 0 0 11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="22" cy="16" r="2" fill="#fff" /></svg>
    {!compact && <span>CVibe</span>}
  </Link>
);

export default Logo;
