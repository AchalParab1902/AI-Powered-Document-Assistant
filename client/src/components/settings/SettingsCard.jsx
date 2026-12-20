// One block of a settings page. action: shown on the right of the title.
export default function SettingsCard({ title, text, action, danger = false, children }) {
  return (
    <section className={`card p-5 sm:p-6 ${danger ? '!border-red-200' : ''}`} aria-label={title}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={`text-base font-semibold ${danger ? 'text-red-600' : 'text-ink-900'}`}>{title}</h2>
          {text && <p className="mt-1 text-sm text-ink-500 leading-relaxed">{text}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-6">{children}</div>}
    </section>
  );
}
