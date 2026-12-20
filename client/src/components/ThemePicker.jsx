import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

// Light, dark, or the same as the device.
export default function ThemePicker() {
  const { choice, setTheme } = useTheme();
  return (
    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-ink-100" role="group" aria-label="Theme">
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={choice === value}
          onClick={() => setTheme(value)}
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
