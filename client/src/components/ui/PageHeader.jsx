// Title, short explanation and buttons at the top of a page.
export default function PageHeader({ title, text, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-ink-900 tracking-tight">{title}</h1>
        {text && <p className="mt-1.5 text-sm text-ink-500">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 flex-shrink-0">{children}</div>}
    </div>
  );
}
