async (page) => {
  const t = page.__e2e('INT-06')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha } = t
  const API = '/api/financeiro'
  const pedidos = async (trecho) => (await requisicoes()).filter((url) => url.includes(trecho))
  const cards = () => page.locator('.card')
  const card = (...trechos) => trechos.reduce((achados, trecho) => achados.filter({ hasText: trecho }), cards()).first()
  const textoDo = async (alvo) => (await alvo.innerText()).replace(/ /g, ' ').replace(/\s+/g, ' ')
  const form = () => page.locator('dialog[open]')
  const preencher = async ({ projeto, valor, periodo }) => {
    if (projeto) await form().locator('select[name="projetoId"]').selectOption({ label: projeto })
    await form().locator('input[name="valorTotal"]').fill(valor)
    if (periodo) await form().locator('select[name="periodo"]').selectOption({ label: periodo })
  }
  // Recarregar a página zera o banco do mock.
  const doZero = async () => {
    await page.goto(`${MOCK}/financeiro/orcamento`)
    await cards().nth(3).waitFor()
    await page.getByRole('button', { name: '+ Novo orçamento' }).and(page.locator(':enabled')).waitFor()
    await zerarRequisicoes()
  }

  await page.goto(`${MOCK}/financeiro/lancamentos`)
  await page.getByText('15 lançamentos no mês').waitFor()
  await zerarRequisicoes()
  await t.gravar()

  await cenario('C1', 'Cards derivados dos lançamentos', async () => {
    await ir('Orçamento')
    await cards().nth(3).waitFor()
    const buscas = [...new Set(await pedidos('/budgets'))]
    conferir(buscas.join() === `${API}/budgets/search`, `buscas: ${buscas.join(' | ')}`)
    conferir((await cards().count()) === 4, `cards: ${await cards().count()}`)
    const tela = await temNaTela('Agosto 2026', 'Reforço Escolar', 'Futsal Comunitário', 'Saúde em Movimento')
    conferir(!tela.includes('Atenção') && !tela.includes('37.000'), 'ainda aparece o número fixo ou o selo do protótipo')
    const inclusao = await textoDo(card('Inclusão Digital'))
    conferir(inclusao.includes('R$ 28.500 Realizado') && inclusao.includes('R$ 11.500 Disponível'), `card: ${inclusao}`)
    return `${buscas[0]} (uma chamada) → "Agosto 2026" · 4 cards · Inclusão Digital: realizado R$ 28.500, disponível R$ 11.500, sem "Atenção"`
  })

  await cenario('C2', 'Editar muda o alerta, aqui e na Visão Geral', async () => {
    await doZero()
    await card('Inclusão Digital').getByTitle('Editar orçamento').click()
    await preencher({ valor: '20000' })
    await form().getByRole('button', { name: 'Salvar Orçamento' }).click()
    await page.getByText('Orçamento atualizado.').waitFor()
    const escritas = (await pedidos('/budgets/')).filter((url) => !url.includes('/search'))
    conferir(escritas.join() === `${API}/budgets/3`, `escritas: ${escritas}`)
    const inclusao = await textoDo(card('Inclusão Digital'))
    conferir(inclusao.includes('Atenção') && inclusao.includes('Orçamento fixo: R$ 20.000 · Mensal') && inclusao.includes('-R$ 8.500 Disponível'), `card: ${inclusao}`)
    await captura('C2-card', 'C2 (meio) · PUT /budgets/3 → Inclusão Digital com limite R$ 20.000, selo "Atenção" e disponível -R$ 8.500')
    await ir('Visão Geral')
    await page.getByText('143%').waitFor()
    await temNaTela('R$ 28.500,00 de R$ 20.000,00 · 143%')
    return `PUT ${escritas[0]} → toast "Orçamento atualizado." · card com "Atenção", limite R$ 20.000 e disponível -R$ 8.500 · Visão Geral: "R$ 28.500,00 de R$ 20.000,00 · 143%"`
  })

  await cenario('C3', 'Criar com outro período', async () => {
    await doZero()
    await page.getByRole('button', { name: '+ Novo orçamento' }).click()
    await preencher({ projeto: 'Reforço Escolar', valor: '120000', periodo: 'Anual' })
    await form().getByRole('button', { name: 'Salvar Orçamento' }).click()
    await page.getByText('Orçamento criado.').waitFor()
    await cards().nth(4).waitFor()
    const escritas = (await pedidos('/budgets')).filter((url) => !url.includes('/search'))
    conferir(escritas.join() === `${API}/budgets`, `escritas: ${escritas}`)
    const anual = await textoDo(card('Reforço Escolar', 'Anual'))
    const mensal = await textoDo(card('Reforço Escolar', 'Mensal'))
    conferir(anual.includes('Orçamento fixo: R$ 120.000 · Anual') && anual.includes('+R$ 73.000') && anual.includes('R$ 10.100 Planejado'), `anual: ${anual}`)
    conferir(mensal.includes('+R$ 48.000') && mensal.includes('R$ 5.600 Planejado'), `mensal: ${mensal}`)
    await card('Reforço Escolar', 'Anual').scrollIntoViewIfNeeded()
    return `POST ${escritas[0]} → toast "Orçamento criado." · 5 cards · anual: receitas +R$ 73.000, planejado R$ 10.100 · mensal: +R$ 48.000 e R$ 5.600`
  })

  await cenario('C4', 'Erro natural: orçamento duplicado', async () => {
    await doZero()
    await page.getByRole('button', { name: '+ Novo orçamento' }).click()
    await preencher({ projeto: 'Reforço Escolar', valor: '1000', periodo: 'Mensal' })
    await form().getByRole('button', { name: 'Salvar Orçamento' }).click()
    await form().getByText('Reforço Escolar já tem um orçamento mensal.').waitFor()
    const status = await page.evaluate(() =>
      performance.getEntriesByType('resource').filter((entrada) => entrada.name.endsWith('/budgets')).map((entrada) => entrada.responseStatus).join(),
    )
    conferir(status === '409', `status do POST: ${status}`)
    conferir((await form().locator('input[name="valorTotal"]').inputValue()) === '1000', 'o valor digitado deveria continuar no campo')
    conferir((await form().locator('select[name="projetoId"]').inputValue()) === '1', 'o projeto escolhido deveria continuar no campo')
    conferir((await cards().count()) === 4, 'não deveria criar card')
    await captura('C4-erro', 'C4 (meio) · POST /budgets → 409: mensagem do backend dentro do formulário, que continua aberto com os dados')
    await form().getByRole('button', { name: 'Cancelar' }).click()
    await page.getByRole('button', { name: '+ Novo orçamento' }).click()
    await form().locator('input[name="valorTotal"]').waitFor()
    conferir((await form().getByText('já tem um orçamento').count()) === 0, 'o erro antigo não deveria reaparecer')
    return 'POST /api/financeiro/budgets → 409 · "Reforço Escolar já tem um orçamento mensal." dentro do formulário, com projeto e valor mantidos · 4 cards · ao reabrir, sem o erro'
  })

  await cenario('C5', 'Excluir', async () => {
    await doZero()
    await card('Saúde em Movimento').getByTitle('Excluir orçamento').click()
    await form().getByRole('button', { name: 'Sim, excluir' }).click()
    await page.getByText('Orçamento excluído.').waitFor()
    const escritas = (await pedidos('/budgets/')).filter((url) => !url.includes('/search'))
    conferir(escritas.join() === `${API}/budgets/4`, `escritas: ${escritas}`)
    conferir((await cards().count()) === 3, `cards: ${await cards().count()}`)
    const tela = await t.texto()
    conferir(!tela.replace('Orçamento excluído.', '').includes('Saúde em Movimento'), 'o card deveria sumir')
    return `DELETE ${escritas[0]} → toast "Orçamento excluído." · 3 cards, sem Saúde em Movimento`
  })

  await cenario('C6', 'Lançamento pago mexe no card', async () => {
    await doZero()
    const antes = await textoDo(card('Futsal Comunitário'))
    conferir(antes.includes('R$ 0 Realizado') && antes.includes('R$ 3.200 Planejado'), `antes: ${antes}`)
    await ir('Pendências')
    await page.getByText('7 itens').waitFor()
    await linha('Uniformes — Futsal').getByRole('button', { name: 'Marcar como pago' }).click()
    await page.getByText('Pagamento registrado.').waitFor()
    await ir('Orçamento')
    await cards().nth(3).waitFor()
    await page.getByText('R$ 26.800').waitFor()
    const depois = await textoDo(card('Futsal Comunitário'))
    conferir(depois.includes('R$ 3.200 Realizado') && depois.includes('R$ 0 Planejado') && depois.includes('R$ 26.800 Disponível'), `depois: ${depois}`)
    return 'Futsal Comunitário: antes realizado R$ 0 / planejado R$ 3.200 · paga "Uniformes — Futsal" em Pendências → realizado R$ 3.200 · planejado R$ 0 · disponível R$ 26.800'
  })

  await cenario('C7', 'Erro: excluir falha', async () => {
    await doZero()
    await falhar('DELETE', '/budgets/4', 500, 'banco de dados indisponível')
    await card('Saúde em Movimento').getByTitle('Excluir orçamento').click()
    await form().getByRole('button', { name: 'Sim, excluir' }).click()
    await form().getByRole('alert').filter({ hasText: 'banco de dados indisponível' }).waitFor()
    await limparFalhas()
    conferir(await form().getByRole('button', { name: 'Sim, excluir' }).isEnabled(), 'o botão deveria voltar para tentar de novo')
    conferir((await cards().count()) === 4, `cards: ${await cards().count()}`)
    conferir(!(await t.texto()).includes('Orçamento excluído.'), 'não deveria haver toast de sucesso')
    await captura('C7-erro', 'C7 (meio) · DELETE /budgets/4 → 500: mensagem do backend dentro do diálogo, que continua aberto')
    await form().getByRole('button', { name: 'Cancelar' }).click()
    await card('Saúde em Movimento').getByTitle('Excluir orçamento').click()
    await form().getByRole('button', { name: 'Sim, excluir' }).waitFor()
    conferir((await form().getByRole('alert').count()) === 0, 'o erro antigo não deveria reaparecer')
    return '500 → "banco de dados indisponível" dentro do diálogo de exclusão, que continua aberto com o botão habilitado · 4 cards · ao reabrir, sem o erro'
  })

  await cenario('C8', 'Erro: busca fora do ar', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    await falhar('GET', '/budgets/search', 500, 'banco de dados indisponível')
    await ir('Orçamento')
    await page.getByText('Não foi possível carregar os orçamentos').waitFor()
    await temNaTela('banco de dados indisponível', 'Tentar de novo')
    conferir((await cards().count()) === 0, 'não deveria haver card')
    await captura('C8-erro', 'C8 (meio) · GET /budgets/search → 500: ErrorState com a mensagem do backend no lugar dos cards')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await cards().nth(3).waitFor()
    await temNaTela('Agosto 2026', 'Inclusão Digital')
    return 'com 500: "Não foi possível carregar os orçamentos" + "banco de dados indisponível", nenhum card · depois de limpar a falha, "Tentar de novo" traz os 4 cards'
  })

  return t.terminar()
}
