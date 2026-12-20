import { useState } from 'react';
import { FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { deleteSession, notifySessionsChanged, renameSession, sessionPath } from '../../api/chat';
import DeleteModal from '../DeleteModal';
import RenameModal from '../RenameModal';
import Menu from '../ui/Menu';
import { useToast } from '../ui/Toast';

// The "…" menu of a conversation, with the dialogs it opens.
// onRenamed(session) and afterDelete (a path) are for the conversation's own page.
export default function SessionMenu({ session, showOpen = true, onRenamed, afterDelete, className }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null); // 'rename' | 'delete'
  const close = () => setDialog(null);

  return (
    <>
      <Menu
        label={`Actions for conversation ${session.title}`}
        className={className}
        items={[
          showOpen && { label: 'Open', icon: FolderOpen, to: sessionPath(session.id) },
          { label: 'Rename', icon: Pencil, onSelect: () => setDialog('rename') },
          '-',
          { label: 'Delete', icon: Trash2, onSelect: () => setDialog('delete'), danger: true },
        ]}
      />
      {dialog === 'rename' && (
        <RenameModal
          title="Rename conversation"
          label="Title"
          initialName={session.title}
          maxLength={120}
          onRename={async (title) => {
            const renamed = await renameSession(session.id, title);
            onRenamed?.(renamed);
            notifySessionsChanged();
            toast.success('Conversation renamed');
          }}
          onClose={close}
        />
      )}
      {dialog === 'delete' && (
        <DeleteModal
          title="Delete this conversation?"
          description={
            <>
              <span className="font-medium text-ink-800 break-words">{session.title}</span> and all its messages will be permanently removed. The
              document itself is kept.
            </>
          }
          confirmLabel="Delete conversation"
          onDelete={async () => {
            await deleteSession(session.id);
            toast.success('Conversation deleted');
            if (afterDelete) navigate(afterDelete, { replace: true });
            notifySessionsChanged();
          }}
          onClose={close}
        />
      )}
    </>
  );
}
