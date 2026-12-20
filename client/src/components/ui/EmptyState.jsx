// Shown instead of a list that has nothing in it. children: buttons.
export default function EmptyState({ icon: Icon, title, text, children, className = 'py-14' }) {
  return (
    <div className={`px-6 text-center ${className}`}>
      <div className="mx-auto w-12 h-12 rounded-2xl bg-brand-50 ring-1 ring-brand-100 flex items-center justify-center">
        <Icon className="w-5 h-5 text-brand-600" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-ink-900">{title}</h3>
      <p className="mt-1.5 text-sm text-ink-500 max-w-sm mx-auto leading-relaxed">{text}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
