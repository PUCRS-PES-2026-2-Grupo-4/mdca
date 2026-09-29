# Financeiro — routes the frontend needs

> **Status: draft.** Derived from what the pages in `services/frontend/src/pages/financeiro`
> currently show and let the user do (backed by mocks today). Meant as the basis for aligning
> with the `financial-service`.

## Conventions

- **Service base path:** `/api/v1` (already present in the `financial-service` router).
  In the frontend, Vite proxies `/api/financeiro/*` → `http://localhost:8080/api/v1/*`
  (see `services/frontend/vite.config.ts`). Paths in this document are relative to the base.
- **Reads are page-based:** one `GET /pages/<page>` call returns everything the screen needs to render
  (data, totals, filter options and form options). No multiple calls per screen.
- **Writes are item-based:** create, edit, remove and state-change actions use resources
  (`/transactions`, `/budgets`, …).
- **Money values** travel as **decimal strings** (`"1500.50"`), like the `financial-service`
  (`NUMERIC(14,2)`). The frontend converts to `number` in an adapter under `api/services/financeiro`.
- **Dates** are ISO: `yyyy-mm-dd`; months are `yyyy-mm`.
- **Errors:** `{ "error": "message" }` with 400 (validation), 404, 422 (invalid reference) and 500,
  as `category` and `transaction` already do on branch `feature/17-backend-financeiro-crud-lancamento`.
- **Ids** are numeric. The mock currently uses `"TXN-0091"` for transactions; this becomes a `number`,
  and any display format is the frontend's responsibility.
- **Enum values** keep the ones the UI uses today (`entrada | saida | planejado`,
  `pago | pendente | cancelado`, `mensal | quinzenal | semanal`, `Mensal | Semestral | Anual`).
  Translating them is an open decision, see section 4.

### Vocabulary (frontend ⇄ backend)

| Frontend (mock)                  | Backend                                   |
| -------------------------------- | ----------------------------------------- |
| lançamento                       | `transaction`                             |
| orçamento                        | `budget`                                  |
| categoria                        | `category`                                |
| conta / caixa                    | `account`                                 |
| projeto                          | `projectId` (the project lives in gestão) |
| parceiro / doador                | `partner` (**new**, see "Gaps")           |
| type `entrada/saida/planejado`   | `type` (same values)                      |
| status `pago/pendente/cancelado` | `status` (same values)                    |

---

## 1. Reads — one route per page

> **Project names:** every `projectName` in the responses is resolved by the `financial-service`, which
> calls the `management-service` when needed. The frontend never joins project data itself.

### 1.1 Visão geral — `GET /pages/visao-geral?month=yyyy-mm`

Page: `visao-geral`. Replaces `obterResumoFinanceiro` (today computed on the client over the mock).
`month` is optional (default: current month).

```jsonc
{
  "month": "2026-08",
  "result": {                       // top cards
    "income": "90000.00",           // paid income in the month
    "expenses": "78690.00",         // paid expenses in the month
    "balance": "11310.00",
    "planned": "17800.00",          // sum of the month's pending items (any type)
    "projectedBalance30d": "22820.00"
  },
  "latestTransactions": [ /* TransactionSummary, up to 3, date <= today, not cancelled */ ],
  "activeRecurringCount": 6,
  "upcomingDue": [ /* TransactionSummary, up to 3 nearest pending items */ ],
  "budgetUsage": [
    { "projectId": 1, "projectName": "Reforço Escolar", "total": "50000.00", "spent": "0.00", "pct": 0 }
  ],
  "expensesByCategory": [ { "categoryId": 3, "categoryName": "Pessoal", "amount": "60500.00", "pct": 76.9 } ],
  "incomeByCategory":   [ { "categoryId": 1, "categoryName": "Doações",  "amount": "23000.00", "pct": 25.5 } ],
  "byProject": [
    { "projectId": 1, "projectName": "Reforço Escolar", "income": "…", "expenses": "…", "balance": "…", "planned": "…" }
  ],
  "totalByProject": { "income": "…", "expenses": "…", "balance": "…", "planned": "…" }
}
```

`TransactionSummary` (used in the short lists and in the Transactions list):

```jsonc
{
  "id": 91,
  "description": "Contrato Dev — Sprint 14",
  "type": "saida",
  "status": "pago",
  "amount": "28500.00",
  "date": "2026-08-22",
  "categoryId": 3, "categoryName": "Pessoal",
  "projectId": 3,  "projectName": "Inclusão Digital",
  "accountId": 1,  "accountName": "Conta Corrente — Banco do Brasil",
  "recurring": false,
  "cancelReason": null
}
```

