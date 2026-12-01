// Fase 6 (US3, US9, US10, US10b, US11): orçamento, visão geral, parceiros.
import { abrir, shot, texto, BASE } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
const linha = async () => (await texto(page)).split('\n').join(' ¦ ')

// Orçamento
await page.goto(`${BASE}/financeiro/orcamento`)
await page.waitForTimeout(1500)
for (const [projeto, valor, periodo] of [['Projeto Alfa', '2000', 'Mensal'], ['Projeto Beta', '50000', 'Anual']]) {
  if ((await texto(page)).includes(projeto)) continue
  await page.getByRole('button', { name: '+ Novo orçamento' }).click()
  const d = page.locator('dialog[open]')
  await d.locator('select[name=projetoId]').selectOption({ label: projeto })
  await d.locator('input[name=valorTotal]').fill(valor)
  await d.locator('select[name=periodo]').selectOption(periodo)
  await d.getByRole('button', { name: 'Salvar Orçamento' }).click()
  await page.waitForTimeout(1500)
  if (await d.isVisible()) console.log('FALHA orçamento', projeto, await d.locator('[role=alert]').allInnerTexts())
}
await shot(page, 'p6-orcamento')
console.log('\n== ORÇAMENTO:', await linha())
// Segundo orçamento para o mesmo projeto (ex.: anual + mensal)
await page.getByRole('button', { name: '+ Novo orçamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('select[name=projetoId]').selectOption({ label: 'Projeto Alfa' })
  await d.locator('input[name=valorTotal]').fill('30000')
  await d.locator('select[name=periodo]').selectOption('Anual')
  await d.getByRole('button', { name: 'Salvar Orçamento' }).click()
  await page.waitForTimeout(1500)
  console.log('\n== 2º orçamento Alfa (anual):', (await d.isVisible()) ? await d.locator('[role=alert]').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).click()
}
// Valor negativo
await page.getByRole('button', { name: '+ Novo orçamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('select[name=projetoId]').selectOption({ label: 'Projeto Beta' })
  await d.locator('input[name=valorTotal]').fill('-100')
  await d.getByRole('button', { name: 'Salvar Orçamento' }).click()
  await page.waitForTimeout(1500)
  console.log('\n== orçamento valor -100:', (await d.isVisible()) ? await d.locator('[role=alert]').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).click()
}
await page.waitForTimeout(800)
console.log('\n== ORÇAMENTO depois:', await linha())
await shot(page, 'p6-orcamento-2')

// Visão geral
await page.goto(`${BASE}/financeiro/visao-geral`)
await page.waitForTimeout(2000)
await shot(page, 'p6-visao-geral')
console.log('\n== VISÃO GERAL:', await linha())
await page.getByRole('button', { name: /anterior/i }).first().click()
await page.waitForTimeout(1500)
await shot(page, 'p6-visao-geral-nov')
console.log('\n== VISÃO GERAL (nov):', await linha())

// Parceiros
await page.goto(`${BASE}/financeiro/parceiros`)
await page.waitForTimeout(1500)
console.log('\n== PARCEIROS:', await linha())
await page.getByText('Empresa Doadora X', { exact: true }).click()
await page.waitForTimeout(1000)
await shot(page, 'p6-parceiro-x')
console.log('\n== PAINEL X:', (await page.getByRole('complementary', { name: /Detalhes de/ }).innerText()).split('\n').join(' ¦ '))
console.log(log.join('\n'))
await browser.close()
