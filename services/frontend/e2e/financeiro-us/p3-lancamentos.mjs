// Fase 3 (US1, US2, US10, US12, US14): parceiros, categorias e lançamentos pela UI.
import fs from 'node:fs'
import { abrir, shot, texto, BASE, SP } from './lib.mjs'
import { lancamentos } from './dados.mjs'

const { browser, page, log } = await abrir('financeiro')

// Parceiros
if (!process.argv[2]) {
await page.goto(`${BASE}/financeiro/parceiros`)
await page.waitForTimeout(1500)
for (const nome of ['Empresa Doadora X', 'Instituto Y']) {
  if (await page.getByText(nome, { exact: true }).count()) continue
  await page.getByRole('button', { name: '+ Novo Parceiro' }).click()
  await page.getByPlaceholder('Nome do parceiro').fill(nome)
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click()
  await page.waitForTimeout(1200)
}
await shot(page, 'p3-parceiros')
}

// Arquivos de anexo
fs.writeFileSync(`${SP}/nota.pdf`, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

await page.goto(`${BASE}/financeiro/lancamentos`)
await page.waitForTimeout(1500)

const criadasCategorias = new Set()
async function lancamento(l) {
  await page.getByRole('button', { name: '+ Novo lançamento' }).click()
  const d = page.locator('dialog[open]')
  await d.locator('label.join-item', { hasText: { entrada: 'Entrada', saida: 'Saída', planejado: 'Planejado' }[l.tipo] }).click()
  await d.locator('#descricao').fill(l.descricao)
  await d.locator('#valor').fill(l.valor)
  await d.locator('#data').fill(l.data)
  await d.locator('#projeto').selectOption({ label: l.projeto })
  const cat = d.locator('#categoria')
  const opcoes = await cat.locator('option').allInnerTexts()
  if (!opcoes.includes(l.categoria)) {
    await cat.selectOption('nova')
    await d.locator('#nova-categoria').fill(l.categoria)
    await d.getByRole('button', { name: 'Cadastrar' }).click()
    await page.waitForTimeout(1000)
    criadasCategorias.add(l.categoria)
  } else {
    await cat.selectOption({ label: l.categoria })
  }
  await d.locator('#conta').selectOption({ label: l.conta })
  await d.locator('#status').selectOption(l.status)
  if (l.parceiro) await d.locator('#parceiro').selectOption({ label: l.parceiro })
  if (l.anexo) await d.locator('#anexos').setInputFiles(l.anexo)
  if (l.recorrente) {
    await d.locator('#recorrente').check()
    await d.locator('#frequencia').selectOption(l.recorrente.frequencia)
    if (l.recorrente.fim) {
      await d.locator('#fim-recorrencia').selectOption(l.recorrente.fim.modo)
      if (l.recorrente.fim.modo === 'ocorrencias') await d.locator('#ocorrencias').fill(l.recorrente.fim.valor)
    }
  }
  await d.locator('button[type=submit]').click()
  await page.waitForTimeout(2000)
  if (await d.isVisible()) {
    const erros = await d.locator('.text-error, [role=alert]').allInnerTexts()
    console.log(`FALHA ao criar "${l.descricao}":`, erros)
    await shot(page, `p3-falha-${l.descricao.replace(/\W/g, '_')}`)
    await d.getByRole('button', { name: 'Cancelar' }).last().click()
  } else {
    const toast = await page.locator('.toast, [role=status]').allInnerTexts().catch(() => [])
    console.log(`ok "${l.descricao}"`, toast.join(' | '))
  }
}

const L = lancamentos().map((l) => ({ ...l, valor: String(Math.round(l.valor * 100)), anexo: l.anexo ? `${SP}/nota.pdf` : undefined }))
for (const l of L.slice(Number(process.argv[2] ?? 0))) await lancamento(l)

await page.waitForTimeout(1000)
await shot(page, 'p3-lancamentos-dez')
console.log(await texto(page))
console.log(log.join('\n'))
await browser.close()
