import { useState } from 'react';
import { BookOpen, Download, MessageSquareText, Pencil, Sparkles, Star, StarOff, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getApiError } from '../../api/client';
import { deleteDocument, downloadDocument, notifyDocumentsChanged, updateDocument } from '../../api/documents';
import { useWorkspace } from '../../context/WorkspaceContext';
import DeleteModal from '../DeleteModal';
import RenameModal from '../RenameModal';
import Menu from '../ui/Menu';
import { useToast } from '../ui/Toast';

// Adds or removes a favorite. Lists reload themselves afterwards.
export function useToggleFavorite() {
  const toast = useToast();
  return async (document) => {
    try {
      await updateDocument(document.id, { isFavorite: !document.isFavorite });
      notifyDocumentsChanged();
      toast.success(document.isFavorite ? 'Removed from favorites' : 'Added to favorites', document.originalName);
    } catch (err) {
      toast.error('Could not change favorites', getApiError(err).message);
    }
  };
}

// The "…" menu of a document, with the dialogs it opens.
// afterDelete: path to go to, for pages about this one document.
export default function DocumentMenu({ document, afterDelete, className }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { openAiAction } = useWorkspace();
  const toggleFavorite = useToggleFavorite();
  const [dialog, setDialog] = useState(null); // 'rename' | 'delete'
  const ready = document.status === 'Ready';
  const hint = document.status === 'Failed' ? 'This document could not be processed' : 'Available once processing is finished';
  const close = () => setDialog(null);

  async function download() {
    toast.info('Preparing download', document.originalName);
    try {
      await downloadDocument(document);
    } catch (err) {
      toast.error('Could not download', getApiError(err).message);
    }
  }

  return (
    <>
      <Menu
        label={`Actions for ${document.originalName}`}
        className={className}
        items={[
          { label: 'Open document', icon: BookOpen, to: `/documents/${document.id}` },
          { label: 'Ask AI', icon: MessageSquareText, to: `/chat/${document.id}`, disabled: !ready, hint },
          { label: 'Summarize', icon: Sparkles, onSelect: () => openAiAction('summary', document), disabled: !ready, hint },
          '-',
          { label: 'Rename', icon: Pencil, onSelect: () => setDialog('rename') },
          {
            label: document.isFavorite ? 'Remove from favorites' : 'Add to favorites',
            icon: document.isFavorite ? StarOff : Star,
            onSelect: () => toggleFavorite(document),
          },
          { label: 'Download', icon: Download, onSelect: download },
          '-',
          { label: 'Delete', icon: Trash2, onSelect: () => setDialog('delete'), danger: true },
        ]}
      />
      {dialog === 'rename' && (
        <RenameModal
          title="Rename document"
          label="Document name"
          initialName={document.originalName.replace(/\.pdf$/i, '')}
          suffix=".pdf"
          maxLength={250}
          onRename={async (name) => {
            await updateDocument(document.id, { name });
            notifyDocumentsChanged();
            toast.success('Document renamed');
          }}
          onClose={close}
        />
      )}
      {dialog === 'delete' && (
        <DeleteModal
          title="Delete this document?"
          description={
            <>
              <span className="font-medium text-ink-800 break-all">{document.originalName}</span> will be permanently removed, along with its
              extracted text and search data. This cannot be undone. Conversations about it stay in your chat history, including the passages
              they quote.
            </>
          }
          confirmLabel="Delete document"
          onDelete={async () => {
            await deleteDocument(document.id);
            toast.success('Document deleted', `${document.originalName} and its data were removed.`);
            if (afterDelete) navigate(afterDelete, { replace: true });
            notifyDocumentsChanged();
          }}
          onClose={close}
        />
      )}
    </>
  );
}
