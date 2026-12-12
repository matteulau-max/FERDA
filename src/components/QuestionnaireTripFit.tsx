import { useMemo, useState } from 'react'
import { formatQuestionnaireWeekend, type QuestionnaireResult } from '../lib/questionnaire'
import { compareTrips, golfSchedules, tripLocations, type Trip } from '../lib/questionnaireTripFit'

export function QuestionnaireTripFit({ responses }: { responses: QuestionnaireResult[] }) {
  const ranked = useMemo(() => compareTrips(responses), [responses])
  const best = ranked[0]
  const [selection, setSelection] = useState<Trip>()
  const selected = ranked.find(trip =>
    trip.date === selection?.date && trip.location === selection.location && trip.golf === selection.golf,
  ) ?? best

  const byWeekend = ranked
    .filter(trip => trip.location === selected.location && trip.golf === selected.golf)
    .sort((a, b) => a.date.localeCompare(b.date))
  const total = responses.length

  return <section className="space-y-4" aria-labelledby="trip-comparison">
    <div className="rounded-xl bg-[#163d32] p-5 text-white space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trip-comparison" className="font-serif text-2xl">
          {selected === best ? 'Best-fit trip' : 'Trip comparison'}
        </h2>
        {selected !== best &&
          <button type="button" className="min-h-11 underline" onClick={() => setSelection(undefined)}>Show best fit</button>}
      </div>
      <p>{formatQuestionnaireWeekend(selected.date)} · {selected.location} · {selected.golf}</p>
      <dl className="grid gap-3 sm:grid-cols-3" aria-live="polite">
        <div className="rounded-lg bg-white/10 p-3">
          <dt className="text-sm">Reported they can’t make it</dt>
          <dd className="text-xl font-semibold text-[#ffcec4]">{selected.excluded.length} of {total}</dd>
        </div>
        <div className="rounded-lg bg-white/10 p-3">
          <dt className="text-sm">Travel to confirm</dt>
          <dd className="text-xl font-semibold text-[#ffe3a6]">{selected.travelConcerns.length} of {total}</dd>
        </div>
        <div className="rounded-lg bg-white/10 p-3">
          <dt className="text-sm">Fits stated preferences</dt>
          <dd className="text-xl font-semibold text-[#d1edb8]">{selected.matches} of {total}</dd>
        </div>
      </dl>
      <p className="text-sm text-[#e5eddc]">Ranks trips by fewest people ruled out, then by how many match the date, location, and golf preferences. Attendance still needs confirmation.</p>
    </div>

    <div className="rounded-xl border bg-white p-4 space-y-4">
      <fieldset className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <legend className="mb-2 font-semibold">Compare trip options</legend>
        <div className="min-w-0 text-sm">
          <label htmlFor="trip-weekend">Weekend</label>
          <select id="trip-weekend" className="mt-1 block min-h-11 w-full rounded-lg border bg-white p-2 text-base"
            value={selected.date} onChange={event => setSelection({ ...selected, date: event.target.value })}>
            {byWeekend.map(trip => <option key={trip.date} value={trip.date}>
              {formatQuestionnaireWeekend(trip.date)} · {trip.excluded.length} ruled out
            </option>)}
          </select>
        </div>
        <div className="min-w-0 text-sm">
          <label htmlFor="trip-location">Location</label>
          <select id="trip-location" className="mt-1 block min-h-11 w-full rounded-lg border bg-white p-2 text-base"
            value={selected.location} onChange={event => {
              const location = tripLocations.find(option => option === event.target.value)
              if (location) setSelection({ ...selected, location })
            }}>
            {tripLocations.map(location => <option key={location}>{location}</option>)}
          </select>
        </div>
        <div className="min-w-0 text-sm sm:col-span-2">
          <label htmlFor="trip-golf">Golf schedule</label>
          <select id="trip-golf" className="mt-1 block min-h-11 w-full rounded-lg border bg-white p-2 text-base"
            value={selected.golf} onChange={event => setSelection({ ...selected, golf: event.target.value })}>
            {golfSchedules.map(golf => <option key={golf}>{golf}</option>)}
          </select>
        </div>
      </fieldset>
      <p className="text-sm text-gray-700">
        {selected.dateConflicts} marked this weekend unavailable. {selected.localOnly} would be ruled out by travel.
        The total counts each player once.
      </p>

      {(selected.excluded.length > 0 || selected.travelConcerns.length > 0) && <details className="border-t pt-2">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-[#006747]">See who might miss this trip</summary>
        <dl className="space-y-2 pb-2 text-sm">
          {[...selected.excluded, ...selected.travelConcerns].map(({ name, reasons }, index) => <div key={index}>
            <dt className="font-medium">{name}</dt>
            <dd className="text-gray-700">{reasons.join(' · ')}</dd>
          </div>)}
        </dl>
      </details>}
    </div>
  </section>
}
