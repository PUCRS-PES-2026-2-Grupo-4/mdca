async (page) => {
  const t = page.__e2e('INT-07')
  const { MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes, ir, linha, menu, temChip } = t
  const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b)

  await page.goto(`${MOCK}/financeiro/visao-geral`)
  await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
  await t.gravar()

  await cenario('C1', 'As quatro rotas alimentam Lançamentos', async () => {
    await zerarRequisicoes()
    await ir('Lançamentos')
    await page.getByText('15 lançamentos no mês').waitFor()
    await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).waitFor()
    // Em desenvolvimento o StrictMode monta a tela duas vezes, então cada rota pode aparecer repetida.
    const pedidas = [...new Set(await requisicoes())].sort()
    const esperadas = ['/api/financeiro/accounts', '/api/financeiro/categories', '/api/financeiro/partners', '/api/financeiro/projects']
    conferir(iguais(pedidas, esperadas), `requisições: ${pedidas.join(', ')}`)

    await zerarRequisicoes()
    await ir('Orçamento')
    await page.getByText('Saúde em Movimento').first().waitFor()
    await ir('Lançamentos')
    await page.getByText('15 lançamentos no mês').waitFor()
    const repetidas = await requisicoes()
    conferir(repetidas.length === 0, `voltou a pedir: ${repetidas.join(', ')}`)
    return `ao abrir a tela: ${pedidas.join(' · ')} · indo a Orçamento e voltando: nenhuma requisição nova (referências em cache)`
  })

  await cenario('C2', 'Categorias seguem o tipo', async () => {
    const todas = await menu('Categoria').opcoes()
    conferir(todas.length === 10, `sem tipo: ${todas.length} categorias`)
    await menu('Tipo').marcar('Entrada')
    await page.getByText('lançamentos no filtro atual').waitFor()
    const receitas = await menu('Categoria').opcoes()
    conferir(iguais(receitas, ['Doações', 'Patrocínio', 'Editais', 'Serviços', 'Eventos']), `com Entrada: ${receitas}`)
    await menu('Categoria').abrir()
    await captura('C2-menu', `C2 (meio) · Tipo = Entrada: o menu Categoria oferece só as de receita (${receitas.join(', ')})`)
    await menu('Categoria').fechar()
    await page.getByRole('button', { name: 'Limpar' }).first().click()
    await page.getByText('15 lançamentos no mês').waitFor()
    return `sem filtro de tipo: ${todas.length} categorias · com Tipo = Entrada: ${receitas.join(', ')}`
  })

  await cenario('C3', 'Filtro de projeto por id', async () => {
    await menu('Projeto').marcar('Reforço Escolar')
    await page.getByText('4 lançamentos no filtro atual').waitFor()
    await temNaTela('R$ 48.000,00', 'R$ 5.600,00', 'Saldo filtrado')
    conferir(await temChip('Reforço Escolar'), 'chip do projeto não apareceu')
    return 'Projeto = Reforço Escolar → 4 lançamentos · entradas pagas R$ 48.000,00 · pendentes R$ 5.600,00 · chip "Reforço Escolar"'
  })

  await cenario('C4', 'Visão Geral abre Lançamentos filtrado por id', async () => {
    await ir('Visão Geral')
    await page.getByText('Contrato Dev — Sprint 14').first().waitFor()
    await page.getByLabel('Gastos por categoria').getByText('Infra', { exact: true }).click()
    await page.getByText('2 lançamentos no filtro atual').waitFor()
    const url = new URL(page.url())
    conferir(url.pathname === '/financeiro/lancamentos', url.pathname)
    conferir(url.searchParams.get('categoriaId') === '7' && url.searchParams.get('mes') === '2026-08', url.search)
    await temNaTela('Licenças SaaS Ferramentas', 'Servidores AWS — Agosto')
    conferir(await temChip('Infra'), 'chip "Infra" não apareceu')
    return `clique em "Infra" → ${url.pathname}${url.search} · chip "Infra" · 2 lançamentos (Licenças SaaS, Servidores AWS)`
  })

  let form
  await cenario('C5', 'Formulário usa as referências da API', async () => {
    await page.getByRole('button', { name: '+ Novo lançamento' }).click()
    form = page.locator('dialog[open]')
    const opcoes = (nome) => form.getByRole('combobox', { name: nome }).locator('option:not([disabled])').allInnerTexts()
    const projetos = await opcoes('Projeto')
    const contas = await opcoes('Conta / Caixa')
    const parceiros = await opcoes('Doador / Parceiro')
    conferir(projetos.length === 5 && contas.length === 4 && parceiros.length === 5, `projetos ${projetos.length}, contas ${contas.length}, parceiros ${parceiros.length}`)
    conferir(iguais(await opcoes('Categoria'), ['Doações', 'Patrocínio', 'Editais', 'Serviços', 'Eventos']), 'categorias de entrada')
    await form.getByText('↓ Saída').click()
    const categoria = form.getByRole('combobox', { name: 'Categoria' })
    const selecionada = await categoria.evaluate((select) => select.selectedOptions[0].textContent)
    conferir(selecionada === 'Pessoal', `categoria ao ir para Saída: ${selecionada}`)
    conferir(iguais(await opcoes('Categoria'), ['Pessoal', 'Infra', 'Marketing', 'Operações', 'Material']), 'categorias de saída')
    return `Projeto: ${projetos.length} opções · Conta: ${contas.length} · Parceiro: ${parceiros.length} · Entrada → categorias de receita · Saída → categoria vira "${selecionada}"`
  })

  await cenario('C6', 'Criar com ids resolve os nomes', async () => {
    await form.getByRole('textbox', { name: 'Descrição' }).fill('Panfletos da campanha')
    await form.getByRole('textbox', { name: 'Valor R$' }).fill('50000')
    await form.getByRole('combobox', { name: 'Categoria' }).selectOption({ label: 'Marketing' })
    await form.getByRole('combobox', { name: 'Projeto' }).selectOption({ label: 'Inclusão Digital' })
    await form.getByRole('combobox', { name: 'Conta / Caixa' }).selectOption({ label: 'Poupança — Caixa' })
    await form.getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Pago' })
    await form.getByRole('combobox', { name: 'Doador / Parceiro' }).selectOption({ label: 'Igreja São José' })
    await page.waitForTimeout(400)
    await form.getByRole('button', { name: 'Salvar' }).click()
    await page.getByText('Lançamento criado.').waitFor()
    await page.getByRole('button', { name: 'Limpar' }).first().click()
    await page.getByText('16 lançamentos no mês').waitFor()
    const meta = (await linha('Panfletos da campanha').innerText()).replace(/\s+/g, ' ')
    conferir(meta.includes('Marketing · Inclusão Digital · Poupança — Caixa'), meta)
    await temNaTela('R$ 46.390,00')
    await linha('Panfletos da campanha').getByRole('button', { name: 'Editar lançamento' }).click()
    const reaberto = page.locator('dialog[open]')
    const parceiro = await reaberto.getByRole('combobox', { name: 'Doador / Parceiro' }).evaluate((select) => select.selectedOptions[0].textContent)
    conferir(parceiro === 'Igreja São José', `parceiro ao reabrir: ${parceiro}`)
    await reaberto.getByRole('button', { name: 'Cancelar' }).click()
    return `linha criada: "Marketing · Inclusão Digital · Poupança — Caixa" · saídas pagas R$ 46.390,00 · ao reabrir, parceiro "${parceiro}"`
  })

  await cenario('C7', 'Pendências: filtro de projeto volta a funcionar', async () => {
    await ir('Pendências')
    await page.getByText('Oficina de teatro — Materiais').first().waitFor()
    const [periodo, projeto] = [page.locator('main select, #root select').nth(0), page.locator('main select, #root select').nth(1)]
    await periodo.selectOption({ label: 'Todas' })
    await page.getByText('3 items').waitFor()
    const projetos = await projeto.locator('option').allInnerTexts()
    conferir(projetos.length === 6 && projetos[0] === 'Todos os projetos', `opções: ${projetos}`)
    await projeto.selectOption({ label: 'Saúde em Movimento' })
    await page.getByText('1 items').waitFor()
    await temNaTela('Oficina de teatro — Materiais')
    return 'Período = Todas: 3 itens · Projeto = Saúde em Movimento: 1 item ("Oficina de teatro — Materiais") · opções vindas de GET /projects'
  })

  await cenario('C8', 'Orçamento lista os projetos da API', async () => {
    await ir('Orçamento')
    await page.getByText('Saúde em Movimento').first().waitFor()
    await page.getByRole('button', { name: '+ Novo orçamento' }).click()
    const opcoes = await page.locator('dialog[open] select[name="projetoId"] option:not([disabled])').allInnerTexts()
    conferir(iguais(opcoes, ['Geral', 'Reforço Escolar', 'Futsal Comunitário', 'Inclusão Digital', 'Saúde em Movimento']), `opções: ${opcoes}`)
    await page.locator('dialog[open] select[name="projetoId"]').selectOption({ label: 'Geral' })
    await captura('C8-form', `C8 (meio) · select de projeto do orçamento: ${opcoes.join(', ')}`)
    await page.locator('dialog[open]').getByRole('button', { name: 'Cancelar' }).click()
    return `"+ Novo orçamento" → projetos: ${opcoes.join(', ')}`
  })

  await cenario('C9', 'Erro: categorias fora do ar', async () => {
    await page.goto(`${MOCK}/financeiro/lancamentos?__falha=${encodeURIComponent('GET /categories 500')}`)
    await page.getByText('15 lançamentos no mês').waitFor()
    await page.getByText('Não foi possível carregar as opções de filtro e do formulário').waitFor()
    await menu('Projeto').esperarHabilitado()
    conferir(await menu('Categoria').desabilitado(), 'menu Categoria deveria estar desabilitado')
    conferir(await page.getByRole('button', { name: '+ Novo lançamento' }).isDisabled(), '"+ Novo lançamento" deveria estar desabilitado')
    await temNaTela('Contrato Dev — Sprint 14', 'R$ 45.310,00')
    await captura('C9-erro', 'C9 (meio) · GET /categories → 500: menu Categoria e "+ Novo lançamento" desabilitados, mensagem com "Tentar de novo", lista segue na tela')
    await limparFalhas()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await page.getByRole('button', { name: '+ Novo lançamento' }).and(page.locator(':enabled')).waitFor()
    conferir(!(await menu('Categoria').desabilitado()), 'menu Categoria não voltou')
    conferir((await page.getByText('Não foi possível carregar as opções').count()) === 0, 'mensagem de erro não sumiu')
    return 'com 500: menu Categoria desabilitado (Projeto segue habilitado), "+ Novo lançamento" desabilitado, mensagem de erro, lista visível · "Tentar de novo" depois de limpar a falha: tudo habilitado'
  })

  return t.terminar()
}
