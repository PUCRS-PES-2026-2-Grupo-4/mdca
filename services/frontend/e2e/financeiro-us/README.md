# E2E do módulo financeiro (user stories)

Scripts Playwright que exercitam as US do financeiro contra o stack real (`make up`, Postgres). Os dados entram pela UI. As datas são relativas ao "hoje" do servidor (`GET /today`), então os cenários valem em qualquer dia.

| Script | US | O que faz |
|---|---|---|
| `p1-gestao.mjs` | apoio | Cria Projeto Alfa e Projeto Beta na gestão |
| `p2-contas.mjs` | US12 | Contas bancárias e caixa físico |
| `p3-lancamentos.mjs` | US1, US2, US10, US14 | Parceiros, categorias e os 12 lançamentos de `dados.mjs` (`node p3-lancamentos.mjs N` retoma do item N) |
| `p4-filtros.mjs` | US2, US4 | Meses vizinhos, filtros, saldo filtrado |
| `p5-pendencias.mjs` | US7, US8, US16 | Períodos, projeção, export `.ics` |
| `p6-visoes.mjs`, `p6b-detalhes.mjs` | US3, US9, US10, US11 | Orçamento, visão geral, parceiros |
| `p7-acoes.mjs` | US2, US5, US14 | Pagar, editar, cancelar, reativar, excluir, anexos, auditoria |
| `p8-relatorios.mjs` | US6, US13, US15 | Export CSV/XLSX com critérios e colunas; importação |
| `p9-extras.mjs` | US1, US2, US10 | Validações, recorrente pago, nova contribuição |
| `verifica.mjs` | — | Asserções das correções (#348–#351): `projecao`, `relatorio`, `metricas`, `pequenos` |
| `consulta-api.mjs` | — | `node consulta-api.mjs "GET /api/financeiro/<rota>"` com o token da sessão |

As fases `p*` registram o estado da tela no stdout, sem asserções. `verifica.mjs` sai com código 1 se algum caso falhar e calcula os valores esperados a partir de `dados.mjs`.

## Rodar

```sh
cd services/frontend/e2e/financeiro-us
npm i --no-save playwright-core   # usa o Chromium de ~/.cache/ms-playwright
```

| Objetivo | Comando |
|---|---|
| Bateria completa (banco limpo, stack no ar) | `./rodar-todos.sh` |
| Verificar uma branch com banco novo | `./verificar-worktree.sh <checkout> <alvo>` |
| Só a verificação (banco com `p1`–`p3`, sem pagamentos) | `node verifica.mjs <alvo>` |

`verificar-worktree.sh` derruba o stack ativo (sem apagar volumes) e sobe o do checkout com `COMPOSE_PROJECT_NAME` novo, ou seja, banco vazio. Depois cadastra `p1`–`p3` e roda `verifica.mjs`. Os `container_name` do Compose são fixos: um stack por vez.

| Variável | Padrão |
|---|---|
| `BASE_URL` | `http://localhost:3000` |
| `E2E_EMAIL` / `E2E_SENHA` | `admin@example.com` / `change-me-admin` |
| `CHROMIUM_PATH` | `~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome` |
| `SAIDA` | `./saida` (screenshots, downloads, logs) |
