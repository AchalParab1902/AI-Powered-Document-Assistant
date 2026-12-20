import { useState } from 'react';
import { ArrowRight, KeyRound } from 'lucide-react';
import { getApiError } from '../api/client';
import { confirmChange, requestChangeCode } from '../api/password';
import AuthFormField from '../components/AuthFormField';
import CodeForm from '../components/CodeForm';
import FormAlert from '../components/FormAlert';
import ThemePicker from '../components/ThemePicker';
import NewPasswordFields from '../components/NewPasswordFields';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import useAuth from '../context/useAuth';
import { confirmError, passwordError } from '../utils/password';

const EMPTY = { current: '', password: '', confirmPassword: '' };
const NO_ERROR = { message: '', fieldErrors: {} };

// Current and new password -> code from the email -> changed.
function ChangePassword({ email }) {
  const toast = useToast();
  const [fields, setFields] = useState(EMPTY);
  const [request, setRequest] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(NO_ERROR);
  const set = (name) => (value) => setFields((f) => ({ ...f, [name]: value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = {
      currentPassword: fields.current ? undefined : 'Current password is required',
      password: passwordError(fields.password),
      confirmPassword: confirmError(fields.password, fields.confirmPassword),
    };
    if (Object.values(fieldErrors).some(Boolean)) return setError({ message: '', fieldErrors });
    setSubmitting(true);
    setError(NO_ERROR);
    try {
      setRequest(await requestChangeCode(fields.current, fields.password));
    } catch (err) {
      const { message, fieldErrors: details } = getApiError(err);
      const named = { currentPassword: details.currentPassword, password: details.newPassword };
      setError({ message: named.currentPassword || named.password ? '' : message, fieldErrors: named });
    }
    return setSubmitting(false);
  }

  if (request) {
    return (
      <div className="max-w-[400px]">
        <p className="mb-5 text-sm text-ink-500 leading-relaxed">
          We sent a 6-digit code to <span className="font-medium text-ink-900 break-all">{email}</span>. Enter it to confirm your new password.
        </p>
        <CodeForm
          request={request}
          submitLabel="Change password"
          onSubmit={async (code) => {
            await confirmChange(request.requestId, code);
            toast.success('Password changed', 'Your other devices were signed out.');
            setFields(EMPTY);
            setRequest(null);
          }}
          onResend={async () => setRequest(await requestChangeCode(fields.current, fields.password))}
        />
        <Button variant="ghost" onClick={() => setRequest(null)} className="w-full mt-3">
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-[400px] space-y-5" noValidate>
      <FormAlert message={error.message} />
      <AuthFormField
        id="currentPassword"
        label="Current password"
        icon={KeyRound}
        type="password"
        autoComplete="current-password"
        required
        value={fields.current}
        onChange={(e) => set('current')(e.target.value)}
        placeholder="Enter your current password"
        error={error.fieldErrors.currentPassword}
      />
      <NewPasswordFields
        label="New password"
        confirmLabel="Confirm new password"
        password={fields.password}
        onPassword={set('password')}
        confirmPassword={fields.confirmPassword}
        onConfirmPassword={set('confirmPassword')}
        errors={error.fieldErrors}
      />
      <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight}>
        {submitting ? 'Sending code…' : 'Continue'}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink-900 tracking-tight">Account settings</h1>
        <p className="mt-1 text-sm text-ink-500">Your details and how you sign in.</p>
      </div>

      <section className="bg-surface rounded-2xl border border-ink-200/80 shadow-card p-5 sm:p-6 flex items-center gap-4" aria-label="Your details">
        <Avatar name={user.name} className="w-12 h-12 text-sm" />
        <div className="min-w-0">
          <p className="font-semibold text-ink-900 truncate">{user.name}</p>
          <p className="text-sm text-ink-500 truncate">{user.email}</p>
        </div>
      </section>

      <section className="card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" aria-labelledby="appearance">
        <div>
          <h2 id="appearance" className="text-base font-semibold text-ink-900">
            Appearance
          </h2>
          <p className="mt-1 text-sm text-ink-500">System follows the setting of your device. Saved in this browser.</p>
        </div>
        <div className="w-full sm:w-64 flex-shrink-0">
          <ThemePicker />
        </div>
      </section>

      <section className="bg-surface rounded-2xl border border-ink-200/80 shadow-card p-5 sm:p-6" aria-labelledby="change-password">
        <h2 id="change-password" className="text-base font-semibold text-ink-900">
          Change password
        </h2>
        <p className="mt-1 mb-6 text-sm text-ink-500">We confirm it with a code sent to your email. Your other devices will be signed out.</p>
        <ChangePassword email={user.email} />
      </section>
    </div>
  );
}
