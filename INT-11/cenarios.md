# INT-11 · Mock server do financeiro — cenários E2E

Issue: #153 · Ambiente: `npm run dev:mock` (mock ligado), data do mock 25/08/2026, banco na semente.

Escopo desta task: a **base** do mock server (MSW, flag, banco em memória, relógio, falhas forçadas)
com as telas ainda no caminho antigo, agora lendo o mesmo banco. As rotas do contrato entram uma a
uma, junto com a integração de cada tela (INT-00 a INT-10). O critério é: nada muda para quem usa.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Mock liga com a flag | app em `dev:mock` | abro `/financeiro/lancamentos` | o service worker `mockServiceWorker.js` controla a página, `window.__mdcaMock` existe e o console mostra "[MSW] Mocking enabled" |
| C2 | Rota fora do mock é barulhenta | mock ligado | a página faz `GET /api/financeiro/rota-que-nao-existe` | resposta `501` com `{ "error": "Rota não implementada no mock: GET /rota-que-nao-existe" }` |
| C3 | Erro forçado | `__mdcaMock.falhar({ metodo: 'GET', caminho: '/rota-que-nao-existe', status: 500 })` | a página repete a requisição | resposta `500` com `{ "error": … }`; depois de `__mdcaMock.limpar()` volta a `501` |
| C4 | Lançamentos igual à `main` | mock ligado, agosto/2026 | abro Lançamentos | 15 lançamentos; saldo do mês R$ 45.310,00; entradas pagas R$ 91.200,00; saídas pagas R$ 45.890,00; pendentes R$ 50.600,00 |
| C5 | Orçamento igual à `main` | mock ligado | abro Orçamento | 4 cards (Reforço Escolar, Futsal Comunitário, Inclusão Digital, Saúde em Movimento) com os números do protótipo; Inclusão Digital com realizado R$ 37.000 |
| C6 | Um banco só para as telas | mock ligado | crio a entrada paga "Rifa beneficente" de R$ 1.000,00 em Lançamentos e vou para Visão Geral pela barra lateral | Lançamentos mostra 16 itens e entradas R$ 92.200,00; a Visão Geral mostra entradas R$ 92.200,00 e o lançamento em "Últimos lançamentos"; ao recarregar a página, volta para 15 itens |
| C7 | Sem a flag, nada de mock | app em `npm run dev` (sem flag) | abro Lançamentos | nenhum service worker registrado, `window.__mdcaMock` indefinido e a tela funciona como antes |
| C8 | Mock só entra no bundle com a flag | — | `VITE_API_MOCK=0 npm run build` e depois `npm run build` | sem a flag, `dist/assets` tem um único JS, sem `setupWorker` nem `Mocking enabled`; o build de produção padrão sai com o chunk do mock, porque `.env.production` liga a flag enquanto não há backend publicado |
