# INT-05 · Registrar pagamento de uma pendência — cenários E2E

Issue: #147 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. C1, C2 e C3 são um fluxo só
(o pagamento feito em C1 é conferido nas outras telas); os demais começam com o banco na semente.

O botão "Marcar como pago" / "Registrar pago" só escrevia no console. Agora chama
`POST /transactions/{id}/payment`: o backend cria o lançamento pago a partir da pendência, e a tela
só pede e recarrega.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Pagar uma pendência avulsa | Pendências, 30 dias, 7 itens | clico em "Marcar como pago" em "Oficina de teatro — Materiais" (planejado, R$ 1.800,00) | sai `POST /api/financeiro/transactions/78/payment`; toast "Pagamento registrado."; a pendência some: "6 itens"; a pagar − R$ 44.000,00; saldo atual + R$ 33.710,00 |
| C2 | O pagamento virou lançamento | depois de C1 | vou a Lançamentos pela barra lateral | "Oficina de teatro — Materiais" aparece como **paga**, com data 25/08/2026; saídas R$ 47.690,00 (eram 45.890,00); pendentes R$ 48.800,00 (eram 50.600,00); continuam 15 lançamentos (a pendência virou o lançamento, não duplicou) |
| C3 | Visão Geral e orçamento refletem | depois de C1 | vou à Visão Geral pela barra lateral | linha "Saúde em Movimento" com despesas R$ 1.800,00 e planejado R$ 0,00; barra de orçamento do projeto em "R$ 1.800,00 de R$ 25.000,00 · 7%" |
| C4 | Receber uma entrada | semente; "Doação — Instituto Horizonte" atrasada (24/08) | clico em "Registrar pago" nela | sai `POST …/transactions/77/payment`; toast "Recebimento registrado."; "6 itens"; a receber + R$ 8.000,00; saldo atual + R$ 43.510,00 |
| C5 | Pendência recorrente avança | semente; "Folha de pagamento — Agosto" atrasada (05/08, mensal) | clico em "Marcar como pago" nela | sai `POST …/transactions/79/payment`; ela sai de ATRASADAS e reaparece no grupo de 05/09; continuam "7 itens"; saldo atual + R$ 3.510,00 |
| C6 | **Erro:** pagamento falha | `POST /transactions/78/payment` respondendo 500 "banco de dados indisponível" | clico em "Marcar como pago" em "Oficina de teatro — Materiais" | toast de erro com a mensagem do backend; a pendência continua na lista ("7 itens", cards iguais); o botão volta a ficar habilitado |
