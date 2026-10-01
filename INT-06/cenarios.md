# INT-06 · Orçamentos pela API: busca e CRUD — cenários E2E

Issue: #148 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. Cada cenário começa com o
banco na semente (a página é recarregada), salvo quando diz "depois de".

Os cards mostravam números fixos do protótipo (Inclusão Digital com R$ 37.000 realizados e o selo
"Atenção"), que não mudavam com nenhum lançamento. Agora vêm de `GET /budgets/search`, que deriva
realizado, planejado e disponível dos lançamentos, e criar/editar/excluir falam com `/budgets`.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Cards derivados dos lançamentos | semente | abro Orçamento pela barra lateral | sai uma `GET /api/financeiro/budgets/search`; subtítulo "Agosto 2026" (o mês que o backend usou); 4 cards; Inclusão Digital com realizado R$ 28.500 e disponível R$ 11.500, **sem** "Atenção" (antes: R$ 37.000 fixos, com o selo) |
| C2 | Editar muda o alerta, aqui e na Visão Geral | Inclusão Digital com limite de R$ 40.000 | edito o valor para 20000 e vou à Visão Geral | sai `PUT …/budgets/3`; toast "Orçamento atualizado."; o card passa a "Orçamento fixo: R$ 20.000", com "Atenção" e disponível negativo (-R$ 8.500); na Visão Geral a barra do projeto fica "R$ 28.500,00 de R$ 20.000,00 · 143%" |
| C3 | Criar com outro período | Reforço Escolar só tem orçamento mensal | crio Reforço Escolar · 120000 · Anual | sai `POST …/budgets` (201); toast "Orçamento criado."; 5 cards; o novo soma o ano: receitas +R$ 73.000 e planejado R$ 10.100 (o mensal mostra +R$ 48.000 e R$ 5.600) |
| C4 | **Erro natural:** orçamento duplicado | Reforço Escolar já tem orçamento mensal | tento criar Reforço Escolar · 1000 · Mensal | o backend responde `409`; a mensagem "Reforço Escolar já tem um orçamento mensal." aparece **dentro do formulário**, que continua aberto com os dados; continuam 4 cards; fechando e abrindo de novo, o erro não reaparece |
| C5 | Excluir | 4 cards | excluo o orçamento de Saúde em Movimento | sai `DELETE …/budgets/4` (204); toast "Orçamento excluído."; 3 cards |
| C6 | Lançamento pago mexe no card | Futsal Comunitário com realizado R$ 0 e planejado R$ 3.200 | pago a pendência "Uniformes — Futsal" em Pendências e volto a Orçamento | o card do Futsal passa a realizado R$ 3.200, planejado R$ 0 e disponível R$ 26.800 |
| C7 | **Erro:** excluir falha | `DELETE /budgets/4` respondendo 500 "banco de dados indisponível" | confirmo a exclusão de Saúde em Movimento | a mensagem do backend aparece **dentro do diálogo**, que continua aberto para tentar de novo; o card segue na tela (4 cards); ao reabrir o diálogo, o erro não reaparece |
| C8 | **Erro:** busca fora do ar | `GET /budgets/search` respondendo 500 | abro Orçamento | estado de erro com "Tentar de novo" no lugar dos cards; limpando a falha, a nova tentativa traz os 4 cards |
