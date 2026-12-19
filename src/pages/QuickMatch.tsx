import { MemberSearch } from '../components/MemberSearch'
import { FerdaHeader } from '../components/FerdaHeader'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { QuickBanner } from '../components/QuickBanner'
import { PlayingMap, type MapActions } from '../components/HoleScoreView'
import { useFerdaSession } from '../lib/ferdaAuth'
import { HOLE_SETS, holeNumbersFor } from '../lib/holes'
import {
  freshRound,
  gameFormat,
  teamOf,
  formatIssue,
  readRound,
  recentRounds,
  historyKey,
  roundKey,
  standings,
  type Golfer,
  type Round,
} from '../lib/quick'
import courses from '../data/gps-courses.json'

const primary =
  'block w-full rounded-xl bg-[#123d23] text-white font-bold text-center p-3 text-lg disabled:opacity-50'
const choice =
  'rounded-lg border border-[#42614b] font-semibold min-h-11 aria-pressed:bg-[#123d23] aria-pressed:text-white'
const field = 'w-full rounded-lg border border-[#67776b] bg-white p-3 text-base'
const page = 'font-sans max-w-lg mx-auto min-h-screen p-4 space-y-4 bg-[#fbf7ee] text-[#112d20] break-words'

function Players({
  round: r,
  update,
  editing = false,
  onBusy,
}: {
  round: Round
  update: (value: Round) => void
  editing?: boolean
  onBusy?: (busy: boolean) => void
}) {
  const token = useFerdaSession()?.access_token
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const golfers = r.golfers
  function change(i: number, value: Partial<Golfer>) {
    update({ ...r, golfers: golfers.map((g, j) => (j === i ? { ...g, ...value } : g)) })
  }
  function addLinked(name: string, id: string, index: string) {
    setError('')
    if (golfers.some((g) => g.name.trim().toLowerCase() === name.toLowerCase()))
      name = name.slice(0, 100) + ' · ' + id.slice(0, 6)
    if (golfers.some((g) => g.id === id)) return setError('Already playing.')
    const entry = { name, id, index, original: index }
    const empty = golfers.findIndex((g) => !g.name && !g.id)
    if (empty >= 0) change(empty, entry)
    else update({ ...r, golfers: [...golfers, entry] })
    setCode('')
  }
  async function link(own: boolean) {
    onBusy?.(true)
    setBusy(true)
    setError('')
    try {
      const result = await fetch('/api/profile', {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        ...(own ? {} : { method: 'POST', body: JSON.stringify({ action: 'buddy', code: code.trim() }) }),
      })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error || 'Could not load player.')
      const name = own ? data.profile?.full_name : data.name
      const id = own ? data.userId : data.id
      const index = String((own ? data.profile?.handicap_index : data.index) ?? '')
      if (!name || !id) throw new Error('Save your Ferda profile first.')
      addLinked(name, id, index)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.')
    } finally {
      setBusy(false)
      onBusy?.(false)
    }
  }
  return (
    <fieldset disabled={busy} className="space-y-2 min-w-0">
      <legend className="font-serif font-bold text-2xl w-full">
        Players <span className="float-right font-sans text-base">Index</span>
      </legend>
      {golfers.map((g, i) => (
        <div key={i} className="grid grid-cols-[1fr_5rem_auto] items-center gap-1">
          <div className="min-w-0">
            {editing || g.id ? (
              <p>
                {g.name} {g.id && <small>· Linked</small>}
              </p>
            ) : (
              <input
                className={field}
                aria-label={'Player ' + (i + 1)}
                placeholder={i === 0 ? 'Your name' : 'Guest name'}
                maxLength={40}
                required
                value={g.name}
                onChange={(e) => change(i, { name: e.target.value })}
              />
            )}
          </div>
          <input
            className={field + ' !px-2'}
            aria-label={'Index for player ' + (i + 1)}
            placeholder="—"
            type="number"
            min="-10"
            max="54"
            step="0.1"
            required={r.handicap}
            value={g.index}
            onChange={(e) => change(i, { index: e.target.value })}
          />
          {!editing && (
            <button
              type="button"
              className="w-11 h-11 text-xl"
              aria-label={'Remove player ' + (i + 1)}
              onClick={() =>
                update({
                  ...r,
                  golfers:
                    golfers.length === 1 ? [{ name: '', index: '' }] : golfers.filter((_, j) => i !== j),
                })
              }
            >
              ×
            </button>
          )}
          {gameFormat(r) !== 'Individual' &&
            (editing ? (
              <small className="col-span-full">Team {teamOf(r, i)}</small>
            ) : (
              <div className="col-span-full grid grid-cols-2 gap-2 pb-3">
                {(['A', 'B'] as const).map((team) => (
                  <button
                    type="button"
                    key={team}
                    className={choice}
                    aria-label={'Team ' + team + ' for player ' + (i + 1)}
                    aria-pressed={teamOf(r, i) === team}
                    onClick={() => change(i, { team })}
                  >
                    Team {team}
                  </button>
                ))}
              </div>
            ))}
          {g.original !== undefined && g.index !== g.original && (
            <button
              type="button"
              className="col-span-full text-right underline min-h-11"
              onClick={() => change(i, { index: g.original })}
            >
              Reset {g.name} to {g.original || 'blank'}
            </button>
          )}
        </div>
      ))}
      {!editing && token && (golfers.length < 4 || golfers.some((g) => !g.name)) && (
        <MemberSearch
          token={token}
          selected={golfers.flatMap((g) => (g.id ? [g.id] : []))}
          onPick={(m) => addLinked(m.name, m.id, String(m.index ?? ''))}
        />
      )}
      {!editing && golfers.length < 4 && (
        <>
          <div className="flex justify-between">
            <button
              className="py-3 font-semibold"
              type="button"
              onClick={() => update({ ...r, golfers: [...golfers, { name: '', index: '' }] })}
            >
              + Add guest
            </button>
            {token && (
              <button className="py-3 font-semibold" type="button" onClick={() => void link(true)}>
                Use my profile
              </button>
            )}
          </div>
          {token ? (
            <details>
              <summary className="py-3 font-semibold cursor-pointer">Use a buddy code</summary>
              <p>Ask for their code from Profile → Quick Match buddy code.</p>
              <input
                aria-label="Buddy code"
                className={field}
                placeholder="Paste code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <button
                type="button"
                className="py-3 font-bold"
                disabled={!code.trim()}
                onClick={() => void link(false)}
              >
                Load buddy
              </button>
            </details>
          ) : (
            <Link className="underline block py-2" to="/profile">
              Sign in to link profiles
            </Link>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
      <label className="flex gap-3 items-center min-h-11 font-bold">
        <input
          className="w-5 h-5"
          type="checkbox"
          checked={r.handicap}
          onChange={(e) => update({ ...r, handicap: e.target.checked })}
        />
        Use handicaps
      </label>
      <p className="text-sm">Index edits apply only to this round. No live GHIN sync.</p>
      {r.handicap && (
        <p className="text-sm">
          Casual scoring. Round each index to whole strokes after halving for nine holes. Spread strokes
          evenly across holes without tee ratings.{' '}
          {gameFormat(r) === 'Scramble' &&
            'Pairs get 35% of the lower allowance plus 15% of the higher. Solo players get their full allowance.'}{' '}
          {r.match && 'Play off the lowest allowance.'} Enter plus indexes as negative numbers.
        </p>
      )}
    </fieldset>
  )
}

function Setup({ initial, start }: { initial: Round; start: (r: Round) => void }) {
  const [r, set] = useState(initial)
  const [loading, setLoading] = useState(false)
  const format = gameFormat(r)
  const teams = format !== 'Individual'
  const issue = formatIssue(r)
  const duplicate = new Set(r.golfers.map((g) => g.name.trim().toLowerCase())).size !== r.golfers.length
  const mapped = courses.some((c) => c.name.toLowerCase() === r.course.trim().toLowerCase())
  return (
    <form
      className={page}
      onSubmit={(e) => {
        e.preventDefault()
        if (issue || loading) return
        start({
          ...r,
          format,
          course: r.course.trim(),
          golfers: r.golfers.map((g, i) => ({
            ...g,
            team: teams ? teamOf(r, i) : undefined,
            name: g.name.trim(),
          })),
          hole: holeNumbersFor(r.set)[0],
        })
      }}
    >
      <div className="-mx-4 -mt-4">
        <FerdaHeader />
      </div>
      <div className="flex justify-between items-center">
        <h1 className="font-serif text-4xl font-bold">Quick Match</h1>
        <img src="/buddies.webp" alt="" className="w-24" />
      </div>
      <label className="block font-bold">
        Course
        <input
          className={field}
          required
          list="courses"
          placeholder="Select or type a course"
          maxLength={90}
          value={r.course}
          onChange={(e) => set({ ...r, course: e.target.value })}
        />
        <datalist id="courses">
          {courses.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>
      </label>
      <p className="text-sm">
        {mapped
          ? 'GPS map available'
          : r.course
            ? 'Scorecard only · No verified map'
            : 'GPS available at ' + courses.map((c) => c.name).join(', ')}
      </p>
      <div className="flex">
        {HOLE_SETS.map((setName) => (
          <button
            type="button"
            key={setName}
            aria-pressed={r.set === setName}
            className="flex-1 min-h-12 border border-current rounded-lg aria-pressed:bg-[#123d23] aria-pressed:text-white"
            onClick={() => set({ ...r, set: setName })}
          >
            {setName}
          </button>
        ))}
      </div>
      <fieldset className="space-y-3">
        <legend className="font-serif text-2xl font-bold">Game</legend>
        <div className="grid grid-cols-2 gap-2">
          {['No teams', 'Two teams'].map((label, i) => (
            <button
              key={label}
              type="button"
              className={choice}
              aria-pressed={teams === Boolean(i)}
              onClick={() => set({ ...r, format: i ? (teams ? format : 'Best ball') : 'Individual' })}
            >
              {label}
            </button>
          ))}
        </div>
        {teams && (
          <div className="grid grid-cols-2 gap-2">
            {(['Best ball', 'Scramble'] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={choice}
                aria-pressed={format === value}
                onClick={() => set({ ...r, format: value })}
              >
                {value}
              </button>
            ))}
          </div>
        )}
        <p className="text-sm">
          {format === 'Scramble'
            ? 'Pick the best shot each time. Enter one score per team.'
            : teams
              ? 'Everyone plays their own ball. The lowest score on each team counts on each hole.'
              : 'Everyone plays their own ball and keeps an individual score.'}
        </p>
        <label className="block font-bold">
          Scoring
          <select
            className={field + ' mt-1 font-normal'}
            aria-label="Scoring"
            value={r.match ? 'match' : 'stroke'}
            onChange={(e) => set({ ...r, match: e.target.value === 'match' })}
          >
            <option value="stroke">Stroke play · Lowest total</option>
            <option value="match">Match play · Most holes won</option>
          </select>
        </label>
      </fieldset>
      <Players
        round={r}
        onBusy={setLoading}
        update={(value) =>
          set((current) => ({ ...current, golfers: value.golfers, handicap: value.handicap }))
        }
      />
      {issue && <p role="status">{issue}</p>}
      {duplicate && <p>Give each player a distinct name.</p>}
      <p className="text-sm">
        One scorekeeper. This browser keeps your active round and last five results, including names and
        indexes. Anyone using this browser can see them.
      </p>
      <button
        className={primary}
        disabled={
          loading || duplicate || !r.course.trim() || r.golfers.some((g) => !g.name.trim()) || Boolean(issue)
        }
      >
        Start round
      </button>
    </form>
  )
}

function Results({ round: r, replay }: { round: Round; replay: () => void }) {
  const { title, ranked, players, par, knownPar, gap, played } = standings(r)
  const [message, setMessage] = useState('')
  const [net, setNet] = useState(r.handicap)
  const rows = net ? ranked : [...ranked].sort((a, b) => a.gross - b.gross)
  const text = [
    r.course + ' · ' + r.set + ' · ' + gameFormat(r) + (r.match ? ' match play' : ' stroke play'),
    title,
    ...ranked.map(
      (g) =>
        g.name +
        (g.roster ? ' (' + g.roster + ')' : '') +
        ' ' +
        g.gross +
        (r.handicap ? ' (net ' + g.net + ')' : ''),
    ),
  ].join('\n')
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: 'Ferda', text })
      else {
        await navigator.clipboard.writeText(text)
        setMessage('Results copied.')
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setMessage(text)
    }
  }
  return (
    <main className={page}>
      <div className="-mx-4 -mt-4">
        <FerdaHeader />
      </div>
      <h1 className="font-serif text-3xl font-bold">Round complete</h1>
      <QuickBanner
        title={ranked.length === 1 ? ranked[0].gross + ' strokes' : title}
        detail={
          !r.match && gap > 0
            ? 'By ' + gap + (gap === 1 ? ' stroke' : ' strokes') + (r.handicap ? ' net' : '')
            : undefined
        }
      />
      <h2 className="font-serif font-bold text-2xl">{r.course}</h2>
      <p>
        {r.set} · {played.length} played {knownPar && '· Par ' + par} · {gameFormat(r)} ·{' '}
        {r.match ? 'Match play' : 'Stroke play'} {r.handicap && '· Net result'}
      </p>
      {r.handicap && (
        <button className="underline min-h-11" onClick={() => setNet(!net)}>
          Show {net ? 'gross' : 'net'} totals
        </button>
      )}
      <table className="w-full text-left tabular-nums">
        <thead>
          <tr>
            <th>{gameFormat(r) === 'Individual' ? 'Player' : 'Team'}</th>
            <th>{net ? 'Net' : 'Gross'}</th>
            {knownPar && <th>To par</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => {
            const total = net ? g.net : g.gross
            return (
              <tr key={g.name} className="border-t">
                <td className="py-3 max-w-[10rem]">
                  {g.name}
                  {g.roster && <small className="block">{g.roster}</small>}
                </td>
                <td>{total}</td>
                {knownPar && <td>{total === par ? 'E' : (total > par ? '+' : '') + (total - par)}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
      <details>
        <summary className="cursor-pointer font-bold py-3">Full scorecard</summary>
        <table className="table-fixed w-full text-center text-sm">
          <thead>
            <tr>
              <th>Hole</th>
              <th>Par</th>
              {players.map((g, i) => (
                <th key={g.name}>
                  {gameFormat(r) === 'Best ball' && teamOf(r, i) + ' · '}
                  {g.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {played.map((h) => (
              <tr key={h} className="border-t">
                <td className="py-2">{h}</td>
                <td>{r.pars[h] || '–'}</td>
                {players.map((g, i) => (
                  <td key={g.name}>{r.scores[h][i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <button className={primary} onClick={share}>
        Share results
      </button>
      <p role="status" className="whitespace-pre-wrap">
        {message}
      </p>
      <button className={field} onClick={replay}>
        Play again
      </button>
    </main>
  )
}

function Play({ r, save, notice }: { r: Round; save: (r: Round | null) => void; notice: string }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(r)
  const dialog = useRef<HTMLDialogElement>(null)
  const map = useRef<MapActions>(null)
  const { holes, complete, canFinish, status, strokes, players } = standings(r)
  const h = r.hole
  const pos = holes.indexOf(h)
  const par = r.pars[h]
  function go(to: number) {
    if (!holes.includes(to)) return
    map.current?.closeSlope()
    dialog.current?.close()
    setOpen(false)
    save({ ...r, hole: to })
  }
  function score(i: number, n: number) {
    const values = [...(r.scores[h] || [])]
    values[i] = n
    save({ ...r, scores: { ...r.scores, [h]: values } })
  }
  function finish() {
    if (canFinish) save({ ...r, finished: new Date().toISOString() })
  }
  return (
    <main className="ferda-immersive-page">
      <header className="club-header">
        <Link to="/" className="py-3">
          ‹ Home
        </Link>
        <strong className="min-w-0 truncate">{r.course}</strong>
        <button
          className="py-3"
          onClick={() => {
            setDraft(r)
            dialog.current?.showModal()
          }}
        >
          Scorecard
        </button>
      </header>
      <div className="club-hole">
        <nav className="club-hole-nav">
          <button aria-label="Previous hole" disabled={!pos} onClick={() => go(h - 1)}>
            ‹
          </button>
          <strong>
            Hole {h} {par ? '· Par ' + par : ''}
          </strong>
          <button aria-label="Next hole" disabled={pos === holes.length - 1} onClick={() => go(h + 1)}>
            ›
          </button>
        </nav>
        <div className="bg-[#104533] text-white text-sm text-center font-semibold py-1">{status}</div>
        <PlayingMap ref={map} courseName={r.course} holeNumber={h} onHoleChange={(delta) => go(h + delta)} />
        {open ? (
          <section className="club-sheet">
            <div className="flex justify-between items-center">
              <button className="min-h-11 font-bold" onClick={() => setOpen(false)}>
                ⌄ Hole {h} scores
              </button>
              <select
                aria-label="Hole par"
                className="min-h-11"
                value={par || 0}
                onChange={(e) => save({ ...r, pars: { ...r.pars, [h]: Number(e.target.value) } })}
              >
                <option value={0}>Set par</option>
                {[3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    Par {n}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm">
              {gameFormat(r)} · Gross strokes {r.handicap && '· Allowance shown'}
            </p>
            {players.map((g, i) => {
              const value = r.scores[h]?.[i]
              const allowance = strokes(h, i)
              return (
                <div className="club-row" key={g.name}>
                  <span>
                    {gameFormat(r) === 'Best ball' && teamOf(r, i) + ' · '}
                    {g.name}
                    {g.roster && <small>{g.roster}</small>}
                    <small>
                      {g.gross} total{' '}
                      {r.handicap && '· Hcp ' + allowance + (value ? ' · Net ' + (value - allowance) : '')}
                    </small>
                  </span>
                  {value ? (
                    <>
                      <button aria-label={'Decrease ' + g.name} onClick={() => score(i, value - 1)}>
                        −
                      </button>
                      <b>{value}</b>
                      <button aria-label={'Increase ' + g.name} onClick={() => score(i, value + 1)}>
                        +
                      </button>
                    </>
                  ) : (
                    <button className="club-par" onClick={() => score(i, par || 4)}>
                      Enter {par ? 'par ' : ''}
                      {par || 4}
                    </button>
                  )}
                </div>
              )
            })}
            <button
              className="club-action club-done"
              onClick={() => {
                if (canFinish) finish()
                else if (complete(h))
                  go(holes.slice(pos + 1).find((n) => !complete(n)) ?? holes.find((n) => !complete(n))!)
                else setOpen(false)
              }}
            >
              {canFinish ? 'Finish round' : complete(h) ? 'Next unscored hole →' : 'Back to map'}
            </button>
          </section>
        ) : (
          <footer className="club-dock">
            <div>
              <strong>
                {gameFormat(r)} · {r.match ? 'Match play' : 'Stroke play'}
              </strong>
              <small>
                {r.handicap ? 'Net' : 'Gross'} · {r.set}
              </small>
            </div>
            <button
              className="club-action"
              onClick={() => {
                map.current?.closeLayers()
                setOpen(true)
              }}
            >
              {complete(h) ? 'Edit scores' : 'Enter scores'}
            </button>
          </footer>
        )}
        <p role="status" className="text-center bg-white py-1 text-sm">
          {notice || 'Saved on this device'}
        </p>
      </div>
      <dialog
        ref={dialog}
        className="m-auto max-h-[90dvh] w-[96%] max-w-lg p-4 rounded-xl backdrop:bg-black/40"
      >
        <div className="flex justify-between items-center">
          <h2 className="font-bold">Gross scores</h2>
          <button className="min-h-11" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <table className="table-fixed w-full text-center text-sm break-words">
          <thead>
            <tr>
              <th>Hole</th>
              <th>Par</th>
              {players.map((g, i) => (
                <th key={g.name}>
                  {gameFormat(r) === 'Best ball' && teamOf(r, i) + ' · '}
                  {g.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {holes.map((n) => (
              <tr key={n} className="border-t">
                <td>
                  <button className="underline min-h-11 w-full" onClick={() => go(n)}>
                    {n}
                  </button>
                </td>
                <td>{r.pars[n] || '–'}</td>
                {players.map((g, i) => (
                  <td key={g.name}>{r.scores[n]?.[i] || '–'}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>Complete holes</th>
              {players.map((g) => (
                <td key={g.name}>{g.gross}</td>
              ))}
            </tr>
          </tfoot>
        </table>
        {canFinish && (
          <button className={primary} onClick={finish}>
            Finish round
          </button>
        )}
        <form
          className="my-4"
          onSubmit={(e) => {
            e.preventDefault()
            save({ ...r, golfers: draft.golfers, handicap: draft.handicap })
            dialog.current?.close()
          }}
        >
          <Players round={draft} update={setDraft} editing />
          <button className={field}>Apply handicaps</button>
        </form>
        <button
          className="text-red-900 min-h-11"
          onClick={() => {
            if (confirm('Discard this round and its scores?')) save(null)
          }}
        >
          Discard round
        </button>
      </dialog>
    </main>
  )
}

export function QuickMatch() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [round, setRound] = useState<Round | null>(() =>
    params.has('results')
      ? recentRounds().find((r) => r.finished === params.get('results')) || readRound()
      : readRound(),
  )
  const [setup, setSetup] = useState(freshRound)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    function changed(e: StorageEvent) {
      if (e.key === roundKey && !params.has('results')) setRound(readRound())
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [params])
  function save(next: Round | null) {
    try {
      if (next?.finished) {
        localStorage.setItem(historyKey, JSON.stringify([next, ...recentRounds()].slice(0, 5)))
        localStorage.removeItem(roundKey)
      } else if (next) localStorage.setItem(roundKey, JSON.stringify(next))
      else localStorage.removeItem(roundKey)
      setNotice('')
    } catch {
      setNotice('Storage unavailable. Changes only in memory.')
    }
    setRound(next)
    if (next?.finished) navigate('/play?results=' + encodeURIComponent(next.finished), { replace: true })
  }
  if (!round) return <Setup initial={setup} start={save} />
  if (round.finished)
    return (
      <>
        {notice && <p role="alert">{notice}</p>}
        <Results
          round={round}
          replay={() => {
            if (readRound()) {
              setNotice('Resume or discard the active round from the Clubhouse first.')
              return
            }
            setSetup({ ...round, finished: undefined, scores: {} })
            setRound(null)
            navigate('/play', { replace: true })
          }}
        />
      </>
    )
  return <Play r={round} save={save} notice={notice} />
}
