# INT-04 · Pendências pela API: busca, cards e projeção — cenários E2E

Issue: #146 · Ambiente: `npm run dev:mock`, data do mock 25/08/2026. Cada cenário começa com o
banco na semente (a página é recarregada), para os números não dependerem da ordem.

A tela tinha cards e gráfico fixos (`MOCK_STATS`, `MOCK_PROJECAO`) e filtrava no navegador as três
pendências que vinham do resumo da Visão Geral. Agora lista, cards e gráfico vêm de
`GET /transactions/pending/search`, e os dois filtros viram parâmetros da busca.

| # | Cenário | Dado | Quando | Então |
|---|---------|------|--------|-------|
| C1 | Padrão: 30 dias | semente | abro Pendências pela barra lateral | sai `GET /api/financeiro/transactions/pending/search?period=30d` e nada de `/pages/visao-geral`; "7 itens"; o grupo ATRASADAS vem primeiro, com "Folha de pagamento — Agosto"; cards: saldo atual + R$ 35.510,00, a receber + R$ 16.000,00, a pagar − R$ 45.800,00, projetado + R$ 4.520,00 |
| C2 | Período recorta lista e "a receber/a pagar" | Pendências em 30 dias | escolho Período = Atrasadas | sai `…?period=atrasadas`; "2 itens"; a receber + R$ 8.000,00; a pagar − R$ 32.000,00; saldo atual e projetado **não mudam** |
| C3 | Período sem nada | Pendências em 30 dias | escolho Período = Hoje | sai `…?period=hoje`; "0 itens" e "Nenhuma pendência para os filtros selecionados."; a receber e a pagar zerados |
| C4 | Todas | Pendências em 30 dias | escolho Período = Todas | sai `…?period=todas`; "8 itens"; aparece "Material escolar Q4" (25/09), que ficava fora dos 30 dias; a pagar − R$ 50.300,00 |
| C5 | Projeto recorta tudo | Período = Todas | escolho Projeto = Reforço Escolar | sai `…?period=todas&projectId=1`; "3 itens", todos do Reforço Escolar; saldo atual + R$ 73.000,00 e projetado + R$ 90.400,00 (os cards de saldo agora mudam, porque o projeto é escopo) |
| C6 | Gráfico vem da API | semente, 30 dias | olho "Projeção do saldo" | cinco marcos no eixo: Atrasadas, Hoje, +7d, +14d, +30d; os valores são os da resposta (hoje R$ 35.510,00 → +30d R$ 4.520,00), e não os fixos de antes |
| C7 | **Erro:** busca fora do ar | `GET /transactions/pending/search` respondendo 500 "banco de dados indisponível" | abro Pendências | estado de erro com a mensagem do backend e "Tentar de novo", sem cards com número inventado; uma resposta 500 só (sem nova tentativa automática); limpando a falha, "Tentar de novo" traz os 7 itens |
