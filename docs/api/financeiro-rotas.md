# Financeiro — routes the frontend needs

> **Status: implemented** in `services/financial-service` (branch
> `feature/20-backend-financeiro-api`). Derived from what the pages in
> `services/frontend/src/pages/financeiro` currently show and let the user do
> (backed by mocks at the time of writing). All decisions are resolved — see §4.
> Plan: `docs/plans/financeiro-api.md`.

## Conventions

- **Service base path:** `/api/v1` (already present in the `financial-service` router).
  In the frontend, Vite proxies `/api/financeiro/*` → `http://localhost:8080/api/v1/*`
  (see `services/frontend/vite.config.ts`). Paths in this document are relative to the base.
- **Reads come in two kinds:**
  - **Page route** — `GET /pages/<page>`, used only where a screen is a fixed dashboard
    (today: `visao-geral`, `parceiros`). One call returns everything the screen renders.
  - **Search route** — `GET /<resource>/search?<filters>`, used where a screen is a filtered list with metrics
    (lançamentos, pendências, orçamentos). One call returns the matching items **and** the metrics computed over
    those same items, so metrics always follow the filters. Search routes are not tied to a page: any screen
    can reuse them with other filters.
  - **Lookup routes** — plain `GET`s for reference data (categories, accounts, partners, projects) that feed
    filter menus and form selects.
- **Writes are item-based:** create, edit, remove and state-change actions use resources
  (`/transactions`, `/budgets`, …). Search routes sit next to them under the same resource.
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

## 1. Reads

> **Project names:** every `projectName` in the responses is resolved by the `financial-service`, which
> calls the `management-service` when needed. The frontend never joins project data itself.

### 1.1 Visão geral — `GET /pages/visao-geral?month=yyyy-mm`

Page route, screen `visao-geral`. This stays a single page route. Replaces `obterResumoFinanceiro` (today computed on the client over the mock).
`month` is optional (default: current month).

