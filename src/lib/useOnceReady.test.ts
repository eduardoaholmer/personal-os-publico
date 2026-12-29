import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { useOnceReady } from './useOnceReady'

it('o pedido feito cedo espera e acontece uma vez só; voltar a escrever cancela', () => {
  const run = vi.fn()
  const { result, rerender } = renderHook(({ ready }) => useOnceReady(ready, run), {
    initialProps: { ready: false },
  })
  result.current.ask()
  result.current.cancel()
  rerender({ ready: true })
  expect(run).not.toHaveBeenCalled()

  rerender({ ready: false })
  result.current.ask()
  rerender({ ready: false })
  expect(run).not.toHaveBeenCalled()
  rerender({ ready: true })
  rerender({ ready: true })
  expect(run).toHaveBeenCalledTimes(1)
  result.current.ask()
  expect(run).toHaveBeenCalledTimes(2)
})
