// Verificação E2E das correções. Supõe banco limpo com os dados de p1–p3 (sem pagamentos).
// Os valores esperados saem de dados.mjs, com datas relativas a hoje.
// Uso: node verifica.mjs projecao|relatorio|metricas|pequenos
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { abrir, api, shot, texto, BASE, SP, br, dia, mes, fimDoMes, moeda } from './lib.mjs'
import { lancamentos } from './dados.mjs'

const alvo = process.argv[2]
const { browser, page, log } = await abrir('financeiro')
const falhas = []
async function caso(nome, fn) {
  try {
    await fn()
    console.log(`PASSOU  ${nome}`)
  } catch (erro) {
    falhas.push(nome)
    console.log(`FALHOU  ${nome}\n        ${erro.message.split('\n').slice(0, 6).join('\n        ')}`)
  }
}
const json = async (method, path, body) => {
  const r = await api(page, method, `/api/financeiro${path}`, body)
  assert.equal(r.status, 200, `${method} ${path} -> ${r.status} ${r.body}`)
  return JSON.parse(r.body)
}

if (alvo === 'projecao') {
  // Pago 10.650; atrasada −100; hoje −250; +4 −2.000; +9 +300; +14 −800; +19 −99,90; +45 fora da janela.
  await caso('marcos da projeção acumulam atrasadas e o que vence hoje', async () => {
    const d = await json('GET', '/transactions/pending/search?period=30d')
    const marcos = Object.fromEntries(d.projection.map((m) => [m.milestone, Number(m.balance)]))
    assert.deepEqual(marcos, { atrasadas: 10550, hoje: 10300, '+7d': 8300, '+14d': 7800, '+30d': 7700.1 })
    assert.equal(Number(d.metrics.projectedBalance30d), 7700.1)
  })
  await caso('card "Saldo projetado - 30d" e Visão Geral mostram R$ 7.700,10', async () => {
    await page.goto(`${BASE}/financeiro/pendencias`)
    await page.waitForTimeout(2000)
    assert.match(await texto(page), /SALDO PROJETADO - 30D\s*\+ R\$ 7\.700,10/)
    await shot(page, 'v-projecao-pendencias')
    await page.goto(`${BASE}/financeiro/visao-geral`)
    await page.waitForTimeout(2000)
    assert.match(await texto(page), /R\$ 7\.700,10/)
  })
}

if (alvo === 'relatorio') {
  async function exportarCsv(nome) {
    await page.goto(`${BASE}/financeiro/relatorios`)
    await page.waitForTimeout(1500)
    const secao = page.locator('section').filter({ hasText: 'Exportar Relatório' })
    const datas = secao.getByPlaceholder('dd/mm/aaaa')
    await datas.nth(0).fill(br(`${mes(-1)}-01`))
    await datas.nth(1).fill(br(fimDoMes(dia(45).slice(0, 7))))
    await secao.getByRole('button', { name: 'Pendente', exact: true }).click()
    await secao.getByRole('button', { name: 'Próximo →' }).click()
    await secao.getByRole('button', { name: 'Próximo →' }).click()
    await page.waitForTimeout(1500)
    const previa = (await secao.innerText()).replace(/\u00a0/g, ' ').split('\n').find((l) => l.startsWith('Prévia')) ?? ''
    await shot(page, `v-relatorio-${nome}`)
    const [dl] = await Promise.all([page.waitForEvent('download'), secao.getByRole('button', { name: /Exportar/ }).click()])
    const destino = `${SP}/downloads/v-${nome}.csv`
    await dl.saveAs(destino)
    return { previa, csv: fs.readFileSync(destino, 'utf8').replace(/^﻿/, '') }
  }
  const { previa, csv } = await exportarCsv('pago-pendente')
  console.log(previa)
  console.log(csv)
  await caso('prévia separa entradas e saídas', () => {
    // Todos os lançamentos de dados.mjs. Pagos: entradas 15.000; saídas 4.350. Pendentes: +300; −(800+2000+250+100+99,90+500).
    assert.doesNotMatch(previa, /total R\$/)
    assert.match(previa, /entradas R\$ 15\.300,00/i)
    assert.match(previa, /saídas R\$ 8\.099,90/i)
  })
  await caso('CSV usa ";" e vírgula decimal, valor com sinal', () => {
    assert.match(csv.split('\n')[0], /^Data;Descrição;Tipo;Valor;/)
    assert.match(csv, /;Edital cultura;Entrada;10000,00;/)
    assert.match(csv, /;Oficineiro mês passado;Saída;-3000,00;/)
    assert.match(csv, /;Compra de livros;Planejado;-800,00;/)
  })
  await caso('totais: pendentes em "A receber"/"A pagar", saldo só com pagos', () => {
    assert.match(csv, /Categoria;Entradas;Saídas;A receber;A pagar;Saldo/)
    assert.match(csv, /\nAluguel;0,00;0,00;0,00;2000,00;0,00/)
    assert.match(csv, /\nDoações;5000,00;0,00;300,00;0,00;5000,00/)
    assert.match(csv, /\nTotal geral;15000,00;4350,00;300,00;3749,90;10650,00/)
  })
}