```jsonc
{
  "month": "2026-08",
  "result": {                       // top cards
    "income": "90000.00",           // paid income in the month
    "expenses": "78690.00",         // paid expenses in the month
    "balance": "11310.00",
    "receivable": "8000.00",        // pending entradas of the month → "a receber"
    "payable": "9800.00",           // pending saídas + planejados of the month → "A pagar"
    "projectedBalance30d": "22820.00"
  },
  "latestTransactions": [ /* TransactionSummary, up to 3 paid items of the month, date <= today */ ],
  "activeRecurringCount": 6,
  "upcomingDue": [ /* TransactionSummary, up to 3 nearest pending items */ ],
  "budgetUsage": [
    { "projectId": 1, "projectName": "Reforço Escolar", "total": "50000.00", "spent": "0.00", "pct": 0 }
  ],
  "expensesByCategory": [ { "categoryId": 3, "categoryName": "Pessoal", "amount": "60500.00", "pct": 76.9 } ],
  "incomeByCategory":   [ { "categoryId": 1, "categoryName": "Doações",  "amount": "23000.00", "pct": 25.5 } ],
  "byProject": [
    { "projectId": 1, "projectName": "Reforço Escolar", "income": "…", "expenses": "…", "balance": "…", "receivable": "…", "payable": "…" }
  ],
  "totalByProject": { "income": "…", "expenses": "…", "balance": "…", "receivable": "…", "payable": "…" }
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
become **ids** (`categoryId`, `projectId`), and map 1:1 onto the `GET /transactions/search` query (1.2).

### 1.2 Transaction search — `GET /transactions/search`

Screen: `lancamentos`. Replaces `listarLancamentos`. **Everything on the screen comes from this one route**:
the list and the four metric cards (saldo do mês / saldo filtrado, entradas pagas, saídas pagas, pendentes).
Metrics are computed by the backend over the filtered set, so they change with every filter.

Query (all optional; multiple values are comma-separated):

| Param        | Example         | Notes                                                 |
| ------------ | --------------- | ----------------------------------------------------- |
| `month`      | `2026-08`       | without it, matches all months                        |
| `search`     | `folha`         | matches the description, accent- and case-insensitive |
| `type`       | `entrada,saida` |                                                       |
| `status`     | `pago,pendente` |                                                       |
| `categoryId` | `1,3`           |                                                       |
| `projectId`  | `2`             |                                                       |

Reuse-oriented extras (not used by the screen today, cheap to support; they already exist on the
`feature/17-…` list route): `accountId`, `budgetId`, `from`, `to` (`yyyy-mm-dd` range, overrides `month`).

```jsonc
{
  "transactions": [ /* TransactionDetail[], sorted by date desc */ ],
  "count": 12,
  "metrics": {                      // over the filtered items
    "income": "…",                  // paid income      → "Entradas pagas"
    "expenses": "…",                // paid expenses    → "Saídas pagas"
    "balance": "…",                 // income - expenses → "Saldo do mês" / "Saldo filtrado"
    "receivable": "…",              // pending entradas → "a receber" (sub line of "Pendentes")
    "payable": "…"                  // pending saídas + planejados → "Pendentes" (a pagar)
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

The filter menus and form selects (categories, projects, accounts, partners) are **not** in this response;
they come from the lookup routes in 1.5. The category filter offers only income categories when the type
filter is just `entrada`, and only expense categories otherwise — that is why lookups expose `kind`.

The existing plain list `GET /transactions` (array response, on `feature/17-…`) can stay as-is for
simple consumers; `/transactions/search` is the envelope with metrics.

### 1.3 Pending search — `GET /transactions/pending/search`

Screen: `pendencias`. Replaces the fixed `MOCK_STATS`, `MOCK_PROJECAO` and the client-side filtering in
`pendencias/index.tsx`. Searches pending (`status=pendente`) transactions; returns the list, the cards and
the projection chart.

| Param        | Values                                    | Default |
| ------------ | ----------------------------------------- | ------- |
| `period`     | `atrasadas`, `hoje`, `7d`, `30d`, `todas` | `30d`   |
| `projectId`  | project id(s), comma-separated            | all     |
| `type`       | `entrada,saida,planejado`                 | all     |
| `categoryId` | category id(s)                            | all     |

```jsonc
{
  "today": "2026-08-25",
  "total": 7,
  "groups": [                       // grouped by due date; "atrasadas" (overdue) first
    { "key": "atrasadas", "items": [ /* TransactionSummary */ ] },
    { "key": "2026-08-25", "items": [ /* … */ ] }
  ],
  "metrics": {
    "currentBalance": "35210.00",   // paid balance
    "receivable": "49000.00",       // pending income in the filtered set
    "payable": "61390.00",          // pending expenses in the filtered set
    "projectedBalance30d": "22820.00"
  },
  "projection": [                   // "Projeção do saldo" chart
    { "milestone": "atrasadas", "balance": "38410.00" },
    { "milestone": "hoje",      "balance": "35210.00" },
    { "milestone": "+7d",       "balance": "33210.00" },
    { "milestone": "+14d",      "balance": "29610.00" },
    { "milestone": "+30d",      "balance": "22820.00" }
  ]
}
```

**Making the filters drive the metrics** (today the cards and chart are static, so changing a filter
changes nothing but the list):

- `projectId` (and `type`, `categoryId`) scope **everything**: `groups`, `total`, `metrics` and `projection`
  (the paid balance and the pending items considered are only those of the selected projects).
- `period` scopes `groups`, `total`, `receivable` and `payable` (what falls inside the window).
  `currentBalance`, `projectedBalance30d` and `projection` are point-in-time values, so they do **not**
  depend on `period`. *(Rule proposed here; confirm in section 4.)*
- Frontend: send the two selects (`periodo`, `projeto`) as query params through a query key that includes
  them, render `metrics`/`projection` from the response, and delete the `MOCK_*` constants and the
  client-side `useMemo` filtering.

### 1.4 Budget search — `GET /budgets/search`

Screen: `orcamento`. Replaces `listarOrcamentos`.

| Param       | Example      | Notes                                                        |
| ----------- | ------------ | ------------------------------------------------------------ |
| `month`     | `2026-08`    | reference month for realized/planned values (default: current) |
| `projectId` | `1,3`        |                                                              |
| `period`    | `Mensal`     | `Mensal`, `Semestral`, `Anual`                               |
| `overLimit` | `true`       | only budgets above their limit                               |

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
  ]
}
```

The card shows realized × planned × limit. These values are **derived from transactions**;
the client recalculates nothing. The project list for the form comes from the lookup in 1.5.

### 1.5 Lookup routes (filters and form selects)

Not page- or screen-specific; used by filter menus and the forms.

| Route                | Response item                                            | Used by                                  |
| -------------------- | -------------------------------------------------------- | ---------------------------------------- |
| `GET /categories`    | `{ id, name, kind }` — `kind`: `receita` \| `despesa`    | Lançamentos filter and form, Pendências  |
| `GET /accounts`      | `{ id, name, projectId }` — the form offers only the accounts of the chosen project | Lançamentos form |
| `GET /partners`      | `{ id, name }`                                           | Lançamentos form                         |
| `GET /projects`      | `{ id, name }` — resolved from the `management-service`  | Lançamentos, Pendências, Orçamentos, Contas |

`/categories` exists on `feature/19-…` (needs the `kind` field added); the others are new. They return plain
arrays and may be cached aggressively by the frontend.

### 1.6 Parceiros, Relatórios

`relatorios` is still the "under construction" screen: the name is reserved, with no contract yet, and
is **not registered** in the service (see the plan's decisions). The Relatórios export is a write-style
download route, see 2.5.

`GET /pages/parceiros` is a page route (screen `parceiros`), implemented by the `financial-service`
(`internal/page/parceiros.go`) and by the mock server. It returns every partner (id ascending) with the
totals derived from its **contributions**: the paid income transactions (`type: entrada`,
`status: pago`) linked to it (`partnerId`). Pending, cancelled, `saida` and `planejado` rows don't count.

- `total`, `contributions`, `history` (newest first: date desc, then id desc) and `lastContribution`
  (the newest contribution's date) cover every contribution, whatever its date.
- `recurring`: at least one contribution has a recurrence.
- `projects`: distinct project names (the account's project, resolved by the `management-service`),
  in order of the newest contribution; on a `management-service` outage the names are empty and
  `projects` is `[]`.
- `contributionsByMonth`: the six months ending at the server's current month, oldest first, each
  with the sum of the contributions dated in it (`"0.00"` when none).
- `type`, `email`, `phone`: the `partners` table only stores the name (2.3), so the backend answers
  `"Outro"`, `""` and `""`, as the mock does for a partner created by `POST /partners`.

```jsonc
{
  "partners": [
    {
      "id": 1,
      "name": "Parceiro A",
      "type": "Empresa",
      "email": "contato@parceiroa.org.br",
      "phone": "(11) 4002-8922",
      "recurring": true,
      "total": "15000.00",              // paid income linked to the partner
      "contributions": 1,
      "lastContribution": "2026-08-20",  // null when there is none
      "projects": ["Reforço Escolar"],
      "contributionsByMonth": [          // last 6 months, oldest first
        { "month": "2026-08", "amount": "15000.00" }
      ],
      "history": [                       // newest first
        { "id": 90, "description": "Doação mensal — Parceiro A", "amount": "15000.00", "date": "2026-08-20" }
      ]
    }
  ]
}
```

### 1.7 Audit log search — `GET /audit-log/search`

Screen: `auditoria`. Every write on a transaction leaves one entry: who did it, when, what changed and
the reason (cancel and delete ask for one). Proposed by the frontend (issue #102), implemented by the
`financial-service` (#26, #187): a Postgres trigger (`audit_log_capture_v1`) writes every insert,
update and delete of `transactions` to the shared `audit_log` table, with the row before and after;
the service sets who and why in the same database transaction (`set_config('app.*', …, true)`). The
`management-service` tables write to the same table with `domain = 'gestao'`.

| Param    | Meaning                                                                 |
| -------- | ----------------------------------------------------------------------- |
| `action` | comma-separated: `criado,editado,cancelado,reativado,excluido,restaurado,pago` |
| `from`, `to` | `yyyy-mm-dd`, inclusive, on the entry's date                        |
| `search` | case/accent-insensitive, on the transaction description and the user    |

```jsonc
{
  "entries": [
    {
      "id": 14,
      "at": "2026-08-25T14:32:10-03:00",       // RFC 3339, with offset
      "user": { "id": 2, "name": "financeiro", "email": "financeiro@mdca.org" },
      "action": "editado",
      "transaction": { "id": 89, "description": "Licenças SaaS Ferramentas", "deleted": false },
      "reason": null,                            // cancelado / excluido only
      "changes": [                               // every action (see below)
        { "field": "amount", "from": "4320.00", "to": "4500.00" }
      ]
    }
  ],
  "count": 1,
  "totals": { "criado": 3, "editado": 1, "cancelado": 1, "reativado": 0, "excluido": 1, "restaurado": 0, "pago": 1 }
}
```

- Newest first. `totals` counts per action over the **other** filters (period, search), ignoring
  `action`, so the action pills can show how many entries each would bring.
- `user` comes from the access token (`sub`) of the request that made the change; `id` is `null` when
  the request had no token.
- `changes[].field`: `description`, `type`, `status`, `amount` (decimal string), `date` (`yyyy-mm-dd`), `category`,
  `project`, `account`, `partner` (names, not ids), `notes`, `recurrence` (`mensal`, `semanal`, … or `null`).
  `from`/`to` are strings or `null`.
- `transaction.deleted` is `true` while the transaction is deleted; the screen offers "Restaurar" on the
  `excluido` entries of those transactions.
- `400` for an unknown `action` or a malformed date.
- `domain` (optional, addition): `financeiro` (default) or `gestao`. Every entry also carries
  `entity: { domain, type, id }` (`id` as a string: gestão keys are cpf/cnpj, composite keys joined by `:`).
- Paying a pending item writes **two** entries: `pago` on the pending item and `criado` on the paid
  transaction born from it.
- `changes` are computed when read, from the stored before/after: references show their **current**
  name (`#id` if it no longer exists). An edit that touches no listed field (e.g. a budget deleted and
  `budget_id` nulled) is not listed.
