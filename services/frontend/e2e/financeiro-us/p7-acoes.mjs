// Fase 7 (US2, US5, US14): pagar pendências, editar, cancelar, excluir, anexos, auditoria.
import fs from 'node:fs'
import { abrir, shot, texto, BASE, SP, mes as mesDeHoje } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
const linha = async () => (await texto(page)).split('\n').join(' ¦ ')
const toast = async () => (await page.locator('.toast').allInnerTexts().catch(() => [])).join(' | ')

// Pagamentos
await page.goto(`${BASE}/financeiro/pendencias`)
await page.waitForTimeout(1500)
await page.locator('#periodo').selectOption('todas')
await page.waitForTimeout(1200)
for (const desc of ['Aluguel sede Beta', 'Doação mensal Instituto Y', 'Compra de livros']) {
  const row = page.locator('li, [role=listitem], div').filter({ hasText: desc }).filter({ has: page.getByRole('button', { name: /pago/ }) }).last()
  await row.getByRole('button', { name: /pago/ }).click()
  await page.waitForTimeout(1800)
  console.log(`pagar "${desc}" ->`, await toast())
}
await page.waitForTimeout(800)
await shot(page, 'p7-pend-apos-pagar')
console.log('\n== PENDÊNCIAS (todas) após pagar:', await linha())

// Lançamentos: estado após os pagamentos
for (const mes of [mesDeHoje(0), mesDeHoje(1)]) {
  await page.goto(`${BASE}/financeiro/lancamentos?mes=${mes}`)
  await page.waitForTimeout(1500)
  console.log(`\n== LANÇAMENTOS ${mes}:`, await linha())
}

await page.goto(`${BASE}/financeiro/lancamentos`)
await page.waitForTimeout(1500)
const linhaDe = (desc) => page.locator('li').filter({ hasText: desc }).first()

// Editar valor
await linhaDe('Material escolar').getByRole('button', { name: 'Editar lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('#valor').fill('130000')
  await d.locator('#descricao').fill('Material escolar (corrigido)')
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1500)
  console.log('\neditar ->', (await d.isVisible()) ? await d.locator('[role=alert], .text-error').allInnerTexts() : await toast())
}

// Anexar em edição (vale na hora) e remover
fs.writeFileSync(`${SP}/recibo.png`, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
fs.writeFileSync(`${SP}/planilha.txt`, 'nao permitido')
await linhaDe('Lanche oficina').getByRole('button', { name: 'Editar lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('#anexos').setInputFiles(`${SP}/recibo.png`)
  await page.waitForTimeout(2000)
  console.log('\nanexo png em edição ->', (await d.locator('#anexos').locator('xpath=..').innerText()).split('\n').join(' ¦ '))
  await d.locator('#anexos').setInputFiles(`${SP}/planilha.txt`)
  await page.waitForTimeout(2000)
  console.log('anexo .txt em edição ->', (await d.locator('#anexos').locator('xpath=..').innerText()).split('\n').join(' ¦ '))
  await shot(page, 'p7-anexo-edicao')
  await d.getByRole('button', { name: 'Cancelar' }).last().click()
  await page.waitForTimeout(800)
}

// Detalhe com anexo
await linhaDe('Doação Empresa X').locator('[role=button], button').first().click()
await page.waitForTimeout(1200)
{
  const d = page.locator('dialog[open]')
  console.log('\n== DETALHE Doação Empresa X:', (await d.innerText()).split('\n').join(' ¦ '))
  const links = await d.locator('a').evaluateAll((as) => as.map((a) => a.href))
  console.log('links:', links)
  if (links[0]) {
    const r = await page.request.get(links[0])
    console.log('GET anexo ->', r.status(), r.headers()['content-type'])
  }
  await shot(page, 'p7-detalhe')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
}

// Cancelar sem motivo, cancelar com motivo, reativar
await linhaDe('Conta de luz').getByRole('button', { name: 'Cancelar lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  const confirmar = d.getByRole('button', { name: 'Cancelar lançamento' })
  console.log('\nconfirmar sem motivo habilitado?', await confirmar.isEnabled())
  await d.locator('textarea, input').first().fill('Lançado em duplicidade')
  await confirmar.click()
  await page.waitForTimeout(1500)
  console.log('cancelar ->', await toast())
}
await linhaDe('Conta de luz').getByRole('button', { name: 'Reativar' }).click()
await page.waitForTimeout(1500)
console.log('reativar ->', await toast())

// Excluir
await linhaDe('Lanche oficina').getByRole('button', { name: 'Excluir lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  console.log('\n== diálogo excluir:', (await d.innerText()).split('\n').join(' ¦ '))
  await d.locator('textarea, input').first().fill('Registrado no projeto errado')
  await d.getByRole('button', { name: 'Excluir' }).click()
  await page.waitForTimeout(1500)
  console.log('excluir ->', await toast())
}
await shot(page, 'p7-lanc-final')
console.log('\n== LANÇAMENTOS dez final:', await linha())

// Auditoria
await page.goto(`${BASE}/financeiro/auditoria`)
await page.waitForTimeout(2000)
await shot(page, 'p7-auditoria')
console.log('\n== AUDITORIA:', await linha())
await page.getByText('Lanche oficina').first().click()
await page.waitForTimeout(1000)
console.log('\n== AUDITORIA detalhe exclusão:', (await page.locator('dialog[open], [role=dialog]').first().innerText().catch(() => '—')).split('\n').join(' ¦ '))
await shot(page, 'p7-auditoria-detalhe')
console.log(log.join('\n'))
await browser.close()
