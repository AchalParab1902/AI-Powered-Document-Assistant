import { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { notifyDocumentsChanged } from '../api/documents';
import DocumentUpload from './DocumentUpload';
import Modal from './ui/Modal';
import { useToast } from './ui/Toast';

// What to do after every successful upload, wherever it was made.
export function useAnnounceUpload() {
  const toast = useToast();
  return (document) => {
    notifyDocumentsChanged();
    toast.success('Upload complete', `Reading the text of ${document.originalName}…`);
  };
}

// "Upload PDF" from anywhere in the app.
export default function UploadModal({ onClose }) {
  const announce = useAnnounceUpload();
  const [busy, setBusy] = useState(false);

  return (
    <Modal open onClose={onClose} busy={busy} size="lg" icon={UploadCloud} title="Upload a PDF" description="You can ask questions about it as soon as it has been processed.">
      <DocumentUpload
        className="mt-5"
        onBusyChange={setBusy}
        onUploaded={(document) => {
          announce(document);
          onClose();
        }}
      />
    </Modal>
  );
}
