import { useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, HardDrive, Megaphone, ShieldCheck, X, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getApiError } from '../api/client';
import { deleteNotification, markAllNotificationsRead, markNotificationRead } from '../api/notifications';
import { useWorkspace } from '../context/WorkspaceContext';
import useDismiss from '../hooks/useDismiss';
import { formatTimeAgo } from '../utils/format';
import ErrorState from './ui/ErrorState';
import { useToast } from './ui/Toast';

const TYPES = {
  document_ready: { icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-600' },
  document_failed: { icon: XCircle, className: 'bg-red-50 text-red-600' },
  account: { icon: ShieldCheck, className: 'bg-brand-50 text-brand-600' },
  storage: { icon: HardDrive, className: 'bg-amber-50 text-amber-600' },
  update: { icon: Megaphone, className: 'bg-brand-50 text-brand-600' },
};

const asRead = (n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() });

// The bell in the top bar.
export default function NotificationMenu() {
  const { inbox, setInbox, loadNotifications } = useWorkspace();
  const { notifications, unread, loading, error } = inbox;
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const rootRef = useDismiss(open, () => setOpen(false));

  // Shows the change at once. If the server refuses it, loads the real state again.
  async function change(update, request) {
    setInbox((prev) => ({ ...prev, ...update(prev) }));
    try {
      await request();
    } catch (err) {
      toast.error('Could not update notifications', getApiError(err).message);
      loadNotifications();
    }
  }

  function openNotification(n) {
    setOpen(false);
    if (!n.readAt) {
      change(
        (prev) => ({ unread: prev.unread - 1, notifications: prev.notifications.map((x) => (x.id === n.id ? asRead(x) : x)) }),
        () => markNotificationRead(n.id),
      );
    }
    if (n.link) navigate(n.link);
  }

  async function remove(n) {
    await change(
      (prev) => ({ unread: prev.unread - (n.readAt ? 0 : 1), notifications: prev.notifications.filter((x) => x.id !== n.id) }),
      () => deleteNotification(n.id),
    );
    loadNotifications(); // brings in an older one that did not fit before
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open) loadNotifications();
          setOpen(!open);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        title="Notifications"
        className={`relative w-9 h-9 rounded-lg flex items-center justify-center transition hover:bg-ink-100 hover:text-ink-900 ${open ? 'bg-ink-100 text-ink-900' : 'text-ink-500'}`}
      >
        <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-danger text-white text-[10px] font-semibold leading-4 text-center ring-2 ring-surface" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 bg-surface rounded-2xl border border-ink-200/80 shadow-overlay overflow-hidden animate-scale-in origin-top-right z-40"
        >
          <div className="px-4 h-12 flex items-center justify-between border-b border-ink-100">
            <h2 className="text-sm font-semibold text-ink-900">Notifications</h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => change((prev) => ({ unread: 0, notifications: prev.notifications.map(asRead) }), markAllNotificationsRead)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:text-brand-700 transition"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-[min(28rem,calc(100dvh-9rem))] overflow-y-auto scroll-thin">
            {loading ? (
              <div className="p-4 space-y-4" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3">
                    <span className="skeleton w-8 h-8" />
                    <span className="flex-1 space-y-2">
                      <span className="block skeleton h-3 w-1/2" />
                      <span className="block skeleton h-3 w-4/5" />
                    </span>
                  </div>
                ))}
              </div>
            ) : error && notifications.length === 0 ? (
              <ErrorState message="Notifications could not be loaded." onRetry={loadNotifications} className="py-8" />
            ) : notifications.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Bell className="mx-auto w-6 h-6 text-ink-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-ink-900">You are all caught up</p>
                <p className="mt-1 text-xs text-ink-500">News about your documents and account appears here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-ink-100">
                {notifications.map((n) => {
                  const { icon: Icon, className } = TYPES[n.type] ?? TYPES.update;
                  return (
                    <li key={n.id} className={`group relative ${n.readAt ? '' : 'bg-brand-50/40'}`}>
                      <button type="button" onClick={() => openNotification(n)} className="w-full flex gap-3 pl-4 pr-10 py-3 text-left transition hover:bg-ink-50">
                        <span className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${className}`}>
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 text-[13px] font-semibold text-ink-900">
                            {n.title}
                            {!n.readAt && <span className="w-1.5 h-1.5 rounded-full bg-primary" title="Unread" />}
                          </span>
                          <span className="mt-0.5 text-xs text-ink-500 leading-relaxed break-words line-clamp-3">{n.message}</span>
                          <span className="mt-1 block text-[11px] text-ink-400">{formatTimeAgo(n.createdAt)}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(n)}
                        aria-label={`Remove notification: ${n.title}`}
                        className="absolute right-2.5 top-2.5 p-1 rounded-md text-ink-400 transition hover:text-ink-700 hover:bg-ink-200/60 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
