import { expect, type Page, test } from '@playwright/test'

import { api, isPhone, signIn, waitForOfflineReady } from './support'

type Entry = { description: string; amount_cents: number; month: string; bill_id: string | null }

const shift = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(Date.now() + days * 86_400_000)

/** Tudo o que o navegador guardou: IndexedDB, localStorage, sessionStorage e o cache do service worker. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(new Error(String(request.error)))
      })
    const found = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })]
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      const db = await wait(indexedDB.open(name))
      for (const store of db.objectStoreNames)
        found.push(JSON.stringify(await wait(db.transaction(store).objectStore(store).getAll())))
      db.close()
    }
    for (const name of await caches.keys())
      found.push(
        ...(await (await caches.open(name)).keys()).map((r) => r.url).filter((u) => !/assets/.test(u)),
      )
    return found.join('\n')
  })

const FIELD = 'O que você gastou?'
async function launch(page: Page, phrase: string) {
  await page.getByLabel(FIELD).fill(phrase)
  await page.getByRole('button', { name: 'Lançar', exact: true }).click()
  await expect(page.getByLabel(FIELD)).toHaveValue('')
}

test('finanças: começar, lançar, pagar a conta e importar sem repetir', async ({ page }) => {
  await signIn(page)
  const rest = await api(page)
  const entries = () =>
    rest<Entry[]>('finance_entries?select=description,amount_cents,month,bill_id&deleted_at=is.null')

  // Chega pelo menu, como a pessoa faz.
  if (isPhone(page)) await page.getByRole('link', { name: 'Mais' }).click()
  await page
    .getByRole('link', { name: /^Finanças/ })
    .first()
    .click()
  await page.getByLabel('O que entra').fill('3100')
  await page.getByRole('button', { name: 'Começar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Para pagar' })).toBeVisible()
  await expect(page.getByText(/Livre até dia \d+: R\$\s3\.100/)).toBeVisible()

  await launch(page, 'mercado da esquina 82,40')
  await expect
    .poll(async () => (await entries()).map((e) => e.amount_cents).sort((a, b) => a - b))
    .toEqual([8240, 310000])

  await page.goto('/financas?conta=novo')
  const form = page.getByRole('dialog', { name: 'Nova conta' })
  await form.getByLabel('Nome').fill('Internet')
  await form.getByLabel('Valor').fill('119,90')
  await form.getByRole('button', { name: 'Criar conta' }).click()
  await expect(form).toBeHidden()
  await page.getByRole('checkbox', { name: 'Internet: pago' }).click()
  // A renda do mês e a internet.
  await expect.poll(async () => (await entries()).filter((e) => e.bill_id).length).toBe(2)
  await expect(page.getByRole('checkbox', { name: 'Internet: pago' })).toBeChecked()

  // O mesmo arquivo duas vezes: na segunda, tudo já estava aqui.
  const today = shift(0).replace(/-/g, '')
  const file = {
    name: 'extrato.ofx',
    mimeType: 'application/x-ofx',
    buffer: Buffer.from(
      `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>341</BANKACCTFROM><BANKTRANLIST>${[
        ['-82.40', 'MERCADO DA ESQUINA'],
        ['-36.50', 'FARMACIA SAO JOAO'],
        ['-20.00', 'ZYX SERVICOS'],
      ]
        .map(([v, m], i) => `<STMTTRN><DTPOSTED>${today}<TRNAMT>${v}<FITID>${i}<MEMO>${m}</STMTTRN>`)
        .join('')}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`,
    ),
  }
  await page.goto('/financas?importar=1')
  const sheet = page.getByRole('dialog', { name: 'Importar extrato' })
  await sheet.getByLabel('Arquivo do extrato').setInputFiles(file)
  await expect(sheet.getByRole('checkbox', { name: /MERCADO DA ESQUINA/ })).not.toBeChecked()
  await sheet.getByRole('button', { name: 'Importar 2' }).click()
  await expect(sheet).toBeHidden()
  await expect.poll(async () => (await entries()).length).toBe(5)

  await page.goto('/financas?importar=1')
  await sheet.getByLabel('Arquivo do extrato').setInputFiles(file)
  await expect(sheet.getByRole('list', { name: 'Lançamentos do arquivo' })).toBeVisible()
  await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(0)
  expect(await entries()).toHaveLength(5)
})

test('finanças sem internet: nada fica no aparelho, e o lançamento espera na fila', async ({
  page,
  context,
}) => {
  await signIn(page)
  const rest = await api(page)
  await page.goto('/financas')
  await page.getByRole('button', { name: 'Começar sem isso' }).click()
  await expect(page.getByRole('heading', { name: 'Para pagar' })).toBeVisible()
  await launch(page, 'consulta sigilosa 987,65')
  await expect(page.getByText('Consulta sigilosa').first()).toBeVisible()
  await expect(page.getByText('Tudo sincronizado').filter({ visible: true }).first()).toBeVisible()

  await waitForOfflineReady(page)
  await expect(page.getByText('Consulta sigilosa').first()).toBeVisible()
  // O cache das telas é guardado a cada segundo.
  await page.waitForTimeout(2000)
  const kept = await stored(page)
  expect(kept.length).toBeGreaterThan(200)
  expect(kept).not.toMatch(/sigilosa|98765|finance_(?:entries|bills|accounts|categories)/i)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nada fica guardado no aparelho' })).toBeVisible()
  await expect(page.getByText('Consulta sigilosa')).toHaveCount(0)
  // Uma palavra que nenhum outro módulo guarda ("Almoço" é também o nome de uma refeição).
  await launch(page, 'cartório 34')
  // Só o que espera na fila está aqui, e a busca acima sabe achar.
  await expect.poll(() => stored(page)).toMatch(/cartório/i)

  // Sobrevive a fechar o app, sobe ao voltar e some do aparelho.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nada fica guardado no aparelho' })).toBeVisible()
  await context.setOffline(false)
  await expect
    .poll(async () => (await rest<Entry[]>('finance_entries?select=description')).length, { timeout: 45_000 })
    .toBe(2)
  await expect(page.getByText('Cartório').first()).toBeVisible({ timeout: 45_000 })
  await page.waitForTimeout(2000)
  expect(await stored(page)).not.toMatch(/cartório|finance_entries/i)
})
