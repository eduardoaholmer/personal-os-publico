import { type Json, type Tables } from '@/lib/database.types'
import { getSupabase } from '@/lib/supabase'
import { queueRpc } from '@/lib/sync/outbox'

import { type Breakpoint, type WidgetEntry } from './layout'

export type LayoutRow = Tables<'widget_layouts'>
export const layoutsKey = ['widget_layouts'] as const

export async function fetchLayouts(): Promise<LayoutRow[]> {
  const { data, error } = await getSupabase().from('widget_layouts').select('*')
  if (error) throw error
  return data ?? []
}

/** Sem conexão, devolve null e a fila grava depois (a última versão de cada faixa vale). */
export async function saveLayout(breakpoint: Breakpoint, widgets: WidgetEntry[]): Promise<LayoutRow | null> {
  const args = { p_breakpoint: breakpoint, p_widgets: widgets as unknown as Json }
  return (await queueRpc('save_widget_layout', args, 'Layout do dashboard', breakpoint)) as LayoutRow | null
}
