import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { getApiError } from '../api/client';
import { requestResetCode, resetPassword, verifyResetCode } from '../api/password';
import AuthFormField from '../components/AuthFormField';
import CodeForm from '../components/CodeForm';
import FormAlert from '../components/FormAlert';
import NewPasswordFields from '../components/NewPasswordFields';
import Button from '../components/ui/Button';
import { confirmError, isEmail, passwordError } from '../utils/password';

const NO_ERROR = { message: '', fieldErrors: {} };

// Survives a refresh of this tab, because people leave the page to read the
// email. Holds no password and is useless without the code.
const STORAGE_KEY = 'docAssistant.passwordReset';
const pending = {
  load() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
      return saved?.expiresAt > Date.now() ? saved : null;
    } catch {
      return null;
    }
  },
  save: (value) => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value)),
  clear: () => sessionStorage.removeItem(STORAGE_KEY),
};

function Heading({ title, children }) {
  return (
    <div className="mb-8">
      <h1 className="text-[28px] font-semibold text-ink-900 tracking-tight">{title}</h1>
      <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">{children}</p>
    </div>
  );
}

function EmailStep({ initialEmail, initialError, onSent }) {
  const [email, setEmail] = useState(initialEmail);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState({ ...NO_ERROR, message: initialError });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isEmail(email)) return setError({ message: '', fieldErrors: { email: 'Please provide a valid email address' } });
    setSubmitting(true);
    setError(NO_ERROR);
    try {
      return onSent({ email: email.trim(), ...(await requestResetCode(email)) });
    } catch (err) {
      setError(getApiError(err));
      return setSubmitting(false);
    }
  }

  return (
    <>
      <Heading title="Forgot your password?">Enter the email of your account and we will send you a code to choose a new one.</Heading>
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormAlert message={error.fieldErrors.email ? '' : error.message} />
        <AuthFormField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={error.fieldErrors.email}
        />
        <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight} className="w-full !mt-7">
          {submitting ? 'Sending code…' : 'Send code'}
        </Button>
      </form>
    </>
  );
}

function PasswordStep({ resetToken, onDone, onExpired }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(NO_ERROR);

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = { password: passwordError(password), confirmPassword: confirmError(password, confirmPassword) };
    if (fieldErrors.password || fieldErrors.confirmPassword) return setError({ message: '', fieldErrors });
    setSubmitting(true);
    setError(NO_ERROR);
    try {
      await resetPassword(resetToken, password);
      return onDone();
    } catch (err) {
      const problem = getApiError(err);
      if (problem.code === 'CODE_EXPIRED') return onExpired(problem.message);
      setError(problem);
      return setSubmitting(false);
    }
  }

  return (
    <>
      <Heading title="Choose a new password">Use one that you do not use anywhere else. All your devices will be signed out.</Heading>
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormAlert message={error.fieldErrors.password ? '' : error.message} />
        <NewPasswordFields
          label="New password"
          confirmLabel="Confirm new password"
          autoFocus
          password={password}
          onPassword={setPassword}
          confirmPassword={confirmPassword}
          onConfirmPassword={setConfirmPassword}
          errors={error.fieldErrors}
        />
        <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight} className="w-full !mt-7">
          {submitting ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </>
  );
}

// Forgot password: email -> code -> new password -> done.
export default function ForgotPasswordPage() {
  const location = useLocation();
  const [request, setRequest] = useState(pending.load); // { email, requestId, expiresAt, resendAt }
  const [resetToken, setResetToken] = useState(null);
  const [done, setDone] = useState(false);
  const [startError, setStartError] = useState('');

  function update(next) {
    if (next) pending.save(next);
    else pending.clear();
    setRequest(next);
    setResetToken(null);
  }

  if (done) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-[28px] font-semibold text-ink-900 tracking-tight">Password changed</h1>
        <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">You can now sign in with your new password.</p>
        <Button to="/login" size="lg" iconRight={ArrowRight} className="w-full mt-7">
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <>
      {!request && (
        <EmailStep
          initialEmail={location.state?.email ?? ''}
          initialError={startError}
          onSent={(next) => {
            setStartError('');
            update(next);
          }}
        />
      )}

      {request && !resetToken && (
        <>
          <Heading title="Check your email">
            If <span className="font-medium text-ink-900 break-all">{request.email}</span> has an account, we sent it a 6-digit code.{' '}
            <button type="button" onClick={() => update(null)} className="font-semibold text-brand-600 hover:text-brand-700 transition">
              Change email
            </button>
          </Heading>
          <CodeForm
            request={request}
            onSubmit={async (code) => {
              const token = await verifyResetCode(request.requestId, code);
              pending.clear();
              setResetToken(token);
            }}
            onResend={async () => update({ email: request.email, ...(await requestResetCode(request.email)) })}
          />
        </>
      )}

      {resetToken && (
        <PasswordStep
          resetToken={resetToken}
          onDone={() => setDone(true)}
          onExpired={(message) => {
            setStartError(message);
            update(null);
          }}
        />
      )}

      <p className="mt-8 text-center text-sm">
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-ink-500 hover:text-ink-900 transition">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to sign in
        </Link>
      </p>
    </>
  );
}
