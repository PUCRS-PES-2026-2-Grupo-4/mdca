# Plan — Materialize `docs/api/financeiro-rotas.md` in `financial-service`

> **Agent: if your context was compacted, re-read this file before doing anything.**
> It is the single source of truth for the in-flight task. Also read
> `docs/api/financeiro-rotas.md` (the contract) before touching code.
>
> Status legend: `TODO` → `DOING` → `DONE`. Update the status lines as phases complete.

**Status: DONE — all phases complete.** Phases 0–4 green on
`feature/20-backend-financeiro-api`: migration, date type, config, management
client, finance library; five parallel streams (transactions, budgets, lookups,
visão geral, attachments); router wired; full `go build/vet/test ./...` green;
Docker smoke passed (today, projects, visão-geral, search, payment, cancellation,
attachments, budgets, .ics export); `docs/api/financeiro-rotas.md` flipped to
*implemented*.

## Goal

Implement the full financeiro contract (~35 routes) in `services/financial-service`
(gin + bun, base `/api/v1`), replicating the exact business semantics pinned by the
frontend mock (`services/frontend/src/mocks`). Auth is ignored (out of scope).
Non-financial data (projects) is fetched from `management-service` over HTTP.

## Decisions (confirmed with user)

- **Attachments: metadata only** — validate type/size, persist name, `url: ""` (frontend
  renders no link when href is falsy; `file-input/index.tsx:83`). No file bytes stored.
- **No `audit_log` table** — only `transactions.cancel_reason`; delete reason is validated
  (`?reason=`) but not persisted.
- **Dates serialize `yyyy-mm-dd`** everywhere (custom `Date` type).
- **Reserved pages skipped** — `/pages/parceiros|relatorios|auditoria` are not registered.
- **Management outage** — embedded project-name resolution degrades to `""` (log);
  `GET /projects` returns 502.
- **Transaction project = its account's project** — no `transactions.project_id`; input
  `projectId` is validated against the account (422) and read back via `accounts`.
- **Lookups only where the UI needs them** — flat `GET /accounts` (writes stay nested);
  partners `GET`/`POST` only.
- **Server clock in `America/Sao_Paulo`** (`TZ` + `tzdata` in the image) so `today` matches the NGO.
- **Branch:** `feature/20-backend-financeiro-api`.

## Assumptions (flag if wrong)

- `GET /transactions` and `GET /transactions/{id}` keep working but return the enriched
  `TransactionDetail` shape (frontend doesn't use them; consistency).
- `POST/PUT /transactions` body becomes the spec's `TransactionInput` (breaking vs the
  old `Input`); `budgetId`/`pairedTransactionId` stay accepted as optional extras.
- `categories.kind`: backfilled as `despesa`; input `kind` optional (default `despesa`).
- Enums stay Portuguese; recurrences are **projected, never materialized**.
- No frontend changes; mocks stay until a later task.
- `golang.org/x/text` (for accent normalization) is already in `go.sum` — promote to direct.

## Reference material (read before implementing each stream)

| What | Where |
| --- | --- |
| API contract | `docs/api/financeiro-rotas.md` |
| Frontend DTOs (exact JSON) | `services/frontend/src/api/services/financeiro/contrato.ts` |
| Business semantics + golden numbers | `services/frontend/src/mocks/calculos/*`, `mocks/handlers/*` |
| Existing service patterns | `services/financial-service/internal/{category,transaction,budget,account}/` |
| Schema | `services/financial-service/migrations/` |

## Phase 0 — Branch + route-conflict spike (agent)

1. `git switch -c feature/20-backend-financeiro-api`.
2. Tiny test proving gin v1.12 tolerates static/param siblings
   (`/transactions/search`, `/transactions/pending/search` vs `/transactions/:id`) —
   the spec asserts this (§4.3); keep as a permanent router test.

## Phase 1 — Foundations (sequential — everything depends on these)

**1a. Migration** `migrations/202610080001_financeiro_api_gaps.tx.{up,down}.sql`:

