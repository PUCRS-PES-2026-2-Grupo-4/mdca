async (page) => {
  const t = page.__e2e('INT-10')
  const { MOCK, SEM_MOCK, conferir, temNaTela, cenario, captura, limparFalhas, zerarRequisicoes, requisicoes, ir } = t
  const API = '/api/financeiro'
  const form = () => page.locator('dialog[open]')
  const dataDoFormulario = async () => {
    await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).click()
    const valor = await form().locator('input[type="date"]').first().inputValue()
    await form().getByRole('button', { name: 'Cancelar' }).click()
    return valor
  }
  const unicas = (urls) => urls.filter((url, indice) => urls.indexOf(url) === indice)

  await page.goto(`${MOCK}/financeiro/pendencias`)
  await page.getByText('7 itens').waitFor()
  await t.gravar()

  await cenario('C1', 'A data vem do backend, antes da busca', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    const relogio = await page.evaluate(() => new Date().toISOString().slice(0, 7))
    conferir(relogio !== '2026-08', `o relógio do navegador deveria estar fora de agosto/2026: ${relogio}`)
    const pedidas = unicas(await requisicoes())
    const hoje = pedidas.indexOf(`${API}/today`)
    const busca = pedidas.indexOf(`${API}/transactions/search?month=2026-08`)
    conferir(hoje >= 0 && busca > hoje, `ordem das requisições: ${pedidas.join(' | ')}`)
    conferir(!pedidas.some((url) => url.includes('/transactions/search') && !url.includes('month=2026-08')), `busca em outro mês: ${pedidas.join(' | ')}`)
    await temNaTela('Agosto 2026')
    return `relógio do navegador em ${relogio} · ${API}/today → depois ${API}/transactions/search?month=2026-08 · seletor em "Agosto 2026" · 15 lançamentos`
  })

  await cenario('C2', 'A Visão Geral usa a mesma data', async () => {
    await zerarRequisicoes()
    await ir('Visão Geral')
    await page.getByText('+ R$ 45.310,00').first().waitFor()
    const pedidas = unicas(await requisicoes())
    conferir(pedidas.includes(`${API}/pages/visao-geral?month=2026-08`), `pedidas: ${pedidas.join(' | ')}`)
    conferir(!pedidas.some((url) => url.endsWith('/today')), `/today não deveria ser pedida de novo: ${pedidas.join(' | ')}`)
    await temNaTela('A partir de 25/08/2026', 'Agosto 2026')
    return `${API}/pages/visao-geral?month=2026-08, sem nova chamada a /today (cache) · "A partir de 25/08/2026"`
  })

  await cenario('C3', 'Novo lançamento sugere a data de hoje', async () => {
    await ir('Lançamentos')
    await page.getByText('15 lançamentos no mês').waitFor()
    const emAgosto = await dataDoFormulario()
    conferir(emAgosto === '2026-08-25', `data sugerida em agosto: ${emAgosto}`)
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByText('3 lançamentos no mês').waitFor()
    const emSetembro = await dataDoFormulario()
    conferir(emSetembro === '2026-09-01', `data sugerida em setembro: ${emSetembro}`)
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form().locator('input[type="date"]').first().waitFor()
    return `"+ Novo lançamento" em agosto sugere ${emAgosto} (hoje) · em setembro sugere ${emSetembro} (início do mês aberto)`
  })

  await cenario('C4', 'Mudar a data do servidor muda as telas', async () => {
    // Entra por uma tela que não pede /today, muda o relógio do mock e só então abre as outras.
    await page.goto(`${MOCK}/financeiro/pendencias`)
    await page.getByText('7 itens').waitFor()
    await page.evaluate(() => window.__mdcaMock.definirHoje('2026-09-10'))
    await zerarRequisicoes()
    await ir('Lançamentos')
    await page.getByText('3 lançamentos no mês').waitFor()
    const pedidas = unicas(await requisicoes())
    conferir(pedidas.includes(`${API}/transactions/search?month=2026-09`), `pedidas: ${pedidas.join(' | ')}`)
    await temNaTela('Setembro 2026')
    const sugerida = await dataDoFormulario()
    conferir(sugerida === '2026-09-10', `data sugerida: ${sugerida}`)
    await captura('C4-lancamentos', 'C4 (meio) · relógio do mock em 10/09/2026 → Lançamentos abre em "Setembro 2026" (month=2026-09) e o novo lançamento sugere 2026-09-10')
    await ir('Visão Geral')
    await page.getByText('A partir de 10/09/2026').waitFor()
    await temNaTela('Setembro 2026')
    return `relógio do mock em 10/09/2026 → Lançamentos em "Setembro 2026" (${API}/transactions/search?month=2026-09) · novo lançamento sugere ${sugerida} · Visão Geral: "Setembro 2026", "A partir de 10/09/2026"`
  })

  await cenario('C5', 'Erro: /today falha na abertura', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos?__falha=GET%20/today%20500`)
    await page.getByText('Não foi possível carregar a data de hoje').waitFor()
    await page.waitForTimeout(1200)
    const pedidas = unicas(await requisicoes())
    conferir(!pedidas.some((url) => url.includes('/transactions/search')), `não deveria buscar sem saber o mês: ${pedidas.join(' | ')}`)
    await temNaTela('Lançamentos', 'Tentar de novo')
    await captura('C5-erro', 'C5 (meio) · ?__falha=GET /today 500 → "Não foi possível carregar a data de hoje", nenhuma busca de lançamentos')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await page.getByText('15 lançamentos no mês').waitFor()
    await temNaTela('Agosto 2026')
    return 'com /today em 500: "Não foi possível carregar a data de hoje" + "Tentar de novo", nenhuma busca de lançamentos · depois de limpar a falha, a nova tentativa abre "Agosto 2026" com 15 lançamentos'
  })

  await cenario('C6', 'Erro: sem mock e sem backend', async () => {
    const telas = [
      ['lancamentos', 'Lançamentos', 'Não foi possível carregar a data de hoje'],
      ['visao-geral', 'Visão Geral', 'Não foi possível carregar a data de hoje'],
      ['pendencias', 'Pendências', 'Não foi possível carregar as pendências'],
      ['orcamento', 'Orçamento', 'Não foi possível carregar os orçamentos'],
    ]
    const vistos = []
    for (const [caminho, titulo, mensagem] of telas) {
      await page.goto(`${SEM_MOCK}/financeiro/${caminho}`)
      await page.getByText(mensagem).waitFor({ timeout: 20000 })
      const mock = await page.evaluate(() => Boolean(window.__mdcaMock))
      conferir(!mock, 'o mock não deveria estar ligado nesta porta')
      await temNaTela(titulo, 'Tentar de novo')
      conferir((await page.locator('.skeleton').count()) === 0, `${titulo}: sobrou esqueleto`)
      await captura(`C6-${caminho}`, `C6 · ${titulo} sem mock e sem backend → "${mensagem}" com "Tentar de novo"`)
      vistos.push(`${titulo}: "${mensagem}"`)
    }
    return `porta 5198, sem mock e sem backend · ${vistos.join(' · ')} · todas com "Tentar de novo", nenhuma em branco ou em esqueleto`
  })

  await cenario('C7', 'Erro: projetos fora do ar', async () => {
    await page.goto(`${MOCK}/financeiro/orcamento?__falha=GET%20/projects%20500`)
    await page.locator('.card').nth(3).waitFor()
    await page.getByText('Não foi possível carregar os projetos').waitFor()
    conferir(await page.getByRole('button', { name: '+ Novo orçamento' }).isDisabled(), '"+ Novo orçamento" deveria estar desabilitado')
    await captura('C7-orcamento', 'C7 (meio) · GET /projects → 500 em Orçamento: aviso com "Tentar de novo", cards na tela, "+ Novo orçamento" desabilitado')
    await ir('Pendências')
    await page.getByText('7 itens').waitFor()
    await page.getByText('Não foi possível carregar os projetos do filtro').waitFor()
    const antes = await page.locator('select[name="projeto"] option').count()
    conferir(antes === 1, `opções do filtro com a falha: ${antes}`)
    await captura('C7-pendencias', 'C7 (meio) · GET /projects → 500 em Pendências: aviso com "Tentar de novo", lista na tela, filtro só com "Todos os projetos"')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    // Na nova tentativa o aviso some na hora; as opções chegam quando a resposta vem.
    await page.locator('select[name="projeto"] option').nth(5).waitFor({ state: 'attached' })
    conferir((await page.getByText('Não foi possível carregar os projetos do filtro').count()) === 0, 'o aviso deveria sumir em Pendências')
    const depois = await page.locator('select[name="projeto"] option').count()
    conferir(depois === 6, `opções do filtro depois da nova tentativa: ${depois}`)
    await ir('Orçamento')
    await page.getByRole('button', { name: '+ Novo orçamento' }).and(page.locator(':enabled')).waitFor()
    conferir((await page.getByText('Não foi possível carregar os projetos').count()) === 0, 'o aviso deveria sumir')
    return 'com /projects em 500: Orçamento e Pendências avisam "Não foi possível carregar os projetos…" com "Tentar de novo" (cards e lista na tela) · depois de limpar a falha: filtro com 5 projetos + "Todos" e "+ Novo orçamento" habilitado'
  })

  return t.terminar()
}
