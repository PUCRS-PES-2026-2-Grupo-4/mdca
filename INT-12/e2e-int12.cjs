// E2E da INT-12: roda os cenários contra o auth-service de verdade e grava o vídeo da demo.
// Uso: node e2e-int12.cjs <pasta de saída>
const { chromium } = require('/Users/gabriel.herter/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core')
const { execSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const SAIDA = process.argv[2]
const APP = process.env.APP_URL ?? 'http://localhost:5183'
const APP_MOCK = process.env.APP_MOCK_URL ?? 'http://localhost:5184'
const AUTH = 'http://localhost:8082/api/v1'
const SENHA = process.env.E2E_PASSWORD
const SENHA_ADMIN = process.env.E2E_ADMIN_PASSWORD
const ANA = 'ana.financeiro@mdca.test'
const ADMIN = 'admin@example.com'
const EXPIRA_EM = 30

const resultados = []
const cortes = [] // trechos de espera do vídeo, em segundos, para acelerar na edição

function registrar(id, titulo, ok, detalhes) {
  resultados.push({ id, titulo, ok, detalhes })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} ${id} — ${titulo}\n   ${JSON.stringify(detalhes)}`)
}

async function novaSessaoDeNavegador(browser, video) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ...(video ? { recordVideo: { dir: path.join(SAIDA, 'bruto'), size: { width: 1280, height: 720 } } } : {}),
  })
  // Legenda do cenário, recriada a cada carregamento de página.
  await context.addInitScript(() => {
    const mostrar = () => {
      const texto = sessionStorage.getItem('__capitulo')
      let faixa = document.getElementById('__capitulo')
      if (!texto) return faixa?.remove()
      if (!faixa) {
        faixa = document.createElement('div')
        faixa.id = '__capitulo'
        faixa.style.cssText =
          'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:#111827;color:#fff;' +
          'font:600 15px system-ui;padding:10px 18px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:90vw;text-align:center'
        document.body.appendChild(faixa)
      }
      faixa.textContent = texto
    }
    window.__mostrarCapitulo = mostrar
    document.addEventListener('DOMContentLoaded', mostrar)
  })
  const page = await context.newPage()
  const rede = []
  page.on('response', (resposta) => {
    const url = new URL(resposta.url())
    if (!url.pathname.startsWith('/api/')) return
    rede.push({
      metodo: resposta.request().method(),
      caminho: url.pathname,
      status: resposta.status(),
      peloMock: resposta.fromServiceWorker(),
      autorizacao: resposta.request().headers().authorization ?? null,
    })
  })
  return { context, page, rede }
}

async function capitulo(page, texto) {
  await page.evaluate((t) => {
    sessionStorage.setItem('__capitulo', t)
    window.__mostrarCapitulo?.()
  }, texto)
  await page.waitForTimeout(1400)
}

async function foto(page, nome) {
  await page.screenshot({ path: path.join(SAIDA, `${nome}.png`) })
}

async function preencherLogin(page, email, senha, modulo) {
  await page.locator('input[type=email]').fill('')
  await page.locator('input[type=email]').pressSequentially(email, { delay: 25 })
  await page.locator('input[type=password]').fill('')
  await page.locator('input[type=password]').pressSequentially(senha, { delay: 25 })
  await page.getByRole('radio', { name: new RegExp(modulo) }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Acessar' }).click()
}

const sessaoDe = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mdca:sessao') ?? 'null'))
const desde = (rede, inicio) => rede.slice(inicio)
const resumo = (lista) => lista.map((r) => `${r.metodo} ${r.caminho} ${r.status}`)

/** Quantas vezes o auth-service (contêiner) registrou a chamada no log dele. */
function noLogDoAuthService(metodo, caminho, status) {
  const log = execSync('docker logs auth_service 2>&1', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return log.split('\n').filter((l) => l.includes('[GIN]') && l.includes(`| ${status} |`) && l.includes(`${metodo} `) && l.includes(`"/api/v1${caminho}"`)).length
}

async function postAuth(caminho, corpo) {
  const resposta = await fetch(`${AUTH}${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  return resposta.status
}

async function main() {
  fs.mkdirSync(SAIDA, { recursive: true })
  const browser = await chromium.launch({ headless: true })

  // ───────────── Demo gravada: C1 → C2 → C3 → C4 → C5 → C6 → C8 ─────────────
  const demo = await novaSessaoDeNavegador(browser, true)
  const { page, rede } = demo
  const inicioDoVideo = Date.now()
  const agora = () => (Date.now() - inicioDoVideo) / 1000

  // C1
  await page.goto(`${APP}/financeiro/lancamentos`)
  await page.waitForURL(/\/login\?/)
  await capitulo(page, 'C1 · Sem sessão: /financeiro/lancamentos leva ao login')
  {
    const url = new URL(page.url())
    const financeiro = rede.filter((r) => r.caminho.startsWith('/api/financeiro'))
    registrar('C1', 'Tela protegida sem sessão cai no login', url.pathname === '/login' && url.searchParams.get('redirect') === '/financeiro/lancamentos' && financeiro.length === 0, {
      url: url.pathname + url.search,
      requisicoesAoFinanceiro: financeiro.length,
    })
    await foto(page, 'C1')
  }

  // C2
  await capitulo(page, 'C2 · Senha errada: o auth-service responde 401')
  let marca = rede.length
  let antes = noLogDoAuthService('POST', '/login', 401)
  await preencherLogin(page, ANA, 'senha-errada', 'Financeira')
  await page.getByRole('alert').waitFor()
  {
    const alerta = await page.getByRole('alert').innerText()
    const login = desde(rede, marca).filter((r) => r.caminho === '/api/auth/login')
    registrar('C2', 'Senha errada', alerta === 'Credenciais inválidas.' && login.length === 1 && login[0].status === 401 && noLogDoAuthService('POST', '/login', 401) === antes + 1 && new URL(page.url()).pathname === '/login' && (await sessaoDe(page)) === null, {
      alerta,
      rede: resumo(login),
      novasLinhasNoLogDoAuthService: noLogDoAuthService('POST', '/login', 401) - antes,
    })
    await page.waitForTimeout(900)
    await foto(page, 'C2')
  }

  // C3
  await capitulo(page, 'C3 · Login com usuário "finance" do auth-service')
  marca = rede.length
  antes = noLogDoAuthService('POST', '/login', 200) + noLogDoAuthService('GET', '/me', 200)
  await preencherLogin(page, ANA, SENHA, 'Financeira')
  await page.waitForURL(/\/financeiro\/lancamentos/)
  await page.getByText('15 lançamentos no mês').waitFor()
  await page.getByLabel('Usuário logado').waitFor()
  await page.waitForLoadState('networkidle')
  {
    const trecho = desde(rede, marca)
    const login = trecho.find((r) => r.caminho === '/api/auth/login')
    const eu = trecho.find((r) => r.caminho === '/api/auth/me')
    const financeiro = trecho.filter((r) => r.caminho.startsWith('/api/financeiro'))
    const usuario = await page.getByLabel('Usuário logado').innerText()
    const sessao = await sessaoDe(page)
    // Confere no auth-service, por fora do navegador, de quem é o token guardado.
    const conferido = await fetch(`${AUTH}/me`, { headers: { Authorization: `Bearer ${sessao.accessToken}` } }).then((r) => r.json())
    registrar('C3', 'Login real e volta para a tela pedida', login?.status === 200 && eu?.status === 200 && noLogDoAuthService('POST', '/login', 200) + noLogDoAuthService('GET', '/me', 200) >= antes + 2 && financeiro.length > 0 && financeiro.every((r) => r.status === 200 && r.autorizacao?.startsWith('Bearer ')) && usuario.includes(ANA) && conferido.email === ANA && !(await page.getByRole('button', { name: 'Ir para Projetos' }).count()), {
      url: new URL(page.url()).pathname,
      rede: resumo(trecho),
      todasComBearer: financeiro.every((r) => r.autorizacao?.startsWith('Bearer ')),
      sidebar: usuario.replace(/\n/g, ' · '),
      meNoAuthServiceDireto: { email: conferido.email, roles: conferido.roles },
    })
    await capitulo(page, 'C3 · Logada: sidebar mostra o usuário e as requisições levam o Bearer token')
    await foto(page, 'C3')
  }

  // C4
  await capitulo(page, 'C4 · Recarregar a página mantém a sessão')
  marca = rede.length
  const tokenEmitidoEm = Date.now()
  await page.reload()
  await page.getByText('15 lançamentos no mês').waitFor()
  await page.getByLabel('Usuário logado').waitFor()
  {
    const trecho = desde(rede, marca)
    const eu = trecho.filter((r) => r.caminho === '/api/auth/me')
    registrar('C4', 'Recarregar mantém a sessão', new URL(page.url()).pathname === '/financeiro/lancamentos' && eu.some((r) => r.status === 200), {
      url: new URL(page.url()).pathname,
      rede: resumo(trecho.filter((r) => r.caminho.startsWith('/api/auth'))),
    })
    await page.waitForTimeout(800)
    await foto(page, 'C4')
  }

  // C5
  await capitulo(page, `C5 · Esperando o access token vencer (${EXPIRA_EM} s no auth-service)…`)
  {
    const espera = Math.max(0, EXPIRA_EM * 1000 + 3000 - (Date.now() - tokenEmitidoEm))
    cortes.push([agora() + 1, agora() + espera / 1000 - 1])
    await page.waitForTimeout(espera)
  }
  await capitulo(page, 'C5 · Token vencido: 401 → refresh → a requisição é repetida')
  marca = rede.length
  antes = noLogDoAuthService('POST', '/refresh', 200)
  await page.getByRole('link', { name: 'Pendências' }).click()
  await page.getByRole('heading', { name: 'Pendências' }).first().waitFor()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(600)
  {
    const trecho = desde(rede, marca)
    const negadas = trecho.filter((r) => r.caminho.startsWith('/api/financeiro') && r.status === 401)
    const renovacoes = trecho.filter((r) => r.caminho === '/api/auth/refresh')
    const aceitas = trecho.filter((r) => r.caminho.startsWith('/api/financeiro') && r.status === 200)
    const temErro = await page.getByText('Não foi possível carregar').count()
    registrar('C5', 'Token vencido é renovado sem derrubar o usuário', negadas.length > 0 && renovacoes.length === 1 && renovacoes[0].status === 200 && noLogDoAuthService('POST', '/refresh', 200) === antes + 1 && aceitas.length > 0 && temErro === 0 && new URL(page.url()).pathname === '/financeiro/pendencias', {
      url: new URL(page.url()).pathname,
      rede: resumo(trecho),
      renovacoes: renovacoes.length,
    })
    await foto(page, 'C5')
  }

  // C6 (parte 1)
  await capitulo(page, 'C6 · Usuária "finance" tenta abrir /gestao pela URL')
  await page.goto(`${APP}/gestao/visao-geral`)
  await page.waitForURL(/\/financeiro\/visao-geral/)
  await page.getByLabel('Usuário logado').waitFor()
  await capitulo(page, 'C6 · Sem papel para Projetos: volta ao Financeiro (e não há troca de módulo)')
  const c6 = {
    url: new URL(page.url()).pathname,
    botaoDeTroca: await page.getByRole('button', { name: 'Ir para Projetos' }).count(),
  }
  await foto(page, 'C6-url')

  // C8
  await capitulo(page, 'C8 · Sair da conta')
  const antesDeSair = await sessaoDe(page)
  marca = rede.length
  antes = noLogDoAuthService('POST', '/logout', 200)
  await page.getByRole('button', { name: 'Sair da conta' }).click()
  await page.waitForURL(/\/login$/)
  await capitulo(page, 'C8 · Sessão encerrada no servidor; "Voltar" não reabre a tela')
  {
    const logout = desde(rede, marca).filter((r) => r.caminho === '/api/auth/logout')
    const sessao = await sessaoDe(page)
    await page.goBack()
    await page.waitForURL(/\/login/)
    await page.waitForTimeout(600)
    const refreshAntigo = await postAuth('/refresh', { refresh_token: antesDeSair.refreshToken })
    registrar('C8', 'Sair encerra a sessão no servidor', logout.length === 1 && logout[0].status === 200 && noLogDoAuthService('POST', '/logout', 200) === antes + 1 && sessao === null && new URL(page.url()).pathname === '/login' && refreshAntigo === 401, {
      rede: resumo(logout),
      sessaoNoNavegador: sessao,
      urlDepoisDeVoltar: new URL(page.url()).pathname,
      refreshTokenAntigo: refreshAntigo,
    })
    await foto(page, 'C8')
  }

  // C6 (parte 2): no login, escolher o módulo que o papel não libera
  await capitulo(page, 'C6 · No login, a mesma usuária escolhe Projetos')
  await page.goto(`${APP}/login`)
  await preencherLogin(page, ANA, SENHA, 'Projetos')
  await page.getByRole('alert').waitFor()
  {
    const alerta = await page.getByRole('alert').innerText()
    registrar('C6', 'Papel decide o módulo', c6.url === '/financeiro/visao-geral' && c6.botaoDeTroca === 0 && alerta.includes('não tem acesso ao módulo Gestão de Projetos') && (await sessaoDe(page)) === null, {
      ...c6,
      alertaNoLogin: alerta,
    })
    await page.waitForTimeout(1500)
    await foto(page, 'C6-login')
  }
  await capitulo(page, 'INT-12 · Autenticação pelo auth-service ✔')
  await page.waitForTimeout(1200)

  const video = page.video()
  await demo.context.close()
  fs.copyFileSync(await video.path(), path.join(SAIDA, 'demo-bruto.webm'))

  // ───────────── Fora do vídeo: C7, C9, C10 ─────────────
  {
    const { context, page, rede } = await novaSessaoDeNavegador(browser, false)

    // C7
    await page.goto(`${APP}/login`)
    await preencherLogin(page, ADMIN, SENHA_ADMIN, 'Projetos')
    await page.waitForURL(/\/gestao\/visao-geral/)
    await page.getByLabel('Usuário logado').waitFor()
    await foto(page, 'C7-gestao')
    await page.getByRole('button', { name: 'Ir para Financeiro' }).click()
    await page.waitForURL(/\/financeiro\/visao-geral/)
    await page.getByRole('heading', { name: 'Visão Geral' }).first().waitFor()
    await page.waitForLoadState('networkidle')
    {
      const troca = await page.getByRole('button', { name: 'Ir para Projetos' }).count()
      const erros = await page.getByText('Não foi possível carregar').count()
      registrar('C7', 'Administrador entra nos dois módulos', troca === 1 && erros === 0, {
        url: new URL(page.url()).pathname,
        botaoDeTroca: troca,
        sidebar: (await page.getByLabel('Usuário logado').innerText()).replace(/\n/g, ' · '),
      })
      await foto(page, 'C7-financeiro')
    }
    await page.getByRole('button', { name: 'Sair da conta' }).click()
    await page.waitForURL(/\/login$/)

    // C9
    await preencherLogin(page, ANA, SENHA, 'Financeira')
    await page.waitForURL(/\/financeiro\/visao-geral/)
    await page.getByLabel('Usuário logado').waitFor()
    await page.waitForLoadState('networkidle')
    const sessao = await sessaoDe(page)
    const invalidado = await postAuth('/logout', { refresh_token: sessao.refreshToken })
    await page.waitForTimeout(EXPIRA_EM * 1000 + 3000)
    let marca = rede.length
    await page.getByRole('link', { name: 'Orçamento' }).click()
    await page.waitForURL(/\/login\?/)
    await page.getByRole('alert').waitFor()
    {
      const trecho = desde(rede, marca)
      const renovacao = trecho.filter((r) => r.caminho === '/api/auth/refresh')
      const url = new URL(page.url())
      const alerta = await page.getByRole('alert').innerText()
      registrar('C9', 'Refresh token recusado encerra a sessão', invalidado === 200 && renovacao.length === 1 && renovacao[0].status === 401 && url.searchParams.get('sessao') === 'expirada' && url.searchParams.get('redirect') === '/financeiro/orcamento' && alerta.includes('Sua sessão expirou') && (await sessaoDe(page)) === null, {
        rede: resumo(trecho),
        url: url.pathname + url.search,
        alerta,
        sessaoNoNavegador: await sessaoDe(page),
      })
      await foto(page, 'C9')
    }

    // C10
    execSync('docker stop auth_service', { stdio: 'ignore' })
    try {
      marca = rede.length
      await preencherLogin(page, ANA, SENHA, 'Financeira')
      await page.getByText('Não foi possível falar com o servidor.').waitFor()
      const login = desde(rede, marca).filter((r) => r.caminho === '/api/auth/login')
      registrar('C10', 'Auth-service fora do ar', new URL(page.url()).pathname === '/login' && (await page.getByRole('button', { name: 'Acessar' }).isEnabled()), {
        alerta: await page.getByRole('alert').innerText(),
        rede: resumo(login),
      })
      await foto(page, 'C10')
    } finally {
      execSync('docker start auth_service', { stdio: 'ignore' })
    }
    await context.close()
  }

  // ───────────── C11: tudo no mock (o que o deploy usa) ─────────────
  {
    const { context, page, rede } = await novaSessaoDeNavegador(browser, false)
    await page.goto(`${APP_MOCK}/financeiro/lancamentos`)
    await page.waitForURL(/\/login\?/)
    await preencherLogin(page, 'financeiro@mdca.org', 'mdca1234', 'Financeira')
    await page.waitForURL(/\/financeiro\/lancamentos/)
    await page.getByText('15 lançamentos no mês').waitFor()
    await page.getByLabel('Usuário logado').waitFor()
    await page.waitForLoadState('networkidle')
    const auth = rede.filter((r) => r.caminho.startsWith('/api/auth'))
    const erros = await page.getByText('Não foi possível carregar').count()
    const tokenDoMock = (await sessaoDe(page)).accessToken.endsWith('.mock')
    registrar('C11', 'Sem backend nenhum, login pelo mock', auth.length > 0 && auth.every((r) => r.status === 200) && tokenDoMock && erros === 0, {
      rede: resumo(auth),
      tokenEmitidoPeloMock: tokenDoMock,
      sidebar: (await page.getByLabel('Usuário logado').innerText()).replace(/\n/g, ' · '),
    })
    await foto(page, 'C11')
    await context.close()
  }

  await browser.close()
  fs.writeFileSync(path.join(SAIDA, 'resultados.json'), JSON.stringify({ resultados, cortes }, null, 2))
  const falhas = resultados.filter((r) => !r.ok)
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} cenários passaram`)
  process.exit(falhas.length ? 1 : 0)
}

main().catch((erro) => {
  console.error(erro)
  try {
    fs.writeFileSync(path.join(SAIDA, 'resultados.json'), JSON.stringify({ resultados, cortes, erro: String(erro) }, null, 2))
  } catch {}
  process.exit(2)
})
