import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { HomeSignIn } from '../components/HomeSignIn'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'

const groups = [
 {title:'Welcome to the Ferda', questions:[['returning','Have you played in a Ferda before?','Yes','No']]},
 {title:'Stay local or hit the road?',questions:[['location','Where would you prefer to play?','Strongly prefer local','Prefer local but open to travel','Prefer a destination trip','No preference'],['travel','Would travel affect your attendance?','No','Depends on cost and dates','Less likely to attend','Can only attend locally']]},
 {title:'When should we play?',questions:[['season','Preferred season','Early (April–May)','Mid (June–August)','Late (September–October)','No preference']]},
 {title:'Build your ideal Ferda',questions:[['cost','Cost preference','Keep costs as low as possible','Balance cost and quality','Willing to spend more for a better overall experience'],['golf','How much golf?','18 holes each day (36 total)','27 holes one day, 18 the other (45 total)','27 holes each day (54 total)','No preference'],['match','Match length','All 18-hole matches','Open to nine-hole matches'],['handicap','Handicaps','Prefer all matches handicapped','Open to some gross matches'],['lodging','Accommodation preference','Shared house','Hotel / golf resort','Open to either']]},
]
const months=['April','May','June','July','August','September','October']
export function RoadToFerda() {
  const session = useFerdaSession()
  const [signInError, setSignInError] = useState(false)

  useEffect(() => {
    const callback = new URLSearchParams(window.location.hash.slice(1))
    if (callback.has('error') || callback.has('error_code')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setSignInError(true)
      return
    }
    consumeAuthCallback()
  }, [])

  if (session) return <Questionnaire />

  return <div className="min-h-screen bg-[#FDF8E8] pb-8">
    <main className="max-w-lg mx-auto p-4 space-y-4">
      <QuestionnaireHeader />
      <p className="text-sm text-gray-700">Sign in to start the 2027 questionnaire.</p>
      {signInError && <p role="alert" className="text-sm text-red-800">Sign-in didn’t complete. Please try again.</p>}
      <HomeSignIn returnPath="/road-to-ferda" />
      <Link to="/clubhouse" className="text-sm underline">Back to Clubhouse</Link>
    </main>
  </div>
}

function QuestionnaireHeader({ step }: { step?: number }) {
  return <header className="bg-[#163d32] text-white p-5 rounded-xl">
    <p className="text-xs tracking-widest text-[#c5d69b]">THE FERDA · 2027</p>
    <h1 className="font-serif text-2xl mt-2">The Road to Ferda</h1>
    <p className="text-sm mt-2">Interactive preview · answers are not saved</p>
    {step !== undefined && <div className="flex gap-1 mt-4" aria-hidden="true">
      {groups.map((group, index) => <div key={group.title} className={'h-1 flex-1 rounded ' + (index <= step ? 'bg-[#c5d69b]' : 'bg-white/20')} />)}
    </div>}
  </header>
}

