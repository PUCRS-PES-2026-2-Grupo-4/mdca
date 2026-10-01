async (page) => {
  const t = page.__e2e('INT-05')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha } = t
  const API = '/api/financeiro'
  const pagamentos = async () => (await requisicoes()).filter((url) => url.endsWith('/payment'))
  const grupo = (rotulo) => page.locator(`section[aria-label="${rotulo}"]`)
  const cards = async () => (await page.locator('.stat-value').allInnerTexts()).map((valor) => valor.replace(/ /g, ' ').trim())
  // Recarregar a página zera o banco do mock.
  const doZero = async () => {
    await page.goto(`${MOCK}/financeiro/pendencias`)
    await page.getByText('7 itens').waitFor()
    await zerarRequisicoes()
  }

  await doZero()
  await t.gravar()

  await cenario('C1', 'Pagar uma pendência avulsa', async () => {
    await linha('Oficina de teatro — Materiais').getByRole('button', { name: 'Marcar como pago' }).click()
    await page.getByText('Pagamento registrado.').waitFor()
    await page.getByText('6 itens').waitFor()
    const pedidas = await pagamentos()
    conferir(pedidas.join() === `${API}/transactions/78/payment`, `pagamentos: ${pedidas}`)
    const tela = await temNaTela('− R$ 44.000,00', '+ R$ 33.710,00')
    conferir(!tela.includes('Oficina de teatro'), 'a pendência paga deveria sair da lista')
    return `POST ${pedidas[0]} → toast "Pagamento registrado." · 6 itens · a pagar − R$ 44.000,00 · saldo atual + R$ 33.710,00`
  })

  await cenario('C2', 'O pagamento virou lançamento', async () => {
    await ir('Lançamentos')
    await page.getByText('15 lançamentos no mês').waitFor()
    await temNaTela('R$ 47.690,00', 'R$ 48.800,00')
    const oficina = linha('Oficina de teatro — Materiais')
    await oficina.scrollIntoViewIfNeeded()
    const texto = (await oficina.innerText()).replace(/\s+/g, ' ')
    conferir(texto.includes('25/08/2026'), `data do lançamento: ${texto}`)
    conferir(!texto.includes('Pendente') && !texto.includes('Planejado'), `deveria estar pago, como saída: ${texto}`)
    return `Lançamentos de agosto: "Oficina de teatro — Materiais" paga em 25/08/2026 · saídas R$ 47.690,00 · pendentes R$ 48.800,00 · 15 lançamentos (sem duplicar)`
  })

  await cenario('C3', 'Visão Geral e orçamento refletem', async () => {
    await ir('Visão Geral')
    await page.getByText('R$ 47.690,00').first().waitFor()
    const saude = (await page.locator('table tr', { hasText: 'Saúde em Movimento' }).first().innerText()).replace(/\s+/g, ' ')
    conferir(saude.includes('R$ 1.800,00') && saude.includes('− R$ 1.800,00'), `linha do projeto: ${saude}`)
    const tela = await temNaTela('R$ 48.800,00')
    conferir(/Saúde em Movimento\s*R\$ 1\.800,00 de R\$ 25\.000,00 · 7%/.test(tela), 'barra de orçamento da Saúde em Movimento')
    await captura('C3-orcamento', 'C3 (meio) · Orçamento: Saúde em Movimento em R$ 1.800,00 de R$ 25.000,00 · 7% · saídas do mês R$ 47.690,00')
    await page.locator('table').scrollIntoViewIfNeeded()
    return `Visão Geral: Saúde em Movimento com despesas R$ 1.800,00, saldo − R$ 1.800,00, planejado R$ 0,00 · orçamento "R$ 1.800,00 de R$ 25.000,00 · 7%"`
  })

  await cenario('C4', 'Receber uma entrada', async () => {
    await doZero()
    await grupo('ATRASADAS').locator('li', { hasText: 'Doação — Instituto Horizonte' }).getByRole('button', { name: 'Registrar pago' }).click()
    await page.getByText('Recebimento registrado.').waitFor()
    await page.getByText('6 itens').waitFor()
    const pedidas = await pagamentos()
    conferir(pedidas.join() === `${API}/transactions/77/payment`, `pagamentos: ${pedidas}`)
    const valores = await cards()
    conferir(valores[0] === '+ R$ 43.510,00' && valores[1] === '+ R$ 8.000,00', `cards: ${valores.join(' | ')}`)
    return `POST ${pedidas[0]} → toast "Recebimento registrado." · 6 itens · a receber + R$ 8.000,00 · saldo atual + R$ 43.510,00`
  })

  await cenario('C5', 'Pendência recorrente avança', async () => {
    await doZero()
    await grupo('ATRASADAS').locator('li', { hasText: 'Folha de pagamento — Agosto' }).getByRole('button', { name: 'Marcar como pago' }).click()
    await page.getByText('Pagamento registrado.').waitFor()
    await page.getByText('+ R$ 3.510,00').waitFor()
    const pedidas = await pagamentos()
    conferir(pedidas.join() === `${API}/transactions/79/payment`, `pagamentos: ${pedidas}`)
    await temNaTela('7 itens')
    const atrasadas = await grupo('ATRASADAS').innerText()
    conferir(!atrasadas.includes('Folha de pagamento'), 'a folha deveria sair de ATRASADAS')
    const folha = linha('Folha de pagamento — Agosto')
    await folha.scrollIntoViewIfNeeded()
    const texto = (await folha.innerText()).replace(/\s+/g, ' ')
    conferir(texto.includes('vence em 05/09/2026'), `próxima ocorrência: ${texto}`)
    return `POST ${pedidas[0]} → sai de ATRASADAS e reaparece como "vence em 05/09/2026" · 7 itens · saldo atual + R$ 3.510,00`
  })

  await cenario('C6', 'Erro: pagamento falha', async () => {
    await doZero()
    await falhar('POST', '/transactions/78/payment', 500, 'banco de dados indisponível')
    const botao = linha('Oficina de teatro — Materiais').getByRole('button', { name: 'Marcar como pago' })
    await botao.click()
    await page.getByText('banco de dados indisponível').waitFor()
    await captura('C6-erro', 'C6 (meio) · POST /transactions/78/payment → 500: toast com a mensagem do backend, pendência segue na lista')
    await limparFalhas()
    const tela = await temNaTela('7 itens', 'Oficina de teatro — Materiais', '− R$ 45.800,00', '+ R$ 35.510,00')
    conferir(!tela.includes('Pagamento registrado.'), 'não deveria haver toast de sucesso')
    conferir(await botao.isEnabled(), 'o botão deveria voltar a ficar habilitado')
    return '500 → toast "banco de dados indisponível" · sem toast de sucesso · 7 itens, a pagar − R$ 45.800,00 e saldo + R$ 35.510,00 iguais · botão habilitado de novo'
  })

  return t.terminar()
}
