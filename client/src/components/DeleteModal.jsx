import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { getApiError } from '../api/client';
import Button from './ui/Button';
import Modal from './ui/Modal';
import { useToast } from './ui/Toast';

// Asks before something is deleted for good. onDelete: async.
export default function DeleteModal({ title, description, confirmLabel, onDelete, onClose }) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  async function confirm() {
    setDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      toast.error('Could not delete', getApiError(err).message);
      setDeleting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={deleting}
      tone="danger"
      icon={Trash2}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={deleting} data-autofocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirm} loading={deleting} icon={Trash2}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
