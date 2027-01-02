import { useMemo, useState } from 'react'
import { careers } from '../lib/careers'

type Player = ReturnType<typeof careers>[number]
function Records({ title, rows }: { title: string; rows: Player['partners'] }) {
  const rate = (p: Pick<Player, 'wins'|'losses'|'halves'>) =>
    (p.wins + p.halves / 2) / (p.wins + p.losses + p.halves)
  if (!rows.size) return null
  return <div className="mt-4">
    <div className="flex justify-between items-center">
      <h3 className="font-semibold">{title}</h3>
      <span className="text-xs text-gray-600">W – L – H</span>
    </div>
    {[...rows.values()].sort((a,b) => rate(b) - rate(a) || b.wins - a.wins).map(row =>
      <div key={row.name} className="flex justify-between gap-3 border-t py-2 text-sm">
        <span className="break-words min-w-0">{row.name}</span>
        <span className="tabular-nums shrink-0">{row.wins} – {row.losses} – {row.halves}</span>
      </div>)}
  </div>
}

export function CareerStats({ events }: { events: Parameters<typeof careers>[0] }) {
  const players = useMemo(() => careers(events), [events])
  const [name, select] = useState('')
  const p = players.find(player => player.name === name) ?? players[0]
  return <section className="bg-white rounded-xl shadow-sm p-4 text-[#003d26]">
    <h2 className="font-serif font-bold italic text-xl">Career stats</h2>
    {!p ? <p>No settled player results yet.</p> : <>
      <select aria-label="Choose golfer" value={p.name} onChange={e => select(e.target.value)}
        className="w-full mt-3 border border-gray-500 rounded-lg px-3 h-12 font-semibold bg-white">
        {players.map(player => <option key={player.name}>{player.name}</option>)}
      </select>
      <div className="grid grid-cols-2 text-center divide-x my-4 tabular-nums">
        <div><strong className="text-2xl">{p.wins} – {p.losses} – {p.halves}</strong><p className="text-xs">Wins · Losses · Halves</p></div>
        <div><strong className="text-2xl">{p.points}</strong><p className="text-xs">Match points</p></div>
      </div>
      <div className="text-sm break-words space-y-1">
        {p.cups.length > 0 && <p><b>Cup wins</b> · {p.cups.join(', ')}</p>}
        {p.awards.length > 0 && <p><b>Best golfer</b> · {p.awards.join(', ')}</p>}
        <p><b>Net winnings</b> · {p.net === null ? 'No recorded stakes' : p.net.toLocaleString('en-US',{style:'currency',currency:'USD'})}</p>
      </div>
      <Records title="Playing partners" rows={p.partners} />
      <Records title="Head to head" rows={p.opponents} />
      <details className="text-sm text-gray-700">
        <summary className="cursor-pointer py-3">How stats are counted</summary>
        <p>Matching roster names are combined. Each golfer earns one point per win and half per tie. Team totals are excluded. Partners and opponents are ranked by point percentage, including team matches.</p>
        <p className="mt-2">Only settled matches count. Cup wins, best golfer and estimated net winnings use fully scored events. Skills prizes are excluded.</p>
      </details>
    </>}
  </section>
}
