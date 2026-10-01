async (page) => {
  const t = page.__e2e('INT-03')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha } = t
  const API = '/api/financeiro'
  const form = () => page.locator('dialog[open]')
  // Cada cenário parte da semente: recarregar a página zera o banco do mock.
  const doZero = async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos`)
    await page.getByText('15 lançamentos no mês').waitFor()
    await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).waitFor()
    await zerarRequisicoes()
  }
  // O navegador escreve o espaço da query como "+"; troca de volta para ler melhor.
  const escritas = async () =>
    (await requisicoes())
      .filter((url) => !url.includes('/search') && url.includes('/transactions'))
      .map((url) => url.replace(/\+/g, ' '))
  const confirmarCom = async (motivo, botao) => {
    await form().getByPlaceholder('Ex: duplicidade').fill(motivo)
    await form().getByRole('button', { name: botao, exact: true }).click()
  }

  await doZero()
  await t.gravar()

  await cenario('C1', 'Criar', async () => {
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form().getByRole('textbox', { name: 'Descrição' }).fill('Rifa beneficente')
    await form().getByRole('textbox', { name: 'Valor R$' }).fill('100000')
    await form().getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Pago' })
    await form().getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento criado.').waitFor()
    await page.getByText('16 lançamentos no mês').waitFor()
    const pedidas = await escritas()
    conferir(pedidas.join() === `${API}/transactions`, `escritas: ${pedidas}`)
    await temNaTela('Rifa beneficente', 'R$ 92.200,00', 'R$ 46.310,00')
    return `POST ${pedidas[0]} → toast "Lançamento criado." · 16 lançamentos · entradas R$ 92.200,00 · saldo R$ 46.310,00`
  })

  await cenario('C2', 'Cancelar com motivo', async () => {
    await doZero()
    await linha('Contrato Dev — Sprint 14').getByRole('button', { name: 'Cancelar lançamento' }).click()
    await confirmarCom('lançado em duplicidade', 'Cancelar lançamento')
    await page.getByText('Lançamento cancelado.').waitFor()
    await page.getByText('R$ 17.390,00').waitFor()
    const pedidas = await escritas()
    conferir(pedidas.join() === `${API}/transactions/91/cancellation`, `escritas: ${pedidas}`)
    const texto = (await linha('Contrato Dev — Sprint 14').innerText()).replace(/\s+/g, ' ')
    conferir(texto.includes('Cancelado') && texto.includes('lançado em duplicidade'), texto)
    conferir(/opacity/.test(await linha('Contrato Dev — Sprint 14').getAttribute('class')), 'a linha deveria ficar esmaecida')
    await temNaTela('R$ 73.810,00')
    return `POST ${pedidas[0]} → linha esmaecida, "Cancelado" e o motivo · saídas R$ 17.390,00 · saldo R$ 73.810,00`
  })

  await cenario('C3', 'Reativar', async () => {
    await doZero()
    await linha('Campanha de captação').getByRole('button', { name: 'Reativar' }).click()
    await page.getByText('Lançamento reativado.').waitFor()
    await page.getByText('R$ 53.400,00').waitFor()
    const pedidas = await escritas()
    conferir(pedidas.join() === `${API}/transactions/81/cancellation`, `escritas: ${pedidas}`)
    const texto = (await linha('Campanha de captação').innerText()).replace(/\s+/g, ' ')
    conferir(texto.includes('Pendente') && !texto.includes('Campanha adiada para setembro'), texto)
    return `DELETE ${pedidas[0]} → "Campanha de captação" volta como Pendente, sem o motivo · pendentes R$ 53.400,00`
  })

  await cenario('C4', 'Excluir com motivo', async () => {
    await doZero()
    await linha('Consultoria pedagógica').getByRole('button', { name: 'Excluir lançamento' }).click()
    await confirmarCom('erro de digitação', 'Excluir')
    await page.getByText('Lançamento excluído.').waitFor()
    await page.getByText('14 lançamentos no mês').waitFor()
    const pedidas = await escritas()
    conferir(pedidas.join() === `${API}/transactions/86?reason=erro de digitação`, `escritas: ${pedidas}`)
    await temNaTela('R$ 83.200,00')
    conferir((await page.getByText('Consultoria pedagógica').count()) === 0, 'o lançamento ainda está na lista')
    return `DELETE ${pedidas[0]} → 14 lançamentos · entradas R$ 83.200,00`
  })

  await cenario('C5', 'Editar reflete nas outras telas', async () => {
    await doZero()
    await linha('Uniformes — Futsal').getByRole('button', { name: 'Editar lançamento' }).click()
    await form().getByRole('textbox', { name: 'Valor R$' }).fill('400000')
    await form().getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento atualizado.').waitFor()
    await page.getByText('R$ 51.400,00').waitFor()
    const pedidas = await escritas()
    conferir(pedidas.join() === `${API}/transactions/84`, `escritas: ${pedidas}`)
    await captura('C5-lancamentos', 'C5 (meio) · PUT /transactions/84: "Uniformes — Futsal" a R$ 4.000,00, pendentes R$ 51.400,00')
    await ir('Visão Geral')
    await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
    await temNaTela('R$ 51.400,00')
    return `PUT ${pedidas[0]} → pendentes R$ 51.400,00 em Lançamentos · "Planejado" R$ 51.400,00 na Visão Geral`
  })

  await cenario('C6', 'Erro: backend recusa ao salvar', async () => {
    await doZero()
    await falhar('POST', '/transactions', 400, 'amount inválido. Use um decimal maior que zero, como "1500.50".')
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form().getByRole('textbox', { name: 'Descrição' }).fill('Venda de camisetas')
    await form().getByRole('textbox', { name: 'Valor R$' }).fill('35000')
    await form().getByRole('button', { name: 'Salvar' }).click()
    await form().getByRole('alert').filter({ hasText: 'Não foi possível salvar' }).waitFor()
    const aviso = await form().getByRole('alert').filter({ hasText: 'Não foi possível salvar' }).innerText()
    conferir(aviso.includes('amount inválido'), aviso)
    conferir((await form().getByRole('textbox', { name: 'Descrição' }).inputValue()) === 'Venda de camisetas', 'o formulário perdeu os dados')
    conferir((await page.getByText('Lançamento criado.').count()) === 0, 'apareceu toast de sucesso')
    await temNaTela('15 lançamentos no mês')
    await captura('C6-erro', 'C6 (meio) · POST /transactions → 400: a mensagem do backend aparece dentro do formulário, que segue aberto com os dados')
    await limparFalhas()
    await form().getByRole('button', { name: 'Cancelar' }).click()
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    conferir((await form().getByRole('alert').filter({ hasText: 'Não foi possível salvar' }).count()) === 0, 'o erro reapareceu ao reabrir')
    await form().getByRole('button', { name: 'Cancelar' }).click()
    return `400 → dentro do formulário: "${aviso.replace(/\s+/g, ' ')}" · dados mantidos, sem toast de sucesso, lista com 15 itens · reabrindo o formulário, o erro não reaparece`
  })

  await cenario('C7', 'Erro: excluir falha', async () => {
    await doZero()
    await falhar('DELETE', '/transactions/:id', 500, 'banco de dados indisponível')
    await linha('Consultoria pedagógica').getByRole('button', { name: 'Excluir lançamento' }).click()
    await confirmarCom('erro de digitação', 'Excluir')
    await page.getByText('banco de dados indisponível').waitFor()
    conferir(await form().isVisible(), 'o diálogo deveria continuar aberto')
    conferir((await page.getByText('Lançamento excluído.').count()) === 0, 'apareceu toast de sucesso')
    await captura('C7-erro', 'C7 (meio) · DELETE /transactions/86 → 500: toast de erro com a mensagem do backend, diálogo segue aberto')
    await limparFalhas()
    await form().getByRole('button', { name: 'Voltar', exact: true }).click()
    await temNaTela('15 lançamentos no mês', 'Consultoria pedagógica', 'R$ 91.200,00')
    return '500 → toast "banco de dados indisponível" · diálogo continua aberto · "Consultoria pedagógica" segue na lista (15 itens, entradas R$ 91.200,00)'
  })

  return t.terminar()
}
