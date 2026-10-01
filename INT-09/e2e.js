async (page) => {
  const t = page.__e2e('INT-09')
  const { DIR, MOCK, conferir, temNaTela, cenario, captura, falhar, limparFalhas, zerarRequisicoes, requisicoes } = t
  const EXPORT = '/api/financeiro/transactions/pending/export.ics'
  const exports = async () => (await requisicoes()).filter((url) => url.startsWith(EXPORT))
  const botao = page.getByRole('button', { name: 'Exportar .ics' })
  const periodo = (valor) => page.locator('select[name="periodo"]').selectOption({ label: valor })
  const projeto = (valor) => page.locator('select[name="projeto"]').selectOption({ label: valor })
  const doZero = async () => {
    await page.goto(`${MOCK}/financeiro/pendencias`)
    await page.getByText('7 itens').waitFor()
    await zerarRequisicoes()
  }
  /** Clica em exportar, guarda o arquivo baixado na pasta de evidências e devolve nome e conteúdo. */
  const exportar = async (destino) => {
    const [download] = await Promise.all([page.waitForEvent('download'), botao.click()])
    const pedacos = []
    for await (const pedaco of await download.createReadStream()) pedacos.push(pedaco)
    await download.saveAs(`${DIR}/${destino}`)
    return { nome: download.suggestedFilename(), conteudo: Buffer.concat(pedacos).toString('utf8') }
  }
  const eventos = (conteudo) => (conteudo.match(/BEGIN:VEVENT/g) ?? []).length
  // Junta as linhas dobradas (CRLF + espaço) e desfaz o escape, para ler os títulos.
  const titulos = (conteudo) =>
    [...conteudo.replace(/\r\n /g, '').matchAll(/SUMMARY:(.*)/g)].map((achado) => achado[1].replace(/\\([,;])/g, '$1').replace(/ /g, ' ').trim())
  let arquivoDoPadrao = ''

  await doZero()
  await t.gravar()

  await cenario('C1', 'Exportar o padrão (30 dias)', async () => {
    // O carregamento dura só o tempo da requisição: um observador na página anota se ele apareceu.
    await botao.evaluate((no) => {
      window.__carregou = false
      new MutationObserver(() => {
        if (no.disabled && no.querySelector('.loading')) window.__carregou = true
      }).observe(no, { attributes: true, childList: true, subtree: true })
    })
    const baixando = page.waitForEvent('download')
    await botao.click()
    const download = await baixando
    const carregando = await page.evaluate(() => window.__carregou)
    const pedacos = []
    for await (const pedaco of await download.createReadStream()) pedacos.push(pedaco)
    await download.saveAs(`${DIR}/C1-pendencias-30d.ics`)
    arquivoDoPadrao = Buffer.concat(pedacos).toString('utf8')
    const pedidas = await exports()
    conferir(pedidas.join() === `${EXPORT}?period=30d`, `exports: ${pedidas}`)
    conferir(carregando, 'o botão deveria ficar em carregamento durante a requisição')
    conferir(download.suggestedFilename() === 'pendencias-2026-08-25.ics', `nome: ${download.suggestedFilename()}`)
    conferir(arquivoDoPadrao.startsWith('BEGIN:VCALENDAR'), 'não começa com BEGIN:VCALENDAR')
    conferir(eventos(arquivoDoPadrao) === 7, `VEVENT: ${eventos(arquivoDoPadrao)}`)
    await temNaTela('7 itens')
    conferir(await botao.isEnabled(), 'o botão deveria voltar ao normal')
    return `GET ${pedidas[0]} → botão em carregamento durante a requisição · baixou "${download.suggestedFilename()}" · BEGIN:VCALENDAR · 7 VEVENT (a tela mostra 7 itens)`
  })

  await cenario('C2', 'O conteúdo é um calendário de verdade', async () => {
    const linhas = arquivoDoPadrao.split('\r\n')
    conferir(!arquivoDoPadrao.replace(/\r\n/g, '').includes('\n'), 'há quebra de linha que não é CRLF')
    conferir(linhas.every((linha) => linha.length <= 75), 'há linha com mais de 75 caracteres')
    conferir(arquivoDoPadrao.includes('VERSION:2.0') && arquivoDoPadrao.trimEnd().endsWith('END:VCALENDAR'), 'envelope do calendário')
    conferir(arquivoDoPadrao.includes('DTSTART;VALUE=DATE:20260826') && arquivoDoPadrao.includes('DTEND;VALUE=DATE:20260827'), 'evento de dia inteiro em 26/08')
    const lidos = titulos(arquivoDoPadrao)
    conferir(lidos.includes('A pagar: Oficina de teatro — Materiais (R$ 1.800,00)'), `títulos: ${lidos.join(' | ')}`)
    conferir(lidos.filter((titulo) => titulo.startsWith('A receber: Doação — Instituto Horizonte (R$ 8.000,00)')).length === 2, `títulos: ${lidos.join(' | ')}`)
    await page.evaluate((conteudo) => {
      const painel = document.createElement('pre')
      painel.id = '__ics'
      painel.textContent = conteudo.split('\r\n').slice(0, 26).join('\n') + '\n…'
      painel.style.cssText = 'position:fixed;inset:24px 24px 90px 280px;z-index:99998;margin:0;padding:20px;overflow:hidden;font:12px/1.5 ui-monospace,monospace;color:#d1fae5;background:#0b1220;border:1px solid #334155;border-radius:12px'
      document.body.appendChild(painel)
    }, arquivoDoPadrao)
    return `arquivo de C1: CRLF, nenhuma linha > 75, VERSION:2.0 … END:VCALENDAR · eventos de dia inteiro (DTSTART;VALUE=DATE:20260826 / DTEND 20260827) · títulos: ${lidos.slice(0, 3).join(' | ')} …`
  })
  await page.evaluate(() => document.getElementById('__ics')?.remove())

  await cenario('C3', 'Trocar o período muda o arquivo', async () => {
    await doZero()
    await periodo('Atrasadas')
    await page.getByText('2 itens').waitFor()
    const { conteudo } = await exportar('C3-pendencias-atrasadas.ics')
    const pedida = (await exports()).at(-1)
    conferir(pedida === `${EXPORT}?period=atrasadas`, `pedida: ${pedida}`)
    conferir(eventos(conteudo) === 2, `VEVENT: ${eventos(conteudo)}`)
    conferir(conteudo.includes('DTSTART;VALUE=DATE:20260805') && conteudo.includes('DTSTART;VALUE=DATE:20260824'), 'datas dos eventos')
    const lidos = titulos(conteudo)
    return `GET ${pedida} → 2 VEVENT (05/08 e 24/08): ${lidos.join(' | ')}`
  })

  await cenario('C4', 'Trocar o projeto muda o arquivo', async () => {
    await doZero()
    await periodo('Todas')
    await page.getByText('8 itens').waitFor()
    await projeto('Reforço Escolar')
    await page.getByText('3 itens').waitFor()
    const { conteudo } = await exportar('C4-pendencias-reforco-escolar.ics')
    const pedida = (await exports()).at(-1)
    conferir(pedida === `${EXPORT}?period=todas&projectId=1`, `pedida: ${pedida}`)
    conferir(eventos(conteudo) === 3, `VEVENT: ${eventos(conteudo)}`)
    const descricoes = [...conteudo.replace(/\r\n /g, '').matchAll(/DESCRIPTION:(.*)/g)].map((achado) => achado[1])
    conferir(descricoes.every((descricao) => descricao.startsWith('Reforço Escolar')), `projetos: ${descricoes.join(' | ')}`)
    return `GET ${pedida} → 3 VEVENT, todos do Reforço Escolar: ${titulos(conteudo).join(' | ')}`
  })

  await cenario('C5', 'Nada para exportar', async () => {
    await doZero()
    await periodo('Hoje')
    await page.getByText('Nenhuma pendência para os filtros selecionados.').waitFor()
    conferir(await botao.isDisabled(), 'o botão deveria estar desabilitado')
    await botao.click({ force: true }).catch(() => {})
    await page.waitForTimeout(500)
    const pedidas = await exports()
    conferir(pedidas.length === 0, `não deveria sair requisição: ${pedidas}`)
    return 'Período = Hoje → 0 itens · "Exportar .ics" desabilitado · nenhuma requisição de export'
  })

  await cenario('C6', 'Erro: export falha', async () => {
    await doZero()
    await falhar('GET', '/transactions/pending/export.ics', 500, 'banco de dados indisponível')
    let baixou = false
    const anotar = () => { baixou = true }
    page.on('download', anotar)
    await botao.click()
    await page.getByText('banco de dados indisponível').waitFor()
    await page.waitForTimeout(800)
    page.off('download', anotar)
    await limparFalhas()
    conferir(!baixou, 'não deveria baixar arquivo')
    conferir(await botao.isEnabled(), 'o botão deveria voltar ao normal')
    await temNaTela('7 itens', 'Oficina de teatro — Materiais')
    return '500 → toast "banco de dados indisponível" · nenhum download · botão habilitado de novo · lista com 7 itens'
  })

  return t.terminar()
}