- `changes` come with **every** action, not only `editado`: `criado` lists the filled fields with
  `from: null`, `excluido` lists them with `to: null`, `cancelado`/`reativado` show the `status` move, and
  `pago` shows `status: pendente → pago` (the pending row is consumed by the payment). The screen keeps
  the list compact and opens the full antes → depois in the entry's detail on click.
- The delete is still **hard** in the `financial-service`: `POST /transactions/{id}/restoration` is the
  next backend step (soft delete). Until then the screen hides "Restaurar" outside the mock server.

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
| Restore (Auditoria, deleted only)   | `POST /transactions/{id}/restoration`         | → `200` + detail, as it was before the delete |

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
- **Delete is soft:** the transaction leaves every read (lists, aggregates, `GET /transactions/{id}` → `404`)
  but is kept, with its attachments, so it can be restored. **Restore** answers `404` for an id that was
  never deleted or does not exist. Both leave an audit entry (1.7).
- **Cancel** requires a `reason`; it is stored as `cancelReason` and returned in the list
  (the row displays the reason).
- **Register as paid** (business rule described in `pendencias/index.tsx`): it does not just flip the
  status — the backend generates the actual transaction, inheriting amount, type, project, account,
  category, etc. from the pending item. The response must include the created transaction
  (and the updated pending item).
