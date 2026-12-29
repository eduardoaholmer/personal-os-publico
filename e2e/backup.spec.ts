import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type Download, expect, type Page, test } from '@playwright/test'

import { api, firstWorkspace, forgetScreens, isPhone, seed, signIn } from './support'

const PASSWORD = 'uma senha comprida'
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

/** Guarda numa pasta só do teste o que o navegador baixou. */
async function keep(downloads: Download[]) {
  const folder = mkdtempSync(join(tmpdir(), 'copia-'))
  const paths: string[] = []
  for (const download of downloads) {
    const path = join(folder, download.suggestedFilename())
    await download.saveAs(path)
    paths.push(path)
  }
  return { folder, paths }
}

async function restore(page: Page, file: string, password?: string) {
  await page.goto('/preferencias/restaurar')
  await expect(page.getByText('Solte aqui o arquivo da cópia')).toBeVisible()
  await page.getByLabel('Arquivo da cópia').setInputFiles(file)
  if (password) {
    await page.getByLabel('Senha do arquivo').fill(password)
    await page.getByRole('button', { name: 'Abrir', exact: true }).click()
  }
  const comparison = page.getByRole('region', { name: 'Comparação' })
  await expect(comparison).toBeVisible()
  return comparison
}

test('a cópia abre fora do app e traz de volta o que sumiu', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const [project, task, note, account] = Array.from({ length: 4 }, () => crypto.randomUUID())
  await seed(rest, 'projects', { id: project, workspace_id, name: 'Site novo' })
  await seed(rest, 'tasks', { id: task, workspace_id, project_id: project, title: 'Escrever a home' })
  await seed(rest, 'tasks', { workspace_id, parent_id: task, title: 'Fazer o topo' })
  await seed(rest, 'notes', { id: note, workspace_id, title: 'Cores / parede', content: 'Verde claro' })
  await seed(rest, 'finance_accounts', { id: account, kind: 'bank', name: 'Conta de casa' })
  await seed(rest, 'finance_entries', {
    account_id: account,
    kind: 'out',
    description: 'Padaria da esquina',
    amount_cents: 1250,
    day: today(),
    month: `${today().slice(0, 7)}-01`,
  })
  await forgetScreens(page)
  await page.goto(`/projetos/${project}?ver=documentos`)
  await expect(page.getByRole('region', { name: 'Arquivos' })).toBeVisible()
  const photo = Buffer.from(Array.from({ length: 50_000 }, (_, i) => (i * 31) % 256))
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'Esboço da capa.png', mimeType: 'image/png', buffer: photo })
  await expect(page.getByText('Esboço da capa').first()).toBeVisible()
  await expect.poll(async () => (await rest('project_files?select=id')).length).toBe(1)

  // Duas cópias em arquivos separados: tudo, e as Finanças com senha.
  await page.goto('/preferencias')
  const card = page.getByRole('region', { name: 'Cópia de segurança' })
  await expect(card.getByText('Você ainda não tem uma cópia')).toBeVisible()
  await card.getByLabel(/^Senha do arquivo de Finanças/).fill(PASSWORD)
  const downloads: Download[] = []
  page.on('download', (download) => downloads.push(download))
  await card.getByRole('button', { name: 'Baixar a primeira cópia' }).click()
  await expect(card.getByText('Seu cofre está fechado')).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => downloads.length).toBe(2)
  const { folder, paths } = await keep(downloads)
  const [main = '', money = ''] = paths
  expect(paths.map((path) => path.split('/').at(-1))).toEqual([
    `personal-os-${today()}.zip`,
    `personal-os-financas-${today()}.cofre`,
  ])

  // O unzip comum abre, com os acentos e o conteúdo de cada arquivo.
  execFileSync('unzip', ['-q', main, '-d', 'aberta'], {
    cwd: folder,
    env: { ...process.env, LC_ALL: 'C.UTF-8' },
  })
  const open = (path: string) => readFileSync(join(folder, 'aberta', path))
  expect(open('anotacoes/Cores parede.md').toString()).toContain('Verde claro')
  expect(open('planilhas/tarefas.csv').toString()).toContain('Escrever a home')
  expect(open('arquivos/Site novo/Esboço da capa.png').equals(photo)).toBe(true)
  // Finanças não estão nela, e o arquivo delas não se lê sem a senha.
  expect(open('dados.json').toString()).not.toMatch(/Padaria|Conta de casa/)
  expect(statSync(money).size).toBeGreaterThan(200)
  expect(readFileSync(money).toString('latin1')).not.toMatch(/Padaria|dados\.json/)

  // Some tudo do servidor, e aparece uma nota nova.
  const wipe = (table: string) => rest(`${table}?id=not.is.null`, { method: 'DELETE' })
  for (const table of ['tasks', 'project_files', 'projects', 'finance_entries', 'finance_accounts'])
    await wipe(table)
  await rest(`notes?id=eq.${note}`, { method: 'PATCH', body: JSON.stringify({ content: 'Azul' }) })
  await seed(rest, 'notes', { workspace_id, title: 'Depois da cópia', content: '' })
  expect(await rest('tasks?select=id')).toEqual([])

  const comparison = await restore(page, main)
  await expect(comparison.getByRole('region', { name: 'Tarefas' })).toContainText('Escrever a home')
  await expect(comparison.getByRole('region', { name: 'Anotações' })).toContainText(
    'Diferente: Cores / parede',
  )
  await comparison.getByRole('button', { name: 'Trazer 4 itens' }).click()
  await expect(comparison.getByRole('button', { name: 'Pronto' })).toBeVisible()
  const tasks = await rest<{ title: string; project_id: string | null; parent_id: string | null }[]>(
    'tasks?select=title,project_id,parent_id&order=title',
  )
  expect(tasks).toEqual([
    { title: 'Escrever a home', project_id: project, parent_id: null },
    { title: 'Fazer o topo', project_id: null, parent_id: task },
  ])
  // O que mudou depois da cópia fica como estava.
  expect(await rest('notes?select=title,content&order=title')).toEqual([
    { title: 'Cores / parede', content: 'Azul' },
    { title: 'Depois da cópia', content: '' },
  ])
  await page.goto(`/projetos/${project}?ver=documentos`)
  await expect(page.getByText('Esboço da capa').first()).toBeVisible()

  // As Finanças voltam do arquivo delas, e só com a senha.
  const finances = await restore(page, money, PASSWORD)
  await finances.getByRole('button', { name: /^Trazer/ }).click()
  await expect(finances.getByRole('button', { name: 'Pronto' })).toBeVisible()
  expect(await rest('finance_entries?select=description,amount_cents')).toEqual([
    { description: 'Padaria da esquina', amount_cents: 1250 },
  ])
  // De novo, com a mesma cópia: não há mais o que trazer.
  await expect(await restore(page, money, PASSWORD)).toContainText('Não falta nada no app.')
})

