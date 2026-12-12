import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProfileMenu } from '../components/ProfileMenu'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'
import { questionnaireResultsPath, questionnaireTournament } from '../lib/questionnaire'
import { HomeSignIn } from '../components/HomeSignIn'

const milestones = ['Venue selection', 'Final field confirmation', 'Captains’ draft', 'Tournament weekend']
export function Clubhouse() {
  const session = useFerdaSession()
  const accessToken = session?.access_token
  const [organizerToken, setOrganizerToken] = useState<string>()

  useEffect(() => { consumeAuthCallback() }, [])

  useEffect(() => {
    if (!accessToken) return
    const controller = new AbortController()
    const query = new URLSearchParams({ t: questionnaireTournament, view: 'access' })

    void fetch('/api/planning?' + query, {
      headers: { Authorization: 'Bearer ' + accessToken },
      cache: 'no-store',
      signal: controller.signal,
    }).then(response => {
      if (!controller.signal.aborted) {
        setOrganizerToken(response.status === 204 ? accessToken : undefined)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setOrganizerToken(undefined)
    })

    return () => controller.abort()
  }, [accessToken])

  return <div className="min-h-screen bg-[#FDF8E8] pb-8">
    <header className="bg-[#163d32] text-white px-5 py-7"><div className="max-w-lg mx-auto flex items-start justify-between gap-3"><div><p className="text-xs tracking-widest text-[#c5d69b]">THE FERDA · 2027</p><h1 className="font-serif text-3xl mt-2">The Clubhouse</h1><p className="text-sm mt-2">The road to the next Ferda starts here.</p></div><ProfileMenu /></div></header>
    <main className="max-w-lg mx-auto p-4 space-y-5">
      {!session && <HomeSignIn returnPath="/clubhouse" />}
      <section className="rounded-xl border bg-white p-4 space-y-3"><div className="flex justify-between items-center"><h2 className="font-serif text-xl font-bold">2027 Invitational</h2><span className="text-xs text-gray-500">Planning</span></div>{[['Location','To be announced'],['Tournament dates','To be determined'],['Estimated cost','Pending location selection']].map(([label,value])=><div key={label} className="border-t pt-3"><p className="text-xs text-gray-500">{label}</p><p className="font-semibold">{value}</p></div>)}</section>
      {accessToken && organizerToken === accessToken && <section aria-labelledby="clubhouse-organizer">
        <h2 id="clubhouse-organizer" className="font-serif text-xl font-bold mb-3">Organizer</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link to={'/t/' + questionnaireTournament + '/organizer'} className="min-h-11 bg-white rounded-xl border p-4 font-semibold text-[#006747]">
            Event planning
          </Link>
          <Link to={questionnaireResultsPath} className="min-h-11 bg-white rounded-xl border p-4 font-semibold text-[#006747]">
            Questionnaire results
          </Link>
        </div>
      </section>}
      <section className="rounded-xl border bg-white p-4"><h2 className="font-serif text-xl font-bold mb-4">The Road to the 2027 Invitational</h2><ol className="space-y-4">{milestones.map((m,i)=><li key={m} className="flex items-center gap-3 text-sm"><span className="flex items-center justify-center w-7 h-7 rounded-full border text-[#006747]">{i+1}</span>{m}</li>)}</ol></section>
      <section><h2 className="font-serif text-xl font-bold mb-3">Your clubhouse</h2><div className="grid grid-cols-2 gap-3">{[['/profile','My profile','Account and handicap'],['/tournaments','The tournaments','Live and upcoming events'],['/history','Ferda archives','Previous results'],['/road-to-ferda','My preferences','2027 player questionnaire']].map(([to,title,desc])=><Link key={to} to={to} className="bg-white rounded-xl border p-4"><h3 className="font-semibold text-[#006747]">{title}</h3><p className="text-xs text-gray-600 mt-1">{desc}</p></Link>)}</div></section>
      <nav aria-label="Clubhouse navigation" className="grid grid-cols-4 text-center text-xs gap-2 bg-white border rounded-xl p-3"><Link to="/clubhouse" className="font-bold text-[#006747]">Clubhouse</Link><Link to="/tournaments">Tournament</Link><Link to="/history">History</Link><Link to="/profile">Profile</Link></nav>
    </main>
  </div>
}
