import { useCallback, useEffect } from 'react';
import { ArrowRight, FileStack, HardDrive, MessageCircleQuestion, MessagesSquare, Sparkles, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listSessions, SESSIONS_CHANGED_EVENT, sessionPath } from '../api/chat';
import { getDashboard } from '../api/dashboard';
import { DOCUMENTS_CHANGED_EVENT, listDocuments } from '../api/documents';
import SessionMenu from '../components/chat/SessionMenu';
import { ActivityCard, Card, Change, ChartCard, questionDetail, StatCard, StorageBar, StorageCard } from '../components/dashboard/widgets';
import DocumentList, { DocumentListSkeleton } from '../components/DocumentList';
import DocumentUpload from '../components/DocumentUpload';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { useAnnounceUpload } from '../components/UploadModal';
import useAuth from '../context/useAuth';
import { useWorkspace } from '../context/WorkspaceContext';
import useLoad from '../hooks/useLoad';
import { AI_ACTIONS } from '../utils/aiActions';
import { formatBytes, formatTimeAgo, plural } from '../utils/format';

const loadDashboard = () => getDashboard(30);
const loadDocuments = () => listDocuments({ limit: 5 });
const loadSessions = () => listSessions({ limit: 5 });
const DOCUMENT_EVENTS = [DOCUMENTS_CHANGED_EVENT];
const ALL_EVENTS = [DOCUMENTS_CHANGED_EVENT, SESSIONS_CHANGED_EVENT];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function ViewAll({ to, children }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-600 hover:text-brand-700 transition whitespace-nowrap">
      {children}
      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
    </Link>
  );
}

function Stats({ dashboard }) {
  const loading = !dashboard;
  const failed = dashboard?.documents.byStatus.Failed;
  const processing = dashboard?.documents.byStatus.Processing;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <StatCard
        icon={FileStack}
        label="Total documents"
        to="/documents"
        loading={loading}
        value={dashboard?.documents.total.toLocaleString()}
        badge={dashboard && <Change percent={dashboard.documents.period.changePercent} days={30} />}
        detail={
          dashboard &&
          [`${dashboard.documents.period.current} added in 30 days`, processing > 0 && `${processing} processing`, failed > 0 && `${failed} failed`].filter(Boolean).join(' · ')
        }
      />
      <StatCard icon={MessageCircleQuestion} label="Questions asked" to="/analytics" loading={loading} value={dashboard?.questions.total.toLocaleString()} detail={dashboard && questionDetail(dashboard)} />
      <StatCard
        icon={HardDrive}
        label="Storage used"
        to="/analytics"
        loading={loading}
        value={dashboard && formatBytes(dashboard.storage.used)}
        detail={dashboard && `${dashboard.storage.percent}% of ${formatBytes(dashboard.storage.limit)}`}
      >
        {dashboard && <StorageBar storage={dashboard.storage} className="h-1.5 mt-1.5 mb-2" />}
      </StatCard>
      <StatCard
        icon={MessagesSquare}
        label="Recent sessions"
        to="/history"
        loading={loading}
        value={dashboard?.sessions.activeThisWeek.toLocaleString()}
        detail={dashboard && `Active in the last 7 days, ${dashboard.sessions.total.toLocaleString()} in total`}
      />
    </div>
  );
}

