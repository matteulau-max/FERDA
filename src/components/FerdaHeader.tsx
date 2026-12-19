import { Link } from 'react-router-dom'
import { ProfileMenu } from './ProfileMenu'

export function FerdaHeader({ home = false, account = false }: { home?: boolean; account?: boolean }) {
  return (
    <header className="bg-[#fbf7ee] px-4 text-[#123d23]">
      <div className="mx-auto grid max-w-lg grid-cols-[44px_1fr_44px] items-center border-b border-[#123d23]/40 py-3">
        {home ? (
          <span />
        ) : (
          <Link to="/" aria-label="Back to Clubhouse" className="flex h-11 items-center">
            <svg
              aria-hidden="true"
              width="25"
              height="25"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
          </Link>
        )}
        <Link
          to="/"
          aria-label="Ferda Clubhouse"
          className="flex min-h-11 items-center justify-center gap-1.5 font-serif text-3xl font-bold tracking-[.08em]"
        >
          <svg aria-hidden="true" width="28" height="34" viewBox="0 0 28 34" fill="none">
            <ellipse cx="13" cy="29" rx="11" ry="3" stroke="currentColor" strokeWidth="1.6" />
            <path d="M12 3L27 8L12 14Z" fill="#c64c16" />
            <path d="M12 2v27" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          FERDA
        </Link>
        {account && <ProfileMenu />}
      </div>
    </header>
  )
}
