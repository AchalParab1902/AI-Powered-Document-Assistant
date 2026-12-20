import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { getApiError } from '../api/client';
import Button from './ui/Button';
import Modal from './ui/Modal';

// Asks for a new name. Show it only while it is needed, so it starts fresh.
// onRename(name): async; its error is shown in the dialog.
export default function RenameModal({ title, label, initialName, suffix, maxLength, onRename, onClose }) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const trimmed = name.trim();

  async function submit(e) {
    e.preventDefault();
    if (!trimmed) return setError('Please enter a name.');
    if (trimmed === initialName) return onClose();
    setSaving(true);
    try {
      await onRename(trimmed);
      return onClose();
    } catch (err) {
      setError(getApiError(err).message);
      return setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={saving}
      icon={Pencil}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="rename-form" loading={saving}>
            Save name
          </Button>
        </>
      }
    >
      <form id="rename-form" onSubmit={submit} className="mt-5" noValidate>
        <label htmlFor="rename-input" className="block text-sm font-medium text-ink-700">
          {label}
        </label>
        <div className="mt-1.5 relative">
          <input
            id="rename-input"
            data-autofocus
            className={`input ${suffix ? 'pr-14' : ''}`}
            value={name}
            maxLength={maxLength}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'rename-error' : undefined}
            autoComplete="off"
          />
          {suffix && <span className="absolute inset-y-0 right-3.5 flex items-center text-sm text-ink-400 pointer-events-none">{suffix}</span>}
        </div>
        {error && (
          <p id="rename-error" className="mt-1.5 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
