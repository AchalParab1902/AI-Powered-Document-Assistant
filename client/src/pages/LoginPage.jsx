import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Mail } from 'lucide-react';
import useAuth from '../context/useAuth';
import { signInNotice } from '../api/account';
import { getApiError } from '../api/client';
import AuthFormField from '../components/AuthFormField';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';

// Why the user is here, see leaveAccount() in api/account.js.
const NOTICES = {
  'account-deleted': 'Your account and all its data were deleted.',
  'signed-out-everywhere': 'You were signed out on all devices.',
};

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Set when the user has just created an account.
  const registeredEmail = location.state?.registeredEmail;

  const [leftBecause] = useState(signInNotice.read);
  useEffect(() => signInNotice.clear(), []);
  const notice = registeredEmail ? 'Your account is ready. Sign in to continue.' : NOTICES[leftBecause];

  const [email, setEmail] = useState(registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState({ message: '', fieldErrors: {} });

  // Where to go after login: the protected page that sent us here, or the dashboard.
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError({ message: '', fieldErrors: {} });
    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiError(err));
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mb-8">
        <h1 className="text-[28px] font-semibold text-ink-900 tracking-tight">Welcome back</h1>
        <p className="mt-2 text-[15px] text-ink-500">Sign in to continue to your documents and conversations.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormAlert message={error.message} />
        {notice && !error.message && (
          <p role="status" className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-800">
            <CheckCircle2 className="w-[18px] h-[18px] mt-px flex-shrink-0 text-emerald-500" aria-hidden="true" />
            {notice}
          </p>
        )}

        <AuthFormField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          autoFocus={!registeredEmail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={error.fieldErrors.email}
        />

        <AuthFormField
          id="password"
          label="Password"
          labelAction={
            <Link to="/forgot-password" state={{ email }} className="text-sm font-medium text-brand-600 hover:text-brand-700 transition">
              Forgot password?
            </Link>
          }
          icon={Lock}
          type="password"
          autoComplete="current-password"
          required
          autoFocus={Boolean(registeredEmail)}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          error={error.fieldErrors.password}
        />

        <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight} className="w-full !mt-7">
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-500">
        New to DocuMind?{' '}
        <Link to="/register" state={location.state} className="font-semibold text-brand-600 hover:text-brand-700 transition">
          Create an account
        </Link>
      </p>
    </>
  );
}
