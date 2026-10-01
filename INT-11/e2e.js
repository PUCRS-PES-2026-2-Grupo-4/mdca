async (page) => {
  const DIR = '/Users/gabriel.herter/Documents/Personal/faculdade/pes/mdca-evidencias/INT-11'
  const MOCK = 'http://localhost:5199'
  const SEM_MOCK = 'http://localhost:5198'
  const resultados = []

  const conferir = (condicao, mensagem) => {
    if (!condicao) throw new Error(mensagem)
  }
  // O Intl separa "R$" do número com espaço não separável; normaliza para comparar.
  const texto = () => page.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' '))
  const legenda = (conteudo, ok) =>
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
      resultados.push({ id, ok: false, erro: erro.message })
    }
    await page.waitForTimeout(900)
  }

  const pedir = (caminho) =>
    page.evaluate(async (caminho) => {
      const resposta = await fetch(caminho)
      return { status: resposta.status, corpo: await resposta.json() }
    }, caminho)

  const console_ = []
  page.on('console', (mensagem) => console_.push(mensagem.text()))

  await page.goto(`${MOCK}/financeiro/lancamentos`)
  await page.getByText('lançamentos no mês').waitFor()
  await page.screencast.start({ path: `${DIR}/walkthrough.webm` })

  await cenario('C1', 'Mock liga com a flag', async () => {
    await page.reload()
    await page.getByText('15 lançamentos no mês').waitFor()
    const estado = await page.evaluate(() => ({
      worker: navigator.serviceWorker.controller?.scriptURL ?? null,
      controle: typeof window.__mdcaMock,
    }))
    conferir(estado.worker?.endsWith('/mockServiceWorker.js'), `worker: ${estado.worker}`)
    conferir(estado.controle === 'object', `__mdcaMock: ${estado.controle}`)
    conferir(console_.some((linha) => linha.includes('[MSW] Mocking enabled')), 'console sem "[MSW] Mocking enabled"')
    return `service worker: ${estado.worker} · window.__mdcaMock: ${estado.controle} · console: "[MSW] Mocking enabled."`
  })

  await cenario('C2', 'Rota fora do mock é barulhenta', async () => {
    const { status, corpo } = await pedir('/api/financeiro/rota-que-nao-existe')
    conferir(status === 501, `status ${status}`)
    conferir(corpo.error === 'Rota não implementada no mock: GET /rota-que-nao-existe', JSON.stringify(corpo))
    return `GET /api/financeiro/rota-que-nao-existe → ${status} ${JSON.stringify(corpo)}`
  })

  await cenario('C3', 'Erro forçado', async () => {
    await page.evaluate(() => window.__mdcaMock.falhar({ metodo: 'GET', caminho: '/rota-que-nao-existe', status: 500 }))
    const forcado = await pedir('/api/financeiro/rota-que-nao-existe')
    conferir(forcado.status === 500, `status ${forcado.status}`)
    conferir(typeof forcado.corpo.error === 'string', JSON.stringify(forcado.corpo))
    await page.evaluate(() => window.__mdcaMock.limpar())
    const depois = await pedir('/api/financeiro/rota-que-nao-existe')
    conferir(depois.status === 501, `depois de limpar: ${depois.status}`)
    return `falhar(500) → ${forcado.status} ${JSON.stringify(forcado.corpo)} · limpar() → ${depois.status}`
  })

  await cenario('C4', 'Lançamentos igual à main', async () => {
    const tela = await texto()
    for (const esperado of ['Agosto 2026', '15 lançamentos no mês', 'R$ 45.310,00', 'R$ 91.200,00', 'R$ 45.890,00', 'R$ 50.600,00']) {
      conferir(tela.includes(esperado), `faltou "${esperado}"`)
    }
    return 'Agosto 2026 · 15 lançamentos · saldo R$ 45.310,00 · entradas R$ 91.200,00 · saídas R$ 45.890,00 · pendentes R$ 50.600,00'
  })

  await cenario('C5', 'Orçamento igual à main', async () => {
    await page.getByRole('link', { name: 'Orçamento' }).click()
    await page.getByText('Saúde em Movimento').first().waitFor()
    const tela = await texto()
    for (const projeto of ['Reforço Escolar', 'Futsal Comunitário', 'Inclusão Digital', 'Saúde em Movimento']) {
      conferir(tela.includes(projeto), `faltou o card "${projeto}"`)
    }
    conferir(/37\.000/.test(tela), 'faltou o realizado de 37.000 em Inclusão Digital')
    conferir(/10\.100/.test(tela), 'faltou o planejado de 10.100 em Reforço Escolar')
    return '4 cards · Inclusão Digital com realizado 37.000 · Reforço Escolar com planejado 10.100 (números do protótipo)'
  })

  await cenario('C6', 'Um banco só para as telas', async () => {
    await page.getByRole('link', { name: 'Lançamentos' }).click()
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    const form = page.locator('dialog[open]')
    await form.getByRole('textbox', { name: 'Descrição' }).fill('Rifa beneficente')
    await form.getByRole('textbox', { name: 'Valor R$' }).fill('100000') // o campo monta o valor a partir dos centavos
    await form.getByRole('combobox', { name: 'Status' }).selectOption('Pago')
    await page.waitForTimeout(500)
    await form.getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('16 lançamentos no mês').waitFor()
    let tela = await texto()
    conferir(tela.includes('R$ 92.200,00'), 'entradas pagas não foram para R$ 92.200,00')
    conferir(tela.includes('Rifa beneficente'), 'lançamento novo não apareceu na lista')

    await page.getByRole('link', { name: 'Visão Geral' }).click()
    await page.getByText('Rifa beneficente').first().waitFor()
    tela = await texto()
    conferir(tela.includes('R$ 92.200,00'), 'Visão Geral não refletiu as entradas de R$ 92.200,00')
    await legenda('C6 (meio) · Visão Geral já mostra a entrada criada em Lançamentos: R$ 92.200,00 e "Rifa beneficente" em Últimos lançamentos', true)
    await page.screenshot({ path: `${DIR}/C6-visao-geral.png` })

    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    tela = await texto()
    conferir(!tela.includes('Rifa beneficente'), 'o lançamento sobreviveu ao recarregar')
    return 'criado: 16 itens e entradas R$ 92.200,00 em Lançamentos e na Visão Geral · depois de recarregar: 15 itens (banco em memória volta à semente)'
  })

  await cenario('C7', 'Sem a flag, nada de mock', async () => {
    await page.goto(`${SEM_MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    const estado = await page.evaluate(async () => ({
      registros: (await navigator.serviceWorker.getRegistrations()).length,
      worker: navigator.serviceWorker.controller?.scriptURL ?? null,
      controle: typeof window.__mdcaMock,
    }))
    conferir(estado.registros === 0 && estado.worker === null, `service worker presente: ${JSON.stringify(estado)}`)
    conferir(estado.controle === 'undefined', `__mdcaMock: ${estado.controle}`)
    const tela = await texto()
    conferir(tela.includes('R$ 45.310,00'), 'tela sem o saldo esperado')
    return `npm run dev (porta 5198): service workers registrados: ${estado.registros} · window.__mdcaMock: ${estado.controle} · tela funciona (15 lançamentos, saldo R$ 45.310,00)`
  })

  await page.waitForTimeout(600)
  await page.screencast.stop()
  await semLegenda()

  return JSON.stringify(resultados, null, 1)
}
