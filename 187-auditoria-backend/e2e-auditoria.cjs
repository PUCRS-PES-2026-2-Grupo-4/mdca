// E2E da Auditoria contra o backend REAL (sem mock server): frontend buildado (`vite preview`) falando
// com auth-service, financial-service e management-service de verdade, num Postgres zerado.
// Uso: node e2e-auditoria.cjs <pasta de saída>
//   APP_URL      frontend (padrão http://localhost:3100)
//   E2E_PASSWORD senha da usuária finance criada no começo (gerada na hora, não fica no repositório)
//   STOP_API / START_API  comandos que derrubam e sobem o financial-service (cenário C11)
//   PSQL         comando que roda SQL no banco (cenário C12), ex.: "docker exec -i audit_e2e_db psql -U user -d mydb"
const { chromium } = require(process.env.PLAYWRIGHT ?? '/Users/gabriel.herter/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core')
const { execSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const SAIDA = process.argv[2]
const APP = process.env.APP_URL ?? 'http://localhost:3100'
const ADMIN = { email: 'admin@example.com', senha: process.env.ADMIN_PASSWORD ?? 'change-me-admin' }
const ANA = { email: 'ana.financeiro@mdca.test', senha: process.env.E2E_PASSWORD }

const resultados = []
function registrar(id, titulo, ok, detalhes) {
  resultados.push({ id, titulo, ok, detalhes })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} ${id} — ${titulo}\n   ${JSON.stringify(detalhes)}`)
}

// ---- API (pelo proxy do próprio frontend: o mesmo caminho que o navegador usa) ----
async function api(method, caminho, { token, body } = {}) {
  const resposta = await fetch(`${APP}/api${caminho}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const texto = await resposta.text()
  let dados = null
  try {
    dados = texto ? JSON.parse(texto) : null
  } catch {
    dados = texto
  }
  if (!resposta.ok) throw new Error(`${method} ${caminho} → ${resposta.status} ${texto}`)
  return dados
}
const login = async (u) => (await api('POST', '/auth/login', { body: { email: u.email, password: u.senha } })).access_token

async function prepararDados() {
  const admin = await login(ADMIN)
  await api('POST', '/auth/register', {
    body: { username: 'ana.financeiro', email: ANA.email, password: ANA.senha, role: 'finance' },
  }).catch((e) => {
    if (!String(e).includes('409')) throw e
  })
  // Gestão (management-service): financiador e projeto. Estas escritas também entram no log (domain=gestao).
  await api('POST', '/gestao/financiadores/', { token: admin, body: { cnpj: '12.345.678/0001-90', nome: 'Instituto Horizonte' } })
  const projeto = await api('POST', '/gestao/projetos/', {
    token: admin,
    body: { nome: 'Tecnologia na Escola', tipo: 'Projeto', dataInicio: '2026-03-01', financiadorCnpj: '12.345.678/0001-90' },
  })
  // Financeiro: contas do projeto e categorias de despesa (tabelas sem trigger).
  await api('POST', `/financeiro/projects/${projeto.id}/accounts`, {
    token: admin, body: { name: 'Conta Projeto', number: '1001-1', bank: 'Banrisul', agency: '0001' },
  })
  for (const name of ['Serviços', 'Licenças']) {
    await api('POST', '/financeiro/categories', { token: admin, body: { name, kind: 'despesa' } })
  }
  return { admin, projeto }
}

// ---- Navegador ----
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
const form = (page) => page.locator('dialog[open]')

