import { Monitor, Moon, Sun } from 'lucide-react';
import { updateSettings } from '../api/account';
import { getApiError } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useToast } from './ui/Toast';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

// Light, dark, or the same as the device. Shown at once, and saved in the
// account for the user's other devices.
export default function ThemePicker() {
  const { choice, setTheme } = useTheme();
  const toast = useToast();

  async function choose(theme) {
    if (theme === choice) return;
    setTheme(theme);
    try {
      await updateSettings({ theme });
    } catch (err) {
      toast.error('Theme changed only in this browser', getApiError(err).message);
    }
  }

  return (
    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-ink-100" role="group" aria-label="Theme">
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={choice === value}
          onClick={() => choose(value)}
          className={`h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-medium transition ${
            choice === value ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-900'
          }`}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
