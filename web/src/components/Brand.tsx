import { Link } from 'react-router';

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="Levain, accueil">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="3" y="3" width="26" height="26" rx="3" fill="#F7D7DC" />
        <path d="M11 3v26" stroke="#2335A8" strokeWidth="1.6" strokeDasharray="2.4 2" />
        <path d="M15.5 21c2.5-4 5-8.5 9-11" stroke="#2335A8" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M16 14.5c2 .3 3.4 1.6 4 3.4" stroke="#2335A8" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      Levain
    </Link>
  );
}
