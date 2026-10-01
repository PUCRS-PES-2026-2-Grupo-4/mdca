async (page) => {
  const t = page.__e2e('INT-00')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha } = t
  const ROTA = '/financeiro/rota-que-nao-existe'

  // Chama o cliente HTTP do próprio app (o mesmo módulo que as telas vão usar).
  const chamar = (opcoes) =>
    page.evaluate(async ([rota, opcoes]) => {
      const { api, ApiError } = await import('/src/api/client/index.ts')
      try {
        return { ok: true, dado: await api.get(rota, opcoes) }
      } catch (erro) {
        return { ok: false, eApiError: erro instanceof ApiError, status: erro.status, mensagem: erro.message }
      }
    }, [ROTA, opcoes])

  // A mesma chamada, mas por uma query do queryClient do app (com a política de novas tentativas dele).
  const consultar = () =>
    page.evaluate(async (rota) => {
      const { api, ApiError } = await import('/src/api/client/index.ts')
      const { queryClient } = await import('/src/api/client/query-client.ts')
      try {
        await queryClient.fetchQuery({ queryKey: ['e2e', Math.random()], queryFn: () => api.get(rota) })
        return { ok: true }
      } catch (erro) {
        return { ok: false, eApiError: erro instanceof ApiError, status: erro.status, mensagem: erro.message }
      }
    }, ROTA)

  const avisosDeKey = []
  page.on('console', (mensagem) => {
    if (/same key|unique "key"/i.test(mensagem.text())) avisosDeKey.push(mensagem.text())
  })

  await page.goto(`${MOCK}/financeiro/lancamentos`)
  await page.getByText('15 lançamentos no mês').waitFor()
  await t.gravar()

  await cenario('C1', 'Cliente fala com a API pelo caminho real', async () => {
    await zerarRequisicoes()
    const resposta = await chamar()
    conferir(!resposta.ok && resposta.eApiError, `não rejeitou com ApiError: ${JSON.stringify(resposta)}`)
    conferir(resposta.status === 501, `status ${resposta.status}`)
    conferir(resposta.mensagem === 'Rota não implementada no mock: GET /rota-que-nao-existe', resposta.mensagem)
    const pedidas = await requisicoes()
    conferir(pedidas.length === 1 && pedidas[0] === '/api/financeiro/rota-que-nao-existe', `requisições: ${pedidas}`)
    return `requisição: ${pedidas[0]} · rejeitou com ApiError { status: ${resposta.status}, message: "${resposta.mensagem}" }`
  })

  await cenario('C2', 'Query string montada pelo cliente', async () => {
    await zerarRequisicoes()
    await chamar({ query: { month: '2026-08', type: ['entrada', 'saida'], search: '', projectId: undefined, categoryId: [] } })
    const pedidas = await requisicoes()
    conferir(pedidas.length === 1, `requisições: ${pedidas}`)
    conferir(pedidas[0] === '/api/financeiro/rota-que-nao-existe?month=2026-08&type=entrada,saida', pedidas[0])
    return `query { month, type: [entrada, saida], search: "", projectId: undefined, categoryId: [] } → ${pedidas[0]}`
  })

  await cenario('C3', 'Erro do contrato vira ApiError, sem repetir', async () => {
    await falhar('GET', '/rota-que-nao-existe', 422, 'categoria inválida')
    await zerarRequisicoes()
    const resposta = await consultar()
    const pedidas = await requisicoes()
    await limparFalhas()
    conferir(!resposta.ok && resposta.eApiError, JSON.stringify(resposta))
    conferir(resposta.status === 422 && resposta.mensagem === 'categoria inválida', JSON.stringify(resposta))
    conferir(pedidas.length === 1, `esperava 1 requisição, foram ${pedidas.length}`)
    return `ApiError { status: 422, message: "categoria inválida" } · requisições feitas pela query: ${pedidas.length} (sem nova tentativa)`
  })

  await cenario('C4', 'Sem conexão é tentado de novo', async () => {
    await falhar('GET', '/rota-que-nao-existe', 0)
    await zerarRequisicoes()
    const resposta = await consultar()
    const pedidas = await requisicoes()
    await limparFalhas()
    conferir(!resposta.ok && resposta.eApiError, JSON.stringify(resposta))
    conferir(resposta.status === 0, `status ${resposta.status}`)
    conferir(pedidas.length === 3, `esperava 3 requisições, foram ${pedidas.length}`)
    return `ApiError { status: 0, message: "${resposta.mensagem}" } · requisições feitas pela query: ${pedidas.length} (1 + 2 novas tentativas)`
  })

  await cenario('C5', 'ErrorState na vitrine', async () => {
    await page.goto(`${MOCK}/componentes`)
    const demo = page.locator('article', { hasText: 'feedback/error-state' })
    await demo.scrollIntoViewIfNeeded()
    const blocos = demo.getByRole('alert')
    conferir((await blocos.count()) === 3, `esperava 3 variações, achei ${await blocos.count()}`)
    await demo.getByText('Lista indisponível').waitFor()
    await demo.getByRole('button', { name: 'Tentar de novo' }).first().click()
    await page.getByText('Tentando de novo…').waitFor()
    return '3 variações de ErrorState em /componentes · clicar em "Tentar de novo" chamou o onRetry (toast "Tentando de novo…")'
  })

  await cenario('C6', 'Lançamentos segue funcionando com id numérico', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()

    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    let form = page.locator('dialog[open]')
    await form.getByRole('textbox', { name: 'Descrição' }).fill('Rifa beneficente')
    await form.getByRole('textbox', { name: 'Valor R$' }).fill('100000')
    await form.getByRole('combobox', { name: 'Status' }).selectOption('Pago')
    await form.getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('16 lançamentos no mês').waitFor()
    await temNaTela('R$ 92.200,00')

    await linha('Rifa beneficente').getByRole('button', { name: 'Editar lançamento' }).click()
    form = page.locator('dialog[open]')
    await form.getByRole('textbox', { name: 'Valor R$' }).fill('200000')
    await form.getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('R$ 93.200,00').waitFor()
    await captura('C6-editado', 'C6 (meio) · criado e editado para R$ 2.000,00: 16 lançamentos, entradas pagas R$ 93.200,00')

    await linha('Rifa beneficente').getByRole('button', { name: 'Cancelar lançamento' }).click()
    let dialogo = page.locator('dialog[open]')
    await dialogo.getByPlaceholder('Ex: duplicidade').fill('lançado em duplicidade')
    await dialogo.getByRole('button', { name: 'Cancelar lançamento' }).click()
    await page.getByText('R$ 91.200,00').waitFor()
    await temNaTela('lançado em duplicidade')

    await linha('Rifa beneficente').getByRole('button', { name: 'Reativar' }).click()
    await page.getByText('Lançamento reativado.').waitFor()
    await temNaTela('R$ 52.600,00') // reativado volta como pendente: 50.600 + 2.000

    await linha('Rifa beneficente').getByRole('button', { name: 'Excluir lançamento' }).click()
    dialogo = page.locator('dialog[open]')
    await dialogo.getByPlaceholder('Ex: duplicidade').fill('teste')
    await dialogo.getByRole('button', { name: 'Excluir', exact: true }).click()
    await page.getByText('15 lançamentos no mês').waitFor()
    await temNaTela('R$ 45.310,00', 'R$ 91.200,00', 'R$ 50.600,00')
    conferir(avisosDeKey.length === 0, `avisos de key no console: ${avisosDeKey[0]}`)
    return 'criar (16 itens, R$ 92.200,00) → editar (R$ 93.200,00) → cancelar com motivo (R$ 91.200,00) → reativar (pendentes R$ 52.600,00) → excluir (15 itens, cards de volta) · nenhum aviso de key no console'
  })

  await cenario('C7', 'Visão Geral e Pendências iguais', async () => {
    await ir('Visão Geral')
    await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
    await temNaTela('R$ 91.200,00', 'R$ 45.890,00', 'R$ 50.600,00', 'R$ 4.520,00', 'Contrato Dev — Sprint 14')
    await captura('C7-visao-geral', 'C7 (meio) · Visão Geral: entradas R$ 91.200,00 · saídas R$ 45.890,00 · planejado R$ 50.600,00 · projetado R$ 4.520,00')
    await ir('Pendências')
    await page.getByText('Oficina de teatro — Materiais').first().waitFor()
    await temNaTela('1 items', 'Marcar como pago')
    return 'Visão Geral com os mesmos números (91.200 / 45.890 / 50.600 / 4.520) · Pendências como na main: 1 item em 30 dias ("Oficina de teatro — Materiais")'
  })

  return t.terminar()
}