- **Description** is required and may have at most 200 characters (`transactions.description` is
  `VARCHAR(200)`), counted in characters (not bytes) after trimming surrounding spaces, on `POST` and
  `PUT`. It is checked right after "required" and before `type`; a longer one is `400`
  `description muito longa: máximo 200 caracteres.`, not truncated.
- Edit/cancel do not apply to `cancelado` items (only Reactivate and Delete appear in the UI).
- Every transaction mutation changes the aggregates of Visão geral, Pendências, Orçamentos and the metrics in Lançamentos;
  the frontend invalidates the whole `['financeiro', …]` key, so no extra route is needed.

### 2.2 Budgets (`/budgets`)

Screen: `orcamento`, `BudgetForm` (Project, Total amount, Period) and the delete confirmation.

| UI action             | Route                   | Body / response                            |
| --------------------- | ----------------------- | ------------------------------------------ |
| "+ Novo orçamento"    | `POST /budgets`         | `BudgetInput` → `201` + budget card (item format of 1.4)  |
| Edit                  | `PUT /budgets/{id}`     | `BudgetInput` → `200` + card               |
| Delete                | `DELETE /budgets/{id}`  | → `204`                                    |

```jsonc
// BudgetInput
{ "projectId": 3, "amount": "40000.00", "period": "Mensal" }   // Mensal | Semestral | Anual
```

- A project has at most **one** budget per period — `409` if one already exists.
- `DELETE` must handle linked transactions (`budget_id` is already `ON DELETE SET NULL` in the schema).
- **Note — `budgets.account_id`:** `BudgetInput` and the form have no account, so migration `202610010001` made
  the column nullable. It is still `REFERENCES accounts(id) ON DELETE RESTRICT`: an older budget that points to an
  account blocks deleting that account (see the Contas screen in 2.3).
