// Fase 8 (US6, US13, US15): exportação com critérios, colunas e formato; importação.
import fs from 'node:fs'
import { abrir, shot, texto, BASE, SP, br, dia, mes, fimDoMes } from './lib.mjs'

const { browser, page, log } = await abrir('financeiro')
await page.goto(`${BASE}/financeiro/relatorios`)
await page.waitForTimeout(2000)
await shot(page, 'p8-relatorios')
const MES = br(`${mes(0)}-01`), FIM = br(fimDoMes(mes(0)))
const PASSADO = br(`${mes(-1)}-01`), FUTURO = br(fimDoMes(dia(45).slice(0, 7)))
const ANO = br(`${mes(0).slice(0, 4)}-01-01`), FIM_ANO = br(`${mes(0).slice(0, 4)}-12-31`)
const secao = page.locator('section').filter({ hasText: 'Exportar Relatório' })

async function exportar({ de, ate, projetos = [], categorias = [], tipos = [], status = [], desligar = [], ligar = [], subir = [], formato = 'CSV', totais = false, nome }) {
  await page.goto(`${BASE}/financeiro/relatorios`)
  await page.waitForTimeout(1500)
  const datas = secao.getByPlaceholder('dd/mm/aaaa')
  await datas.nth(0).fill(de)
  await datas.nth(1).fill(ate)
  for (const c of [...projetos, ...categorias, ...tipos, ...status]) await secao.getByRole('button', { name: c, exact: true }).click()
  await secao.getByRole('button', { name: 'Próximo →' }).click()
  await page.waitForTimeout(500)
  const erro = await secao.locator('[role=alert], .text-error').allInnerTexts()
  if (erro.length) return console.log(`[${nome}] erro critérios:`, erro)
  for (const c of [...desligar, ...ligar]) await secao.locator('li').filter({ hasText: new RegExp(`^${c}`) }).locator('input[type=checkbox]').click()
  for (const c of subir) await secao.getByRole('button', { name: `Subir ${c}` }).click()
  if (totais) await secao.getByText('Incluir totais por categoria e projeto no final').click()
  await secao.getByRole('button', { name: 'Próximo →' }).click()
  await page.waitForTimeout(1500)
  const erro2 = await secao.locator('[role=alert], .text-error').allInnerTexts()
  if (erro2.length) return console.log(`[${nome}] erro colunas:`, erro2)
  await secao.getByRole('button', { name: formato, exact: true }).click()
  console.log(`\n[${nome}] prévia:`, (await secao.innerText()).split('\n').filter((l) => /Prévia|\t|Nenhum/.test(l)).join(' ¦ '))
  await shot(page, `p8-${nome}`)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), secao.getByRole('button', { name: /Exportar/ }).click()])
  if (!dl) return console.log(`[${nome}] SEM DOWNLOAD`, await page.locator('.toast').allInnerTexts())
  const destino = `${SP}/downloads/${nome}-${dl.suggestedFilename()}`
  await dl.saveAs(destino)
  console.log(`[${nome}] arquivo: ${destino}`)
  if (formato === 'CSV') console.log(fs.readFileSync(destino, 'utf8'))
}

if (!process.argv[2]) {
await exportar({ nome: 'todos-dez', de: MES, ate: FIM })
await exportar({ nome: 'alfa-despesas', de: PASSADO, ate: FIM, projetos: ['Projeto Alfa'], tipos: ['Saída'], desligar: ['Status'], ligar: ['Conta', 'Parceiro', 'Anexos'], subir: ['Valor'], totais: true })
await exportar({ nome: 'receitas-doacoes', de: ANO, ate: FIM_ANO, categorias: ['Doações'], tipos: ['Entrada'], ligar: ['Parceiro', 'Recorrência'] })
await exportar({ nome: 'xlsx', de: PASSADO, ate: FUTURO, formato: '.xlsx', totais: true })
}
await exportar({ nome: 'pend-e-pago', de: PASSADO, ate: FUTURO, status: ['Pendente', 'Cancelado'] })
await exportar({ nome: 'sem-colunas', de: MES, ate: FIM, desligar: ['Data', 'Descrição', 'Tipo', 'Valor', 'Categoria', 'Projeto', 'Status'] })
await exportar({ nome: 'data-invertida', de: FIM, ate: MES })
await exportar({ nome: 'data-invalida', de: '31/02/2026', ate: MES })

// PDF e importação
await page.goto(`${BASE}/financeiro/relatorios`)
await page.waitForTimeout(1500)
const imp = page.locator('section').filter({ hasText: 'Importar Lançamentos' })
console.log('\n== IMPORTAR:', (await imp.innerText()).split('\n').join(' ¦ '), '| inputs file:', await imp.locator('input[type=file]').count())
console.log(log.join('\n'))
await browser.close()
