// Biblioteca dos roteiros E2E. Rodada uma vez por sessão: deixa em `page.__e2e` a
// fábrica usada por cada `INT-NN/e2e.js` (o objeto `page` é o mesmo entre as execuções).
async (page) => {
  page.__e2e = (tarefa) => {
    const DIR = `/Users/gabriel.herter/Documents/Personal/faculdade/pes/mdca-evidencias/${tarefa}`
    const MOCK = 'http://localhost:5199'
    const SEM_MOCK = 'http://localhost:5198'
    const resultados = []

    const conferir = (condicao, mensagem) => {
      if (!condicao) throw new Error(mensagem)
    }
    // O Intl separa "R$" do número com espaço não separável; normaliza para comparar.
    const texto = () => page.evaluate(() => document.body.innerText.replace(/ /g, ' '))
    /** Confere que todos os trechos aparecem na tela e devolve o texto dela. */
    const temNaTela = async (...trechos) => {
      const tela = await texto()
      for (const trecho of trechos) conferir(tela.includes(trecho), `faltou na tela: "${trecho}"`)
      return tela
    }
    const legenda = (conteudo, ok = true) =>
      page.evaluate(
        ([conteudo, ok]) => {
          document.getElementById('__e2e')?.remove()
          const faixa = document.createElement('div')
          faixa.id = '__e2e'
          faixa.textContent = conteudo
          faixa.style.cssText = `position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:10px 16px;font:13px/1.4 ui-monospace,monospace;color:#fff;background:${ok ? '#166534' : '#991b1b'};white-space:pre-wrap`
          document.body.appendChild(faixa)
        },
        [conteudo, ok],
      )
    const semLegenda = () => page.evaluate(() => document.getElementById('__e2e')?.remove())
    /** Captura intermediária de um cenário, com legenda. */
    const captura = async (nome, conteudo) => {
      await legenda(conteudo)
      await page.screenshot({ path: `${DIR}/${nome}.png` })
      await semLegenda()
    }

    async function cenario(id, titulo, passos) {
      await semLegenda()
      await page.screencast.showChapter(`${id} · ${titulo}`, { duration: 1200 }).catch(() => {})
      try {
        const observado = await passos()
        await legenda(`✅ ${id} · ${titulo}\n${observado}`, true)
        await page.screenshot({ path: `${DIR}/${id}.png` })
        resultados.push({ id, ok: true, observado })
      } catch (erro) {
        await legenda(`❌ ${id} · ${titulo}\n${erro.message}`, false).catch(() => {})
        await page.screenshot({ path: `${DIR}/${id}-FALHOU.png` }).catch(() => {})
        resultados.push({ id, ok: false, erro: erro.message.slice(0, 600) })
      }
      await page.waitForTimeout(900)
    }

    // Controles do mock server (window.__mdcaMock).
    const falhar = (metodo, caminho, status, mensagem) =>
      page.evaluate((falha) => window.__mdcaMock.falhar(falha), { metodo, caminho, status, mensagem })
    const limparFalhas = () => page.evaluate(() => window.__mdcaMock.limpar())

    // Requisições à API feitas pela página desde o último `zerarRequisicoes()`.
    const zerarRequisicoes = () => page.evaluate(() => performance.clearResourceTimings())
    const requisicoes = () =>
      page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entrada) => entrada.name)
          .filter((url) => url.includes('/api/'))
          .map((url) => decodeURIComponent(url.slice(url.indexOf('/api/')))),
      )

    const ir = (item) => page.getByRole('complementary').getByRole('link', { name: item, exact: true }).click()
    const linha = (descricao) => page.locator('li', { hasText: descricao }).first()

    /** Menu de filtro (dropdown com checkboxes) da barra de filtros. */
    const menu = (rotulo) => {
      const botao = page.locator('section[aria-label="Filtros"]').getByRole('button', { name: new RegExp(`^${rotulo}`) }).first()
      const caixa = botao.locator('xpath=..')
      const fechar = () => page.getByRole('heading', { level: 1 }).first().click()
      return {
        botao,
        desabilitado: async () => (await botao.getAttribute('aria-disabled')) === 'true',
        esperarHabilitado: () => caixa.locator('[role="button"][aria-disabled="false"]').waitFor(),
        opcoes: async () => (await caixa.locator('li').allInnerTexts()).map((opcao) => opcao.trim()),
        abrir: () => botao.click(),
        fechar,
        marcar: async (opcao) => {
          await botao.click()
          await caixa.getByText(opcao, { exact: true }).click()
          await fechar()
        },
      }
    }

    /** Um filtro ativo aparece como chip na barra de filtros, depois do rótulo "ATIVOS". */
    const temChip = async (rotulo) => {
      const barra = await page.locator('section[aria-label="Filtros"]').innerText()
      return (barra.split(/ATIVOS/i)[1] ?? '').includes(rotulo)
    }

    async function gravar() {
      await page.screencast.start({ path: `${DIR}/walkthrough.webm` })
    }
    async function terminar() {
      await page.waitForTimeout(600)
      await page.screencast.stop().catch(() => {})
      await semLegenda().catch(() => {})
      return JSON.stringify(resultados, null, 1)
    }

    return { DIR, MOCK, SEM_MOCK, conferir, texto, temNaTela, legenda, semLegenda, captura, cenario, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha, menu, temChip, gravar, terminar }
  }
  return 'biblioteca E2E carregada'
}
