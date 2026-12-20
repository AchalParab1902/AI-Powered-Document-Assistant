import { useEffect, useRef } from 'react';
import { Navigate, NavLink, useParams } from 'react-router-dom';
import ChangePassword from '../components/settings/ChangePassword';
import DangerSettings from '../components/settings/DangerSettings';
import DeviceSettings from '../components/settings/DeviceSettings';
import NotificationSettings from '../components/settings/NotificationSettings';
import ProfileForm from '../components/settings/ProfileForm';
import SettingsCard from '../components/settings/SettingsCard';
import UsageSettings from '../components/settings/UsageSettings';
import ThemePicker from '../components/ThemePicker';
import PageHeader from '../components/ui/PageHeader';
import useAuth from '../context/useAuth';
import { SETTINGS_SECTIONS } from '../utils/settingsSections';

// One row of tabs above the content. It can be swiped sideways on small screens.
function SettingsTabs({ section }) {
  const activeRef = useRef(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [section]);

  return (
    <nav aria-label="Settings" className="-mx-4 sm:mx-0 border-b border-ink-200">
      <ul className="flex gap-1 overflow-x-auto scroll-thin px-4 sm:px-0">
        {SETTINGS_SECTIONS.map(({ id, label, icon: Icon, danger }) => {
          const active = id === section;
          const color = danger
            ? `text-red-600 ${active ? 'border-red-600' : 'border-transparent hover:border-red-200'}`
            : active
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-ink-600 hover:text-ink-900 hover:border-ink-300';
          return (
            <li key={id} ref={active ? activeRef : undefined}>
              <NavLink to={`/settings/${id}`} className={`flex items-center gap-2 h-11 px-3 border-b-2 text-sm font-medium whitespace-nowrap transition-colors ${color}`}>
                <Icon className={`w-4 h-4 flex-shrink-0 ${active || danger ? '' : 'text-ink-400'}`} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ProfileSettings() {
  return (
    <SettingsCard title="Profile" text="Only you can see these details.">
      <ProfileForm />
    </SettingsCard>
  );
}

function AppearanceSettings() {
  return (
    <SettingsCard title="Theme" text="Used on every page and on every device where you sign in. System follows the setting of the device.">
      <div className="max-w-sm">
        <ThemePicker />
      </div>
    </SettingsCard>
  );
}

function SecuritySettings() {
  const { user } = useAuth();
  return (
    <SettingsCard title="Change password" text="We confirm it with a code sent to your email. Your other devices will be signed out.">
      <ChangePassword email={user.email} />
    </SettingsCard>
  );
}

const PAGES = {
  profile: ProfileSettings,
  appearance: AppearanceSettings,
  security: SecuritySettings,
  notifications: NotificationSettings,
  usage: UsageSettings,
  devices: DeviceSettings,
  danger: DangerSettings,
};

export default function SettingsPage() {
  const { section } = useParams();
  if (!Object.hasOwn(PAGES, section ?? '')) return <Navigate to="/settings/profile" replace />;
  const Page = PAGES[section];

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" text="Your profile, preferences and account." />
      <SettingsTabs section={section} />
      <div key={section} className="max-w-3xl animate-fade-in">
        <Page />
      </div>
    </div>
  );
}
