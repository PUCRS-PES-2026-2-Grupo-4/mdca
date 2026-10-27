// E2E da #102 (Auditoria): roda os cenários contra `npm run dev:mock` e grava o vídeo da demo.
// Uso: node e2e-102.cjs <pasta de saída>
// Navega só pela sidebar depois do login: recarregar a página volta o mock para a semente.
const { chromium } = require('/Users/gabriel.herter/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core')
const fs = require('node:fs')
const path = require('node:path')

const SAIDA = process.argv[2]
const APP = process.env.APP_URL ?? 'http://localhost:5185'
// Usuários da semente do mock (src/mocks/usuarios.ts); a senha também vem de lá.
const SENHA = /SENHA_DO_MOCK = '([^']+)'/.exec(
  fs.readFileSync(process.env.USUARIOS_TS ?? '/Users/gabriel.herter/Documents/Personal/faculdade/pes/mdca-int/services/frontend/src/mocks/usuarios.ts', 'utf8'),
)?.[1]

const resultados = []
function registrar(id, titulo, ok, detalhes) {
  resultados.push({ id, titulo, ok, detalhes })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} ${id} — ${titulo}\n   ${JSON.stringify(detalhes)}`)
}

async function capitulo(page, texto) {
  await page.evaluate((t) => {
    let faixa = document.getElementById('__capitulo')
    if (!faixa) {
      faixa = document.createElement('div')
      faixa.id = '__capitulo'
      faixa.style.cssText =
        'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:#111827;color:#fff;' +
        'font:600 15px system-ui;padding:10px 18px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:90vw;text-align:center;pointer-events:none'
      document.body.appendChild(faixa)
    }
    faixa.textContent = t
  }, texto)
  await page.waitForTimeout(1500)
}

const foto = (page, nome) => page.screenshot({ path: path.join(SAIDA, `${nome}.png`) })
const pausa = (page, ms = 900) => page.waitForTimeout(ms)

async function entrar(page, email) {
  await page.goto(`${APP}/login`)
  await page.locator('input[type=email]').pressSequentially(email, { delay: 25 })
  await page.locator('input[type=password]').fill(SENHA)
  await page.getByRole('radio', { name: /Financeira/ }).or(page.getByText('Financeira', { exact: true })).first().click()
  await page.getByRole('button', { name: 'Acessar' }).click()
  await page.waitForURL(/\/financeiro\//)
}

const irPara = async (page, item) => {
  await page.locator('aside').getByRole('link', { name: item, exact: true }).click()
  await pausa(page, 700)
}

const linhasDaTabela = (page) => page.locator('table tbody tr')
async function textoDasLinhas(page) {
  await page.waitForFunction(() => !document.querySelector('table tbody .skeleton'))
  await pausa(page, 400)
  return linhasDaTabela(page).allInnerTexts()
}
const contador = (page) => page.locator('[aria-live="polite"]', { hasText: /registro|Carregando/ }).innerText()
const pilula = (page, nome) => page.getByRole('button', { name: new RegExp(`^${nome} \\(\\d+\\)$`) })

async function acaoNaLinha(page, descricao, rotulo) {
  const linha = page.getByRole('listitem').filter({ hasText: descricao }).first()
  await linha.hover()
  await linha.getByRole('button', { name: rotulo }).click()
}

async function main() {
  fs.mkdirSync(SAIDA, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Users/gabriel.herter/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: path.join(SAIDA, 'bruto'), size: { width: 1280, height: 800 } },
  })
  const page = await context.newPage()
  const erros = []
  page.on('pageerror', (e) => erros.push(String(e)))

  // C1 — a tela lista a semente
  await entrar(page, 'financeiro@mdca.org')
  await capitulo(page, 'C1 · Auditoria: o log de quem fez o quê nos lançamentos')
  await irPara(page, 'Auditoria')
  let linhas = await textoDasLinhas(page)
  registrar('C1', 'Lista a semente, mais recente primeiro, com contagem por ação', linhas.length === 6 &&
    /22\/08\/2026 10:12/.test(linhas[0]) && /Criado/.test(linhas[0]) && /Valor: R\$\s4\.100,00 → R\$\s4\.320,00/.test(linhas[1]) &&
    (await pilula(page, 'Criado').innerText()) === 'Criado (2)' && /6 registros/.test(await contador(page)),
    { linhas: linhas.length, primeira: linhas[0], segunda: linhas[1] })
  await foto(page, 'C1')

  // C2 — filtro por ação
  await capitulo(page, 'C2 · Filtro por ação: só os excluídos')
  await pilula(page, 'Excluído').click()
  linhas = await textoDasLinhas(page)
  registrar('C2', 'Filtra por ação; excluído mostra motivo e Restaurar', linhas.length === 1 &&
    /Coffee break/.test(linhas[0]) && /Motivo: Lançado em duplicidade/.test(linhas[0]) &&
    (await page.getByRole('button', { name: 'Restaurar Coffee break — Reunião de parceiros' }).count()) === 1,
    { linhas })
  await foto(page, 'C2')
  await pilula(page, 'Excluído').click()

  // C3 — busca e período
  await capitulo(page, 'C3 · Busca por usuário e filtro de período')
  await page.getByRole('searchbox', { name: /Buscar na auditoria/ }).pressSequentially('admin', { delay: 40 })
  await pausa(page, 700)
  linhas = await textoDasLinhas(page)
  const doAdmin = linhas.length === 2 && linhas.every((l) => /admin@mdca\.org/.test(l))
  await foto(page, 'C3-busca')
  await page.getByRole('button', { name: 'Limpar busca' }).click()
  await page.getByLabel('De').fill('2026-08-11')
  await page.getByLabel('Até').fill('2026-08-18')
  await pausa(page, 600)
  linhas = await textoDasLinhas(page)
  const noPeriodo = linhas.length === 3 && /18\/08/.test(linhas[0]) && /11\/08/.test(linhas[2])
  registrar('C3', 'Busca por usuário (2 do admin) e período 11–18/08 (3 registros)', doAdmin && noPeriodo, { linhas })
  await foto(page, 'C3-periodo')
  await page.getByRole('button', { name: /Limpar/ }).first().click()
  await pausa(page)

  // C4 — editar um lançamento gera "Editado" com o que mudou
  await capitulo(page, 'C4 · Edito um lançamento em Lançamentos…')
  await irPara(page, 'Lançamentos')
  await acaoNaLinha(page, 'Licenças SaaS Ferramentas', 'Editar lançamento')
  const descricao = page.getByRole('textbox', { name: 'Descrição', exact: true })
  await descricao.fill('')
  await descricao.pressSequentially('Licenças SaaS — Ferramentas de gestão', { delay: 20 })
  await pausa(page, 500)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' }).catch(() => {})
  await pausa(page)
  await capitulo(page, 'C4 · …e a Auditoria mostra quem editou e o que mudou')
  await irPara(page, 'Auditoria')
  linhas = await textoDasLinhas(page)
  registrar('C4', 'Edição registrada com usuário e campo alterado', /Editado/.test(linhas[0]) &&
    /financeiro@mdca\.org/.test(linhas[0]) && /Descrição: Licenças SaaS Ferramentas → Licenças SaaS — Ferramentas de gestão/.test(linhas[0]) &&
    /25\/08\/2026/.test(linhas[0]), { primeira: linhas[0] })
  await foto(page, 'C4')

  // C5 — cancelar com motivo
  await capitulo(page, 'C5 · Cancelo um lançamento com motivo')
  await irPara(page, 'Lançamentos')
  await acaoNaLinha(page, 'Uniformes — Futsal', 'Cancelar lançamento')
  await page.getByRole('dialog').getByLabel('Motivo').pressSequentially('Fornecedor desistiu', { delay: 25 })
  await page.getByRole('button', { name: 'Cancelar lançamento', exact: true }).last().click()
  await pausa(page, 1200)
  await irPara(page, 'Auditoria')
  linhas = await textoDasLinhas(page)
  registrar('C5', 'Cancelamento registrado com o motivo', /Cancelado/.test(linhas[0]) && /Uniformes — Futsal/.test(linhas[0]) &&
    /Motivo: Fornecedor desistiu/.test(linhas[0]), { primeira: linhas[0] })
  await foto(page, 'C5')

  // C6 — excluir: some da lista e aparece na auditoria com Restaurar
  await capitulo(page, 'C6 · Excluo um lançamento: ele sai da lista…')
  await irPara(page, 'Lançamentos')
  await acaoNaLinha(page, 'Consultoria pedagógica', 'Excluir lançamento')
  await pausa(page, 600)
  await foto(page, 'C6-dialogo')
  await page.getByRole('dialog').getByLabel('Motivo').pressSequentially('Lançado no mês errado', { delay: 25 })
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  await pausa(page, 1200)
  const saiu = (await page.getByRole('listitem').filter({ hasText: 'Consultoria pedagógica' }).count()) === 0
  await capitulo(page, 'C6 · …e fica guardado na Auditoria, com o motivo')
  await irPara(page, 'Auditoria')
  linhas = await textoDasLinhas(page)
  const botao = page.getByRole('button', { name: 'Restaurar Consultoria pedagógica' })
  registrar('C6', 'Exclusão some da lista e vai para a auditoria com Restaurar', saiu && /Excluído/.test(linhas[0]) &&
    /Motivo: Lançado no mês errado/.test(linhas[0]) && (await botao.count()) === 1, { saiu, primeira: linhas[0] })
  await foto(page, 'C6')

  // C7 — restaurar
  await capitulo(page, 'C7 · Restauro o lançamento excluído')
  await botao.click()
  await page.getByRole('status').getByText(/voltou para os lançamentos/).waitFor()
  await foto(page, 'C7-toast')
  linhas = await textoDasLinhas(page)
  const semBotao = (await botao.count()) === 0
  await irPara(page, 'Lançamentos')
  const voltou = (await page.getByRole('listitem').filter({ hasText: 'Consultoria pedagógica' }).count()) === 1
  await foto(page, 'C7-lancamentos')
  registrar('C7', 'Restaurar: toast, registro Restaurado, botão some, lançamento volta', /Restaurado/.test(linhas[0]) &&
    /Consultoria pedagógica/.test(linhas[0]) && semBotao && voltou, { primeira: linhas[0], semBotao, voltou })

  // C8 — falha ao carregar e tentar de novo
  await capitulo(page, 'C8 · Falha do servidor: erro na tela e "Tentar de novo"')
  await page.evaluate(() => window.__mdcaMock.falhar({ metodo: 'GET', caminho: '/audit-log/search', status: 500 }))
  await irPara(page, 'Auditoria')
  const alerta = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar a auditoria' })
  await alerta.waitFor()
  await foto(page, 'C8-erro')
  // O servidor volta: desarma a falha antes de tentar de novo.
  await page.evaluate(() => window.__mdcaMock.limpar())
  await alerta.getByRole('button', { name: 'Tentar de novo' }).click()
  await page.locator('table').waitFor()
  linhas = await textoDasLinhas(page)
  registrar('C8', 'Erro 500 mostra ErrorState; tentar de novo carrega', linhas.length >= 9, { linhas: linhas.length })
  await foto(page, 'C8-recuperado')

  // C9 — outro usuário: o admin aparece como autor
  await capitulo(page, 'C9 · Entro como admin e restauro o excluído da semente')
  await page.goto(`${APP}/login`)
  await page.evaluate(() => localStorage.removeItem('mdca:sessao'))
  await entrar(page, 'admin@mdca.org')
  await irPara(page, 'Auditoria')
  await page.getByRole('button', { name: 'Restaurar Coffee break — Reunião de parceiros' }).click()
  await page.getByRole('status').getByText(/voltou para os lançamentos/).waitFor()
  linhas = await textoDasLinhas(page)
  registrar('C9', 'Ação do admin registrada com o admin como autor', /Restaurado/.test(linhas[0]) &&
    /admin@mdca\.org/.test(linhas[0]) && /Coffee break/.test(linhas[0]), { primeira: linhas[0] })
  await foto(page, 'C9')
  await capitulo(page, 'Fim · Auditoria (#102)')
  await pausa(page, 1500)

  registrar('JS', 'Sem erros de JavaScript na página', erros.length === 0, { erros })
  await context.close()
  await browser.close()
  const video = fs.readdirSync(path.join(SAIDA, 'bruto')).find((f) => f.endsWith('.webm'))
  fs.renameSync(path.join(SAIDA, 'bruto', video), path.join(SAIDA, 'demo-102.webm'))
  fs.writeFileSync(path.join(SAIDA, 'resultados.json'), JSON.stringify(resultados, null, 2))
  console.log(`\n${resultados.filter((r) => r.ok).length}/${resultados.length} passaram`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