Links from this page to other screens pass filters through the frontend URL
(`/financeiro/lancamentos?mes=…&categoria=…&projeto=…&status=…`). With a backend, these filters
become **ids** (`categoryId`, `projectId`), and `GET /pages/lancamentos` accepts them.

### 1.2 Lançamentos — `GET /pages/lancamentos`

Page: `lancamentos`. Replaces `listarLancamentos` plus the `CATEGORIAS`, `PROJETOS`, `CONTAS` and
`PARCEIROS` constants.

Query (all optional; multiple values are comma-separated):

| Param        | Example         | Notes                                  |
| ------------ | --------------- | -------------------------------------- |
| `month`      | `2026-08`       | without it, returns all months         |
| `search`     | `folha`         | matches the description, accent- and case-insensitive |
| `type`       | `entrada,saida` |                                        |
| `status`     | `pago,pendente` |                                        |
| `categoryId` | `1,3`           |                                        |
| `projectId`  | `2`             |                                        |

```jsonc
{
  "transactions": [ /* TransactionDetail[], sorted by date desc */ ],
  "totals": {                       // over the filtered items
    "income": "…",                  // paid income
    "expenses": "…",                // paid expenses
    "balance": "…",
    "pending": "…"                  // sum of pending items
  },
  "options": {                      // filters and form selects — avoids extra calls
    "categories": [ { "id": 1, "name": "Doações", "kind": "receita" } ],
    "projects":   [ { "id": 1, "name": "Reforço Escolar" } ],
    "accounts":   [ { "id": 1, "name": "Conta Corrente — Banco do Brasil" } ],
    "partners":   [ { "id": 1, "name": "Parceiro A" } ]
  }
}
```

`TransactionDetail` = `TransactionSummary` + the fields used by the edit form:

```jsonc
{
  "partnerId": 1, "partnerName": "Parceiro A",
  "notes": "…",
  "attachments": [ { "id": 7, "name": "NF-2891.pdf", "url": "…" } ],
  "recurrence": {                   // null when not recurring
    "frequency": "mensal",          // mensal | quinzenal | semanal
    "end": { "mode": "nunca" }      // { mode: "ocorrencias", value: "12" } | { mode: "data", value: "2026-12-31" }
  }
}
```

> Categories carry a `kind` (`receita`/`despesa`) because the form and the filter only offer
> income categories for `entrada` and expense categories for the other types.

### 1.3 Pendências — `GET /pages/pendencias`

Page: `pendencias`. Today the cards, the projection and the list are fixed mocks
(`MOCK_STATS`, `MOCK_PROJECAO`), and filtering happens on the client. It moves to the server.

| Param       | Values                                        | Default |
| ----------- | --------------------------------------------- | ------- |
| `period`    | `atrasadas`, `hoje`, `7d`, `30d`, `todas`     | `30d`   |
| `projectId` | project id (omit = all)                       |         |

```jsonc
{
  "today": "2026-08-25",
  "stats": {
    "currentBalance": "35210.00",   // current (paid) balance
    "receivable": "49000.00",
    "payable": "61390.00",
    "projectedBalance30d": "22820.00"
  },
  "projection": [                   // "Balance projection" chart
    { "milestone": "atrasadas", "balance": "38410.00" },
    { "milestone": "hoje",      "balance": "35210.00" },
    { "milestone": "+7d",       "balance": "33210.00" },
    { "milestone": "+14d",      "balance": "29610.00" },
    { "milestone": "+30d",      "balance": "22820.00" }
  ],
  "groups": [                       // grouped by due date; "atrasadas" (overdue) first
    { "key": "atrasadas", "items": [ /* TransactionSummary */ ] },
    { "key": "2026-08-25", "items": [ /* … */ ] }
  ],
  "total": 7,
  "options": { "projects": [ { "id": 1, "name": "Reforço Escolar" } ] }
}
```

`stats` and `projection` respect the project filter; the period only filters `groups`.

### 1.4 Orçamentos — `GET /pages/orcamentos?month=yyyy-mm`

Page: `orcamento`. Replaces `listarOrcamentos` and the hard-coded `PROJETOS_DO_FORM` table.

