// Fase 2 (US12): cadastra contas bancárias e um caixa físico.
import { abrir, shot, texto, BASE } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
await page.goto(`${BASE}/financeiro/contas`)
await page.waitForTimeout(1500)

async function novaConta(projeto, nome, banco, agencia, numero) {
  await page.getByRole('button', { name: '+ Nova conta' }).click()
  const d = page.locator('dialog[open]')
  await d.locator('select[name=projetoId]').selectOption({ label: projeto })
  await d.locator('input[name=nome]').fill(nome)
  await d.locator('input[name=banco]').fill(banco)
  await d.locator('input[name=agencia]').fill(agencia)
  await d.locator('input[name=numero]').fill(numero)
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(1200)
  const erros = await d.locator('.text-error, [role=alert]').allInnerTexts().catch(() => [])
  if (await d.isVisible()) {
    console.log(`MODAL AINDA ABERTO para ${nome}:`, erros)
    await shot(page, `p2-erro-${nome.replace(/\W/g, '_')}`)
    await d.getByRole('button', { name: 'Cancelar' }).click()
  }
}

// Caixa físico: tenta sem banco/agência/número (não se aplicam a dinheiro em espécie).
await page.getByRole('button', { name: '+ Nova conta' }).click()
{
  const d = page.locator('dialog[open]')
  await d.locator('select[name=projetoId]').selectOption({ label: 'Projeto Alfa' })
  await d.locator('input[name=nome]').fill('Caixa físico Alfa')
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(800)
  console.log('Caixa sem banco -> erros:', await d.locator('.text-error').allInnerTexts())
  await shot(page, 'p2-caixa-sem-banco')
  await d.getByRole('button', { name: 'Cancelar' }).click()
}

await novaConta('Projeto Alfa', 'CC Banco do Brasil Alfa', 'Banco do Brasil', '1234-5', '67890-1')
await novaConta('Projeto Alfa', 'Caixa físico Alfa', '-', '-', '-')
await novaConta('Projeto Beta', 'CC Caixa Beta', 'Caixa Econômica', '0001', '11111-1')
await shot(page, 'p2-contas')
console.log(await texto(page))
console.log(log.join('\n'))
await browser.close()
