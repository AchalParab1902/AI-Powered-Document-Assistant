import { initials } from '../../utils/format';

// The user's picture: their initials on the brand color.
export default function Avatar({ name, className = 'w-8 h-8 text-xs' }) {
  return (
    <span className={`rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0 font-semibold select-none ${className}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