test('a tarefa excluída volta da lixeira, e a excluída de vez não', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const workspace_id = await firstWorkspace(rest)
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  await seed(rest, 'tasks', [
    { workspace_id, title: 'Ligar para a gráfica' },
    { workspace_id, title: 'Rascunho velho' },
  ])
  // O dia da lixeira é do banco: quem exclui não escolhe a data.
  await rest('tasks?id=not.is.null', { method: 'PATCH', body: JSON.stringify({ deleted_at: ago(0) }) })
  await forgetScreens(page)

  await page.goto('/')
  await page.getByRole('button', { name: 'Conta e preferências' }).click()
  await page.getByRole('link', { name: /^Lixeira/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Lixeira' })).toBeVisible()

  await page.getByRole('button', { name: 'Restaurar Ligar para a gráfica' }).click()
  const alive = () => rest<{ title: string }[]>('tasks?select=title&deleted_at=is.null')
  await expect.poll(alive).toEqual([{ title: 'Ligar para a gráfica' }])

  await page
    .getByRole('button', { name: /^Rascunho velho, tarefa/ })
    .first()
    .click()
  const sheet = isPhone(page) ? page.getByRole('dialog') : page.getByRole('article', { name: 'Item aberto' })
  await sheet.getByRole('button', { name: 'Excluir de vez' }).click()
  await sheet.getByRole('button', { name: 'Não tem volta. Excluir?' }).click()
  await expect.poll(async () => (await rest('tasks?select=id')).length).toBe(1)
  await expect(page.getByRole('button', { name: /^Rascunho velho/ })).toHaveCount(0)
})
