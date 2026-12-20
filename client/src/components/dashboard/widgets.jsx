import { ArrowDownRight, ArrowUpRight, MessageCircleQuestion, UploadCloud, UserRoundPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sessionPath } from '../../api/chat';
import { formatBytes, formatTimeAgo, plural } from '../../utils/format';
import DailyChart from './DailyChart';

// Cards shared by the dashboard and the analytics page. dashboard: the answer
// of GET /api/dashboard, or null while it is loading.

// A white card with a title. action: shown on the right of the title.
export function Card({ title, text, action, children, className = '', bodyClass = 'px-5 pb-5' }) {
  return (
    <section className={`card flex flex-col ${className}`} aria-label={title}>
      <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
          {text && <p className="mt-0.5 text-xs text-ink-500">{text}</p>}
        </div>
        {action}
      </div>
      <div className={`flex-1 min-w-0 ${bodyClass}`}>{children}</div>
    </section>
  );
}

// percent: null when there was nothing in the period before.
export function Change({ percent, days }) {
  if (percent === null) return null;
  const Icon = percent < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 h-5 px-1.5 rounded-md text-[11px] font-semibold tabular-nums ${percent < 0 ? 'bg-ink-100 text-ink-600' : 'bg-emerald-50 text-emerald-700'}`}
      title={`Compared with the ${days} days before`}
    >
      {percent !== 0 && <Icon className="w-3 h-3" aria-hidden="true" />}
      {percent > 0 ? '+' : ''}
      {percent}%<span className="sr-only"> compared with the {days} days before</span>
    </span>
  );
}

export function StatCard({ icon: Icon, label, value, detail, badge, loading, to, children }) {
  return (
    <div className="card relative p-5 transition hover:border-ink-300 hover:shadow-raised">
      <div className="flex items-center gap-2 text-[13px] font-medium text-ink-500">
        <Icon className="w-4 h-4 text-ink-400" aria-hidden="true" />
        {/* The link covers the whole card. */}
        <Link to={to} className="after:absolute after:inset-0 after:rounded-2xl">
          {label}
        </Link>
      </div>
      {loading ? (
        <div aria-hidden="true">
          <span className="block skeleton h-8 w-20 mt-3" />
          <span className="block skeleton h-3 w-32 mt-3" />
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-center gap-2.5">
            <p className="text-[28px] leading-9 font-semibold text-ink-900 tracking-tight">{value}</p>
            {badge}
          </div>
          {children}
          <p className="mt-1 text-xs text-ink-500">{detail}</p>
        </>
      )}
    </div>
  );
}

// Green, amber from 80% and red when nearly full.
export function StorageBar({ storage, className = 'h-1.5' }) {
  const color = storage.percent >= 95 ? 'bg-red-500' : storage.percent >= 80 ? 'bg-amber-500' : 'bg-chart';
  return (
    <div
      className={`rounded-full bg-ink-100 overflow-hidden ${className}`}
      role="progressbar"
      aria-label="Storage used"
      aria-valuenow={Math.round(storage.percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${formatBytes(storage.used)} of ${formatBytes(storage.limit)}`}
    >
      {/* Never invisible once something is stored. */}
      <div className={`h-full rounded-full transition-[width] duration-700 ${color}`} style={{ width: `${storage.used ? Math.min(100, Math.max(1.5, storage.percent)) : 0}%` }} />
    </div>
  );
}

const CHARTS = {
  uploads: { title: 'Documents uploaded', unit: 'document', empty: 'No uploads in this period.', total: (d) => d.documents.period },
  questions: { title: 'Questions asked', unit: 'question', empty: 'No questions in this period.', total: (d) => d.questions.period },
};

