// Fase 4 (US2, US4): meses seguintes, filtros e saldo filtrado.
import { abrir, shot, texto, BASE, mes } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
const resumo = async () => (await texto(page)).split('\n').filter((l) => /lançamento|Saldo|R\$|\d\d\/\d\d\/\d{4}|Nenhum/.test(l)).join(' ¦ ')

for (const m of [mes(-1), mes(1), mes(2)]) {
  await page.goto(`${BASE}/financeiro/lancamentos?mes=${m}`)
  await page.waitForTimeout(1500)
  console.log(`\n== ${m}:`, await resumo())
  await shot(page, `p4-lanc-${m}`)
}

await page.goto(`${BASE}/financeiro/lancamentos`)
await page.waitForTimeout(1500)
async function filtro(menu, opcao) {
  await page.getByRole('button', { name: new RegExp(`^${menu}`) }).click()
  await page.getByRole('menuitemcheckbox', { name: opcao }).or(page.getByRole('checkbox', { name: opcao })).or(page.getByRole('option', { name: opcao })).first().click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1200)
}
await filtro('Projeto', 'Projeto Alfa')
console.log('\n== filtro Projeto Alfa:', await resumo())
await filtro('Categoria', 'Doações')
console.log('\n== + Categoria Doações:', await resumo())
await shot(page, 'p4-filtro-alfa-doacoes')
await page.getByRole('button', { name: /Limpar/ }).first().click()
await page.waitForTimeout(1000)
await filtro('Tipo', 'Planejado')
console.log('\n== Tipo Planejado:', await resumo())
await page.getByRole('button', { name: /Limpar/ }).first().click()
await filtro('Status', 'Pendente')
console.log('\n== Status Pendente:', await resumo())
await page.getByRole('button', { name: /Limpar/ }).first().click()
await page.getByPlaceholder('Buscar por descrição').fill('doação')
await page.waitForTimeout(1500)
console.log('\n== busca "doação":', await resumo())
await page.getByPlaceholder('Buscar por descrição').fill('Doacao')
await page.waitForTimeout(1500)
console.log('\n== busca "Doacao" (sem acento):', await resumo())

console.log(log.join('\n'))
await browser.close()
