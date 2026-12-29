import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { isCalm, toast } from '@/components/ui'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { fetchLayouts, type LayoutRow, layoutsKey, saveLayout } from './api'
import { type Breakpoint, defaultLayout, normalizeLayout, type WidgetEntry } from './layout'

/** Faixa de tela atual: celular < 768, tablet < 1280, computador a partir de 1280. */
export function useBreakpoint(): Breakpoint {
  const tablet = useMediaQuery('(min-width: 768px)')
  const desktop = useMediaQuery('(min-width: 1280px)')
  return desktop ? 'desktop' : tablet ? 'tablet' : 'mobile'
}

/** Layout da faixa atual. Cada faixa salva o seu: mexer no computador não muda o celular. */
export function useWidgetLayout() {
  const breakpoint = useBreakpoint()
  const queryClient = useQueryClient()
  const layouts = useQuery({ queryKey: layoutsKey, queryFn: fetchLayouts })
  const row = layouts.data?.find((l) => l.breakpoint === breakpoint)
  const entries = normalizeLayout(row?.widgets)

  const save = useMutation({
    mutationFn: (widgets: WidgetEntry[]) => saveLayout(breakpoint, widgets),
    onMutate: async (widgets) => {
      await queryClient.cancelQueries({ queryKey: layoutsKey })
      const previous = queryClient.getQueryData<LayoutRow[]>(layoutsKey)
      const now = new Date().toISOString()
      queryClient.setQueryData<LayoutRow[]>(layoutsKey, (list = []) => {
        const others = list.filter((l) => l.breakpoint !== breakpoint)
        const current = list.find((l) => l.breakpoint === breakpoint)
        return [
          ...others,
          {
            id: current?.id ?? crypto.randomUUID(),
            user_id: current?.user_id ?? '',
            breakpoint,
            widgets: widgets as unknown as LayoutRow['widgets'],
            created_at: current?.created_at ?? now,
            updated_at: now,
          },
        ]
      })
      return { previous }
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(layoutsKey, context.previous)
      toast({ message: 'Não deu para salvar o layout. Tente de novo.' })
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: layoutsKey }),
  })

  return {
    breakpoint,
    entries,
    isPending: layouts.isPending,
    customized: Boolean(row),
    save: (widgets: WidgetEntry[]) => save.mutate(widgets),
    reset: () => save.mutate(defaultLayout()),
  }
}

const MAX_WAIT_MS = 1500

/**
 * Verdadeiro quando tudo chegou ou depois de um instante: módulo lento não segura a tela. Não volta
 * atrás: um pedido novo não troca os blocos pelo contorno.
 */
export function useSettled(pending: boolean): boolean {
  const [settled, setSettled] = useState(!pending)
  if (!pending && !settled) setSettled(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), MAX_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return settled || !pending
}

/**
 * Verdadeiro desde o erro até os dados chegarem. O bloco fica no lugar enquanto tenta de novo: se
 * saísse da tela, voltaria pedindo tudo outra vez, sem fim.
 */
export function useFailed({ isError, isPending }: { isError: boolean; isPending: boolean }): boolean {
  const [failed, setFailed] = useState(false)
  const next = isError || (failed && isPending)
  if (next !== failed) setFailed(next)
  return next
}

const MOVE_MS = 450

/** Os filhos de `ref` deslizam até o novo lugar quando `order` muda. Com movimento reduzido, só trocam. */
export function useSlide(ref: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<Element, { x: number; y: number }>())
  const shown = useRef(order)
  useLayoutEffect(() => {
    const before = places.current
    const now = new Map<Element, { x: number; y: number }>()
    const moved = shown.current !== order && !isCalm()
    for (const child of ref.current?.children ?? []) {
      const { offsetLeft: x, offsetTop: y } = child as HTMLElement
      now.set(child, { x, y })
      const old = before.get(child)
      if (moved && old && (old.x !== x || old.y !== y))
        child.animate?.([{ transform: `translate(${old.x - x}px, ${old.y - y}px)` }, { transform: 'none' }], {
          duration: MOVE_MS,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        })
    }
    places.current = now
    shown.current = order
  })
}
