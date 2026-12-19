import { useEffect, useRef, useState } from 'react'
import { avatarUrl } from '../lib/avatar'

type Member = { id: string; name: string; index: string | null; avatar: string | null; self: boolean }
type Props = { token: string; onPick?: (member: Member) => void; selected?: string[] }

export function MemberSearch(props: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <div className="font-sans text-[#11392c]">
      <button
        type="button"
        ref={trigger}
        className="flex items-center gap-2 py-3 font-semibold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        {open ? 'Close search' : 'Find buddies'}
      </button>
      {open && (
        <Directory
          key={props.token}
          {...props}
          onPick={
            props.onPick
              ? (member) => {
                  props.onPick?.(member)
                  setOpen(false)
                  trigger.current?.focus()
                }
              : undefined
          }
        />
      )}
    </div>
  )
}

function Directory({ token, onPick, selected = [] }: Props) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [rows, setRows] = useState<Member[]>([])
  const [more, setMore] = useState(false)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    const timer = window.setTimeout(
      async () => {
        try {
          const params = new URLSearchParams({ view: 'members', q: query.trim(), offset: String(offset) })
          const response = await fetch('/api/profile?' + params, {
            headers: { Authorization: 'Bearer ' + token },
            signal: controller.signal,
            cache: 'no-store',
          })
          if (!response.ok) throw new Error()
          const body = await response.json()
          if (!Array.isArray(body.members)) throw new Error()
          if (controller.signal.aborted) return
          setRows((old) => (offset ? [...old, ...body.members] : body.members))
          setMore(body.more)
          setState('ready')
        } catch {
          if (!controller.signal.aborted) setState('error')
        }
      },
      query ? 220 : 0,
    )
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, offset, token, attempt])
  return (
    <div className="bg-white border rounded-xl p-3 space-y-2">
      <input
        type="search"
        aria-label="Search Ferda members"
        placeholder="Search by name"
        value={query}
        maxLength={120}
        className="p-3 w-full rounded-lg border border-[#64756b] text-base"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
        onChange={(e) => {
          setRows([])
          setOffset(0)
          setQuery(e.target.value)
        }}
      />
      <ul className="max-h-72 overflow-auto divide-y">
        {rows.map((member) => {
          const photo = avatarUrl(member.avatar)
          const added = selected.includes(member.id)
          const content = (
            <>
              {photo ? (
                <img
                  className="h-10 w-10 shrink-0 object-cover rounded-full"
                  src={photo}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span
                  className="grid place-items-center rounded-full bg-[#f7e7cd] h-10 w-10 shrink-0 font-bold"
                  aria-hidden="true"
                >
                  {member.name[0]?.toUpperCase()}
                </span>
              )}
              <span className="flex-1 min-w-0 break-words">
                <strong>{member.name}</strong> {member.self && ' (you)'}
                <small className="block">
                  {member.index == null ? 'No index yet' : 'Index ' + member.index}
                </small>
              </span>
              {onPick && <span className="text-sm font-semibold">{added ? 'Added' : '+ Add'}</span>}
            </>
          )
          const style = 'flex w-full gap-2 py-2 items-center text-left'
          return (
            <li key={member.id}>
              {onPick ? (
                <button type="button" disabled={added} onClick={() => onPick(member)} className={style}>
                  {content}
                </button>
              ) : (
                <div className={style}>{content}</div>
              )}
            </li>
          )
        })}
      </ul>
      {state === 'loading' ? (
        <p role="status">Looking up members…</p>
      ) : state === 'error' ? (
        <p role="alert">
          Couldn’t load members.{' '}
          <button type="button" className="underline py-3" onClick={() => retry((a) => a + 1)}>
            Retry
          </button>
        </p>
      ) : !rows.length ? (
        <p role="status">No matching members.</p>
      ) : more ? (
        <button type="button" className="underline py-3" onClick={() => setOffset(rows.length)}>
          Show more
        </button>
      ) : null}
    </div>
  )
}
