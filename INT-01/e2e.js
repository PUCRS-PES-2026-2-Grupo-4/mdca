async (page) => {
  const t = page.__e2e('INT-01')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir } = t
  const API = '/api/financeiro'
  const RESUMO = `${API}/pages/visao-geral`
  const pedidos = async (trecho) => (await requisicoes()).filter((url) => url.includes(trecho))
  const unicos = (urls) => [...new Set(urls)]
  // Cada cenário parte da semente: recarregar a página zera o banco do mock.
  const lancamentosDoZero = async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).waitFor()
    await zerarRequisicoes()
  }
  const visaoGeralDoZero = async () => {
    await page.goto(`${MOCK}/financeiro/visao-geral`)
    await page.getByText('+ R$ 45.310,00').first().waitFor()
    await zerarRequisicoes()
  }

  await lancamentosDoZero()
  await t.gravar()

  await cenario('C1', 'Uma chamada traz a tela inteira', async () => {
    await ir('Visão Geral')
    await page.getByText('+ R$ 45.310,00').first().waitFor()
    const resumos = unicos(await pedidos('/pages/'))
    const buscas = await pedidos('/transactions')
    conferir(resumos.join() === `${RESUMO}?month=2026-08`, `resumos: ${resumos.join(' | ')}`)
    conferir(buscas.length === 0, `a tela não deveria buscar lançamentos: ${buscas.join(' | ')}`)
    await temNaTela(
      'Agosto 2026',
      'R$ 91.200,00',
      'R$ 45.890,00',
      'R$ 50.600,00',
      'R$ 4.520,00',
      '7 lançamentos recorrentes ativos',
      'Contrato Dev — Sprint 14',
      'Folha de pagamento — Agosto',
      'Pessoal',
      'Patrocínio',
    )
    return `${resumos[0]} (única chamada de dados da tela) → entradas R$ 91.200,00 · saídas R$ 45.890,00 · saldo + R$ 45.310,00 · planejado R$ 50.600,00 · projetado 30d R$ 4.520,00 · 7 recorrentes ativos`
  })

  await cenario('C2', 'Mês negativo', async () => {
    await visaoGeralDoZero()
    await page.getByRole('button', { name: 'Mês anterior' }).click()
    await page.getByText('− R$ 9.800,00').first().waitFor()
    const pedida = (await pedidos('/pages/')).at(-1)
    conferir(pedida === `${RESUMO}?month=2026-07`, `pedida: ${pedida}`)
    await temNaTela('Julho 2026', 'R$ 25.000,00', 'R$ 34.800,00')
    const classe = await page.getByText('− R$ 9.800,00').first().getAttribute('class')
    conferir(/text-error/.test(classe), `tom do saldo: ${classe}`)
    return `${pedida} → Julho 2026 · saldo − R$ 9.800,00 em tom de erro (text-error) · entradas R$ 25.000,00 · saídas R$ 34.800,00`
  })

  await cenario('C3', 'Mês só com planejado', async () => {
    await visaoGeralDoZero()
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByText('Sem despesas no mês.').waitFor()
    const pedida = (await pedidos('/pages/')).at(-1)
    conferir(pedida === `${RESUMO}?month=2026-09`, `pedida: ${pedida}`)
    await temNaTela('Setembro 2026', 'Sem receitas no mês.', 'R$ 15.700,00', 'R$ 4.520,00')
    return `${pedida} → Setembro 2026 · "Sem despesas no mês." e "Sem receitas no mês." · planejado R$ 15.700,00 · projetado 30d segue R$ 4.520,00 (relativo a hoje)`
  })

  await cenario('C4', 'Resultado por projeto', async () => {
    await visaoGeralDoZero()
    const total = (await page.locator('table tr', { hasText: 'Total' }).last().innerText()).replace(/\s+/g, ' ')
    for (const valor of ['R$ 91.200,00', 'R$ 45.890,00', '+ R$ 45.310,00', 'R$ 50.600,00'])
      conferir(total.includes(valor), `linha Total sem ${valor}: ${total}`)
    await page.locator('table').scrollIntoViewIfNeeded()
    await captura('C4-tabela', `C4 (meio) · linha Total: ${total}`)
    await page.locator('table tr', { hasText: 'Geral' }).first().click()
    await page.getByText('lançamentos no filtro atual').waitFor()
    conferir(page.url().includes('projetoId=5'), `URL: ${page.url()}`)
    const busca = (await pedidos('/transactions/search')).at(-1)
    conferir(busca === `${API}/transactions/search?month=2026-08&projectId=5`, `busca: ${busca}`)
    return `linha Total: R$ 91.200,00 / R$ 45.890,00 / + R$ 45.310,00 / R$ 50.600,00 · clique em "Geral" → URL com projetoId=5 e ${busca}`
  })

  await cenario('C5', 'Escrita em outra tela reflete aqui', async () => {
    await lancamentosDoZero()
    const form = page.locator('dialog[open]')
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form.getByRole('textbox', { name: 'Descrição' }).fill('Rifa beneficente')
    await form.getByRole('textbox', { name: 'Valor R$' }).fill('100000')
    await form.getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Pago' })
    await form.getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento criado.').waitFor()
    await page.getByText('16 lançamentos no mês').waitFor()
    await zerarRequisicoes()
    await ir('Visão Geral')
    await page.getByText('+ R$ 46.310,00').first().waitFor()
    const resumos = unicos(await pedidos('/pages/'))
    conferir(resumos.join() === `${RESUMO}?month=2026-08`, `resumos: ${resumos.join(' | ')}`)
    const tela = await temNaTela('R$ 92.200,00', 'Rifa beneficente')
    const ultimos = tela.slice(tela.search(/Últimos lançamentos/i))
    conferir(ultimos.indexOf('Rifa beneficente') < ultimos.indexOf('Contrato Dev'), '"Rifa beneficente" deveria ser o primeiro dos últimos')
    return `criada "Rifa beneficente" (entrada paga, R$ 1.000,00) em Lançamentos → ${resumos[0]} de novo · entradas R$ 92.200,00 · saldo + R$ 46.310,00 · "Rifa beneficente" no topo dos últimos`
  })

  await cenario('C6', 'Erro: resumo fora do ar', async () => {
    await lancamentosDoZero()
    await falhar('GET', '/pages/visao-geral', 500, 'banco de dados indisponível')
    await ir('Visão Geral')
    await page.getByText('Não foi possível carregar a visão geral').waitFor()
    await page.waitForTimeout(1500)
    // Em desenvolvimento o StrictMode monta a tela duas vezes e a 1ª requisição é abortada;
    // conta só as que o servidor respondeu.
    const respondidas = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entrada) => entrada.name.includes('/pages/visao-geral') && entrada.responseStatus === 500).length,
    )
    conferir(respondidas === 1, `esperava 1 resposta 500, foram ${respondidas}`)
    await temNaTela('banco de dados indisponível', 'Tentar de novo', 'Agosto 2026')
    conferir((await page.locator('.skeleton').count()) === 0, 'não deveria sobrar esqueleto na tela de erro')
    await captura('C6-erro', 'C6 (meio) · GET /pages/visao-geral → 500: ErrorState com a mensagem do backend, sem esqueletos, uma resposta 500 só (sem nova tentativa)')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await page.getByText('+ R$ 45.310,00').first().waitFor()
    await temNaTela('R$ 91.200,00', 'R$ 45.890,00')
    return 'com 500: "Não foi possível carregar a visão geral" + "banco de dados indisponível", nenhum esqueleto, uma resposta 500 só (sem nova tentativa) · depois de limpar a falha, "Tentar de novo" traz agosto (saldo + R$ 45.310,00)'
  })

  return t.terminar()
}
