import { useCallback } from 'react';
import { ArrowRight, Files, HardDrive, MessageCircleQuestion, MessagesSquare } from 'lucide-react';
import { getDashboard } from '../../api/dashboard';
import { DOCUMENTS_CHANGED_EVENT } from '../../api/documents';
import useLoad from '../../hooks/useLoad';
import { formatBytes } from '../../utils/format';
import { StatCard, StorageCard } from '../dashboard/widgets';
import Button from '../ui/Button';
import ErrorState from '../ui/ErrorState';

const EVENTS = [DOCUMENTS_CHANGED_EVENT];

export default function UsageSettings() {
  const { data, loading, error, reload } = useLoad(useCallback(() => getDashboard(30), []), EVENTS);

  if (error && !data) {
    return (
      <div className="card">
        <ErrorState message={`Your usage could not be loaded. ${error}`} onRetry={reload} retrying={loading} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard icon={Files} label="Documents" to="/documents" loading={!data} value={data?.documents.total.toLocaleString()} detail={data && `${data.documents.byStatus.Ready} ready for questions`} />
        <StatCard icon={HardDrive} label="Storage used" to="/documents" loading={!data} value={data && formatBytes(data.storage.used)} detail={data && `${data.storage.percent}% of ${formatBytes(data.storage.limit)}`} />
        <StatCard icon={MessageCircleQuestion} label="Questions asked" to="/analytics" loading={!data} value={data?.questions.total.toLocaleString()} detail={data && `${data.questions.thisMonth} this month`} />
        <StatCard icon={MessagesSquare} label="Conversations" to="/history" loading={!data} value={data?.sessions.total.toLocaleString()} detail={data && `${data.sessions.activeThisWeek} active in the last 7 days`} />
      </div>
      <StorageCard dashboard={data} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-500">Deleted documents and conversations are not counted.</p>
        <Button to="/analytics" variant="ghost" size="sm" iconRight={ArrowRight}>
          Charts and activity
        </Button>
      </div>
    </div>
  );
}
