import { useState } from 'react';
import { ArrowRight, KeyRound } from 'lucide-react';
import { getApiError } from '../../api/client';
import { confirmChange, requestChangeCode } from '../../api/password';
import AuthFormField from '../AuthFormField';
import CodeForm from '../CodeForm';
import FormAlert from '../FormAlert';
import NewPasswordFields from '../NewPasswordFields';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';
import { confirmError, passwordError } from '../../utils/password';

const EMPTY = { current: '', password: '', confirmPassword: '' };
const NO_ERROR = { message: '', fieldErrors: {} };

// Current and new password -> code from the email -> changed.
export default function ChangePassword({ email }) {
  const toast = useToast();
  const [fields, setFields] = useState(EMPTY);
  const [request, setRequest] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(NO_ERROR);
  const clearError = (field) => setError((e) => ({ ...e, fieldErrors: { ...e.fieldErrors, [field]: undefined } }));
  const set = (name) => (value) => {
    setFields((f) => ({ ...f, [name]: value }));
    clearError(name === 'current' ? 'currentPassword' : name);
  };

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

