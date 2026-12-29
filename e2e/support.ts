import { readFileSync } from 'node:fs'

import { expect, type Page } from '@playwright/test'

/** Variáveis do Supabase local: do ambiente (CI) ou do .env.local (máquina). */
function env(name: string): string {
  const fromEnv = process.env[name]
  if (fromEnv) return fromEnv
  try {
    const line = readFileSync('.env.local', 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${name}=`))
    if (line) return line.slice(name.length + 1).trim()
  } catch {
    // sem .env.local
  }
  throw new Error(`Defina ${name} (ou crie o .env.local).`)
}

const API = () => env('VITE_SUPABASE_URL')
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54424'

type MailList = { messages: { ID: string; Created: string; To: { Address: string }[] }[] }

/** Entra pelo link mágico, como uma pessoa: pede o link, abre o e-mail no Mailpit e segue. */
export async function signIn(page: Page): Promise<string> {
  const email = `e2e+${Date.now()}-${Math.random().toString(36).slice(2, 8)}@personal-os.test`
  const since = Date.now() - 1000
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Enviar link de acesso' }).click()
  await expect(page.getByRole('heading', { name: 'Confira seu e-mail' })).toBeVisible()
  let link: string | undefined
  for (let i = 0; i < 60 && !link; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json()) as MailList
    const message = list.messages.find(
      (m) => m.To.some((t) => t.Address === email) && new Date(m.Created).getTime() > since,
    )
    if (message) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as { HTML: string }
      link = full.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
    } else await page.waitForTimeout(250)
  }
  if (!link) throw new Error('O e-mail com o link não chegou no Mailpit.')
  await page.goto(link)
  await page.waitForURL((url) => !url.pathname.startsWith('/auth') && !url.pathname.startsWith('/entrar'))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return email
}

/** Acesso direto à API com a sessão da página (para preparar dados e conferir o banco). */
export async function api(page: Page) {
  const token = await page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('personal-os-auth') ?? '{}') as { access_token?: string })
        .access_token,
  )
  const headers = {
    apikey: env('VITE_SUPABASE_ANON_KEY'),
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  }
  return async <T = Record<string, unknown>[]>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(`${API()}/rest/v1/${path}`, { headers, ...init })
    // Função do banco que não devolve nada responde sem corpo.
    const text = await response.text()
    return (text ? JSON.parse(text) : null) as T
  }
}

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768

/** Abre a captura rápida: tecla C no computador, botão central no celular. */
export async function openCapture(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Captura rápida' })
  if (isPhone(page)) await page.getByRole('button', { name: 'Captura rápida' }).click()
  // Logo depois de recarregar, a tela aparece um instante antes de o atalho valer.
  else
    await expect(async () => {
      await page.keyboard.press('c')
      await expect(dialog).toBeVisible({ timeout: 1500 })
    }).toPass()
  return dialog
}

/**
 * Esquece as telas guardadas no aparelho. Elas valem por 30 s: sem isto, o que o teste criou direto
 * no banco pode não aparecer. Sai do app antes (só o ícone aberto), para ele não guardar de novo.
 */
export async function forgetScreens(page: Page) {
  await page.goto('/favicon.svg')
  await page.evaluate(async () => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(new Error(String(request.error)))
      })
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      const db = await wait(indexedDB.open(name))
      if (db.objectStoreNames.contains('kv'))
        await wait(db.transaction('kv', 'readwrite').objectStore('kv').clear())
      db.close()
    }
  })
}

/** Espera o service worker assumir a página (a partir daí, o app abre sem internet). */
export async function waitForOfflineReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
}

type Rest = Awaited<ReturnType<typeof api>>

/** Primeiro espaço da conta; os espaços padrão são criados logo depois do primeiro acesso. */
export async function firstWorkspace(rest: Rest): Promise<string> {
  let id: string | undefined
  await expect
    .poll(async () => {
      const rows = await rest<{ id: string }[]>('workspaces?select=id&order=position&limit=1')
      id = Array.isArray(rows) ? rows[0]?.id : undefined
      return Boolean(id)
    })
    .toBe(true)
  return id as string
}

/** Cria registros pela API e falha na hora se o banco recusar. */
export async function seed(rest: Rest, table: string, body: unknown) {
  const rows = await rest<unknown>(table, { method: 'POST', body: JSON.stringify(body) })
  if (!Array.isArray(rows)) throw new Error(`Falha ao criar em ${table}: ${JSON.stringify(rows)}`)
}
