import { Lock, ShieldCheck } from 'lucide-react';
import AuthFormField from './AuthFormField';
import { PASSWORD_MIN_LENGTH } from '../utils/password';

// 0-3 bars, a rough guide only.
function passwordStrength(password) {
  let score = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /\d|[^A-Za-z]/.test(password)) score += 1;
  return score;
}

const STRENGTH = [
  { label: 'Too short', bar: 'bg-red-400', text: 'text-red-600' },
  { label: 'Fair', bar: 'bg-amber-400', text: 'text-amber-600' },
  { label: 'Good', bar: 'bg-brand-500', text: 'text-brand-600' },
  { label: 'Strong', bar: 'bg-emerald-500', text: 'text-emerald-600' },
];

function StrengthMeter({ password }) {
  if (!password) return null;
  const score = passwordStrength(password);
  const level = password.length < PASSWORD_MIN_LENGTH ? STRENGTH[0] : STRENGTH[score];
  return (
    <div className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="flex-1 grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1 rounded-full transition-colors ${n <= Math.max(score, 1) ? level.bar : 'bg-ink-200'}`} />
        ))}
      </div>
      <span className={`text-xs font-medium ${level.text}`}>{level.label}</span>
    </div>
  );
}

// A new password, typed twice, with a strength meter. errors: { password, confirmPassword }
export default function NewPasswordFields({ label = 'Password', confirmLabel = 'Confirm password', autoFocus, password, onPassword, confirmPassword, onConfirmPassword, errors }) {
  return (
    <>
      <div>
        <AuthFormField
          id="password"
          label={label}
          icon={Lock}
          type="password"
          autoComplete="new-password"
          required
          autoFocus={autoFocus}
          minLength={PASSWORD_MIN_LENGTH}
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
          error={errors.password}
        />
        {!errors.password && <StrengthMeter password={password} />}
      </div>

      <AuthFormField
        id="confirmPassword"
        label={confirmLabel}
        icon={ShieldCheck}
        type="password"
        autoComplete="new-password"
        required
        value={confirmPassword}
        onChange={(e) => onConfirmPassword(e.target.value)}
        placeholder="Re-enter your password"
        error={errors.confirmPassword}
      />
    </>
  );
}
