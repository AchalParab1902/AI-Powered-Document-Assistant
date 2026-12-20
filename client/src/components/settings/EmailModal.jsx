import { useState } from 'react';
import { KeyRound, Mail } from 'lucide-react';
import { confirmEmail, requestEmailCode } from '../../api/account';
import { getApiError } from '../../api/client';
import useAuth from '../../context/useAuth';
import { isEmail } from '../../utils/password';
import AuthFormField from '../AuthFormField';
import CodeForm from '../CodeForm';
import FormAlert from '../FormAlert';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useToast } from '../ui/Toast';

const NO_ERROR = { message: '', fieldErrors: {} };

// New address and current password -> code from the new inbox -> changed.
export default function EmailModal({ onClose }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [request, setRequest] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(NO_ERROR);

  async function handleSubmit(e) {
    e.preventDefault();
    const fieldErrors = {
      ...(!isEmail(email) && { email: 'Please provide a valid email address' }),
      ...(!password && { currentPassword: 'Current password is required' }),
    };
    if (Object.keys(fieldErrors).length > 0) {
      setError({ message: '', fieldErrors });
      return;
    }
    setSending(true);
    setError(NO_ERROR);
    try {
      setRequest(await requestEmailCode(email, password));
    } catch (err) {
      const { message, fieldErrors: details } = getApiError(err);
      setError({ message: details.email || details.currentPassword ? '' : message, fieldErrors: details });
    }
    setSending(false);
  }

  if (request) {
    return (
      <Modal
        open
        onClose={onClose}
        icon={Mail}
        title="Enter the code"
        description={
          <>
            We sent a 6-digit code to <span className="font-medium text-ink-900 break-all">{email.trim()}</span>.
          </>
        }
      >
        <div className="mt-6">
          <CodeForm
            request={request}
            submitLabel="Change email"
            onSubmit={async (code) => {
              setUser(await confirmEmail(request.requestId, code));
              toast.success('Email address changed', 'Use the new one the next time you sign in.');
              onClose();
            }}
            onResend={async () => setRequest(await requestEmailCode(email, password))}
          />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={sending}
      icon={Mail}
      title="Change email address"
      description="We send a code to the new address to make sure it is yours."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" form="change-email" loading={sending}>
            {sending ? 'Sending code…' : 'Send code'}
          </Button>
        </>
      }
    >
      <form id="change-email" onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        <FormAlert message={error.message} />
        <AuthFormField
          id="newEmail"
          label="New email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          data-autofocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={error.fieldErrors.email}
        />
        <AuthFormField
          id="emailPassword"
          label="Current password"
          icon={KeyRound}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error.fieldErrors.currentPassword}
        />
      </form>
    </Modal>
  );
}