function QuickActions() {
  const { openAiAction } = useWorkspace();
  return (
    <Card title="AI quick actions" text="Pick a document, and the result is saved as a conversation.">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Object.entries(AI_ACTIONS).map(([key, { label, text, icon: Icon }]) => (
          <button
            key={key}
            type="button"
            onClick={() => openAiAction(key)}
            className="group flex items-center gap-3 p-3 rounded-xl border border-ink-200/80 text-left transition hover:border-brand-300 hover:bg-brand-50/40"
          >
            <span className="w-9 h-9 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0">
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink-900">{label}</span>
              <span className="block text-xs text-ink-500 truncate">{text}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}

function RecentDocuments() {
  const announce = useAnnounceUpload();
  const { data, loading, error, reload } = useLoad(loadDocuments, DOCUMENT_EVENTS);
  const documents = data?.documents ?? [];

  // See DocumentsPage: also covers documents that are processed very quickly.
  const hasProcessing = documents.some((d) => d.status === 'Processing');
  useEffect(() => {
    if (!hasProcessing) return undefined;
    const timer = setInterval(() => reload({ silent: true }), 3000);
    return () => clearInterval(timer);
  }, [hasProcessing, reload]);

  return (
    <Card title="Recent documents" action={documents.length > 0 && <ViewAll to="/documents">View all documents</ViewAll>} bodyClass="border-t border-ink-100">
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
      ) : !data ? (
        <DocumentListSkeleton rows={5} />
      ) : documents.length === 0 ? (
        <div className="p-5">
          <p className="mb-4 text-sm text-ink-500">Start by uploading a PDF. You can then ask questions about it, summarize it or turn it into a quiz.</p>
          <DocumentUpload onUploaded={announce} />
        </div>
      ) : (
        <DocumentList documents={documents} />
      )}
    </Card>
  );
}

function RecentConversations() {
  const { data, loading, error, reload } = useLoad(loadSessions, ALL_EVENTS);
  const { openAiAction } = useWorkspace();
  const sessions = data?.sessions ?? [];

  return (
    <Card title="Recent AI conversations" action={sessions.length > 0 && <ViewAll to="/history">View all</ViewAll>} bodyClass="border-t border-ink-100" className="lg:col-span-2">
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
      ) : !data ? (
        <DocumentListSkeleton rows={4} />
      ) : sessions.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="No conversations yet" text="Ask a question about a document and the conversation is saved here.">
          <Button variant="secondary" icon={Sparkles} onClick={() => openAiAction('ask')}>
            Ask your first question
          </Button>
        </EmptyState>
      ) : (
        <ul className="divide-y divide-ink-100">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-2 pl-5 pr-3 py-3 transition-colors hover:bg-ink-50/70">
              <Link to={sessionPath(s.id)} className="flex-1 min-w-0">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-ink-900 truncate" title={s.title}>
                    {s.title}
                  </span>
                  <span className="text-xs text-ink-500 whitespace-nowrap">{formatTimeAgo(s.updatedAt)}</span>
                </span>
                <span className="mt-0.5 block text-[13px] text-ink-500 truncate">{s.lastMessage?.text ?? 'No messages yet'}</span>
                <span className="mt-0.5 block text-xs text-ink-400 truncate">{s.documents.map((d) => d.originalName).join(' and ') || 'Document deleted'}</span>
              </Link>
              <Button to={sessionPath(s.id)} variant="secondary" size="sm" className="hidden sm:inline-flex" aria-label={`Open conversation ${s.title}`}>
                Open
              </Button>
              <SessionMenu session={s} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { openUpload, openAiAction } = useWorkspace();
  const load = useCallback(loadDashboard, []);
  const { data: dashboard, loading, error, reload } = useLoad(load, ALL_EVENTS);
  const firstName = user?.name?.split(/\s+/)[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900 tracking-tight">
            {greeting()}
            {firstName && `, ${firstName}`} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-1.5 text-sm text-ink-500">Welcome back to DocuMind. Here’s what’s happening with your documents today.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={Upload} onClick={openUpload}>
            Quick upload
          </Button>
          <Button variant="secondary" icon={Sparkles} onClick={() => openAiAction('ask')}>
            Ask AI
          </Button>
          <span className="pl-2">
            <ViewAll to="/documents">View all documents</ViewAll>
          </span>
        </div>
      </div>

      {error ? (
        <div className="card">
          <ErrorState message={`Your statistics could not be loaded. ${error}`} onRetry={() => reload()} retrying={loading} />
        </div>
      ) : (
        <Stats dashboard={dashboard} />
      )}

      <RecentDocuments />
      <QuickActions />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <RecentConversations />
        {!error && <ActivityCard dashboard={dashboard} />}
      </div>

      {!error && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartCard kind="uploads" dashboard={dashboard} />
          <ChartCard kind="questions" dashboard={dashboard} />
          <StorageCard dashboard={dashboard} limit={3} />
        </div>
      )}
      <p className="sr-only" role="status">
        {dashboard && `${plural(dashboard.documents.total, 'document')} loaded`}
      </p>
    </div>
  );
}
