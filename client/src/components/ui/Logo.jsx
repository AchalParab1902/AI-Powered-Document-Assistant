import { useId } from 'react';
import { Link } from 'react-router-dom';

// The brand mark: a document with an AI spark. Same artwork as public/favicon.svg.
export function LogoMark({ className = 'w-9 h-9' }) {
  // Each copy needs its own gradient id: if two share one and the first is
  // hidden (display: none), browsers draw the visible copy without its fill.
  const gradientId = useId();
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6660f3" />
          <stop offset="1" stopColor="#3c2ea4" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradientId})`} />
      <path d="M10 8.5h7.2L22 13.3V22a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 9 22V10a1.5 1.5 0 0 1 1-1.5Z" fill="#fff" fillOpacity=".95" />
      <path d="M17 8.5v3.8a1 1 0 0 0 1 1h4" stroke="#c6ccff" strokeWidth="1.2" />
      <path d="m15.5 15.2.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9Z" fill="#5543e6" />
    </svg>
  );
}

// Mark plus word mark. `tone="light"` for dark backgrounds.
export default function Logo({ to = '/dashboard', tone = 'dark', className = '' }) {
  return (
    <Link to={to} className={`inline-flex items-center gap-2.5 rounded-lg ${className}`} aria-label="DocuMind AI home">
      <LogoMark className="w-8 h-8 shadow-brand rounded-lg" />
      <span className={`text-[17px] font-bold tracking-tight ${tone === 'light' ? 'text-white' : 'text-ink-900'}`}>
        DocuMind
        <span className={tone === 'light' ? 'text-indigo-300' : 'text-brand-600'}> AI</span>
      </span>
    </Link>
  );
}