- The UI has no per-category items (`budget_items`) today; the route stays out until there's a screen.

### 2.3 Categories, accounts, partners

Categories and partners only appear as select options; accounts also have their own screen (Contas, below).
The reads for the selects are the lookup routes in 1.5. Maintenance routes:

| Resource       | Routes                                                                | Status |
| -------------- | --------------------------------------------------------------------- | ------ |
| `/categories`  | `GET`, `POST`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}`               | exists on `feature/19-…` |
| `/accounts`    | `GET` (flat lookup); reads and writes with details on `/projects/{projectId}/accounts` | exists; the Contas screen uses the per-project routes |
| `/partners`    | `GET`, `POST` (seeding; `409` on duplicate name)                      | new (no table) |

`POST /partners` takes only `{ "name": "…" }` and answers `201` with the created lookup
(`{ "id": 6, "name": "Novo Parceiro" }`). A blank name is `400`; a duplicate name is `409`. The name is
stored trimmed and may have at most 120 characters (`partners.name` is `VARCHAR(120)`), counted in
characters, not bytes; a longer one is `400` `Nome muito longo: máximo 120 caracteres.`

Account writes (`POST`/`PATCH /projects/{projectId}/accounts[/{id}]`) store every field trimmed and limit
it the same way, in characters after trimming: `name` and `bank` up to 120, `number` and `agency` up to 40.
A longer value is `400` `{field} exceeds maximum length of {n}` (e.g. `name exceeds maximum length of 120`).

**Contas screen** (`/financeiro/contas`). Every transaction needs an account of its own project, so this
screen is where a fresh install gets its accounts. It uses:

| Route | Body / response | Notes |
| --- | --- | --- |
| `GET /projects/{projectId}/accounts` | `Account[]` = `{ id, projectId, name, bank, agency, number }` | Called once per project from `GET /projects`; the screen merges the lists. |
| `POST /projects/{projectId}/accounts` | `{ name, bank, agency, number }`, all required → `201` `Account` | Blank field: `400` `{field} is required`. |
| `PATCH /projects/{projectId}/accounts/{id}` | any of the four fields → `200` `Account` | The screen sends all four. An account never moves to another project. |
| `DELETE /projects/{projectId}/accounts/{id}` | → `204` | `409` `account is in use` while a transaction or a budget still points to it (both foreign keys are `ON DELETE RESTRICT`). |

`bank` + `agency` + `number` are unique per project: a repeat is `409` `account already exists`. `PATCH` and
`DELETE` on an account that no longer exists (deleted by someone else) are `404` `account not found`; the screen
then refreshes the list. The backend answers in English; the screen shows the `409`s and the `404` in Portuguese.
If one project's list fails to load, the screen still shows the accounts of the others, with a warning and a
retry for the failed ones. The backend does not check that
`projectId` exists in the `management-service`; the screen only offers projects from `GET /projects`.
After a write the screen refreshes the `GET /accounts` lookup, so the Lançamentos form sees the change.

### 2.4 Export `.ics` (Pendências)

- `POST /transactions/pending/export.ics` (empty body) → `text/calendar` (download). Accepts the same
  query filters as `GET /transactions/pending/search` (1.3), so it exports exactly what the screen shows.
- `Content-Disposition: attachment; filename="<today>-<period>-<projects>.ics"`, e.g. `2026-11-07-30d-all.ics`.
  `<projects>` is `all` without `projectId`; otherwise the project-name slugs in filter order, joined by `-`
  (`projeto-<id>` when the name is unknown).

### 2.5 Export report (Relatórios)

Screen: `relatorios`, card "Exportar Relatório" (steps Critérios → Colunas → Formato). The "⬇ Exportar"
button sends the screen's choices; the response is the file itself.

- `POST /transactions/export` → `200` with the file and
  `Content-Disposition: attachment; filename="relatorio-<Y-m-d-H-i-s>.<csv|xlsx>"`
  (e.g. `relatorio-2026-11-04-15-30-12.xlsx`, server clock).
- `Content-Type`: `text/csv; charset=utf-8` or
  `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- Body (every filter optional; an absent or empty list means "no restriction"):

```json
{
  "format": "xlsx",
  "from": "2026-08-01",
  "to": "2026-08-31",
  "projectIds": [1, 2],
  "categoryIds": [3],
  "types": ["entrada", "saida"],
  "statuses": ["pago"],
  "columns": ["date", "description", "type", "amount", "category", "project", "status"],
  "includeTotals": true
}
```

