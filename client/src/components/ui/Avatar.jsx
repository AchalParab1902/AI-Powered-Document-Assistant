import useAuth from '../../context/useAuth';
import { initials } from '../../utils/format';

// The signed-in user's photo, or their initials on the brand color.
export default function Avatar({ className = 'w-8 h-8 text-xs' }) {
  const { user, photoUrl } = useAuth();
  if (photoUrl) return <img src={photoUrl} alt="" className={`rounded-full object-cover bg-ink-100 ring-1 ring-ink-200 flex-shrink-0 select-none ${className}`} />;
  return (
    <span className={`rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0 font-semibold select-none ${className}`} aria-hidden="true">
      {initials(user?.name)}
    </span>
  );
}
