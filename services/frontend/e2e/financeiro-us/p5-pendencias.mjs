// Fase 5 (US7, US8, US16, US2): pendências por período, projeção, .ics.
import fs from 'node:fs'
import { abrir, shot, texto, BASE, SP } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
await page.goto(`${BASE}/financeiro/pendencias`)
await page.waitForTimeout(2000)

for (const p of ['atrasadas', 'hoje', '7d', '30d', 'todas']) {
  await page.locator('#periodo').selectOption(p)
  await page.waitForTimeout(1500)
  const t = (await texto(page)).split('\n').slice(2).join(' ¦ ')
  console.log(`\n== período ${p}: ${t}`)
  await shot(page, `p5-pend-${p}`)
}

// Projeto Beta, todas
await page.locator('#projeto').selectOption({ label: 'Projeto Beta' })
await page.waitForTimeout(1500)
console.log('\n== todas / Beta:', (await texto(page)).split('\n').slice(2).join(' ¦ '))

// Exporta .ics
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByRole('button', { name: /Exportar \.ics/ }).click()])
const destino = `${SP}/downloads/${dl.suggestedFilename()}`
await dl.saveAs(destino)
console.log('\n== ICS', destino)
console.log(fs.readFileSync(destino, 'utf8'))

console.log(log.join('\n'))
await browser.close()