- `transactions`: `description VARCHAR(200) NOT NULL` (backfill from `notes`, fallback
  `'Sem descrição'`), `cancel_reason TEXT`, `recurrence_frequency/end_mode/end_value`
  (+ CHECKs for enum values).
- `categories`: `kind VARCHAR(20) NOT NULL DEFAULT 'despesa'` (+ CHECK
  `receita|despesa`; drop default after backfill).
- New `partners (id, name UNIQUE, created_at, updated_at)`.
- No audit table.

**1b. `internal/platform/date`** — `Date` type marshalling `yyyy-mm-dd`
(JSON Marshal/Unmarshal + bun Scanner/Valuer). `transaction.Date` switches to it.

**1c. Config** — add `ManagementServiceURL` (`MANAGEMENT_SERVICE_URL`, default
`http://localhost:8081`) to `internal/platform/config/config.go`, `.env.example`, and
root `docker-compose.yml` (`http://management-service:8081`).

**1d. `internal/platform/management`** — HTTP client (`GET /projetos/`,
`GET /projetos/{id}` → `{id, nome}`) + `ProjectResolver` with short-TTL cache; on
outage: stale cache → else empty names (log). Tests via `httptest`.

**1e. `internal/finance`** — pure calculation library + unit tests porting the mock's
golden numbers:

- cents parse/format (`"1500.50"` ⇄ int64), `Metricas` (income/expenses/balance/pending)
- `SaldoPago`, `SaldoProjetado` (window `date ≥ today`, recurrence term via series
  representatives), `UltimaDeCadaSerie`, `ProximasOcorrencias` / `ProximaOcorrencia`
  (next-occurrence incl. `ocorrencias` decrement & `data` cutoff)
- budget window (`Mensal`/`Semestral`/`Anual`), `Porcentagem` (1 decimal, uncapped)
- `Normalizar` accent/case-insensitive search (`golang.org/x/text/unicode/norm`,
  strip U+0300–U+036F)
- ICS builder: CRLF lines, fold at 75 runes with leading space, RFC 5545 escaping,
  `SUMMARY` = `A pagar:`/`A receber:` + description + `R$ 1.800,00` (pt-BR),
  `UID:pendencia-<id>-<YYYYMMDD>@mdca`, `DTSTAMP` = today, all-day `DTSTART`/`DTEND+1`,
  `PRODID:-//MDCA//Financeiro//PT-BR`, `X-WR-CALNAME:Pendências financeiras`.

## Phase 2 — Parallel streams (subagents; disjoint file ownership)

DTO contracts (`finance.Row`, response shapes) fixed in Phase 1 so streams can't drift.

| Stream | Owns | Implements |
| --- | --- | --- |
| **A: transactions** (biggest) | `internal/transaction/*` | Model rework (+description/partner_id/cancel_reason/recurrence, `Date`); `TransactionInput` validation (status `cancelado` → 400 special message; recurrence rules; 422 messages `Categoria/Projeto/Conta/Parceiro <id> não existe.` via pre-checks + management client); `GET /transactions/search` (all filters, accent-insensitive search, sort date↓ id↓, metrics over the filtered set); `GET /transactions/pending/search` (scope-vs-period rule, groups `atrasadas` first, 5-milestone projection); `GET /transactions/pending/export.ics`; `POST/DELETE /{id}/cancellation` (409 rules, `cancelReason`); `DELETE /{id}?reason=` (400 without); `POST /{id}/payment` (404/409/400, `planejado→saida`, next-occurrence vs consume + attachment re-pointing, wrapped in store-level `Transaction(ctx, fn)`); enrichment of create/update/get/list → `TransactionDetail` (names via JOINs + project map, attachments, recurrence, `recurring`); repo queries |
| **B: budgets** | `internal/budget/*` | `GET /budgets/search` (window math, `realized/planned/available/income/expenses/balance/overLimit`, filters `month/projectId/period/overLimit`); `POST/PUT` answer with the card for the current month; 409 `<Projeto> já tem um orçamento <period>.`; local transaction-reader interface (satisfied structurally by `*transaction.Repository`) + project resolver |
| **C: lookups** | `internal/partner/*`, `internal/account/*`, `internal/category/*`, `internal/reference/*` | `partners` `GET`/`POST` (409 unique name); flat `GET /accounts` lookup (nested project routes untouched); `kind` on category model/handlers; `internal/reference`: `GET /today`, `GET /projects` (502 on outage) |
| **D: visão geral** | `internal/page/*` | `GET /pages/visao-geral?month=` — own repo (all non-cancelled txs, budgets, lookups) + full computation (month-scoped vs today-scoped fields, `budgetUsage`, `*ByCategory`, `byProject` in project-table order, `totalByProject` = Σ of rows) |
| **E: attachments** | `internal/attachment/*` | `POST /{id}/attachments` multipart `file` (404 tx; 400 field/type/size: pdf+png+jpegs ≤ 5 MB → 201 `{id,name,url:""}`); `DELETE …/attachments/{aid}` (404/204); DB cascade already deletes rows with the tx |

