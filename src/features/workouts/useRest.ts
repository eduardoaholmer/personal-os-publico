import { useEffect, useState } from 'react'

import { restUntil } from './logic'
import { playRestEnd } from './sound'
import { type WorkoutSession } from './types'

type State = {
  /** De qual série é este descanso. */
  key: string
  /** Segundos que a pessoa somou ou tirou. */
  extra: number
  over: 'ended' | 'skipped' | null
}

/**
 * O descanso depois da última série. Conta da hora em que ela foi feita, então sobrevive a fechar o app.
 * Toca quando acaba sozinho; pular ou reabrir o app com o tempo vencido não faz barulho.
 */
export function useRest(session: WorkoutSession) {
  const rest = restUntil(session)
  const [state, setState] = useState<State>(() => ({
    key: rest?.key ?? '',
    extra: 0,
    over: rest && rest.endsAt <= Date.now() ? 'skipped' : null,
  }))
  const key = rest?.key ?? ''
  const { extra, over } = state.key === key ? state : { extra: 0, over: null }
  const endsAt = rest && !over ? rest.endsAt + extra * 1000 : null

  useEffect(() => {
    if (endsAt === null) return
    const wait = endsAt - Date.now()
    const timer = window.setTimeout(
      () => {
        if (wait > 0) playRestEnd()
        setState({ key, extra, over: wait > 0 ? 'ended' : 'skipped' })
      },
      Math.max(0, wait),
    )
    return () => window.clearTimeout(timer)
  }, [endsAt, extra, key])

  const skip = () => setState({ key, extra, over: 'skipped' })
  return {
    /** Quando acaba, ou null sem descanso correndo. */
    endsAt,
    /** Segundos de uma volta inteira do disco. */
    total: rest ? rest.seconds + Math.max(0, extra) : 0,
    /** Acabou sozinho, com a tela aberta. */
    ended: Boolean(rest) && over === 'ended',
    skip,
    add(seconds: number) {
      if (endsAt === null) return
      if (endsAt + seconds * 1000 <= Date.now()) skip()
      else setState({ key, extra: extra + seconds, over: null })
    },
  }
}
