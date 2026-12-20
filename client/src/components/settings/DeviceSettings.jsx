import { useState } from 'react';
import { CircleHelp, Laptop, LogOut, Smartphone, Tablet } from 'lucide-react';
import { leaveAccount, listDevices, signOutDevice, signOutEverywhere } from '../../api/account';
import { getApiError } from '../../api/client';
import useLoad from '../../hooks/useLoad';
import { formatDate, formatTimeAgo } from '../../utils/format';
import Button from '../ui/Button';
import ErrorState from '../ui/ErrorState';
import Modal from '../ui/Modal';
import { useToast } from '../ui/Toast';
import SettingsCard from './SettingsCard';

const ICONS = { desktop: Laptop, mobile: Smartphone, tablet: Tablet, unknown: CircleHelp };

// device: one of the list, or 'all'.
function SignOutModal({ device, onClose, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const all = device === 'all';

  async function confirm() {
    setBusy(true);
    try {
      if (all) {
        await signOutEverywhere();
        leaveAccount('signed-out-everywhere');
        return;
      }
      await signOutDevice(device.id);
      toast.success('Device signed out', device.device);
      onDone();
    } catch (err) {
      // 404: it was signed out in the meantime, so only the list is old.
      if (err.response?.status === 404) return onDone();
      toast.error('Could not sign out', getApiError(err).message);
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      tone="danger"
      icon={LogOut}
      title={all ? 'Log out from all devices?' : 'Sign out this device?'}
      description={all ? 'You will be signed out everywhere, including here, and need your password to sign in again.' : `${device.device} will need your password to sign in again.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy} data-autofocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirm} loading={busy}>
            {all ? 'Log out everywhere' : 'Sign out'}
          </Button>
        </>
      }
    />
  );
}

export default function DeviceSettings() {
  const { data: devices, loading, error, reload } = useLoad(listDevices);
  const [asking, setAsking] = useState(null);

  return (
    <SettingsCard
      title="Active sessions"
      text="Browsers that are signed in to your account. If you do not recognise one, sign it out and change your password."
      action={
        <Button variant="secondary" size="sm" icon={LogOut} onClick={() => setAsking('all')} className="self-start flex-shrink-0">
          Log out from all devices
        </Button>
      }
    >
      {error && !devices ? (
        <ErrorState message={`Your devices could not be loaded. ${error}`} onRetry={reload} retrying={loading} className="py-6" />
      ) : !devices ? (
        <div className="space-y-3" role="status">
          <span className="block skeleton h-14" />
          <span className="block skeleton h-14" />
          <span className="sr-only">Loading devices…</span>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-ink-100 border-y border-ink-100">
            {devices.map((device) => {
              const Icon = ICONS[device.kind];
              return (
                <li key={device.id} className="py-4 flex items-center gap-4">
                  <span className="w-10 h-10 rounded-xl bg-ink-100 text-ink-500 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink-900">
                      {device.device}
                      {device.isCurrent && <span className="h-5 px-2 inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">This device</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {device.isCurrent ? 'Active now' : `Last active: ${formatTimeAgo(device.lastActiveAt)}`} · Signed in: {formatDate(device.createdAt)}
                    </p>
                  </div>
                  {!device.isCurrent && (
                    <Button variant="ghost" size="sm" onClick={() => setAsking(device)} aria-label={`Sign out ${device.device}`}>
                      Sign out
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {!devices.some((d) => d.isCurrent) && (
            <p className="mt-4 text-sm text-ink-500">This browser signed in before this list existed. It appears here after you sign in again.</p>
          )}
        </>
      )}
      {asking && (
        <SignOutModal
          device={asking}
          onClose={() => setAsking(null)}
          onDone={() => {
            setAsking(null);
            reload({ silent: true });
          }}
        />
      )}
    </SettingsCard>
  );
}
