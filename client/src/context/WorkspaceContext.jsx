import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DOCUMENTS_CHANGED_EVENT, getDocumentStats, notifyDocumentsChanged } from '../api/documents';
import { listNotifications } from '../api/notifications';
import AiActionModal from '../components/AiActionModal';
import UploadModal from '../components/UploadModal';
import { useToast } from '../components/ui/Toast';

const POLL_MS = 2500; // while a document is being processed
const NOTIFICATIONS_MS = 60_000;
const ANNOUNCED = { document_ready: 'success', document_failed: 'error' };

const WorkspaceContext = createContext(null);

// What every signed-in page can use: the upload and AI action dialogs, and the
// notifications. Also watches documents that are being processed, wherever the
// user is, and tells lists to reload (DOCUMENTS_CHANGED_EVENT) when one is done.
export function WorkspaceProvider({ children }) {
  const toast = useToast();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [aiAction, setAiAction] = useState(null); // { action, document }
  const [inbox, setInbox] = useState({ notifications: [], unread: 0, loading: true, error: false });
  const [processing, setProcessing] = useState(false);
  const seen = useRef(null); // ids of the notifications that were already there

  const loadNotifications = useCallback(async () => {
    try {
      const { notifications, unread } = await listNotifications({ limit: 15 });
      const newest = seen.current ? notifications.filter((n) => !seen.current.has(n.id) && !n.readAt) : [];
      seen.current = new Set([...(seen.current ?? []), ...notifications.map((n) => n.id)]);
      for (const n of newest) if (ANNOUNCED[n.type]) toast[ANNOUNCED[n.type]](n.title, n.message);
      setInbox({ notifications, unread, loading: false, error: false });
    } catch {
      setInbox((prev) => ({ ...prev, loading: false, error: true }));
    }
  }, [toast]);

  // On start and after every change: is anything being processed?
  useEffect(() => {
    let active = true;
    const check = () => {
      getDocumentStats()
        .then(({ byStatus }) => active && setProcessing(byStatus.Processing > 0))
        .catch(() => {}); // pages report connection problems
      loadNotifications();
    };
    check();
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, check);
    return () => {
      active = false;
      window.removeEventListener(DOCUMENTS_CHANGED_EVENT, check);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!processing) return undefined;
    let before = null;
    const timer = setInterval(() => {
      getDocumentStats()
        .then(({ byStatus }) => {
          const finished = `${byStatus.Ready}/${byStatus.Failed}`;
          if (byStatus.Processing === 0 || (before !== null && finished !== before)) notifyDocumentsChanged();
          before = finished;
        })
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [processing]);

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && loadNotifications(), NOTIFICATIONS_MS);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  const value = useMemo(
    () => ({
      openUpload: () => setUploadOpen(true),
      // action: a key of utils/aiActions.js. document: chosen already, optional.
      openAiAction: (action, document = null) => setAiAction({ action, document }),
      inbox,
      setInbox,
      loadNotifications,
    }),
    [inbox, loadNotifications],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
      {uploadOpen && <UploadModal onClose={() => setUploadOpen(false)} />}
      {aiAction && <AiActionModal action={aiAction.action} document={aiAction.document} onClose={() => setAiAction(null)} />}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return context;
}
