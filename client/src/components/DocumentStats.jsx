import { CheckCircle2, FileStack, HardDrive, Loader } from 'lucide-react';
import { formatBytes } from '../utils/format';

function StatCard({ icon: Icon, label, value, detail, accent }) {
  return (
    <div className="card p-5 transition hover:shadow-raised hover:-translate-y-px">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-ink-500">{label}</p>
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
        </span>
      </div>
      {value === null ? (
        <>
          <span className="block skeleton h-8 w-16 mt-3" />
          <span className="block skeleton h-3 w-28 mt-2.5" />
        </>
      ) : (
        <>
          <p className="mt-2 text-[28px] leading-9 font-semibold text-ink-900 tabular-nums tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-ink-500">{detail}</p>
        </>
      )}
    </div>
  );
}

// Four headline numbers from GET /api/documents/stats. Pass stats=null while loading.
export default function DocumentStats({ stats }) {
  const loading = !stats;
  const total = stats?.total ?? 0;
  const ready = stats?.byStatus.Ready ?? 0;
  const processing = stats?.byStatus.Processing ?? 0;
  const failed = stats?.byStatus.Failed ?? 0;
  const readyShare = total ? Math.round((ready / total) * 100) : 0;

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
      <StatCard
        icon={FileStack}
        label="Total documents"
        value={loading ? null : total}
        detail={total === 1 ? '1 PDF in your library' : `${total} PDFs in your library`}
        accent="bg-brand-50 text-brand-600"
      />
      <StatCard
        icon={CheckCircle2}
        label="Ready for chat"
        value={loading ? null : ready}
        detail={total ? `${readyShare}% of your library` : 'Nothing processed yet'}
        accent="bg-emerald-50 text-emerald-600"
      />
      <StatCard
        icon={Loader}
        label="In progress"
        value={loading ? null : processing}
        detail={failed ? `${failed} failed to process` : 'Being prepared for Q&A'}
        accent="bg-amber-50 text-amber-600"
      />
      <StatCard
        icon={HardDrive}
        label="Storage used"
        value={loading ? null : formatBytes(stats.totalSize)}
        detail="Across all uploaded PDFs"
        accent="bg-sky-50 text-sky-600"
      />
    </div>
  );
}

// Proportional bar of Ready / Processing / Failed with a legend.
export function StatusBreakdown({ stats }) {
  const segments = [
    { key: 'Ready', label: 'Ready', color: 'bg-emerald-500' },
    { key: 'Processing', label: 'Processing', color: 'bg-amber-400' },
    { key: 'Failed', label: 'Failed', color: 'bg-red-500' },
  ];
  const total = stats?.total ?? 0;

  return (
    <div className="card p-5 h-full flex flex-col">
      <h2 className="text-sm font-semibold text-ink-900">Processing status</h2>
      <p className="mt-1 text-xs text-ink-500">Where each of your documents is in the pipeline.</p>

      <div className="mt-5 h-2.5 w-full rounded-full bg-ink-100 overflow-hidden flex" role="img" aria-label={
        stats ? segments.map((s) => `${stats.byStatus[s.key]} ${s.label}`).join(', ') : 'Loading'
      }>
        {stats &&
          total > 0 &&
          segments.map((s) =>
            stats.byStatus[s.key] ? (
              <span
                key={s.key}
                className={`${s.color} h-full first:rounded-l-full last:rounded-r-full transition-[width] duration-700`}
                style={{ width: `${(stats.byStatus[s.key] / total) * 100}%` }}
              />
            ) : null,
          )}
      </div>

      <ul className="mt-5 space-y-3 flex-1">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2.5 text-ink-600">
              <span className={`w-2.5 h-2.5 rounded-sm ${s.color}`} aria-hidden="true" />
              {s.label}
            </span>
            {stats ? (
              <span className="font-semibold text-ink-900 tabular-nums">{stats.byStatus[s.key]}</span>
            ) : (
              <span className="skeleton h-4 w-6" />
            )}
          </li>
        ))}
      </ul>

      <p className="mt-5 pt-4 border-t border-ink-100 text-xs text-ink-500 leading-relaxed">
        Documents become available for chat once their text has been extracted and indexed.
      </p>
    </div>
  );
}
