# INT-03 · Lançamentos: criar, editar, excluir, cancelar e reativar — cenários E2E

Issue: #145 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. Cada cenário começa com o
banco na semente (a página é recarregada), para os números não dependerem da ordem.

As cinco escritas passam a falar HTTP. As regras que só o formulário conhecia (motivo obrigatório,
referências válidas, cancelado não se edita) passam a ser do backend, e o que ele recusa aparece
para quem está usando.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Criar | agosto/2026 com 15 lançamentos | crio a entrada paga "Rifa beneficente" de R$ 1.000,00 | sai `POST /api/financeiro/transactions`; toast "Lançamento criado."; 16 lançamentos; entradas R$ 92.200,00; saldo R$ 46.310,00 |
| C2 | Cancelar com motivo | "Contrato Dev — Sprint 14" pago | cancelo com o motivo "lançado em duplicidade" | sai `POST …/transactions/91/cancellation`; a linha fica esmaecida, com badge "Cancelado" e o motivo; saídas R$ 17.390,00; saldo R$ 73.810,00 |
| C3 | Reativar | "Campanha de captação" cancelado | clico em Reativar | sai `DELETE …/transactions/81/cancellation`; a linha volta como "Pendente", sem o motivo; pendentes R$ 53.400,00; só o botão dessa linha entra em carregamento |
| C4 | Excluir com motivo | "Consultoria pedagógica" | excluo com o motivo "erro de digitação" | sai `DELETE …/transactions/86?reason=erro de digitação`; 14 lançamentos; entradas R$ 83.200,00 |
| C5 | Editar reflete nas outras telas | "Uniformes — Futsal" de R$ 3.200,00 | edito o valor para R$ 4.000,00 e vou para a Visão Geral pela barra lateral | sai `PUT …/transactions/84`; pendentes R$ 51.400,00 em Lançamentos; "Planejado" R$ 51.400,00 na Visão Geral |
| C6 | **Erro:** backend recusa ao salvar | `POST /transactions` respondendo 400 "amount inválido" | tento criar um lançamento | a mensagem aparece **dentro do formulário**, que continua aberto com os dados; nenhum toast de sucesso; a lista segue com 15 itens; fechando e abrindo de novo, o erro não reaparece |
| C7 | **Erro:** excluir falha | `DELETE /transactions/{id}` respondendo 500 | confirmo a exclusão | toast de erro com a mensagem do backend; o diálogo continua aberto; o lançamento segue na lista (15 itens) |