| Field           | Screen                                   | Rule                                                                      |
| --------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| `format`        | Formato                                  | required, `csv` or `xlsx` (PDF is not supported yet → `400`)              |
| `from`, `to`    | De / Até                                 | `yyyy-mm-dd`, inclusive; `from` ≤ `to`                                    |
| `projectIds`    | Projetos                                 | positive ids                                                              |
| `categoryIds`   | Categorias                               | positive ids                                                              |
| `types`         | Tipo                                     | `entrada`, `saida`, `planejado`                                           |
| `statuses`      | Status                                   | `pago`, `pendente`, `cancelado`                                           |
| `columns`       | Colunas (checked ones, in screen order)  | non-empty, no repeats, from `date, description, type, amount, category, project, account, partner, status, attachments, recurrence`; absent → the screen's default (`date, description, type, amount, category, project, status`) |
| `includeTotals` | "Incluir totais por categoria e projeto" | default `true` (the checkbox starts checked)                               |

- Rows follow the same order as `GET /transactions/search` (date desc, id desc). Headers and enum values
  use the screen's labels (`Data`, `Descrição`, `Entrada`, `Saída`, `Pago`, …); `recurrence` is the
  frequency (`Mensal`, …) or `Não`; `attachments` is the file count; `project` falls back to
  `Projeto <id>` when the management service is down.
- `Valor` carries the sign: `entrada` positive, `saida`/`planejado` negative (the `Tipo` column may be
  left out).
- CSV: UTF-8 with BOM, `;`-separated, amounts with a decimal comma (`-1300,00`), dates `dd/mm/yyyy`;
  text cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading `'` (formula injection).
  XLSX (`excelize`): one sheet `Relatório`, amounts as numbers (`#,##0.00`), dates as date cells.
- With `includeTotals`, two tables follow the rows, each after a blank row: totals by category and by
  project (grouped by id, sorted by name in pt-BR collation), with a `Total geral` line and positive
  amounts: `Entradas` (paid `entrada`), `Saídas` (paid `saida`), `A receber` (pending `entrada`),
  `A pagar` (pending `saida` + `planejado`) and `Saldo` (= Entradas − Saídas, paid only). `cancelado`
  rows are listed but count for nothing, as everywhere in the service.
- At most 50 000 transactions per file: a larger result answers `422` ("Refine os filtros").
- Errors: `400 { "error": … }` for a malformed body (including trailing content) or any rule above;
  `422` over the row cap.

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
| Aggregates (Visão geral, Pendências, Orçamentos, metrics in Lançamentos) | no endpoint                                                     |

## 4. Decisions (all resolved during implementation)

1. **Account on budgets.** `budgets.account_id` is nullable (migration
   `202610010001`); the input has no `accountId`, so budgets are created with
   `NULL` and `PUT` preserves the existing value.
2. **`DELETE` body vs. query** for the reason: **query** — `DELETE /transactions/{id}?reason=…`.
   Missing/blank → 400 `Informe o motivo.` The reason goes to the audit
   log (1.7); the cancellation reason also lives in `transactions.cancel_reason`.
3. **Prefix:** keep `/pages/*`. Static segments (`/transactions/search`,
   `/transactions/pending/search`) sit next to `/transactions/{id}` — confirmed
   by `internal/platform/http/router_test.go` and a full-router registration
   smoke test.
4. **Today:** server date via `GET /today`; the Pendências response also carries
   `today` so the frontend doesn't depend on the browser clock.
5. **Recurrence:** future occurrences are **projected only**, never
   materialized (matches the mock).
6. **Pendências filter rule:** pinned to the mock — `period` scopes the groups
   and receivable/payable; project/type/category filters scope every number
   (`currentBalance`, `projectedBalance30d`, projection).
7. **Enum language:** Portuguese values (`entrada`, `pago`, `Mensal`, …) end to
   end; no frontend translation layer.

Also decided while implementing (see plan): attachments are **metadata only**
(`url: ""`, no bytes stored); a management-service outage degrades project
names to `""` in embedded responses and makes `GET /projects` return **502**;
`POST/PUT /transactions` take the `TransactionInput` defined here (breaking vs
the old body — `budgetId`/`pairedTransactionId` still accepted as optional
extras); `GET /transactions` and `GET /transactions/{id}` return the enriched
`TransactionDetail` shape.

