async (page) => {
  const t = page.__e2e('INT-02')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, menu } = t
  const BUSCA = '/api/financeiro/transactions/search'
  const buscas = async () => [...new Set((await requisicoes()).filter((url) => url.startsWith(BUSCA)))]
  const ultimaBusca = async () => (await buscas()).at(-1) ?? ''

  await page.goto(`${MOCK}/financeiro/visao-geral`)
  await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
  await t.gravar()

  await cenario('C1', 'Uma chamada traz lista e cards', async () => {
    await zerarRequisicoes()
    await ir('Lançamentos')
    await page.getByText('15 lançamentos no mês').waitFor()
    const pedidas = await buscas()
    conferir(pedidas.length === 1 && pedidas[0] === `${BUSCA}?month=2026-08`, `buscas: ${pedidas.join(' | ')}`)
    await temNaTela('Saldo do mês', 'R$ 45.310,00', 'R$ 91.200,00', 'R$ 45.890,00', 'R$ 50.600,00')
    return `${pedidas[0]} → 15 lançamentos · saldo R$ 45.310,00 · entradas R$ 91.200,00 · saídas R$ 45.890,00 · pendentes R$ 50.600,00`
  })

  await cenario('C2', 'Busca por descrição no backend, sem acento', async () => {
    await zerarRequisicoes()
    await page.getByRole('searchbox').fill('doacao')
    await page.getByText('3 lançamentos no filtro atual').waitFor()
    const pedida = await ultimaBusca()
    conferir(pedida === `${BUSCA}?month=2026-08&search=doacao`, pedida)
    await temNaTela('Saldo filtrado', 'R$ 16.200,00', 'R$ 8.000,00', 'Doação mensal — Parceiro A', 'Doação — Instituto Horizonte', 'Doação semanal — Igreja São José')
    await page.getByRole('button', { name: 'Limpar' }).first().click()
    await page.getByText('15 lançamentos no mês').waitFor()
    return `${pedida} → 3 lançamentos (as três "Doação…") · "Saldo filtrado" · entradas R$ 16.200,00 · pendentes R$ 8.000,00`
  })

  await cenario('C3', 'Filtro de tipo muda os cards', async () => {
    await zerarRequisicoes()
    await menu('Tipo').marcar('Entrada')
    await page.getByText('6 lançamentos no filtro atual').waitFor()
    const pedida = await ultimaBusca()
    conferir(pedida === `${BUSCA}?month=2026-08&type=entrada`, pedida)
    await temNaTela('R$ 91.200,00', 'R$ 0,00', 'R$ 8.000,00')
    await page.getByRole('button', { name: 'Limpar' }).first().click()
    await page.getByText('15 lançamentos no mês').waitFor()
    return `${pedida} → 6 lançamentos · entradas R$ 91.200,00 · saídas R$ 0,00 · pendentes R$ 8.000,00`
  })

  await cenario('C4', 'Filtro de status', async () => {
    await zerarRequisicoes()
    await menu('Status').marcar('Cancelado')
    await page.getByText('1 lançamento no filtro atual').waitFor()
    const pedida = await ultimaBusca()
    conferir(pedida === `${BUSCA}?month=2026-08&status=cancelado`, pedida)
    await temNaTela('Campanha de captação', 'Campanha adiada para setembro')
    await page.getByRole('button', { name: 'Limpar' }).first().click()
    await page.getByText('15 lançamentos no mês').waitFor()
    return `${pedida} → 1 lançamento: "Campanha de captação", motivo "Campanha adiada para setembro"`
  })

  await cenario('C5', 'Troca de mês', async () => {
    await zerarRequisicoes()
    await page.getByRole('button', { name: 'Mês anterior' }).click()
    await page.getByText('3 lançamentos no mês').waitFor()
    const pedida = await ultimaBusca()
    conferir(pedida === `${BUSCA}?month=2026-07`, pedida)
    await temNaTela('Julho 2026', '-R$ 9.800,00', 'R$ 25.000,00', 'R$ 34.800,00')
    const saldo = page.getByText('-R$ 9.800,00')
    const classe = await saldo.evaluate((no) => (no.closest('[class*="error"]') ? 'erro' : no.className))
    conferir(/erro|error/.test(classe), `tom do saldo: ${classe}`)
    return `${pedida} → Julho 2026 · 3 lançamentos · saldo -R$ 9.800,00 em tom de erro · entradas R$ 25.000,00 · saídas R$ 34.800,00`
  })

  await cenario('C6', 'Chegando da Visão Geral já filtrado', async () => {
    await ir('Visão Geral')
    await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
    await zerarRequisicoes()
    await page.locator('table tr', { hasText: 'Reforço Escolar' }).first().click()
    await page.getByText('4 lançamentos no filtro atual').waitFor()
    const pedida = await ultimaBusca()
    conferir(pedida === `${BUSCA}?month=2026-08&projectId=1`, pedida)
    await temNaTela('R$ 48.000,00', 'R$ 5.600,00')
    return `clique em "Reforço Escolar" na Visão Geral → ${pedida} · 4 lançamentos · entradas R$ 48.000,00`
  })

  await cenario('C7', 'Erro: busca fora do ar', async () => {
    await falhar('GET', '/transactions/search', 500, 'banco de dados indisponível')
    await zerarRequisicoes()
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByText('Não foi possível carregar os lançamentos').waitFor()
    await page.waitForTimeout(1500)
    const pedidas = (await requisicoes()).filter((url) => url.startsWith(BUSCA))
    conferir(pedidas.length === 1, `esperava 1 requisição, foram ${pedidas.length}`)
    await temNaTela('banco de dados indisponível', 'Tentar de novo', 'Setembro 2026')
    const cards = await page.locator('main, #root').first().innerText()
    conferir((cards.match(/—/g) ?? []).length >= 4, 'os cards deveriam mostrar "—"')
    await captura('C7-erro', 'C7 (meio) · GET /transactions/search → 500: ErrorState com a mensagem do backend, cards em "—", 1 requisição (sem nova tentativa)')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await page.getByText('2 lançamentos no filtro atual').waitFor()
    await temNaTela('R$ 12.500,00', 'Material escolar Q4')
    return 'com 500: "Não foi possível carregar os lançamentos" + "banco de dados indisponível", cards em "—", 1 requisição · depois de limpar a falha, "Tentar de novo" traz setembro (2 lançamentos do Reforço Escolar, pendentes R$ 12.500,00)'
  })

  return t.terminar()
}
