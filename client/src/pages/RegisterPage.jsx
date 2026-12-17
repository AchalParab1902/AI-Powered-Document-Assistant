import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import useAuth from '../context/useAuth';
import { getApiError } from '../api/client';
import AuthFormField from '../components/AuthFormField';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';

const PASSWORD_MIN_LENGTH = 8;

// Same rules as the server, checked here first for instant feedback.
// The server still validates everything.
function validate({ name, email, password, confirmPassword }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Name is required';
  else if (name.trim().length > 60) errors.name = 'Name cannot exceed 60 characters';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Please provide a valid email address';
  if (password.length < PASSWORD_MIN_LENGTH) errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (!confirmPassword) errors.confirmPassword = 'Please confirm your password';
  else if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match';
  return errors;
}

// 0-3 bars, a rough guide only.
function passwordStrength(password) {
  if (!password) return 0;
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

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState({ message: '', fieldErrors: {} });

  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();

    const fieldErrors = validate({ name, email, password, confirmPassword });
    if (Object.keys(fieldErrors).length > 0) {
      setError({ message: '', fieldErrors });
      return;
    }

    setSubmitting(true);
    setError({ message: '', fieldErrors: {} });
    try {
      await register(name, email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiError(err));
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mb-8">
        <h1 className="text-[28px] font-semibold text-ink-900 tracking-tight">Create your account</h1>
        <p className="mt-2 text-[15px] text-ink-500">Start getting answers from your documents in minutes.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormAlert message={error.message} />

        <AuthFormField
          id="name"
          label="Full name"
          icon={User}
          type="text"
          autoComplete="name"
          required
          autoFocus
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Alice Smith"
          error={error.fieldErrors.name}
        />

        <AuthFormField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={error.fieldErrors.email}
        />

        <div>
          <AuthFormField
            id="password"
            label="Password"
            icon={Lock}
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
            error={error.fieldErrors.password}
          />
          {!error.fieldErrors.password && <StrengthMeter password={password} />}
        </div>

        <AuthFormField
          id="confirmPassword"
          label="Confirm password"
          icon={ShieldCheck}
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter your password"
          error={error.fieldErrors.confirmPassword}
        />

        <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight} className="w-full !mt-7">
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-500">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="font-semibold text-brand-600 hover:text-brand-700 transition">
          Sign in
        </Link>
      </p>
    </>
  );
}
