# INT-01 · Visão geral pela API — cenários E2E

Issue: #143 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. Cada cenário começa com o
banco na semente (a página é recarregada), para os números não dependerem da ordem.

A tela deixa de calcular o resumo no navegador: uma chamada a `GET /pages/visao-geral?month=`
devolve tudo o que ela mostra, e a conta passa a ser do backend (no mock, `mocks/calculos/`).

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Uma chamada traz a tela inteira | agosto/2026 | abro a Visão Geral pela barra lateral | sai **uma** `GET /api/financeiro/pages/visao-geral?month=2026-08` e nenhuma busca de lançamentos; entradas R$ 91.200,00, saídas R$ 45.890,00, saldo + R$ 45.310,00, planejado R$ 50.600,00, saldo projetado (30d) R$ 4.520,00; "7 lançamentos recorrentes ativos" |
| C2 | Mês negativo | Visão Geral em agosto | volto um mês | sai `…?month=2026-07`; "Julho 2026"; saldo − R$ 9.800,00 em tom de erro; entradas R$ 25.000,00; saídas R$ 34.800,00 |
| C3 | Mês só com planejado | Visão Geral em agosto | avanço um mês | sai `…?month=2026-09`; "Sem despesas no mês." e "Sem receitas no mês."; planejado R$ 15.700,00; a projeção de 30 dias continua R$ 4.520,00 (é relativa a hoje, não ao mês) |
| C4 | Resultado por projeto | agosto/2026 | olho a tabela e clico em "Geral" | linha Total com R$ 91.200,00 / R$ 45.890,00 / + R$ 45.310,00 / R$ 50.600,00; o clique leva a Lançamentos com `projetoId=5` e a busca sai com `projectId=5` |
| C5 | Escrita em outra tela reflete aqui | agosto/2026 | crio em Lançamentos a entrada paga "Rifa beneficente" de R$ 1.000,00 e volto pela barra lateral | a Visão Geral pede o resumo de novo; entradas R$ 92.200,00; saldo + R$ 46.310,00; "Rifa beneficente" no topo dos últimos lançamentos |
| C6 | **Erro:** resumo fora do ar | `GET /pages/visao-geral` respondendo 500 "banco de dados indisponível" | abro a Visão Geral | aparece o estado de erro com a mensagem do backend e "Tentar de novo", em vez de esqueletos sem fim; uma resposta 500 só (sem nova tentativa automática); limpando a falha, "Tentar de novo" traz os números de agosto |
