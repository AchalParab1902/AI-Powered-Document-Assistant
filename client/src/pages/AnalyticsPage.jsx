import { useCallback, useState } from 'react';
import { FileStack, MessageCircleQuestion, MessagesSquare } from 'lucide-react';
import { SESSIONS_CHANGED_EVENT } from '../api/chat';
import { getDashboard } from '../api/dashboard';
import { DOCUMENTS_CHANGED_EVENT } from '../api/documents';
import { ActivityCard, Card, ChartCard, questionDetail, StatCard, StorageCard } from '../components/dashboard/widgets';
import ErrorState from '../components/ui/ErrorState';
import PageHeader from '../components/ui/PageHeader';
import useLoad from '../hooks/useLoad';

const PERIODS = [7, 30, 90];
const EVENTS = [DOCUMENTS_CHANGED_EVENT, SESSIONS_CHANGED_EVENT];

const STATUSES = [
  { key: 'Ready', label: 'Completed', color: 'bg-emerald-500' },
  { key: 'Processing', label: 'Processing', color: 'bg-amber-500' },
  { key: 'Failed', label: 'Failed', color: 'bg-red-500' },
];

function StatusCard({ dashboard }) {
  const { total, byStatus } = dashboard?.documents ?? {};
  return (
    <Card title="Processing status" text="Where your documents are right now.">
      {!dashboard ? (
        <div className="skeleton h-32" aria-hidden="true" />
      ) : total === 0 ? (
        <p className="text-[13px] text-ink-500">You have not uploaded anything yet.</p>
      ) : (
        <>
          <div className="h-2 flex gap-0.5 rounded-full overflow-hidden" aria-hidden="true">
            {STATUSES.filter((s) => byStatus[s.key] > 0).map((s) => (
              <span key={s.key} className={s.color} style={{ width: `${(byStatus[s.key] / total) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-5 space-y-3">
            {STATUSES.map((s) => (
              <li key={s.key} className="flex items-center gap-2.5 text-sm">
                <span className={`w-2.5 h-2.5 rounded-sm ${s.color}`} aria-hidden="true" />
                <span className="flex-1 text-ink-600">{s.label}</span>
                <span className="font-medium text-ink-900 tabular-nums">{byStatus[s.key]}</span>
                <span className="w-11 text-right text-xs text-ink-500 tabular-nums">{Math.round((byStatus[s.key] / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const load = useCallback(() => getDashboard(days), [days]);
  const { data: dashboard, loading, error, reload } = useLoad(load, EVENTS);

  return (
    <div className="space-y-6">
      <PageHeader title="Usage & analytics" text="Counted from the documents and conversations you have now. Deleted ones are not included.">
        <div className="flex gap-1 p-1 rounded-xl bg-ink-100" role="group" aria-label="Period">
          {PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={days === value}
              onClick={() => setDays(value)}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition ${days === value ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-900'}`}
            >
              {value} days
            </button>
          ))}
        </div>
      </PageHeader>

      {error ? (
        <div className="card">
          <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity ${dashboard && loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard icon={FileStack} label="Total documents" to="/documents" loading={!dashboard} value={dashboard?.documents.total.toLocaleString()} detail={dashboard && `${dashboard.documents.byStatus.Ready} ready for questions`} />
            <StatCard icon={MessageCircleQuestion} label="Questions asked" to="/history" loading={!dashboard} value={dashboard?.questions.total.toLocaleString()} detail={dashboard && questionDetail(dashboard)} />
            <StatCard icon={MessagesSquare} label="Conversations" to="/history" loading={!dashboard} value={dashboard?.sessions.total.toLocaleString()} detail={dashboard && `${dashboard.sessions.activeThisWeek} active in the last 7 days`} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard kind="uploads" dashboard={dashboard} />
            <ChartCard kind="questions" dashboard={dashboard} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <StorageCard dashboard={dashboard} />
            <StatusCard dashboard={dashboard} />
            <ActivityCard dashboard={dashboard} limit={8} />
          </div>
        </div>
      )}
    </div>
  );
}
