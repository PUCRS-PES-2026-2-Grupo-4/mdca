async (page) => {
  const t = page.__e2e('INT-04')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir } = t
  const BUSCA = '/api/financeiro/transactions/pending/search'
  const buscas = async () => [...new Set((await requisicoes()).filter((url) => url.startsWith(BUSCA)))]
  const periodo = (valor) => page.locator('select[name="periodo"]').selectOption({ label: valor })
  const projeto = (valor) => page.locator('select[name="projeto"]').selectOption({ label: valor })
  // Cada cenário parte da semente: recarregar a página zera o banco do mock.
  const doZero = async () => {
    await page.goto(`${MOCK}/financeiro/pendencias`)
    await page.getByText('7 itens').waitFor()
    await zerarRequisicoes()
  }
  const SALDOS = ['+ R$ 35.510,00', '+ R$ 4.520,00']

  await page.goto(`${MOCK}/financeiro/lancamentos`)
  await page.getByText('15 lançamentos no mês').waitFor()
  await zerarRequisicoes()
  await t.gravar()

  await cenario('C1', 'Padrão: 30 dias', async () => {
    await ir('Pendências')
    await page.getByText('7 itens').waitFor()
    const pedidas = await buscas()
    const resumo = (await requisicoes()).filter((url) => url.includes('/pages/'))
    conferir(pedidas.join() === `${BUSCA}?period=30d`, `buscas: ${pedidas.join(' | ')}`)
    conferir(resumo.length === 0, `não deveria pedir o resumo da Visão Geral: ${resumo.join(' | ')}`)
    const tela = await temNaTela('Agosto 2026', '+ R$ 35.510,00', '+ R$ 16.000,00', '− R$ 45.800,00', '+ R$ 4.520,00', 'venceu em 05/08/2026', 'vence em 26/08/2026')
    conferir(tela.indexOf('ATRASADAS') > 0 && tela.indexOf('ATRASADAS') < tela.indexOf('Oficina de teatro'), 'ATRASADAS deveria vir primeiro')
    const atrasadas = await page.locator('section[aria-label="ATRASADAS"]').innerText()
    conferir(atrasadas.includes('Folha de pagamento — Agosto') && atrasadas.includes('Doação — Instituto Horizonte'), `grupo ATRASADAS: ${atrasadas}`)
    return `${pedidas[0]} (única chamada de dados da tela) → 7 itens · ATRASADAS primeiro · saldo atual + R$ 35.510,00 · a receber + R$ 16.000,00 · a pagar − R$ 45.800,00 · projetado + R$ 4.520,00`
  })

  await cenario('C2', 'Período recorta lista e "a receber/a pagar"', async () => {
    await doZero()
    await periodo('Atrasadas')
    await page.getByText('2 itens').waitFor()
    const pedida = (await buscas()).at(-1)
    conferir(pedida === `${BUSCA}?period=atrasadas`, `pedida: ${pedida}`)
    await temNaTela('+ R$ 8.000,00', '− R$ 32.000,00', ...SALDOS)
    return `${pedida} → 2 itens · a receber + R$ 8.000,00 · a pagar − R$ 32.000,00 · saldo atual (+ R$ 35.510,00) e projetado (+ R$ 4.520,00) iguais`
  })

  await cenario('C3', 'Período sem nada', async () => {
    await doZero()
    await periodo('Hoje')
    await page.getByText('Nenhuma pendência para os filtros selecionados.').waitFor()
    const pedida = (await buscas()).at(-1)
    conferir(pedida === `${BUSCA}?period=hoje`, `pedida: ${pedida}`)
    await temNaTela('0 itens', ...SALDOS)
    const cards = (await page.locator('.stat-value').allInnerTexts()).map((valor) => valor.replace(/\u00a0/g, ' ').trim())
    conferir(cards[1] === 'R$ 0,00' && cards[2] === 'R$ 0,00', `cards: ${cards.join(' | ')}`)
    return `${pedida} → 0 itens · "Nenhuma pendência para os filtros selecionados." · a receber e a pagar em R$ 0,00 (sem sinal) · saldos iguais`
  })

  await cenario('C4', 'Todas', async () => {
    await doZero()
    await periodo('Todas')
    await page.getByText('8 itens').waitFor()
    const pedida = (await buscas()).at(-1)
    conferir(pedida === `${BUSCA}?period=todas`, `pedida: ${pedida}`)
    await temNaTela('Material escolar Q4', 'vence em 25/09/2026', '− R$ 50.300,00', '+ R$ 16.000,00', ...SALDOS)
    await page.getByText('Material escolar Q4').scrollIntoViewIfNeeded()
    return `${pedida} → 8 itens · entra "Material escolar Q4" (vence em 25/09/2026) · a pagar − R$ 50.300,00`
  })

  await cenario('C5', 'Projeto recorta tudo', async () => {
    await doZero()
    await periodo('Todas')
    await page.getByText('8 itens').waitFor()
    await zerarRequisicoes()
    await projeto('Reforço Escolar')
    await page.getByText('3 itens').waitFor()
    const pedida = (await buscas()).at(-1)
    conferir(pedida === `${BUSCA}?period=todas&projectId=1`, `pedida: ${pedida}`)
    const tela = await temNaTela('+ R$ 73.000,00', '+ R$ 90.400,00', '+ R$ 8.000,00', '− R$ 10.100,00', 'Material didático Q3', 'Material escolar Q4')
    conferir(!tela.includes('Folha de pagamento') && !tela.includes('Uniformes'), 'sobrou pendência de outro projeto')
    const itens = await page.locator('main li, li.list-row').allInnerTexts()
    conferir(itens.filter((item) => item.includes('Pendente')).every((item) => item.includes('Reforço Escolar')), 'há item de outro projeto')
    return `${pedida} → 3 itens, todos do Reforço Escolar · saldo atual + R$ 73.000,00 · projetado + R$ 90.400,00 · a pagar − R$ 10.100,00`
  })

  await cenario('C6', 'Gráfico vem da API', async () => {
    await doZero()
    const grafico = page.locator('svg').filter({ hasText: '+30d' }).first()
    await grafico.scrollIntoViewIfNeeded()
    const eixo = (await grafico.locator('text').allTextContents()).map((rotulo) => rotulo.trim())
    for (const marco of ['Atrasadas', 'Hoje', '+7d', '+14d', '+30d']) conferir(eixo.includes(marco), `marco ausente: ${marco} em ${eixo.join(', ')}`)
    const resposta = await page.evaluate(() => fetch('/api/financeiro/transactions/pending/search?period=30d').then((r) => r.json()))
    const pontos = resposta.projection.map((ponto) => `${ponto.milestone} ${ponto.balance}`).join(' · ')
    conferir(pontos === 'atrasadas 11510.00 · hoje 35510.00 · +7d 22910.00 · +14d 110.00 · +30d 4520.00', `projection: ${pontos}`)
    // O gráfico mostra o valor do ponto ao passar o mouse.
    const caixa = await grafico.boundingBox()
    await page.mouse.move(caixa.x + caixa.width * 0.3, caixa.y + caixa.height * 0.5)
    await page.waitForTimeout(300)
    const tela = await t.texto()
    conferir(!tela.includes('38.410') && !tela.includes('22.820'), 'ainda aparece valor fixo do protótipo')
    return `eixo: ${eixo.filter((rotulo) => /^(Atrasadas|Hoje|\+\d+d)$/.test(rotulo)).join(' · ')} · projection da API: ${pontos} · nenhum valor fixo de antes (38.410 / 22.820)`
  })

  await cenario('C7', 'Erro: busca fora do ar', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    await zerarRequisicoes()
    await falhar('GET', '/transactions/pending/search', 500, 'banco de dados indisponível')
    await ir('Pendências')
    await page.getByText('Não foi possível carregar as pendências').waitFor()
    await page.waitForTimeout(1500)
    // Em desenvolvimento o StrictMode monta a tela duas vezes e a 1ª requisição é abortada;
    // conta só as que o servidor respondeu.
    const respondidas = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entrada) => entrada.name.includes('/pending/search') && entrada.responseStatus === 500).length,
    )
    conferir(respondidas === 1, `esperava 1 resposta 500, foram ${respondidas}`)
    const tela = await temNaTela('banco de dados indisponível', 'Tentar de novo')
    conferir(!/R\$ \d/.test(tela), 'não deveria haver valor em dinheiro na tela de erro')
    await captura('C7-erro', 'C7 (meio) · GET /transactions/pending/search → 500: ErrorState com a mensagem do backend, nenhum número na tela, uma resposta 500 só')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await page.getByText('7 itens').waitFor()
    await temNaTela('+ R$ 35.510,00', 'Folha de pagamento — Agosto')
    return 'com 500: "Não foi possível carregar as pendências" + "banco de dados indisponível", nenhum número na tela, uma resposta 500 só (sem nova tentativa) · depois de limpar a falha, "Tentar de novo" traz os 7 itens'
  })

  return t.terminar()
}
