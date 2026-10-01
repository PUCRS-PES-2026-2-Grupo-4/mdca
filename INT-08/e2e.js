async (page) => {
  const t = page.__e2e('INT-08')
  const { DIR, MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, linha } = t
  const ARQUIVOS = `${DIR}/arquivos`
  const form = () => page.locator('dialog[open]')
  const anexos = () => form().locator('fieldset', { has: page.locator('input[type="file"]') }).locator('li')
  const nomesDosAnexos = async () => (await anexos().allInnerTexts()).map((texto) => texto.split('\n')[0].trim())
  const editar = async (descricao) => {
    await linha(descricao).getByRole('button', { name: 'Editar lançamento' }).click()
    await form().getByRole('button', { name: 'Salvar' }).waitFor()
  }
  const fechar = async () => {
    await form().getByRole('button', { name: 'Cancelar' }).click()
    await page.locator('dialog[open]').waitFor({ state: 'detached' }).catch(() => {})
  }
  const escolher = (arquivo) => form().locator('input[type="file"]').setInputFiles(`${ARQUIVOS}/${arquivo}`)
  const semEnvioEmAndamento = () => form().locator('.loading-spinner').waitFor({ state: 'detached' })

  await page.goto(`${MOCK}/financeiro/lancamentos`)
  await page.getByText('15 lançamentos no mês').waitFor()
  await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).waitFor()
  await t.gravar()

  await cenario('C1', 'Anexar ao editar', async () => {
    await editar('Servidores AWS — Agosto')
    conferir((await anexos().count()) === 0, 'o lançamento já tinha anexo')
    await zerarRequisicoes()
    await escolher('nota.pdf')
    await form().getByRole('link', { name: 'nota.pdf' }).waitFor()
    const pedidas = await requisicoes()
    conferir(pedidas.includes('/api/financeiro/transactions/87/attachments'), `requisições: ${pedidas}`)
    await captura('C1-anexado', 'C1 (meio) · nota.pdf enviado por POST /transactions/87/attachments: o item vira link, sem precisar salvar')
    await fechar()
    await editar('Servidores AWS — Agosto')
    conferir((await nomesDosAnexos()).join() === 'nota.pdf', `ao reabrir: ${await nomesDosAnexos()}`)
    return 'POST /api/financeiro/transactions/87/attachments → item "nota.pdf" com link · fechando e reabrindo o lançamento, o anexo continua'
  })

  await cenario('C3', 'Anexo abre o arquivo enviado', async () => {
    const href = await form().getByRole('link', { name: 'nota.pdf' }).getAttribute('href')
    const alvo = await form().getByRole('link', { name: 'nota.pdf' }).getAttribute('target')
    const conteudo = await page.evaluate(async (url) => (await fetch(url)).text(), href)
    conferir(conteudo.includes('Nota fiscal de teste do roteiro E2E (INT-08)'), `conteúdo: ${conteudo.slice(0, 60)}`)
    conferir(alvo === '_blank', `target: ${alvo}`)
    await fechar()
    return `o link (${href.slice(0, 28)}…, abre em nova aba) serve o conteúdo do arquivo enviado: "${conteudo.split('\n')[1]}"`
  })

  await cenario('C2', 'Remover anexo existente', async () => {
    await editar('Contrato Dev — Sprint 14')
    conferir((await nomesDosAnexos()).join() === 'NF-2891.pdf', `anexos: ${await nomesDosAnexos()}`)
    await zerarRequisicoes()
    await form().getByRole('button', { name: 'Remover NF-2891.pdf' }).click()
    await anexos().first().waitFor({ state: 'detached' })
    const pedidas = await requisicoes()
    conferir(pedidas.includes('/api/financeiro/transactions/91/attachments/1'), `requisições: ${pedidas}`)
    await fechar()
    await editar('Contrato Dev — Sprint 14')
    conferir((await anexos().count()) === 0, 'o anexo voltou ao reabrir')
    await fechar()
    return 'NF-2891.pdf listado → ✕ → requisição para /api/financeiro/transactions/91/attachments/1 → item some e não volta ao reabrir'
  })

  await cenario('C4', 'Criar com anexo', async () => {
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form().getByRole('textbox', { name: 'Descrição' }).fill('Doação com comprovante')
    await form().getByRole('textbox', { name: 'Valor R$' }).fill('75000')
    await form().getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Pago' })
    await escolher('comprovante.pdf')
    conferir((await nomesDosAnexos()).join() === 'comprovante.pdf', `fila: ${await nomesDosAnexos()}`)
    conferir((await form().getByRole('link', { name: 'comprovante.pdf' }).count()) === 0, 'antes de salvar não deveria haver link')
    await zerarRequisicoes()
    await form().getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento criado.').waitFor()
    await page.getByText('16 lançamentos no mês').waitFor()
    const envio = (await requisicoes()).find((url) => /\/transactions\/\d+\/attachments$/.test(url))
    conferir(envio === '/api/financeiro/transactions/93/attachments', `envio: ${envio}`)
    await editar('Doação com comprovante')
    await form().getByRole('link', { name: 'comprovante.pdf' }).waitFor()
    await captura('C4-reaberto', 'C4 (meio) · lançamento novo reaberto: comprovante.pdf anexado, enviado logo depois da criação')
    await fechar()
    return `lançamento criado (16 itens) e em seguida POST ${envio} · ao editar, "comprovante.pdf" está anexado com link`
  })

  await cenario('C5', 'Erro: tipo de arquivo recusado', async () => {
    await editar('Servidores AWS — Agosto')
    await escolher('anotacoes.txt')
    await form().getByText('Tipo de arquivo não aceito. Envie PDF, PNG ou JPG.').waitFor()
    await semEnvioEmAndamento()
    conferir(await form().getByRole('button', { name: 'Salvar' }).isEnabled(), '"Salvar" deveria estar habilitado')
    await captura('C5-erro', 'C5 (meio) · anotacoes.txt recusado pelo backend (400): item em erro com a mensagem, formulário utilizável')
    await form().getByRole('button', { name: 'Remover anotacoes.txt' }).click()
    conferir((await nomesDosAnexos()).join() === 'nota.pdf', `depois de tirar o item com erro: ${await nomesDosAnexos()}`)
    await fechar()
    return 'anotacoes.txt → 400 "Tipo de arquivo não aceito. Envie PDF, PNG ou JPG." no item · "Salvar" habilitado · ✕ tira o item e sobra só nota.pdf'
  })

  await cenario('C6', 'Erro: upload falha ao editar', async () => {
    await falhar('POST', '/transactions/:id/attachments', 500, 'armazenamento indisponível')
    await editar('Licenças SaaS Ferramentas')
    await escolher('nota.pdf')
    await form().getByText('armazenamento indisponível').waitFor()
    await semEnvioEmAndamento()
    await captura('C6-erro', 'C6 (meio) · POST …/attachments → 500: item em erro com "armazenamento indisponível", "Salvar" segue habilitado')
    await form().getByRole('textbox', { name: 'Descrição' }).fill('Licenças SaaS — ferramentas')
    await form().getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento atualizado.').waitFor()
    await limparFalhas()
    await editar('Licenças SaaS — ferramentas')
    conferir((await anexos().count()) === 0, 'não deveria haver anexo salvo')
    await fechar()
    return 'com 500: item em erro "armazenamento indisponível" · "Salvar" funcionou (descrição atualizada) · reabrindo, o lançamento está sem anexo'
  })

  await cenario('C7', 'Erro: criar com upload falhando', async () => {
    await falhar('POST', '/transactions/:id/attachments', 500, 'armazenamento indisponível')
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    await form().getByRole('textbox', { name: 'Descrição' }).fill('Reembolso de transporte')
    await form().getByRole('textbox', { name: 'Valor R$' }).fill('12000')
    await escolher('comprovante.pdf')
    await form().getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento criado, mas 1 anexo não foi enviado. Edite o lançamento para anexar de novo.').waitFor()
    await page.getByText('17 lançamentos no mês').waitFor()
    await limparFalhas()
    await temNaTela('Reembolso de transporte')
    return 'upload com 500 → lançamento criado mesmo assim (17 itens) · aviso: "Lançamento criado, mas 1 anexo não foi enviado. Edite o lançamento para anexar de novo."'
  })

  return t.terminar()
}
