import { TEAM_COLORS } from '../lib/constants'

export function MatchLeadPill({ side, final, label }: { side: keyof typeof TEAM_COLORS; final: boolean; label: string }) {
  const color = TEAM_COLORS[side]
  return <small style={{
    display: 'inline-block', padding: '2px 7px', borderRadius: 999,
    font: '700 12px system-ui, sans-serif', whiteSpace: 'nowrap',
    backgroundColor: final ? color : color + '20', color: final ? '#fff' : color,
  }}>{label}</small>
}
