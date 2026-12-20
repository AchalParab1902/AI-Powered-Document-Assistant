import { ArrowLeft, Compass } from 'lucide-react';
import useAuth from '../context/useAuth';
import Button from '../components/ui/Button';
import Logo from '../components/ui/Logo';

export default function NotFoundPage() {
  const { isAuthenticated } = useAuth();
  const home = isAuthenticated ? '/dashboard' : '/login';

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-surface">
      <div className="absolute inset-x-0 -top-40 mx-auto w-[44rem] h-[44rem] rounded-full bg-brand-100/60 blur-[120px]" aria-hidden="true" />

      <header className="relative px-6 py-6">
        <Logo to={home} />
      </header>

      <main className="relative flex-1 flex items-center justify-center px-6 pb-24">
        <div className="text-center max-w-md animate-fade-up">
          <span className="mx-auto w-14 h-14 rounded-2xl bg-surface shadow-raised ring-1 ring-ink-200/70 flex items-center justify-center">
            <Compass className="w-6 h-6 text-brand-600" />
          </span>
          <p className="mt-6 text-sm font-semibold text-brand-600">404 error</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-ink-900 tracking-tight">Page not found</h1>
          <p className="mt-3 text-[15px] text-ink-500 leading-relaxed">
            The page you're looking for doesn't exist or may have been moved.
          </p>
          <Button to={home} icon={ArrowLeft} size="lg" className="mt-8">
            {isAuthenticated ? 'Back to the dashboard' : 'Go to sign in'}
          </Button>
        </div>
      </main>
    </div>
  );
}