## 5. Map: frontend file → route

| File in `api/services/financeiro/…`             | Route                                    |
| ----------------------------------------------- | ---------------------------------------- |
| `visao-geral/obter-resumo.ts`                   | `GET /pages/visao-geral`                 |
| `lancamentos/listar-lancamentos.ts`             | `GET /transactions/search`               |
| `lancamentos/obter-lancamento.ts`               | `GET /transactions/{id}`                 |
| `lancamentos/criar-lancamento.ts`               | `POST /transactions`                     |
| `lancamentos/atualizar-lancamento.ts`           | `PUT /transactions/{id}`                 |
| `lancamentos/excluir-lancamento.ts`             | `DELETE /transactions/{id}`              |
| `lancamentos/cancelar-lancamento.ts`            | `POST /transactions/{id}/cancellation`   |
| `lancamentos/reativar-lancamento.ts`            | `DELETE /transactions/{id}/cancellation` |
| `pendencias/buscar-pendencias.ts`               | `GET /transactions/pending/search`       |
| `pendencias/registrar-pagamento.ts`             | `POST /transactions/{id}/payment`        |
| `orcamentos/listar-orcamentos.ts`               | `GET /budgets/search`                    |
| `orcamentos/criar-orcamento.ts`                 | `POST /budgets`                          |
| `orcamentos/atualizar-orcamento.ts`             | `PUT /budgets/{id}`                      |
| `orcamentos/remover-orcamento.ts`               | `DELETE /budgets/{id}`                   |
| `referencias/listar-*.ts`                       | `GET /categories`, `/accounts`, `/partners`, `/projects` |
| `pendencias/exportar-pendencias-ics.ts`         | `POST /transactions/pending/export.ics`  |
| `relatorios/exportar-relatorio.ts`              | `POST /transactions/export`              |
| `lancamentos/restaurar-lancamento.ts`           | `POST /transactions/{id}/restoration`    |
| `auditoria/buscar-auditoria.ts`                 | `GET /audit-log/search`                  |
| `parceiros/listar-parceiros.ts`                 | `GET /pages/parceiros`                   |
| `parceiros/criar-parceiro.ts`                   | `POST /partners`                         |
| `contas/listar-contas-do-projeto.ts`            | `GET /projects/{projectId}/accounts`     |
| `contas/escrever-conta.ts`                      | `POST`, `PATCH`, `DELETE /projects/{projectId}/accounts[/{id}]` |

## 6. Readings assumed by the frontend and the mock server

> **Pending backend confirmation.** The frontend is being integrated against a mock server
> (`services/frontend/src/mocks`) while the `financial-service` is not ready. Where this document is open
> or silent, the mock had to pick a reading. They are listed here so the backend can confirm or correct
> each one; a correction means changing the mock handler and, at most, one frontend adapter.

