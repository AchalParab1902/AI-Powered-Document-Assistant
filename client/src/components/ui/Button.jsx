import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-primary text-white shadow-brand hover:bg-primary-hover active:bg-primary-active disabled:opacity-50 disabled:shadow-none',
  secondary:
    'bg-surface text-ink-800 border border-ink-200 shadow-card hover:bg-ink-50 hover:border-ink-300 active:bg-ink-100 disabled:text-ink-400',
  ghost: 'text-ink-600 hover:text-ink-900 hover:bg-ink-100 active:bg-ink-200 disabled:text-ink-300',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 active:bg-brand-200 disabled:bg-ink-100 disabled:text-ink-400',
  danger: 'bg-danger text-white shadow-sm hover:bg-danger-hover active:bg-danger-hover disabled:opacity-50',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
  icon: 'h-9 w-9 rounded-lg justify-center',
};

// One button for the whole app. Pass `to` to render a router link instead.
// <Button variant="primary" loading={saving} icon={Upload}>Upload</Button>
export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className = '',
  to,
  children,
  disabled,
  type = 'button',
  ...props
}) {
  const classes = `inline-flex items-center justify-center font-semibold whitespace-nowrap select-none transition-all duration-150 disabled:cursor-not-allowed active:scale-[0.98] disabled:active:scale-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const content = (
    <>
      {loading ? <Loader2 className={`${iconClass} animate-spin`} aria-hidden="true" /> : Icon && <Icon className={iconClass} aria-hidden="true" />}
      {children}
      {IconRight && !loading && <IconRight className={iconClass} aria-hidden="true" />}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {content}
    </button>
  );
}