function Questionnaire() {
 const [step,setStep]=useState(0)
 const [answers,setAnswers]=useState<Record<string,string>>({})
 const [preferred,setPreferred]=useState<string[]>([])
 const [blocked,setBlocked]=useState<string[]>([])
 const [month,setMonth]=useState(2)
 const [name,setName]=useState('')
 const [feedback,setFeedback]=useState('')
 const [done,setDone]=useState(false)
 const weekends=Array.from({length:31},(_,i)=>new Date(2027,month+3,i+1)).filter(d=>d.getMonth()===month+3&&d.getDay()===6)
 const toggle=(list:string[],v:string)=>list.includes(v)?list.filter(x=>x!==v):[...list,v]
 const group=groups[step]
 const ready=!!group&&group.questions.every(q=>!!answers[q[0]])&&(step!==0||!!name.trim())
 return <div className="min-h-screen bg-[#FDF8E8] pb-8"><main className="max-w-lg mx-auto p-4 space-y-4">
 <QuestionnaireHeader step={step} />
 {done?<section className="bg-white border rounded-xl p-5 space-y-3"><h2 className="font-serif text-2xl">You're all set.</h2><p>Thanks for helping shape the next Ferda. This is a preview; no responses were submitted.</p><Link className="block bg-[#006747] text-white rounded-lg p-3 text-center" to="/clubhouse">Visit the Clubhouse</Link><button className="underline" onClick={()=>setDone(false)}>Review answers</button></section>:<>
 <section className="bg-white border rounded-xl p-5 space-y-5"><h2 className="font-serif text-xl font-bold">{group?group.title:'Review your preferences'}</h2>
 {group?.questions.map(([key,label,...opts])=><fieldset key={key} className="space-y-2"><legend className="font-semibold mb-2">{label}</legend>{opts.map(opt=><label key={opt} className="flex items-center gap-3 border rounded-lg p-3 text-sm"><input type="radio" name={key} checked={answers[key]===opt} onChange={()=>setAnswers(a=>({...a,[key]:opt}))}/>{opt}</label>)}</fieldset>)}
 {step===0&&answers.returning&&<label className="block text-sm">{answers.returning==='Yes'?'Historical player name (preview only)':'Full name'}<input className="block w-full border rounded-lg p-3 mt-1" value={name} onChange={e=>setName(e.target.value)}/></label>}
 {step===2&&<><p className="font-semibold">Preferred months</p><div className="grid grid-cols-3 gap-2">{months.map(m=><button key={m} aria-pressed={preferred.includes(m)} onClick={()=>setPreferred(a=>toggle(a,m))} className={'border rounded-lg p-2 text-sm '+(preferred.includes(m)?'bg-[#006747] text-white':'')}>{m}</button>)}</div><p className="font-semibold">Unavailable weekends</p><div className="flex justify-between items-center"><button disabled={month===0} onClick={()=>setMonth(m=>m-1)} className="p-2">‹</button><span>{months[month]} 2027</span><button disabled={month===6} onClick={()=>setMonth(m=>m+1)} className="p-2">›</button></div>{weekends.map(d=>{const key=d.toLocaleDateString('en-CA');return <button key={key} aria-pressed={blocked.includes(key)} className={'block w-full border rounded-lg p-3 text-left '+(blocked.includes(key)?'bg-red-100 text-red-900':'')} onClick={()=>setBlocked(a=>toggle(a,key))}>{d.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – {new Date(2027,d.getMonth(),d.getDate()+1).toLocaleDateString('en-US',{month:'short',day:'numeric'})}{blocked.includes(key)?' · Unavailable':''}</button>})}<p className="text-xs text-gray-600">{blocked.length} unavailable weekends selected</p></>}
 {step===3&&<label className="block text-sm">{answers.returning==='Yes'?'What would you keep or change?':'Anything we should know?'}<textarea value={feedback} onChange={e=>setFeedback(e.target.value)} className="w-full border rounded-lg p-3 mt-1"/></label>}
 {!group&&<div className="space-y-2 text-sm"><p className="font-semibold">{name}</p>{groups.flatMap(g=>g.questions).map(([key,label])=><div key={key} className="border-t pt-2"><p className="text-gray-500">{label}</p><p>{answers[key]}</p></div>)}<p>Preferred months: {preferred.join(', ')||'No preference'}</p><p>Unavailable weekends: {blocked.length}</p>{feedback&&<p>{feedback}</p>}</div>}
 </section><div className="flex gap-2">{step>0&&<button className="border rounded-lg p-3" onClick={()=>setStep(s=>s-1)}>Back</button>}<button disabled={!!group&&!ready} className="flex-1 bg-[#006747] text-white rounded-lg p-3 disabled:opacity-50" onClick={()=>group?setStep(s=>s+1):setDone(true)}>{group?'Continue':'Finish preview'}</button></div></>}
 <Link to="/clubhouse" className="text-sm underline">Back to Clubhouse</Link></main></div>
}
