import { Outlet } from 'react-router-dom';
import { BookOpenCheck, FileSearch, LockKeyhole, Sparkles } from 'lucide-react';
import Logo from './ui/Logo';

const FEATURES = [
  { icon: FileSearch, title: 'Answers from your PDFs', text: 'Ask in plain language and get answers drawn from the document itself.' },
  { icon: BookOpenCheck, title: 'Page-level sources', text: 'Every answer points back to the document and page it came from.' },
  { icon: LockKeyhole, title: 'Private by default', text: 'Your files and conversations are visible only to your account.' },
];

// Illustration of the product (not real data): a question and a cited answer.
function ProductPreview() {
  return (
    <div className="relative rounded-2xl bg-white/[0.06] border border-white/10 p-4 backdrop-blur-sm shadow-2xl" aria-hidden="true">
      <div className="flex items-center gap-2 pb-3 border-b border-white/10">
        <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
        <span className="ml-2 text-[11px] text-white/50 font-medium">Lease_Agreement.pdf</span>
      </div>
      <div className="pt-4 space-y-3">
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[13px] text-white">
          What is the notice period to end the lease?
        </div>
        <div className="flex gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
          </span>
          <div className="space-y-2 min-w-0">
            <div className="rounded-2xl rounded-tl-md bg-white/10 px-3.5 py-2 text-[13px] text-white/90 leading-relaxed">
              Either party must give at least 30 days' written notice before ending the lease.
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-yellow-300/15 border border-yellow-200/20 px-2 py-1 text-[11px] font-medium text-yellow-100">
              <BookOpenCheck className="w-3 h-3" /> Lease_Agreement.pdf · Page 4
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Layout for Sign in / Create account: brand panel on the left (large screens), form on the right.
export default function AuthLayout() {
  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="hidden lg:flex relative overflow-hidden flex-col justify-between p-12 xl:p-16 bg-night text-white">
        {/* Soft brand glow and grid texture */}
        <div className="absolute -top-40 -left-32 w-[36rem] h-[36rem] rounded-full bg-indigo-600/35 blur-[120px]" aria-hidden="true" />
        <div className="absolute -bottom-48 right-0 w-[30rem] h-[30rem] rounded-full bg-cyan-500/15 blur-[120px]" aria-hidden="true" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at 30% 20%, black 20%, transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative">
          <Logo to="/login" tone="light" />
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-indigo-100">
            <Sparkles className="w-3.5 h-3.5" /> AI document assistant
          </span>
          <h2 className="mt-5 text-4xl xl:text-[2.75rem] font-semibold leading-[1.1] tracking-tight">
            Stop searching.
            <br />
            <span className="bg-gradient-to-r from-indigo-200 via-white to-cyan-200 bg-clip-text text-transparent">Start asking your documents.</span>
          </h2>
          <p className="mt-4 text-[15px] text-white/60 leading-relaxed">
            Upload contracts, manuals and reports, then get grounded answers in seconds instead of reading every page.
          </p>

          {/* Only on windows tall enough to show it without crowding the feature list */}
          <div className="mt-10 hidden [@media(min-height:860px)]:block">
            <ProductPreview />
          </div>
        </div>

        <ul className="relative grid grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="w-5 h-5 text-indigo-300" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold">{title}</p>
              <p className="mt-1 text-xs text-white/50 leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex flex-col min-h-screen bg-surface lg:bg-ink-50">
        <div className="lg:hidden px-6 pt-6">
          <Logo to="/login" />
        </div>
        <div className="flex-1 flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-[400px] animate-fade-up">
            <Outlet />
          </div>
        </div>
        <p className="px-6 pb-6 text-center text-xs text-ink-400">
          Document content may be sent to the configured AI provider for processing.
        </p>
      </main>
    </div>
  );
}
