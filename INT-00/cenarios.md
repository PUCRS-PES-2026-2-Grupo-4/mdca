# INT-00 · Cliente HTTP e adapters do financeiro — cenários E2E

Issue: #142 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026, banco na semente.

Esta task não muda o que as telas fazem: entrega a camada que as próximas integrações usam
(`api/client`, `ApiError`, política de novas tentativas, adapters, ids numéricos) e o componente
`ErrorState`. Por isso os cenários exercitam o cliente de verdade dentro do app, no navegador, e
conferem que as telas seguem iguais.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Cliente fala com a API pelo caminho real | app com mock ligado | o cliente do app faz `api.get('/financeiro/rota-que-nao-existe')` | a requisição sai para `/api/financeiro/rota-que-nao-existe` e a chamada rejeita com `ApiError` de `status` 501 e a mensagem do backend |
| C2 | Query string montada pelo cliente | — | `api.get('/financeiro/rota-que-nao-existe', { query: { month: '2026-08', type: ['entrada','saida'], search: '', projectId: undefined } })` | a URL pedida termina em `?month=2026-08&type=entrada,saida` (vazios de fora, lista por vírgula) |
| C3 | Erro do contrato vira `ApiError`, sem repetir | falha 422 "categoria inválida" armada no mock | uma query do `queryClient` do app chama a rota | rejeita com `status` 422 e mensagem "categoria inválida", com **uma** requisição só (sem novas tentativas) |
| C4 | Sem conexão é tentado de novo | o `fetch` falha por rede (requisição abortada pelo navegador) | uma query do `queryClient` do app chama a rota | rejeita com `ApiError` de `status` 0 depois de **3** requisições (1 + 2 novas tentativas) |
| C5 | `ErrorState` na vitrine | — | abro `/componentes` e clico em "Tentar de novo" | o bloco "Não foi possível carregar" aparece nas três variações e o clique dispara o `onRetry` |
| C6 | Lançamentos segue funcionando com id numérico | agosto/2026 | crio, edito, cancelo, reativo e excluo um lançamento | cada ação reflete na lista e nos cards; nenhum aviso de `key` duplicada no console |
| C7 | Visão Geral e Pendências iguais | banco na semente | abro as duas telas | Visão Geral: entradas R$ 91.200,00, saídas R$ 45.890,00, planejado R$ 50.600,00, projetado R$ 4.520,00; Pendências como na `main`: 1 item no período de 30 dias ("Oficina de teatro — Materiais"); a tela só passa a listar tudo na INT-04 |
