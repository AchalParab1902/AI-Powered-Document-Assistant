import { useState } from 'react';
import { KeyRound, Trash2, TriangleAlert, Type } from 'lucide-react';
import { deleteAccount, leaveAccount } from '../../api/account';
import { getApiError } from '../../api/client';
import AuthFormField from '../AuthFormField';
import FormAlert from '../FormAlert';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import SettingsCard from './SettingsCard';

const WORD = 'DELETE';
const NO_ERROR = { message: '', fieldErrors: {} };

function DeleteAccountModal({ onClose }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(NO_ERROR);

  async function handleSubmit(e) {
    e.preventDefault();
    setDeleting(true);
    setError(NO_ERROR);
    try {
      await deleteAccount(password, confirmation);
      leaveAccount('account-deleted');
    } catch (err) {
      const { message, fieldErrors } = getApiError(err);
      setError({ message: fieldErrors.password || fieldErrors.confirmation ? '' : message, fieldErrors });
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={deleting}
      tone="danger"
      icon={TriangleAlert}
      title="Delete your account?"
      description="Your account and everything in it will be deleted for good. Nobody can bring it back."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button type="submit" form="delete-account" variant="danger" icon={Trash2} loading={deleting} disabled={!password || confirmation !== WORD}>
            {deleting ? 'Deleting…' : 'Delete my account'}
          </Button>
        </>
      }
    >
      <form id="delete-account" onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        <FormAlert message={error.message} />
        <AuthFormField
          id="deletePassword"
          label="Current password"
          icon={KeyRound}
          type="password"
          autoComplete="current-password"
          data-autofocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={deleting}
          error={error.fieldErrors.password}
        />
        <AuthFormField
          id="deleteConfirmation"
          label={`Type ${WORD} to confirm`}
          icon={Type}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          disabled={deleting}
          error={error.fieldErrors.confirmation}
        />
      </form>
    </Modal>
  );
}

export default function DangerSettings() {
  const [asking, setAsking] = useState(false);
  return (
    <SettingsCard danger title="Delete account" text="This deletes the following for good. It cannot be undone.">
      <ul className="list-disc pl-5 space-y-1.5 text-sm text-ink-600">
        <li>All your documents, with their text and search data</li>
        <li>All your conversations with the AI</li>
        <li>Your profile, photo, settings and notifications</li>
      </ul>
      <p className="mt-4 text-sm text-ink-500">Download documents you want to keep first. You will be signed out on all devices.</p>
      <Button variant="danger" icon={Trash2} onClick={() => setAsking(true)} className="mt-6">
        Delete account
      </Button>
      {asking && <DeleteAccountModal onClose={() => setAsking(false)} />}
    </SettingsCard>
  );
}