async function entrar(page, u) {
  await page.goto(`${APP}/login`)
  await page.locator('input[type=email]').pressSequentially(u.email, { delay: 25 })
  await page.locator('input[type=password]').fill(u.senha)
  await page.getByRole('radio', { name: /Financeira/ }).or(page.getByText('Financeira', { exact: true })).first().click()
  await page.getByRole('button', { name: 'Acessar' }).click()
  await page.waitForURL(/\/financeiro\//)
}
async function sair(page) {
  await page.evaluate(() => localStorage.removeItem('mdca:sessao'))
}
const irPara = async (page, item) => {
  await page.locator('aside').getByRole('link', { name: item, exact: true }).click()
  await pausa(page, 900)
}
async function textoDasLinhas(page) {
  await page.waitForFunction(() => !document.querySelector('table tbody .skeleton'))
  await pausa(page, 500)
  const linhas = await page.locator('table tbody tr').allInnerTexts()
  return linhas.map((l) => l.replace(/ /g, ' ').replace(/\s+/g, ' ').trim()).filter((l) => !/Nenhum registro/i.test(l))
}
/**
 * Clica no registro `indice` da lista e lê o detalhe: o texto do modal e cada linha
 * da tabela "O que mudou" como `Campo|Antes|Depois`. Fecha com Esc (ou `teclado`: abre com Enter).
 */
async function abrirDetalhe(page, indice, { foto: nome, teclado = false } = {}) {
  const linha = page.locator('table tbody tr').nth(indice)
  await linha.scrollIntoViewIfNeeded()
  await linha.hover()
  await pausa(page, 400)
  if (teclado) {
    await linha.focus()
    await pausa(page, 400)
    await page.keyboard.press('Enter')
  } else {
    await linha.click()
  }
  const detalhe = page.getByTestId('detalhe-auditoria')
  await detalhe.waitFor()
  await pausa(page, 1800)
  const texto = (await detalhe.innerText()).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  const mudancas = (
    await detalhe.locator('tbody tr').evaluateAll((trs) =>
      trs.map((tr) => [...tr.children].filter((c) => c.getAttribute('aria-hidden') !== 'true').map((c) => c.textContent.trim()).join('|')),
    )
  ).map((m) => m.replace(/\u00a0/g, ' '))
  const restaurar = await detalhe.getByRole('button', { name: /^Restaurar/ }).count()
  if (nome) await foto(page, nome)
  await page.keyboard.press('Escape')
  await detalhe.waitFor({ state: 'hidden' })
  await pausa(page, 400)
  return { texto, mudancas, restaurar }
}
const pilula = (page, nome) => page.getByRole('button', { name: new RegExp(`^${nome} \\(\\d+\\)$`) })
async function acaoNaLinha(page, descricao, rotulo) {
  const linha = page.getByRole('listitem').filter({ hasText: descricao }).first()
  await linha.scrollIntoViewIfNeeded()
  await linha.hover()
  await linha.getByRole('button', { name: rotulo }).click()
}

async function novoLancamento(page, { descricao, centavos, categoria }) {
  await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).click()
  await form(page).getByText(/Saída$/).click()
  await form(page).getByRole('textbox', { name: 'Descrição' }).pressSequentially(descricao, { delay: 15 })
  await form(page).getByRole('textbox', { name: /^Valor/ }).fill(centavos)
  await form(page).getByRole('combobox', { name: 'Categoria' }).selectOption({ label: categoria })
  await form(page).getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Pendente' })
  await pausa(page, 500)
  await form(page).getByRole('button', { name: 'Salvar' }).click()
  await page.getByText('Lançamento criado.').waitFor()
  await pausa(page)
}

async function mostrarJson(page, titulo, dados) {
  await page.evaluate(
    ({ titulo, json }) => {
      const caixa = document.createElement('pre')
      caixa.id = '__json'
      caixa.style.cssText =
        'position:fixed;inset:40px 60px 80px;z-index:99998;overflow:auto;background:#0b1020;color:#d1e4ff;font:12px ui-monospace,monospace;' +
        'padding:16px 20px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);white-space:pre-wrap'
      caixa.textContent = `${titulo}\n\n${json}`
      document.body.appendChild(caixa)
    },
    { titulo, json: JSON.stringify(dados, null, 2) },
  )
}
const esconderJson = (page) => page.evaluate(() => document.getElementById('__json')?.remove())

