import { useState } from 'react';
import { updateSettings } from '../../api/account';
import { getApiError } from '../../api/client';
import useAuth from '../../context/useAuth';
import Switch from '../ui/Switch';
import { useToast } from '../ui/Toast';
import SettingsCard from './SettingsCard';

const GROUPS = [
  {
    title: 'Documents',
    items: [
      { key: 'documentReady', label: 'Document processed', text: 'When a document is ready for questions.' },
      { key: 'documentFailed', label: 'Processing failed', text: 'When a document could not be read, with the reason.' },
    ],
  },
  {
    title: 'Email',
    items: [{ key: 'email', label: 'Email notifications', text: 'Also send document notifications and storage warnings to your email address.' }],
  },
  {
    title: 'Account',
    items: [{ key: 'security', label: 'Security alerts', text: 'In the app and by email, for example when your password changes. We recommend leaving this on.' }],
  },
];

export default function NotificationSettings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(() => new Set()); // keys being saved

  async function change(key, value) {
    if (busy.has(key)) return;
    const show = (next) => setUser((u) => u && { ...u, notifications: { ...u.notifications, [key]: next } });
    const mark = (on) =>
      setBusy((prev) => {
        const next = new Set(prev);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      });
    mark(true);
    show(value); // at once; taken back if it cannot be saved
    try {
      await updateSettings({ notifications: { [key]: value } });
      toast.success('Notification settings saved');
    } catch (err) {
      show(!value);
      toast.error('Could not save', getApiError(err).message);
    }
    mark(false);
  }

  return (
    <SettingsCard title="Notifications" text="Choose what you want to be told about. Changes are saved right away.">
      <div className="space-y-6">
        {GROUPS.map(({ title, items }) => (
          <div key={title}>
            <h3 className="text-xs font-semibold text-ink-500">{title}</h3>
            <ul className="mt-2 divide-y divide-ink-100 border-y border-ink-100">
              {items.map(({ key, label, text }) => (
                <li key={key} className="py-4 flex items-center justify-between gap-6">
                  <div className="min-w-0">
                    <p id={`${key}-label`} className="text-sm font-medium text-ink-900">
                      {label}
                    </p>
                    <p id={`${key}-text`} className="mt-0.5 text-sm text-ink-500">
                      {text}
                    </p>
                  </div>
                  <Switch checked={user.notifications[key]} onChange={(value) => change(key, value)} labelledBy={`${key}-label`} describedBy={`${key}-text`} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-5 text-xs text-ink-500 leading-relaxed">Codes you ask for, and a message to your old address when your email changes, are always sent.</p>
    </SettingsCard>
  );
}