```jsonc
{
  "month": "2026-08",
  "budgets": [
    {
      "id": 3,
      "projectId": 3, "projectName": "Inclusão Digital",
      "period": "Mensal",             // Mensal | Semestral | Anual
      "amount": "40000.00",           // total budget
      "realized": "37000.00",         // realized spend (paid expenses)
      "planned": "0.00",              // pending planned
      "available": "3000.00",
      "income": "30000.00",
      "expenses": "37000.00",
      "balance": "-7000.00",
      "overLimit": true               // hasWarning
    }
  ],
  "options": { "projects": [ { "id": 1, "name": "Reforço Escolar" } ] }
}
```

The card shows realized × planned × limit. These values are **derived from transactions**;
the client recalculates nothing.

### 1.5 Parceiros, Relatórios, Auditoria

Today these are just the "under construction" screen. **Reserve** the names, with no contract yet:

- `GET /pages/parceiros`
- `GET /pages/relatorios`
- `GET /pages/auditoria`

Audit is already mentioned in the UI: cancelling and deleting a transaction ask for a reason that
"is recorded in the audit log" (see 2.1).

---

## 2. Writes — per item

### 2.1 Transactions (`/transactions`)

Screen: `lancamentos`, form `lancamento-form`, `ConfirmDialog` with a reason.
The first four already exist on branch `feature/17-…`; the rest are new.

| UI action                           | Route                                         | Body / response                           |
| ----------------------------------- | --------------------------------------------- | ----------------------------------------- |
| "+ Novo lançamento"                 | `POST /transactions`                          | `TransactionInput` → `201` + `TransactionDetail` |
| Edit (pencil)                       | `PUT /transactions/{id}`                      | `TransactionInput` → `200` + `TransactionDetail` |
| Delete (trash)                      | `DELETE /transactions/{id}`                   | `{ "reason": "duplicate" }` → `204`       |
| Cancel (⊘)                          | `POST /transactions/{id}/cancellation`        | `{ "reason": "…" }` → `200` + detail (`status=cancelado`) |
| Reactivate (only if cancelled)      | `DELETE /transactions/{id}/cancellation`      | → `200` + detail (`status=pendente`, reason cleared) |
| Register as paid (Pending screen)   | `POST /transactions/{id}/payment`             | `{ "date"?: "yyyy-mm-dd" }` → `200`       |
| Attach file                         | `POST /transactions/{id}/attachments`         | `multipart/form-data` (`file`) → `201` + attachment |
| Remove attachment (× in `FileInput`)| `DELETE /transactions/{id}/attachments/{attachmentId}` | → `204`                          |

`TransactionInput`:

```jsonc
{
  "type": "entrada",              // entrada | saida | planejado
  "description": "Doação mensal — Parceiro A",
  "amount": "15000.00",
  "date": "2026-08-20",
  "categoryId": 1,
  "projectId": 1,
  "accountId": 1,
  "status": "pago",               // pago | pendente | cancelado
  "partnerId": 1,                 // optional
  "notes": "",                    // optional
  "recurrence": {                 // optional (null = not recurring)
    "frequency": "mensal",
    "end": { "mode": "nunca" }
  }
}
```

Rules the backend must enforce (today only the frontend "knows" them):

- **Delete** requires a `reason` (goes to the audit log). Since `DELETE` with a body doesn't always
  survive proxies, the alternative is `DELETE /transactions/{id}?reason=…`. **To decide.**
- **Cancel** requires a `reason`; it is stored as `cancelReason` and returned in the list
  (the row displays the reason).
- **Register as paid** (business rule described in `pendencias/index.tsx`): it does not just flip the
  status — the backend generates the actual transaction, inheriting amount, type, project, account,
  category, etc. from the pending item. The response must include the created transaction
  (and the updated pending item).
- Edit/cancel do not apply to `cancelado` items (only Reactivate and Delete appear in the UI).
- Every transaction mutation changes the aggregates of Overview, Pending and Budgets;
  the frontend invalidates the whole `['financeiro', …]` key, so no extra route is needed.

### 2.2 Budgets (`/budgets`)

Screen: `orcamento`, `BudgetForm` (Project, Total amount, Period) and the delete confirmation.

| UI action             | Route                   | Body / response                            |
| --------------------- | ----------------------- | ------------------------------------------ |
| "+ Novo orçamento"    | `POST /budgets`         | `BudgetInput` → `201` + card (format 1.4)  |
| Edit                  | `PUT /budgets/{id}`     | `BudgetInput` → `200` + card               |
| Delete                | `DELETE /budgets/{id}`  | → `204`                                    |

```jsonc
// BudgetInput
{ "projectId": 3, "amount": "40000.00", "period": "Mensal" }   // Mensal | Semestral | Anual
```

