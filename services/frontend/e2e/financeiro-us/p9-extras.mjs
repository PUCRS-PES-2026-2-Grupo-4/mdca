// Fase 9: validações, parceiro após pagamento, nova contribuição, visão geral após pagamentos.
import { abrir, shot, texto, BASE, dia, mes } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
const linha = async () => (await texto(page)).split('\n').join(' ¦ ')

// Validações do formulário de lançamento
await page.goto(`${BASE}/financeiro/lancamentos`)
await page.waitForTimeout(1500)
await page.getByRole('button', { name: '+ Novo lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(500)
  console.log('form vazio ->', await d.locator('.text-error').allInnerTexts())
  await d.locator('#descricao').fill('Teste data inválida')
  await d.locator('#valor').fill('1000')
  await d.locator('#data').fill('2099-12-31')
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1500)
  console.log('data 2099 ->', (await d.isVisible()) ? await d.locator('[role=alert], .text-error').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).last().click()
}
await page.waitForTimeout(800)
// Recorrente com 0 ocorrências
await page.getByRole('button', { name: '+ Novo lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('label.join-item', { hasText: 'Saída' }).click()
  await d.locator('#descricao').fill('Recorrente zero')
  await d.locator('#valor').fill('1000')
  await d.locator('#recorrente').check()
  await d.locator('#fim-recorrencia').selectOption('ocorrencias')
  await d.locator('#ocorrencias').fill('0')
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1500)
  console.log('recorrente 0 ocorrências ->', (await d.isVisible()) ? await d.locator('[role=alert], .text-error').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).last().click()
}
await page.waitForTimeout(800)
// Recorrente que termina antes de começar
await page.getByRole('button', { name: '+ Novo lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('label.join-item', { hasText: 'Saída' }).click()
  await d.locator('#descricao').fill('Recorrente fim antes do início')
  await d.locator('#valor').fill('1000')
  await d.locator('#data').fill(dia(9))
  await d.locator('#recorrente').check()
  await d.locator('#fim-recorrencia').selectOption('data')
  await d.locator('#data-final').fill(dia(-30))
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1500)
  console.log('recorrente fim < início ->', (await d.isVisible()) ? await d.locator('[role=alert], .text-error').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).last().click()
}
await page.waitForTimeout(800)
// Pago com recorrência: gera pendência?
await page.getByRole('button', { name: '+ Novo lançamento' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('label.join-item', { hasText: 'Saída' }).click()
  await d.locator('#descricao').fill('Plano de saúde (pago, recorrente)')
  await d.locator('#valor').fill('40000')
  await d.locator('#data').fill(dia(0))
  await d.locator('#status').selectOption('pago')
  await d.locator('#recorrente').check()
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1500)
  console.log('pago + recorrente ->', (await d.isVisible()) ? await d.locator('[role=alert], .text-error').allInnerTexts() : 'aceito')
  if (await d.isVisible()) await d.getByRole('button', { name: 'Cancelar' }).last().click()
}
await page.goto(`${BASE}/financeiro/pendencias`)
await page.waitForTimeout(1500)
await page.locator('#periodo').selectOption('todas')
await page.waitForTimeout(1500)
console.log('\npendências contém "Plano de saúde"?', (await texto(page)).includes('Plano de saúde'))
await page.goto(`${BASE}/financeiro/lancamentos?mes=${mes(1)}`)
await page.waitForTimeout(1500)
console.log('lançamentos jan contém "Plano de saúde"?', (await texto(page)).includes('Plano de saúde'))

// Visão geral após pagamentos
await page.goto(`${BASE}/financeiro/visao-geral`)
await page.waitForTimeout(2000)
console.log('\n== VISÃO GERAL:', (await linha()).match(/↻[^¦]*/)?.[0], '| selects/filtros de projeto:', await page.locator('main select').count())
await shot(page, 'p9-visao-geral')

// Parceiros após pagamento
await page.goto(`${BASE}/financeiro/parceiros`)
await page.waitForTimeout(1500)
console.log('\n== PARCEIROS:', await linha())
await page.getByText('Instituto Y', { exact: true }).click()
await page.waitForTimeout(800)
const painel = page.getByRole('complementary', { name: /Detalhes de/ })
console.log('painel Y:', (await painel.innerText()).split('\n').join(' ¦ '))
await painel.getByRole('button', { name: '+ Nova contribuição' }).click()
await page.waitForTimeout(1200)
const m = page.getByRole('dialog').last()
console.log('modal contribuição:', (await m.innerText()).split('\n').join(' ¦ '))
await shot(page, 'p9-nova-contribuicao')
console.log(log.join('\n'))
await browser.close()
