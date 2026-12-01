// Fase 1: cadastra dois projetos no módulo de gestão (apoio, não avaliado).
import { abrir, shot, texto, BASE, HOJE } from './lib.mjs'

const { browser, page, log } = await abrir('gestao')
const inicioDosProjetos = `01/01/${Number(HOJE.slice(0, 4)) - 1}`
await page.goto(`${BASE}/gestao/projetos`)
await page.waitForTimeout(1500)
for (const [nome, inicio] of [["Projeto Alfa", inicioDosProjetos], ["Projeto Beta", inicioDosProjetos]]) {
  if (await page.getByText(nome, { exact: true }).count()) continue
  await page.getByRole('button', { name: /Novo projeto/i }).first().click()
  await page.getByPlaceholder('Nome do projeto').fill(nome)
  await page.getByPlaceholder('DD/MM/AAAA').first().fill(inicio)
  await page.getByRole('dialog').getByRole('button', { name: /Salvar|Criar/i }).click()
  await page.waitForTimeout(1500)
}
await shot(page, 'p1-projetos')
console.log(await texto(page))
console.log(log.join('\n'))
await browser.close()
