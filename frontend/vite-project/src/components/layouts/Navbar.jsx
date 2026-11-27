import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LuMenu, LuX, LuSun, LuMoon } from 'react-icons/lu';
import Logo from './Logo';
import { useUser } from '../../context/userContext';
import { useTheme } from '../../context/themeContext';

const LINKS = [['/features', 'Features'], ['/about', 'About'], ['/contact', 'Contact']];

// Public marketing navigation.
const Navbar = () => {
  const { user } = useUser();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 bg-bg/80 backdrop-blur border-b border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Logo />
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          {LINKS.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `px-3 py-1.5 rounded-lg text-sm ${isActive ? 'text-fg font-medium' : 'text-muted hover:text-fg'}`}>{label}</NavLink>)}
        </nav>
        <div className="hidden md:flex items-center gap-2">
          <button type="button" className="btn-ghost p-2" onClick={toggle} aria-label="Toggle dark mode">{theme === 'dark' ? <LuSun /> : <LuMoon />}</button>
          {user ? <Link to="/dashboard" className="btn-primary">Open dashboard</Link> : <>
            <Link to="/login" className="btn-ghost">Sign in</Link>
            <Link to="/signup" className="btn-primary">Get started</Link>
          </>}
        </div>
        <button type="button" className="md:hidden btn-ghost p-2" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>{open ? <LuX /> : <LuMenu />}</button>
      </div>
      {open && (
        <div className="md:hidden border-t border-line bg-surface px-4 py-3 space-y-1">
          {LINKS.map(([to, label]) => <Link key={to} to={to} onClick={() => setOpen(false)} className="block px-2 py-2 text-sm text-fg">{label}</Link>)}
          <button type="button" onClick={toggle} className="block px-2 py-2 text-sm text-fg">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <div className="flex gap-2 pt-2">
            {user ? <Link to="/dashboard" className="btn-primary flex-1">Open dashboard</Link> : <>
              <Link to="/login" className="btn-secondary flex-1">Sign in</Link>
              <Link to="/signup" className="btn-primary flex-1">Get started</Link>
            </>}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
