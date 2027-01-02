import { useEffect, useState, type ReactNode } from 'react'
import type { QuestionnaireResponse } from '../lib/questionnaire'

type Props = {
  loginId?: string
  token: string
  children: (response: QuestionnaireResponse | null) => ReactNode
}

export function MyQuestionnaire(props: Props) {
  return <PlayerResponse key={props.loginId ?? props.token} {...props} />
}

function PlayerResponse({ token, children }: Props) {
  const [saved, setSaved] = useState<QuestionnaireResponse | null>()
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/questionnaire?view=mine', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async result => {
      if (!result.ok) throw new Error()
      const data = await result.json()
      if (data?.response === undefined) throw new Error()
      if (!controller.signal.aborted) setSaved(data.response)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [token, attempt])

  if (failed) return <div role="alert" className="p-4">
    Couldn’t load your 2027 questionnaire.
    <button className="underline min-h-11 px-2" onClick={() => {
      setFailed(false)
      setAttempt(n => n + 1)
    }}>Retry</button>
  </div>
  if (saved === undefined) return <p role="status" className="p-4">Checking your questionnaire…</p>
  return <>{children(saved)}</>
}