Each stream delivers code + handler tests in the existing style (fake `Store`,
`newTestRouter`, table-driven status-code tests) and ports mock test cases (payment
golden cases, pendências totals, budget cards, ICS snapshot).

## Phase 3 — Integration (agent)

- Wire everything in `internal/platform/http/router.go`
  (management client → resolver → handlers).
- Merge/reconcile stream outputs, fix compile conflicts, `go mod tidy`.

## Phase 4 — Verification

- `go build ./...`, `go vet ./...`, `go test ./...` in `services/financial-service`.
- Optional smoke (if Docker available): `make migrate`, `make up`, curl `GET /today`,
  `GET /pages/visao-geral`, `GET /transactions/search?month=…`, `POST …/payment`,
  `GET …/export.ics`.
- Flip `docs/api/financeiro-rotas.md` status from *draft* → *implemented* and tick the
  open decisions now resolved (4.2 query-reason, 4.3 `/pages`, 4.4 today, 4.7 Portuguese
  enums).

## Endpoint inventory (target)

```
GET    /api/v1/today
GET    /api/v1/projects                       (proxy → management, 502 on outage)
GET    /api/v1/categories (+ CRUD, +kind)     (exists; extend)
GET    /api/v1/accounts                       (flat lookup — new)
GET/POST /api/v1/partners                     (new)
GET    /api/v1/pages/visao-geral?month=
GET    /api/v1/transactions/search
GET    /api/v1/transactions/pending/search
GET    /api/v1/transactions/pending/export.ics
POST   /api/v1/transactions/{id}/cancellation      DELETE  /api/v1/transactions/{id}/cancellation
POST   /api/v1/transactions/{id}/payment
POST   /api/v1/transactions/{id}/attachments       DELETE /api/v1/transactions/{id}/attachments/{aid}
DELETE /api/v1/transactions/{id}?reason=
GET    /api/v1/budgets/search
POST/PUT/DELETE /api/v1/budgets…              (exist; POST/PUT now return the card)
(existing CRUD + /projects/{projectId}/accounts + /budgets/{id}/items stay)
```

## Error/status map (parity with mock)

- **400** — malformed params/bodies, missing `reason`, invalid `date`, wrong MIME/size,
  `status=cancelado` on input (`"Para cancelar, use POST /transactions/{id}/cancellation com o motivo."`).
- **404** — unknown transaction/budget/attachment/partner.
- **409** — edit cancelled tx, cancel cancelled, reactivate non-cancelled, pay non-pending,
  duplicate budget `(projectId, period)`, duplicate partner name.
- **422** — unknown `categoryId`/`projectId`/`accountId`/`partnerId`.
- **502** — `GET /projects` when management-service is down.
- Body always `{"error": "<message>"}`; messages mirror the mock's catalogue where the
  frontend surfaces them.

## Risks

- **gin static-vs-param conflict** — spike first (Phase 0); fallback is renaming routes.
- **Semantic drift vs mock** — port mock golden-number tests into `internal/finance`
  and each stream's test suite.
- **Cross-stream coupling** — fixed Phase-1 contracts + disjoint file ownership; only
  `router.go` / migrations are owned by the integrating agent.
- **Recurrence month overflow** — Go `time.Date` normalization matches JS month overflow;
  covered by a test.