if (alvo === 'metricas') {
  const pendentesDoMes = lancamentos().filter((l) => l.status === 'pendente' && l.data.startsWith(mes(0)))
  const soma = (ls) => Math.round(ls.reduce((t, l) => t + l.valor, 0) * 100) / 100
  const aPagar = soma(pendentesDoMes.filter((l) => l.tipo !== 'entrada'))
  const aReceber = soma(pendentesDoMes.filter((l) => l.tipo === 'entrada'))
  const misturado = soma(pendentesDoMes)
  const alfaAPagar = soma(pendentesDoMes.filter((l) => l.tipo !== 'entrada' && l.projeto === 'Projeto Alfa'))
  const alfaMisturado = soma(pendentesDoMes.filter((l) => l.projeto === 'Projeto Alfa'))
  const re = (v) => new RegExp(moeda(v).replace(/[.$]/g, '\\$&'))
  console.log(`        mês ${mes(0)}: a pagar ${aPagar}, a receber ${aReceber}, Alfa a pagar ${alfaAPagar}`)

  await caso('Lançamentos do mês: pendentes separados em a pagar e a receber', async () => {
    await page.goto(`${BASE}/financeiro/lancamentos?mes=${mes(0)}`)
    await page.waitForTimeout(2000)
    const t = await texto(page)
    await shot(page, 'v-metricas-lancamentos')
    assert.match(t, re(aPagar))
    if (aReceber) assert.match(t, new RegExp(`a receber[^\\n]*${re(aReceber).source}`, 'i'))
    if (aReceber) assert.doesNotMatch(t, re(misturado))
  })
  await caso('Visão Geral do mês: card e coluna "A pagar" sem somar receitas', async () => {
    await page.goto(`${BASE}/financeiro/visao-geral`)
    await page.waitForTimeout(2000)
    const t = await texto(page)
    await shot(page, 'v-metricas-visao-geral')
    assert.match(t, /A pagar/)
    assert.match(t, re(aPagar))
    assert.match(t, new RegExp(`Projeto Alfa[^\\n]*${re(alfaAPagar).source}`))
    if (aReceber) assert.doesNotMatch(t, re(misturado))
    if (alfaMisturado !== alfaAPagar) assert.doesNotMatch(t, re(alfaMisturado))
  })
  await caso('Visão Geral do mês anterior: últimos lançamentos são do mês anterior', async () => {
    await page.getByRole('button', { name: /anterior/i }).first().click()
    await page.waitForTimeout(2000)
    const ultimos = (await page.getByRole('list', { name: 'Últimos lançamentos' }).innerText()).replace(/\u00a0/g, ' ')
    await shot(page, 'v-metricas-visao-geral-anterior')
    assert.match(ultimos, /Edital cultura/)
    assert.doesNotMatch(ultimos, new RegExp(br(`${mes(0)}-01`).slice(3)))
    assert.match(await texto(page), /a partir de hoje/i)
  })
}

if (alvo === 'pequenos') {
  await caso('gráfico do parceiro: barra de dezembro é a mais alta', async () => {
    await page.goto(`${BASE}/financeiro/parceiros`)
    await page.waitForTimeout(1500)
    await page.getByText('Empresa Doadora X', { exact: true }).click()
    await page.waitForTimeout(800)
    const painel = page.getByRole('complementary', { name: /Detalhes de/ })
    const alturas = await painel.locator('[title*=": R$"]').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height))
    await shot(page, 'v-pequenos-parceiro')
    console.log('        alturas:', alturas)
    assert.ok(alturas.at(-1) > 40 && alturas.slice(0, -1).every((h) => h < 5), `alturas ${alturas}`)
  })
  await caso('orçamento com duas casas decimais', async () => {
    await page.goto(`${BASE}/financeiro/orcamento`)
    await page.waitForTimeout(1500)
    if (!(await texto(page)).includes('Projeto Alfa')) {
      await page.getByRole('button', { name: '+ Novo orçamento' }).click()
      const d = page.locator('dialog[open]')
      await d.locator('select[name=projetoId]').selectOption({ label: 'Projeto Alfa' })
      await d.locator('input[name=valorTotal]').fill('2000')
      await d.getByRole('button', { name: 'Salvar Orçamento' }).click()
      await page.waitForTimeout(1500)
    }
    const t = await texto(page)
    await shot(page, 'v-pequenos-orcamento')
    assert.match(t, /R\$ 2\.000,00/)
    // Todo valor no formato R$ 1.234,56.
    assert.doesNotMatch(t, /R\$ (?!\d{1,3}(?:\.\d{3})*,\d{2}(?!\d))/)
  })
  await caso('mensagens sem nome técnico de campo', async () => {
    const rec = await api(page, 'POST', '/api/financeiro/transactions', {
      description: 'x', type: 'saida', amount: '10.00', date: dia(0), status: 'pendente',
      categoryId: 1, projectId: 1, accountId: 1, recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias', value: '0' } },
    })
    const orc = await api(page, 'POST', '/api/financeiro/budgets', { projectId: 1, amount: '-100', period: 'Mensal' })
    console.log('        ', rec.status, rec.body, '|', orc.status, orc.body)
    for (const r of [rec, orc]) assert.doesNotMatch(r.body, /recurrence\.|amount|end\.value/)
  })
}

console.log(log.filter((l) => !l.includes('400')).join('\n'))
await browser.close()
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTODOS PASSARAM')
process.exit(falhas.length ? 1 : 0)
