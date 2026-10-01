# INT-02 · Lançamentos: busca e métricas — cenários E2E

Issue: #144 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026, banco na semente.

A lista e os quatro cards passam a vir de uma chamada só, `GET /transactions/search`. O filtro, a
ordenação e as somas saem do frontend: quem calcula as métricas é o backend (aqui, o mock), sobre o
mesmo conjunto filtrado.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Uma chamada traz lista e cards | Lançamentos em agosto/2026 | a tela carrega | sai `GET /api/financeiro/transactions/search?month=2026-08`; 15 lançamentos; saldo R$ 45.310,00, entradas R$ 91.200,00, saídas R$ 45.890,00, pendentes R$ 50.600,00 |
| C2 | Busca por descrição no backend, sem acento | agosto/2026 | digito "doacao" | a requisição leva `search=doacao`; 3 lançamentos; card vira "Saldo filtrado"; entradas R$ 16.200,00 e pendentes R$ 8.000,00 |
| C3 | Filtro de tipo muda os cards | agosto/2026 | marco Tipo = Entrada | a requisição leva `type=entrada`; 6 lançamentos; pendentes R$ 8.000,00; saídas R$ 0,00 |
| C4 | Filtro de status | agosto/2026 | marco Status = Cancelado | `status=cancelado`; 1 lançamento, "Campanha de captação", com o motivo "Campanha adiada para setembro" |
| C5 | Troca de mês | agosto/2026, sem filtros | volto para julho | `month=2026-07`; 3 lançamentos; saldo −R$ 9.800,00 em tom de erro; pendentes R$ 0,00 |
| C6 | Chegando da Visão Geral já filtrado | Visão Geral de agosto | clico na linha "Reforço Escolar" de Resultado por projeto | a busca sai com `month=2026-08&projectId=1`; 4 lançamentos; entradas R$ 48.000,00 |
| C7 | **Erro:** busca fora do ar | `GET /transactions/search` respondendo 500 | troco de mês | aparece "Não foi possível carregar os lançamentos" com a mensagem do backend e "Tentar de novo", os cards mostram "—", e só **uma** requisição foi feita; ao limpar a falha e tentar de novo, a lista volta |