// kind: 'uploads' or 'questions'.
export function ChartCard({ kind, dashboard, className }) {
  const { title, unit, empty, total } = CHARTS[kind];
  const period = dashboard && total(dashboard);
  return (
    <Card
      title={title}
      text={dashboard ? `Per day, last ${dashboard.days} days` : 'Per day'}
      className={className}
      action={
        period && (
          <div className="flex items-center gap-2">
            <Change percent={period.changePercent} days={dashboard.days} />
            <span className="text-lg font-semibold text-ink-900">{period.current.toLocaleString()}</span>
          </div>
        )
      }
    >
      {!dashboard ? (
        <div className="skeleton h-[210px]" aria-hidden="true" />
      ) : period.current === 0 ? (
        <div className="h-[210px] flex items-center justify-center rounded-xl bg-ink-50 text-sm text-ink-500">{empty}</div>
      ) : (
        <DailyChart data={dashboard.series.map((d) => ({ date: d.date, value: d[kind] }))} unit={unit} label={`${title} per day, last ${dashboard.days} days`} />
      )}
    </Card>
  );
}

const ACTIVITY = {
  upload: { icon: UploadCloud, label: () => 'Uploaded', to: (a) => `/documents/${a.documentId}` },
  question: { icon: MessageCircleQuestion, label: () => 'Asked', to: (a) => sessionPath(a.sessionId) },
  signup: { icon: UserRoundPlus, label: () => 'Created your account' },
};

export function ActivityCard({ dashboard, limit = 6, className }) {
  return (
    <Card title="Recent activity" className={className}>
      {!dashboard ? (
        <div className="space-y-4" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3">
              <span className="skeleton w-7 h-7" />
              <span className="flex-1 space-y-2">
                <span className="block skeleton h-3 w-4/5" />
                <span className="block skeleton h-3 w-1/4" />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <ol className="space-y-4">
          {dashboard.activity.slice(0, limit).map((item) => {
            const { icon: Icon, label, to } = ACTIVITY[item.type];
            return (
              <li key={`${item.type}${item.at}`} className="flex gap-3">
                <span className="w-7 h-7 rounded-lg bg-ink-100 text-ink-500 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-[13px] leading-5">
                  <p className="text-ink-500 truncate">
                    {label()}{' '}
                    {to && (
                      <Link to={to(item)} className="font-medium text-ink-800 hover:text-brand-700 transition" title={item.text}>
                        {item.text}
                      </Link>
                    )}
                  </p>
                  <p className="text-xs text-ink-500">{formatTimeAgo(item.at)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

// The meter, and the documents that take the most space.
export function StorageCard({ dashboard, limit = 5, className }) {
  const storage = dashboard?.storage;
  return (
    <Card title="Storage" text="Deleting a document frees its space right away." className={className}>
      {!storage ? (
        <div className="skeleton h-40" aria-hidden="true" />
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-lg font-semibold text-ink-900">{formatBytes(storage.used)}</p>
            <p className="text-xs text-ink-500">
              of {formatBytes(storage.limit)} ({storage.percent}%)
            </p>
          </div>
          <StorageBar storage={storage} className="mt-2 h-2" />
          {storage.percent >= 80 && <p className="mt-2 text-xs text-amber-700">{storage.percent >= 100 ? 'Full' : 'Almost full'}. Delete documents you no longer need to make room.</p>}
          {storage.largest.length > 0 ? (
            <>
              <h3 className="mt-5 text-xs font-medium text-ink-500">Largest documents</h3>
              <ul className="mt-2.5 space-y-3">
                {storage.largest.slice(0, limit).map((doc) => (
                  <li key={doc.id}>
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <Link to={`/documents/${doc.id}`} className="min-w-0 truncate text-ink-800 hover:text-brand-700 transition" title={doc.originalName}>
                        {doc.originalName}
                      </Link>
                      <span className="text-ink-500 tabular-nums whitespace-nowrap">{formatBytes(doc.size)}</span>
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-ink-100" aria-hidden="true">
                      <div className="h-full rounded-full bg-chart" style={{ width: `${Math.max(1, (doc.size / storage.largest[0].size) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-5 text-[13px] text-ink-500">Nothing stored yet. Your largest documents will be listed here.</p>
          )}
        </>
      )}
    </Card>
  );
}

// Text for the "Questions asked" card.
export function questionDetail({ questions }) {
  return `${plural(questions.thisMonth, 'question')} this month, ${questions.lastMonth.toLocaleString()} last month`;
}
