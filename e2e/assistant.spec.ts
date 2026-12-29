import { expect, test } from '@playwright/test'

import { askAccess, catchReturn, CLAUDE, env } from './claude'
import { api, firstWorkspace, seed, signIn } from './support'

test('conecta o Claude, que lê tarefas mas não alcança Finanças, e desconecta', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  await seed(rest, 'tasks', { workspace_id, title: 'Comprar argila' })
  await seed(rest, 'finance_categories', { name: 'Só minha' })

  const returned = await catchReturn(page)
  const claude = await askAccess(CLAUDE)
  await page.goto(claude.url)
  await expect(page.getByRole('heading', { name: 'Conectar o Claude?' })).toBeVisible()
  await expect(page.getByText('Ver Finanças ou os arquivos dos projetos')).toBeVisible()
  await page.getByRole('button', { name: 'Conectar' }).click()

  const back = await returned()
  expect(back.get('state')).toBe('prova')
  const tokens = await claude.exchange(back.get('code') ?? '')

  // O que o banco responde a quem entrou pelo Claude.
  const asClaude = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${env('VITE_SUPABASE_URL')}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: env('VITE_SUPABASE_ANON_KEY'),
        Authorization: `Bearer ${tokens.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
    })
    return { status: response.status, rows: (await response.json()) as unknown }
  }
  expect((await asClaude('tasks?select=title')).rows).toEqual([{ title: 'Comprar argila' }])
  expect(await rest('finance_categories?select=name&name=eq.S%C3%B3%20minha')).toHaveLength(1)
  expect((await asClaude('finance_categories?select=name')).rows).toEqual([])
  const trash = await asClaude('tasks?title=eq.Comprar%20argila', {
    method: 'PATCH',
    body: JSON.stringify({ deleted_at: new Date().toISOString() }),
  })
  expect(trash.status).toBe(403)
  expect((await asClaude('tasks?title=eq.Comprar%20argila', { method: 'DELETE' })).rows).toEqual([])
  expect(await rest('tasks?select=title&deleted_at=is.null')).toHaveLength(1)

  await page.goto('/preferencias')
  const block = page.getByRole('region', { name: 'Claude' })
  await expect(block.getByText('✓ Conectado')).toBeVisible()
  await block.getByRole('button', { name: /^Desconectar Claude/ }).click()
  await expect(block.getByText('Copie este endereço:')).toBeVisible()
  expect((await claude.refresh(tokens.refresh_token)).ok).toBe(false)
})

test('"Agora não" volta ao Claude sem acesso', async ({ page }) => {
  await signIn(page)
  const returned = await catchReturn(page)
  await page.goto((await askAccess(CLAUDE)).url)
  await page.getByRole('button', { name: 'Agora não' }).click()
  const back = await returned()
  expect(back.get('error')).toBe('access_denied')
  expect(back.get('code')).toBeNull()
})

test('um pedido que não volta para o Claude é recusado, mesmo com o nome dele', async ({ page }) => {
  await signIn(page)
  await page.goto((await askAccess('https://golpe.test/volta', 'Claude')).url)
  await expect(page.getByRole('heading', { name: '! Este pedido não veio do Claude' })).toBeVisible()
  await expect(page.getByText('golpe.test')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Conectar' })).toHaveCount(0)
})
