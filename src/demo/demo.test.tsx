import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { localDateKey } from '@/lib/dates'
import { createFakeDb } from '@/test/fake-supabase'
import { renderApp } from '@/test/render-app'

import { seed } from './seed'
import { serve } from './server'
import { getSupabase } from './supabase'

vi.mock('@/lib/supabase', () => import('./supabase'))

const TZ = 'America/Sao_Paulo'

describe('dados da demonstração', () => {
  // Virada de mês, de ano, fevereiro e o começo do dia: onde contar dias costuma quebrar.
  it.each(['2027-01-01T03:30:00Z', '2027-02-28T15:00:00Z', '2027-03-31T23:00:00Z', '2028-01-01T02:59:00Z'])(
    'fazem sentido em %s',
    (when) => {
      const now = new Date(when)
      const db = createFakeDb()
      seed(db, now, TZ)
      const rows = Object.values(db.tables).flat()
      expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length)
      expect(JSON.stringify(rows)).not.toMatch(/NaN|undefined|Invalid/)

      const today = localDateKey(now, TZ)
      for (const task of db.tables.tasks ?? []) {
        expect(task.status === 'done').toBe(task.completed_at !== null)
        expect(String(task.completed_at ?? '') <= now.toISOString()).toBe(true)
      }
      for (const entry of db.tables.finance_entries ?? []) expect(String(entry.day) <= today).toBe(true)
      for (const event of db.tables.events ?? [])
        expect(String(event.starts_at) < String(event.ends_at)).toBe(true)
    },
  )

  it('a lixeira devolve o que foi excluído e esquece o que foi apagado', () => {
    const db = createFakeDb()
    seed(db, new Date(), TZ)
    serve(db)
    const listed = () => db.rpc.trash_items?.({ p_finance: false }) as { kind: string; id: string }[]
    const [item] = listed()
    expect(item?.kind).toBe('tasks')
    db.rpc.trash_delete?.({ p_items: [item] })
    expect(listed()).toEqual([])
  })
})

describe('app da demonstração', () => {
  it('abre já dentro, com dados, e aceita uma tarefa nova', async () => {
    const user = userEvent.setup()
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: /Ana/ }, { timeout: 4000 })).toBeVisible()
    const box = await screen.findByPlaceholderText('Adicionar tarefa para hoje')
    await user.type(box, 'Regar as plantas{Enter}')
    expect(await screen.findByText('Regar as plantas')).toBeVisible()
    const { data } = await getSupabase().from('tasks').select().eq('title', 'Regar as plantas')
    expect(data).toMatchObject([{ status: 'todo', priority: 'medium', notes: '' }])
  })

  it('uma integração só avisa que está desligada', async () => {
    renderApp('/preferencias')
    const connect = await screen.findByRole('button', { name: 'Conectar Google Agenda' }, { timeout: 4000 })
    await userEvent.click(connect)
    expect(await screen.findByText(/Desligado na demonstração/)).toBeInTheDocument()
  })
})
