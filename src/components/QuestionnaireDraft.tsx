import { useState } from 'react'

const sections = [
  { title: 'Tournament format', questions: [
    { id: 'volume', title: 'How much golf would you prefer across the two competition days?', options: ['18 holes each day (36 total)', '27 holes one day and 18 the other (45 total)', '27 holes each day (54 total)', 'No preference'] },
    { id: 'length', title: 'What is your preference on match length?', options: ['Prefer all 18-hole matches', 'Open to incorporating nine-hole matches'] },
    { id: 'handicap', title: 'How should we approach handicaps?', options: ['Prefer all matches handicapped', 'Open to incorporating gross (non-handicapped) matches'] },
    { id: 'formats', title: 'Which match formats would you enjoy?', options: ['Scramble', 'Best ball', 'Alternate shot', 'Individual singles'], multiple: true },
  ] },
  { title: 'Trip preferences', questions: [
    { id: 'lodging', title: 'What type of accommodation would you prefer?', options: ['Airbnb / shared house', 'Hotel / golf resort', 'Open to either'] },
    { id: 'cost', title: 'How should we approach the overall cost of the trip?', options: ['Keep costs as low as possible', 'Balance cost and quality', 'Willing to spend more for a better overall experience'] },
    { id: 'variety', title: 'How important is playing different golf courses?', options: ['Prefer playing as many different courses as possible', 'Open to repeating courses if it improves cost or logistics', 'No preference'] },
    { id: 'quality', title: 'What is your preference on course quality?', options: ['Good, affordable courses throughout', 'Willing to pay a premium for at least one exceptional course', 'No preference'] },
    { id: 'tee', title: 'What is your preference on tee times?', options: ['Early mornings to maximize the day', 'More relaxed mornings', 'No preference'] },
  ] },
  { title: 'Additional golf and feedback', questions: [
    { id: 'extra', title: 'Would you stay for an optional third day of recreational golf?', options: ['Yes', 'Maybe, depending on cost and logistics', 'No'] },
  ] },
] as const

/** Organizer-only draft review. Mount only after the planning API authorizes
 * the organizer. No responses are saved and no publishing controls yet. */
export function QuestionnaireDraft() {
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [feedback, setFeedback] = useState('')
  return <section className="bg-white rounded-xl p-4 border space-y-5">
    <div><span className="text-xs uppercase tracking-widest text-gray-500">Draft · organizer review only</span>
      <h2 className="text-xl font-serif italic text-[#006747]">Pre-tournament questionnaire</h2>
      <p className="text-sm text-gray-600 mt-2">Myrtle Beach. Two competition days, Ryder Cup-style teams and a captain's draft, plus optional third-day golf. Responses guide the organizers rather than serve as a binding vote.</p>
      <p role="status" className="text-sm mt-2 text-gray-600">Preview only. Responses are not saved or shared.</p>
    </div>
    {sections.map(section => <div key={section.title} className="space-y-4">
      <h3 className="font-semibold text-[#006747]">{section.title}</h3>
      {section.questions.map(q => {
        const multiple = 'multiple' in q && q.multiple
        return <fieldset key={q.id} className="border-t pt-3 space-y-2">
          <legend className="font-medium text-sm">{q.title}</legend>
          {multiple && <p className="text-xs text-gray-500">Select all that apply.</p>}
          {q.options.map(option => <label key={option} className="flex items-center gap-3 border rounded-lg p-3 text-sm">
            <input type={multiple ? 'checkbox' : 'radio'} name={q.id} checked={(answers[q.id] || []).includes(option)} onChange={() => setAnswers(previous => {
              const current = previous[q.id] || []
              return {...previous, [q.id]: multiple ? current.includes(option) ? current.filter(x => x !== option) : [...current, option] : [option]}
            })} />{option}
          </label>)}
        </fieldset>
      })}
    </div>)}
    <label className="block text-sm font-medium">Anything you would introduce, improve or change from last year's Ferda?
      <textarea className="block w-full border rounded-lg p-3 mt-2" rows={3} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Optional feedback" />
    </label>
    <button type="button" className="underline text-sm text-[#006747]" onClick={() => {setAnswers({}); setFeedback('')}}>Reset preview answers</button>
  </section>
}