| Topic | Reading used by frontend + mock |
| --- | --- |
| Clock (4.4) | **New route** `GET /today` → `{ "today": "yyyy-mm-dd" }`, used by Lançamentos and Visão geral to learn the current month before their first request. `GET /transactions/search` without `month` means "all months", so an envelope field cannot bootstrap it. Pendências keeps `today` in its envelope. |
| Delete reason (4.2) | `DELETE /transactions/{id}?reason=…`; `400` without it. |
| State conflicts | `409`: cancelling a cancelled transaction, reactivating one that is not cancelled, paying one that is not pending, creating a second budget for the same project and period. |
| Account ↔ project | `TransactionInput.accountId` must belong to `projectId`; otherwise `422` `Conta {id} não pertence ao projeto {projectId}.` The transaction's project is its account's project (no separate column). |
| `TransactionInput.status` | `cancelado` is rejected with `400`: cancelling goes through `/cancellation`, which requires the reason. |
| Pendências `7d` / `30d` (4.6) | The window is **inclusive of overdue** items (due date ≤ today + N), which is what the sample in 1.3 shows (`total: 7` with an `atrasadas` group). `atrasadas`, `hoje` and `todas` are literal. |
| `projection` (1.3) | `hoje` = paid balance; `+Nd` = paid balance + pending items due in `[today, today+N]` + projected recurrences in the same window (overdue items excluded, as the dashboard does today); `atrasadas` = paid balance + net overdue. |
| `POST /transactions/{id}/payment` (2.1) | Response `{ "transaction": TransactionDetail, "pending": TransactionDetail \| null }`. The created transaction is `pago`, dated `date ?? today`, and a `planejado` becomes a `saida`. A non-recurring pending item is consumed (`pending: null`, its attachments move to the created transaction); a recurring one keeps its id and moves to its next occurrence (or is consumed if the recurrence ended). `404` unknown id, `409` not pending, `400` malformed `date`. |
| Budgets (1.4, 2.2) | `overLimit` = `realized > amount`; `available` = `amount − realized`; `planned` = pending `saida` + `planejado`; for `Semestral`/`Anual` the window is the semester/calendar year that contains `month`. `BudgetInput` has no `accountId` (4.1). `income` = paid `entrada`, `expenses` = `realized`, `balance` = `income − expenses`, all in the same window; `available` goes negative when over the limit. `POST`/`PUT` answer with the card computed for the current month. `400` malformed amount/period, `422` unknown project, `404` unknown budget. |
| `budgetUsage` (1.1) | `spent` = paid `saida` of the project inside the budget's window around `month` (same window as 1.4), so it is the same number as `realized` in `GET /budgets/search`; `pct` = `spent / total × 100`, one decimal, not capped at 100. `projectedBalance30d`, `upcomingDue` and `activeRecurringCount` are relative to **today**, not to `month`; `latestTransactions` is the paid items of `month` dated up to today. Receivables and payables are never summed together. |
| Export `.ics` (2.4) | One all-day `VEVENT` per pending item on its due date, `SUMMARY` = `A pagar`/`A receber` + description + amount. The file name comes from `Content-Disposition` (`<today>-<period>-<projects>.ics`); the frontend falls back to `pendencias.ics`. Same filters and same `400` as 1.3. |
| Attachments (2.1) | `pdf`, `png`, `jpg` up to 5 MB; anything else is `400`. The type comes from the content (signature at byte 0), not from the part's `Content-Type`; the name's extension must match it (`.pdf`; `.png`; `.jpg`/`.jpeg`; case-insensitive), so a name without extension is `400` too. The name may have at most 255 characters, counted after cleanup (path removed, surrounding spaces trimmed, control characters dropped, invalid UTF-8 → U+FFFD); it is checked after the extension and before the size, and a longer name is `400`, not truncated. Messages: `O conteúdo do arquivo não é um PDF, PNG ou JPG válido.`, `A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.`, `Nome do arquivo muito longo (máx. 255 caracteres).`, `Arquivo maior que 5 MB.` Creating a transaction with files is two steps (`POST /transactions`, then one upload per file), so partial success is possible. |
| Text limits (2.1, 2.3) | Limits follow the `VARCHAR(n)` columns and count characters (Unicode code points, as Postgres does), not bytes, after trimming surrounding spaces; a longer value is `400`, never truncated. Transaction `description` ≤ 200 (`POST`/`PUT /transactions`, checked after "required" and before `type`): `Descrição muito longa: máximo 200 caracteres.` Partner `name` ≤ 120 (`POST /partners`): `Nome muito longo: máximo 120 caracteres.` The mock counts the same way (`[...s].length`). The form fields use `maxLength` (200 for the description, 120 for the partner name), which counts UTF-16 units, so with characters outside the BMP (emoji) the form is stricter than the API, never looser. |
| Audit log (1.7) | Proposed by the frontend (#102), not in the `financial-service` yet (#26, #187). It replaces decision 4.2's "validated but not persisted": the delete reason is stored in the entry. Delete becomes soft so "Restaurar" can work. The mock records one entry per write, with the user read from the token (`sub`); with the real auth-service (`npm run dev:auth`) the mock only knows its own seed users, so an unknown `sub` shows as `usuário {sub}`. Paying a pending item records `pago` on the pending item. |
| "Geral" | Treated as a regular project row (the UI uses it as one), since `projectId` is required. |
| Left as proposed | `/pages/*` prefix (4.3), recurrences only projected (4.5), Portuguese enum values end to end (4.7). |

Known mismatches with the `financial-service` as it is today, **not** resolved here:

- Accounts: the flat `GET /accounts` is the lookup; account writes stay on `/projects/{projectId}/accounts`.
- Dates: this contract says `yyyy-mm-dd`; Go serialises `time.Time` as RFC 3339. The frontend adapter accepts both.
- The numbers in the JSON samples above are illustrative; they are not what the seed data produces.
