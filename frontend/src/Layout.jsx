import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { get } from '../services/api';

const Logo = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#1F8A7D" />
    <path d="M8 22V10h4v4h8v-4h4v12h-4v-4h-8v4z" fill="#fff" />
  </svg>
);

export const NOTIF_EVENT = 'notifications:changed';
export const notifyChanged = () => window.dispatchEvent(new Event(NOTIF_EVENT));

export default function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    const load = () => get('/notifications/unread-count').then((r) => setUnread(r.unread)).catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener(NOTIF_EVENT, load);
    return () => { clearInterval(timer); window.removeEventListener(NOTIF_EVENT, load); };
  }, []);

  const link = (to, label, extra) => (
    <NavLink to={to} end={to === '/'}>{label}{extra}</NavLink>
  );
  const bell = unread > 0 ? <span className="pill">{unread}</span> : null;

  return (
    <div className="shell">
      <div className="topbar">
        <strong>Harbor Bank</strong>
        <button onClick={() => setOpen(true)} aria-label="Open menu">Menu {unread > 0 && `(${unread})`}</button>
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand"><Logo /> Harbor Bank</div>
        <nav className="nav">
          {link('/', 'Dashboard')}
          {isAdmin && link('/customers', 'Customers')}
          {isAdmin && link('/users', 'Users')}
          {link('/accounts', 'Accounts')}
          <div className="group">Money</div>
          {link('/transactions', 'New transaction')}
          {link('/history', 'Transaction history')}
          <div className="group">Events</div>
          {isAdmin ? link('/events', 'Manage events') : link('/events', 'Available events')}
          {!isAdmin && link('/subscriptions', 'My subscriptions')}
          {link('/notifications', 'Notifications', bell)}
          <div className="group">Account</div>
          {link('/profile', 'Profile')}
        </nav>
        <div className="sidebar-foot">
          <strong>{user.full_name}</strong>
          <span>{isAdmin ? 'Administrator' : 'Customer'} · @{user.username}</span>
          <button onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