async function main() {
  if (!ANA.senha) throw new Error('defina E2E_PASSWORD')
  fs.mkdirSync(SAIDA, { recursive: true })
  const { admin } = await prepararDados()

  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Users/gabriel.herter/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: path.join(SAIDA, 'bruto'), size: { width: 1280, height: 800 } },
  })
  const page = await context.newPage()
  const erros = []
  const mockServer = []
  page.on('pageerror', (e) => erros.push(String(e)))
  page.on('console', (m) => /\[MSW\]/.test(m.text()) && mockServer.push(m.text()))
  const respostasDaAuditoria = []
  page.on('response', async (r) => {
    if (r.url().includes('/audit-log/search')) respostasDaAuditoria.push({ url: r.url().replace(APP, ''), status: r.status() })
  })

  const executar = async (id, titulo, fn) => {
    try {
      await fn()
    } catch (e) {
      registrar(id, titulo, false, { erro: String(e).slice(0, 400) })
      await foto(page, `${id}-FALHOU`).catch(() => {})
      // Fecha diálogo que tenha ficado aberto, para o próximo cenário começar da tela limpa.
      await page.keyboard.press('Escape').catch(() => {})
    }
  }

  // C1 — tela começa vazia: o banco é novo e nada foi escrito no financeiro
  await executar('C1', 'Banco novo: Auditoria vazia, lida do financial-service (sem mock)', async () => {
    await entrar(page, ADMIN)
    await capitulo(page, 'C1 · Backend real (sem mock): a Auditoria começa vazia num banco novo')
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    const semMock = await page.evaluate(() => !('__mdcaMock' in window))
    registrar('C1', 'Banco novo: Auditoria vazia, lida do financial-service (sem mock)',
      linhas.length === 0 && semMock && respostasDaAuditoria.some((r) => r.status === 200),
      { linhas: linhas.length, semMock, requisicoes: respostasDaAuditoria.slice(0, 1) })
    await foto(page, 'C1')
  })

  // C2 — criar
  await executar('C2', 'Criar lançamento gera "Criado"; o detalhe mostra cada campo como — → valor', async () => {
    await capitulo(page, 'C2 · Crio um lançamento pendente em Lançamentos…')
    await irPara(page, 'Lançamentos')
    await novoLancamento(page, { descricao: 'Licenças SaaS Ferramentas', centavos: '432000', categoria: 'Serviços' })
    await capitulo(page, 'C2 · …e a Auditoria registra quem criou')
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C2')
    await capitulo(page, 'C2 · Clico no registro: o detalhe mostra os campos criados (— → valor)')
    const d = await abrirDetalhe(page, 0, { foto: 'C2-detalhe' })
    registrar('C2', 'Criar lançamento gera "Criado"; o detalhe mostra cada campo como — → valor',
      linhas.length === 1 && /Criado/.test(linhas[0]) && /admin@example\.com/.test(linhas[0]) && /Licenças SaaS Ferramentas/.test(linhas[0]) &&
        /\d+ campos/.test(linhas[0]) &&
        d.mudancas.includes('Descrição|—|Licenças SaaS Ferramentas') && d.mudancas.includes('Valor|—|R$ 4.320,00') &&
        d.mudancas.includes('Categoria|—|Serviços') && d.mudancas.includes('Status|—|Pendente'),
      { linhas, detalhe: d.mudancas })
  })

  // C3 — editar valor e categoria
  await executar('C3', 'Editar: a lista resume os campos e o detalhe mostra antes → depois (valor e categoria, pelo nome)', async () => {
    await capitulo(page, 'C3 · Edito o valor e a categoria…')
    await irPara(page, 'Lançamentos')
    await acaoNaLinha(page, 'Licenças SaaS Ferramentas', 'Editar lançamento')
    await form(page).getByRole('textbox', { name: /^Valor/ }).fill('450000')
    await form(page).getByRole('combobox', { name: 'Categoria' }).selectOption({ label: 'Licenças' })
    await pausa(page, 500)
    await form(page).getByRole('button', { name: 'Salvar' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' }).catch(() => {})
    await pausa(page)
    await capitulo(page, 'C3 · …a lista resume os campos; o clique abre o antes → depois')
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C3')
    const d = await abrirDetalhe(page, 0, { foto: 'C3-detalhe' })
    registrar('C3', 'Editar: a lista resume os campos e o detalhe mostra antes → depois (valor e categoria, pelo nome)',
      /Editado/.test(linhas[0]) && /Valor, Categoria/.test(linhas[0]) && !/→/.test(linhas[0]) &&
        d.mudancas.length === 2 && d.mudancas.includes('Valor|R$ 4.320,00|R$ 4.500,00') && d.mudancas.includes('Categoria|Serviços|Licenças'),
      { primeira: linhas[0], detalhe: d.mudancas })
  })

  // C4 — cancelar com motivo
  await executar('C4', 'Cancelar grava o motivo; o detalhe mostra Status: Pendente → Cancelado', async () => {
    await capitulo(page, 'C4 · Cancelo com motivo')
    await irPara(page, 'Lançamentos')
    await acaoNaLinha(page, 'Licenças SaaS Ferramentas', 'Cancelar lançamento')
    await page.getByRole('dialog').getByLabel('Motivo').pressSequentially('Fornecedor reajustou o contrato', { delay: 20 })
    await page.getByRole('button', { name: 'Cancelar lançamento', exact: true }).last().click()
    await pausa(page, 1200)
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C4')
    const d = await abrirDetalhe(page, 0, { foto: 'C4-detalhe' })
    registrar('C4', 'Cancelar grava o motivo; o detalhe mostra Status: Pendente → Cancelado',
      /Cancelado/.test(linhas[0]) && /Motivo: Fornecedor reajustou o contrato/.test(linhas[0]) &&
        /Motivo Fornecedor reajustou o contrato/i.test(d.texto) && d.mudancas.join() === 'Status|Pendente|Cancelado',
      { primeira: linhas[0], detalhe: d.mudancas })
  })

  // C5 — reativar
  await executar('C5', 'Reativar gera "Reativado"; o detalhe mostra Status: Cancelado → Pendente', async () => {
    await capitulo(page, 'C5 · Reativo o lançamento cancelado')
    await irPara(page, 'Lançamentos')
    await acaoNaLinha(page, 'Licenças SaaS Ferramentas', 'Reativar')
    await pausa(page, 1200)
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C5')
    const d = await abrirDetalhe(page, 0, { foto: 'C5-detalhe' })
    registrar('C5', 'Reativar gera "Reativado"; o detalhe mostra Status: Cancelado → Pendente',
      /Reativado/.test(linhas[0]) && /Licenças SaaS Ferramentas/.test(linhas[0]) && d.mudancas.join() === 'Status|Cancelado|Pendente',
      { primeira: linhas[0], detalhe: d.mudancas })
  })

  // C6 — pagar a pendência
  await executar('C6', 'Pagar em Pendências: "Pago" (Status: Pendente → Pago) e "Criado" no lançamento gerado', async () => {
    await capitulo(page, 'C6 · Em Pendências, marco como pago…')
    await irPara(page, 'Pendências')
    const item = page.locator('li', { hasText: 'Licenças SaaS Ferramentas' }).first()
    await item.scrollIntoViewIfNeeded()
    await item.getByRole('button', { name: 'Marcar como pago' }).click()
    await page.getByText('Pagamento registrado.').waitFor()
    await pausa(page)
    await capitulo(page, 'C6 · …a Auditoria registra o pagamento e o lançamento gerado')
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C6')
    const d = await abrirDetalhe(page, 0, { foto: 'C6-detalhe' })
    registrar('C6', 'Pagar em Pendências: "Pago" (Status: Pendente → Pago) e "Criado" no lançamento gerado',
      /Pago/.test(linhas[0]) && /Criado/.test(linhas[1]) && linhas.slice(0, 2).every((l) => /Licenças SaaS Ferramentas/.test(l)) &&
        !/Restaurar/.test(linhas[0]) && d.mudancas.join() === 'Status|Pendente|Pago',
      { primeiras: linhas.slice(0, 2), detalhe: d.mudancas })
  })

  // C7 — excluir com motivo (exclusão ainda definitiva: sem promessa de restaurar, sem botão)
  await executar('C7', 'Excluir: some da lista, motivo na Auditoria, o detalhe mostra valor → —, sem "Restaurar"', async () => {
    await capitulo(page, 'C7 · Excluo um lançamento duplicado…')
    await irPara(page, 'Lançamentos')
    await novoLancamento(page, { descricao: 'Coffee break — duplicado', centavos: '18000', categoria: 'Serviços' })
    await acaoNaLinha(page, 'Coffee break — duplicado', 'Excluir lançamento')
    await pausa(page, 600)
    const aviso = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
    await foto(page, 'C7-dialogo')
    await page.getByRole('dialog').getByLabel('Motivo').pressSequentially('Lançado em duplicidade', { delay: 20 })
    await page.getByRole('button', { name: 'Excluir', exact: true }).click()
    await pausa(page, 1200)
    const saiu = await page.getByRole('listitem').filter({ hasText: 'Coffee break — duplicado' }).first()
      .waitFor({ state: 'detached', timeout: 10000 }).then(() => true).catch(() => false)
    await capitulo(page, 'C7 · …a exclusão fica na Auditoria com o motivo')
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    const botoes = await page.getByRole('button', { name: /^Restaurar/ }).count()
    await foto(page, 'C7')
    const d = await abrirDetalhe(page, 0, { foto: 'C7-detalhe' })
    registrar('C7', 'Excluir: some da lista, motivo na Auditoria, o detalhe mostra valor → —, sem "Restaurar"',
      saiu && /Excluído/.test(linhas[0]) && /Motivo: Lançado em duplicidade/.test(linhas[0]) && botoes === 0 && d.restaurar === 0 &&
        /ficam registrados na auditoria/.test(aviso) && !/restaurado/.test(aviso) &&
        d.mudancas.includes('Descrição|Coffee break — duplicado|—') && d.mudancas.includes('Valor|R$ 180,00|—'),
      { saiu, primeira: linhas[0], botoesRestaurar: botoes + d.restaurar, aviso, detalhe: d.mudancas })
  })

  // C8 — filtros
  await executar('C8', 'Filtros: pílulas com contagem, ação, busca sem acento e período', async () => {
    await capitulo(page, 'C8 · Filtros: ação, busca sem acento e período')
    const contagem = await page.getByRole('button', { name: /\(\d+\)$/ }).allInnerTexts()
    await pilula(page, 'Excluído').click()
    const soExcluidos = await textoDasLinhas(page)
    await foto(page, 'C8-acao')
    await pilula(page, 'Excluído').click()
    await page.getByRole('searchbox', { name: /Buscar na auditoria/ }).pressSequentially('licencas', { delay: 40 })
    await pausa(page, 900)
    const busca = await textoDasLinhas(page)
    await foto(page, 'C8-busca')
    await page.getByRole('button', { name: 'Limpar busca' }).click()
    await page.getByLabel('De').fill('2030-01-01')
    await pausa(page, 900)
    const futuro = await textoDasLinhas(page)
    await foto(page, 'C8-periodo')
    await page.getByRole('button', { name: /Limpar/ }).first().click()
    await pausa(page)
    const esperado = ['Criado (3)', 'Editado (1)', 'Cancelado (1)', 'Reativado (1)', 'Excluído (1)', 'Pago (1)']
    registrar('C8', 'Filtros: pílulas com contagem, ação, busca sem acento e período',
      esperado.every((p) => contagem.includes(p)) && soExcluidos.length === 1 && /Coffee break/.test(soExcluidos[0]) &&
        busca.length === 6 && busca.every((l) => /Licenças SaaS/.test(l)) && futuro.length === 0,
      { contagem, soExcluidos: soExcluidos.length, busca: busca.length, futuro: futuro.length })
  })

  // C9 — outra usuária (papel finance)
  await executar('C9', 'Outra usuária (finance): a edição sai com ela como autora; detalhe pelo teclado', async () => {
    await capitulo(page, 'C9 · Entro como Ana (papel finance) e edito a descrição')
    await sair(page)
    await entrar(page, ANA)
    await irPara(page, 'Lançamentos')
    await acaoNaLinha(page, 'Licenças SaaS Ferramentas', 'Editar lançamento')
    const descricao = form(page).getByRole('textbox', { name: 'Descrição', exact: true })
    await descricao.fill('')
    await descricao.pressSequentially('Licenças SaaS — Ferramentas de gestão', { delay: 15 })
    await form(page).getByRole('button', { name: 'Salvar' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' }).catch(() => {})
    await pausa(page)
    await irPara(page, 'Auditoria')
    const linhas = await textoDasLinhas(page)
    await foto(page, 'C9')
    await capitulo(page, 'C9 · Abro o detalhe pelo teclado (Enter) e fecho com Esc')
    const d = await abrirDetalhe(page, 0, { foto: 'C9-detalhe', teclado: true })
    registrar('C9', 'Outra usuária (finance): a edição sai com ela como autora; detalhe pelo teclado',
      /Editado/.test(linhas[0]) && /ana\.financeiro@mdca\.test/.test(linhas[0]) && /ana\.financeiro@mdca\.test/.test(d.texto) &&
        d.mudancas.join() === 'Descrição|Licenças SaaS Ferramentas|Licenças SaaS — Ferramentas de gestão',
      { primeira: linhas[0], detalhe: d.mudancas })
  })

  // C10 — gestão: as escritas do management-service caem na mesma tabela, com autor
  await executar('C10', 'Gestão: escritas do management-service no mesmo log, com o autor do token', async () => {
    await capitulo(page, 'C10 · Gestão: o management-service grava no mesmo audit_log (domain=gestao)')
    const gestao = await page.evaluate(async () => {
      const sessao = JSON.parse(localStorage.getItem('mdca:sessao') ?? '{}')
      const r = await fetch('/api/financeiro/audit-log/search?domain=gestao', { headers: { Authorization: `Bearer ${sessao.accessToken}` } })
      return r.json()
    })
    const resumo = gestao.entries.map((e) => ({ id: e.id, action: e.action, entity: e.entity, user: e.user.email || null, description: e.transaction.description }))
    await mostrarJson(page, 'GET /api/financeiro/audit-log/search?domain=gestao', { count: gestao.count, entries: resumo })
    await pausa(page, 2500)
    await foto(page, 'C10')
    await esconderJson(page)
    registrar('C10', 'Gestão: escritas do management-service no mesmo log, com o autor do token',
      gestao.count === 2 && resumo.every((e) => e.action === 'criado' && e.user === 'admin@example.com') &&
        resumo.some((e) => e.entity.type === 'financiador' && e.entity.id === '12345678000190') &&
        resumo.some((e) => e.entity.type === 'projeto' && e.description === 'Tecnologia na Escola'),
      { count: gestao.count, entries: resumo })
  })

  // C11 — falha real: financial-service fora do ar, depois volta
  if (process.env.STOP_API && process.env.START_API) {
    await executar('C11', 'financial-service fora do ar: erro na tela; volta e "Tentar de novo" carrega', async () => {
      await capitulo(page, 'C11 · Derrubo o financial-service de verdade…')
      execSync(process.env.STOP_API, { stdio: 'ignore' })
      await page.goto(`${APP}/financeiro/auditoria`)
      const alerta = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar a auditoria' })
      await alerta.waitFor({ timeout: 30000 })
      await foto(page, 'C11-erro')
      await capitulo(page, 'C11 · …subo de novo e clico "Tentar de novo"')
      execSync(process.env.START_API, { stdio: 'ignore' })
      for (let i = 0; i < 30; i++) {
        const ok = await fetch(`${APP}/api/financeiro/today`, { headers: { Authorization: `Bearer ${admin}` } }).then((r) => r.ok).catch(() => false)
        if (ok) break
        await pausa(page, 1000)
      }
      await alerta.getByRole('button', { name: 'Tentar de novo' }).click()
      await page.locator('table').waitFor()
      const linhas = await textoDasLinhas(page)
      registrar('C11', 'financial-service fora do ar: erro na tela; volta e "Tentar de novo" carrega', linhas.length === 9, { linhas: linhas.length })
      await foto(page, 'C11-recuperado')
    })
  }
  await capitulo(page, 'Fim · Auditoria com backend real (#187)')
  await pausa(page, 1500)

  registrar('JS', 'Sem erros de JavaScript e sem mock server na página', erros.length === 0 && mockServer.length === 0, { erros, mockServer })
  await context.close()
  await browser.close()

  // C12 — o banco: as linhas do audit_log, com antes/depois
  if (process.env.PSQL) {
    const sql = `SELECT seq, domain, entity_type, entity_id, action, actor_email, description, reason,
      before IS NOT NULL AS tem_antes, after IS NOT NULL AS tem_depois FROM audit_log ORDER BY seq;`
    const tabela = execSync(process.env.PSQL, { input: sql }).toString()
    fs.writeFileSync(path.join(SAIDA, 'audit_log.txt'), tabela)
    const linhas = tabela.split('\n').filter((l) => /^\s*\d+ \|/.test(l))
    registrar('C12', 'Banco: uma linha por escrita, com autor, motivo e antes/depois', linhas.length === 11 &&
      linhas.filter((l) => /financeiro/.test(l)).length === 9 && linhas.filter((l) => /gestao/.test(l)).length === 2 &&
      !linhas.some((l) => /\| +\| +(financeiro|gestao)/.test(l)),
      { linhas: linhas.length })
  }

  const video = fs.readdirSync(path.join(SAIDA, 'bruto')).find((f) => f.endsWith('.webm'))
  fs.renameSync(path.join(SAIDA, 'bruto', video), path.join(SAIDA, 'demo-auditoria.webm'))
  fs.rmSync(path.join(SAIDA, 'bruto'), { recursive: true, force: true })
  fs.writeFileSync(path.join(SAIDA, 'resultados.json'), JSON.stringify(resultados, null, 2))
  console.log(`\n${resultados.filter((r) => r.ok).length}/${resultados.length} passaram`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