- A project has at most **one** budget per period — `409` if one already exists.
- `DELETE` must handle linked transactions (`budget_id` is already `ON DELETE SET NULL` in the schema).
- **Note — `budgets.account_id`:** the schema requires it (`NOT NULL`), but `BudgetInput` and the form have no account.
  This is intentionally left undecided; `BudgetInput` may gain an `accountId` field or the schema may change.
- The UI has no per-category items (`budget_items`) today; the route stays out until there's a screen.

### 2.3 Categories, accounts, partners (no edit screen today)

They only appear as select options. The reads come in `options` (1.2). Maintenance routes,
for when there is a screen (or for initial seeding):

| Resource       | Routes                                                                | Status |
| -------------- | --------------------------------------------------------------------- | ------ |
| `/categories`  | `GET`, `POST`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}`               | exists on `feature/19-…` |
| `/accounts`    | `GET`, `POST`, `PUT /{id}`, `DELETE /{id}`                            | new (table exists) |
| `/partners`    | `GET`, `POST`, `PUT /{id}`, `DELETE /{id}`                            | new (no table) |

### 2.4 Export `.ics` (Pending)

The "Exportar .ics" button does nothing today.

- `GET /pages/pendencias/export.ics?period=…&projectId=…` → `text/calendar` (download).

---

## 3. Gaps between the frontend and the current schema

Fields/behaviors the UI uses that the `financial-service` (`migrations/…initial_schema`) does **not** have:

| UI item                                   | Backend status                                                  |
| ----------------------------------------- | --------------------------------------------------------------- |
| Transaction `description`                 | not in `transactions` (only `notes`)                            |
| Project by **name**                       | only `project_id`; the `financial-service` resolves names by calling the `management-service` |
| Partner/donor                             | no table or FK                                                  |
| Recurrence (frequency, end)               | no columns/table                                                |
| Cancel/delete reason, audit log           | no columns/table (`audit_log`)                                  |
| `budgets.period`                          | only `amount`, `project_id`, `account_id`; the UI doesn't ask for an account |
| Attachments                               | table exists (`url`), but the UI only keeps the file name; upload is missing |
| Aggregates (Overview, Pending, Budgets)   | no endpoint                                                     |

## 4. Open decisions

1. **Account on budgets.** `budgets.account_id` is `NOT NULL`, but the form doesn't ask for an account.
   Left open on purpose: no fixed behavior is assumed yet (see the note in 2.2).
2. **`DELETE` body vs. query** for the reason (2.1).
3. **Prefix:** keep `/pages/*` or use `/financeiro/*` (as in the frontend's "Futuro:" comments).
4. **Today** ("2026-08-25" in the mock): the backend uses the server date; `today` is included in the
   Pending response so the frontend doesn't depend on the browser clock.
5. **Recurrence:** generate future occurrences in the backend (materialized) or only project them in the
   aggregates? The mock only projects today.
6. **Enum language:** keep Portuguese values (`entrada`, `pago`, `Mensal`, …) end to end, or switch the API
   to English and translate in the frontend adapter?

## 5. Map: frontend file → route

| File in `api/services/financeiro/…`             | Route                                    |
| ----------------------------------------------- | ---------------------------------------- |
| `visao-geral/obter-resumo.ts`                   | `GET /pages/visao-geral`                    |
| `lancamentos/listar-lancamentos.ts`             | `GET /pages/lancamentos`                |
| `lancamentos/criar-lancamento.ts`               | `POST /transactions`                     |
| `lancamentos/atualizar-lancamento.ts`           | `PUT /transactions/{id}`                 |
| `lancamentos/excluir-lancamento.ts`             | `DELETE /transactions/{id}`              |
| `lancamentos/cancelar-lancamento.ts`            | `POST /transactions/{id}/cancellation`   |
| `lancamentos/reativar-lancamento.ts`            | `DELETE /transactions/{id}/cancellation` |
| *(to create)* `pendencias/obter-pendencias.ts`  | `GET /pages/pendencias`                     |
| *(to create)* `pendencias/registrar-pagamento.ts` | `POST /transactions/{id}/payment`      |
| `orcamentos/listar-orcamentos.ts`               | `GET /pages/orcamentos`                     |
| `orcamentos/criar-orcamento.ts`                 | `POST /budgets`                          |
| `orcamentos/atualizar-orcamento.ts`             | `PUT /budgets/{id}`                      |
| `orcamentos/remover-orcamento.ts`               | `DELETE /budgets/{id}`                   |
