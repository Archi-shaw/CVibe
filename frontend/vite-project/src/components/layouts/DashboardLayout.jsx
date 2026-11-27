import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LuLayoutDashboard, LuFileText, LuGauge, LuTarget, LuSparkles, LuMail, LuKanban, LuGlobe, LuChartLine,
  LuUsers, LuBriefcase, LuSettings, LuMenu, LuX, LuBell, LuSun, LuMoon, LuLogOut, LuInbox, LuCircleUser, LuShieldCheck, LuSplit, LuHeart,
} from 'react-icons/lu';
import { useUser } from '../../context/userContext';
import { useTheme } from '../../context/themeContext';
import Logo from './Logo';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS, fileUrl } from '../utils/apiPaths';
import { timeAgo } from '../utils/helper';

const NAV = [
  { group: 'Workspace', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LuLayoutDashboard },
    { to: '/resumes', label: 'Resumes', icon: LuFileText },
    { to: '/analyzer', label: 'Resume Analyzer', icon: LuGauge },
    { to: '/jobs', label: 'Job Matcher', icon: LuTarget },
  ] },
  { group: 'AI tools', items: [
    { to: '/assistant', label: 'Writing Assistant', icon: LuSparkles },
    { to: '/cover-letters', label: 'Cover Letters', icon: LuMail },
  ] },
  { group: 'Career', items: [
    { to: '/applications', label: 'Applications', icon: LuKanban },
    { to: '/portfolio', label: 'Portfolio', icon: LuGlobe },
    { to: '/career-profile', label: 'Soft skills', icon: LuHeart },
    { to: '/analytics', label: 'Analytics', icon: LuChartLine },
    { to: '/ab-testing', label: 'Resume A/B', icon: LuSplit },
    { to: '/community', label: 'Community', icon: LuUsers },
  ] },
];

export const Avatar = ({ user, size = 32 }) => {
  const url = fileUrl(user?.avatarUrl);
  const initials = (user?.name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return url
    ? <img src={url} alt="" className="rounded-full object-cover bg-surface-2" style={{ width: size, height: size }} />
    : <span className="rounded-full bg-primary/15 text-primary font-semibold inline-flex items-center justify-center" style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials}</span>;
};

function useClickAway(ref, onAway) {
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onAway(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onAway]);
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [upcoming, setUpcoming] = useState({ interviews: [], followUps: [] });
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickAway(ref, () => setOpen(false));

  const load = async () => {
    try {
      const [n, u] = await Promise.all([axiosInstance.get(API_PATHS.NOTIFICATIONS.LIST), axiosInstance.get(API_PATHS.APPLICATIONS.UPCOMING + '?days=7')]);
      setItems(n.data.data); setUnread(n.data.meta.unread); setUpcoming(u.data.data);
    } catch { /* non-critical */ }
  };
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);

  const reminders = upcoming.interviews.length + upcoming.followUps.filter((f) => f.overdue).length;
  const markAll = async () => { await axiosInstance.post(API_PATHS.NOTIFICATIONS.READ_ALL); setUnread(0); setItems((x) => x.map((i) => ({ ...i, read: true }))); };
  const openItem = async (n) => {
    if (!n.read) { axiosInstance.post(API_PATHS.NOTIFICATIONS.READ(n.id)).catch(() => {}); setUnread((u) => Math.max(0, u - 1)); }
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn-ghost p-2 relative" aria-label={`Notifications${unread + reminders ? ` (${unread + reminders} new)` : ''}`} onClick={() => { setOpen(!open); if (!open) load(); }}>
        <LuBell className="text-lg" />
        {unread + reminders > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-[10px] text-white font-semibold flex items-center justify-center">{unread + reminders}</span>}
      </button>
      {open && (
        <div className="animate-fade-in absolute right-0 mt-2 w-[min(92vw,360px)] card shadow-xl z-40 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-line">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && <button type="button" className="text-xs link" onClick={markAll}>Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto custom-scrollbar">
            {upcoming.interviews.map((i) => (
              <Link key={`i${i.id}`} to="/applications" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-surface-2 border-b border-line">
                <p className="text-sm font-medium text-fg">Interview: {i.company}</p>
                <p className="text-xs text-muted">{i.title} · {new Date(i.at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
              </Link>
            ))}
            {upcoming.followUps.filter((f) => f.overdue).map((f) => (
              <Link key={`f${f.id}`} to="/applications" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-surface-2 border-b border-line">
                <p className="text-sm font-medium text-amber-600 dark:text-amber-400">Follow-up overdue: {f.company}</p>
                <p className="text-xs text-muted">{f.title} · due {timeAgo(f.at)}</p>
              </Link>
            ))}
            {items.map((n) => (
              <button type="button" key={n.id} onClick={() => openItem(n)} className={`w-full text-left px-4 py-2.5 hover:bg-surface-2 border-b border-line last:border-0 ${n.read ? '' : 'bg-primary/5'}`}>
                <p className="text-sm font-medium text-fg flex items-center gap-2">{!n.read && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}{n.title}</p>
                {n.body && <p className="text-xs text-muted line-clamp-2">{n.body}</p>}
                <p className="text-[11px] text-subtle mt-0.5">{timeAgo(n.createdAt)}</p>
              </button>
            ))}
            {!items.length && !reminders && <p className="px-4 py-8 text-center text-sm text-subtle">You're all caught up.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, clearUser } = useUser();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useClickAway(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="flex items-center gap-2 rounded-lg p-1 hover:bg-surface-2" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>
        <Avatar user={user} />
        <span className="hidden md:block text-sm font-medium text-fg max-w-32 truncate">{user?.name}</span>
      </button>
      {open && (
        <div role="menu" className="animate-fade-in absolute right-0 mt-2 w-60 card shadow-xl z-40 py-1.5">
          <div className="px-3.5 py-2 border-b border-line mb-1">
            <p className="text-sm font-medium truncate">{user?.name}</p>
            <p className="text-xs text-muted truncate">{user?.email}</p>
          </div>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-surface-2"><LuCircleUser /> Profile & settings</Link>
          <Link role="menuitem" to="/invitations" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-surface-2"><LuInbox /> Invitations</Link>
          <button role="menuitem" type="button" onClick={toggle} className="w-full flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-surface-2">{theme === 'dark' ? <LuSun /> : <LuMoon />} {theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button role="menuitem" type="button" onClick={async () => { await clearUser(); navigate('/login'); }} className="w-full flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-surface-2 text-red-600"><LuLogOut /> Sign out</button>
        </div>
      )}
    </div>
  );
}

function Sidebar({ onNavigate }) {
  const { user } = useUser();
  const groups = [...NAV];
  if (user?.role === 'recruiter' || user?.role === 'admin') groups.push({ group: 'Recruiting', items: [{ to: '/recruiter', label: 'Recruiter Mode', icon: LuBriefcase }] });
  if (user?.role === 'admin') groups.push({ group: 'Admin', items: [{ to: '/admin', label: 'Admin console', icon: LuShieldCheck }] });
  return (
    <nav className="flex flex-col h-full" aria-label="Main">
      <div className="h-14 px-4 flex items-center border-b border-line"><Logo to="/dashboard" /></div>
      <div className="flex-1 overflow-y-auto custom-scrollbar px-2.5 py-3 space-y-5">
        {groups.map((g) => (
          <div key={g.group}>
            <p className="px-2.5 mb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">{g.group}</p>
            {g.items.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={onNavigate}
                className={({ isActive }) => `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${isActive ? 'bg-primary/10 text-primary font-medium' : 'text-muted hover:text-fg hover:bg-surface-2'}`}>
                <Icon className="text-[17px] shrink-0" /> {label}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
      <div className="p-2.5 border-t border-line">
        <NavLink to="/settings" onClick={onNavigate} className={({ isActive }) => `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm ${isActive ? 'bg-primary/10 text-primary font-medium' : 'text-muted hover:text-fg hover:bg-surface-2'}`}><LuSettings className="text-[17px]" /> Settings</NavLink>
      </div>
    </nav>
  );
}

// Authenticated app shell. Rendered inside <ProtectedRoute>, so `user` is always present.
const DashboardLayout = ({ children, wide = false, actions }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  return (
    <div className="min-h-screen bg-bg">
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-60 bg-surface border-r border-line z-30"><Sidebar /></aside>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-64 bg-surface border-r border-line"><Sidebar onNavigate={() => setMobileOpen(false)} /></aside>
          <button type="button" className="absolute top-3 left-[17rem] btn-secondary p-2" onClick={() => setMobileOpen(false)} aria-label="Close menu"><LuX /></button>
        </div>
      )}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 h-14 bg-bg/85 backdrop-blur border-b border-line flex items-center gap-3 px-4 sm:px-6">
          <button type="button" className="lg:hidden btn-ghost p-2 -ml-2" onClick={() => setMobileOpen(true)} aria-label="Open menu"><LuMenu className="text-lg" /></button>
          <div className="lg:hidden"><Logo to="/dashboard" compact /></div>
          <div className="flex-1 min-w-0 flex items-center gap-2">{actions}</div>
          <Notifications />
          <UserMenu />
        </header>
        <main className={`mx-auto px-4 sm:px-6 py-6 ${wide ? 'max-w-[1600px]' : 'max-w-6xl'}`}>{children}</main>
      </div>
    </div>
  );
};

export default DashboardLayout;
