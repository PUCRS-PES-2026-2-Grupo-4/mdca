import { delay, http, HttpResponse } from 'msw'
import type { AccountDto, AccountInputDto } from '../../api/services/financeiro/contrato.ts'
import { db } from '../db.ts'
import type { LinhaConta } from '../semente.ts'
import { erro, rota } from './rota.ts'

/** Mesmos limites e mensagens (em inglês) do `financial-service` (`internal/account/handler.go`). */
const CAMPOS: { campo: keyof AccountInputDto; limite: number }[] = [
  { campo: 'name', limite: 120 },
  { campo: 'number', limite: 40 },
  { campo: 'bank', limite: 120 },
  { campo: 'agency', limite: 40 },
]

class EntradaInvalida extends Error {}

function paraAccount({ id, projectId, name, bank, agency, number }: LinhaConta): AccountDto {
  return { id, projectId, name, bank, agency, number }
}

/** `null` quando o id da URL não é um inteiro positivo, como o `pathID` do backend. */
function idDaUrl(valor: string | readonly string[] | undefined): number | null {
  const id = Number(valor)

  return Number.isInteger(id) && id > 0 ? id : null
}

/** No `POST` os quatro campos são obrigatórios; no `PATCH`, só os que vierem. */
function lerCampos(corpo: unknown, todos: boolean): Partial<AccountInputDto> {
  if (typeof corpo !== 'object' || corpo === null) throw new EntradaInvalida('invalid JSON body')
  const entrada = corpo as Record<string, unknown>
  const lidos: Partial<AccountInputDto> = {}

  for (const { campo, limite } of CAMPOS) {
    if (!todos && entrada[campo] === undefined) continue
    const valor = typeof entrada[campo] === 'string' ? entrada[campo].trim() : ''
    if (!valor) throw new EntradaInvalida(`${campo} is required`)
    if ([...valor].length > limite) throw new EntradaInvalida(`${campo} exceeds maximum length of ${limite}`)
    lidos[campo] = valor
  }
  if (Object.keys(lidos).length === 0) throw new EntradaInvalida('at least one field is required')

  return lidos
}

/** A combinação banco + agência + número é única dentro do projeto. */
function repetida(conta: Omit<LinhaConta, 'id' | 'name'>, ignorarId?: number): boolean {
  return db.contas
    .listar()
    .some(
      (outra) =>
        outra.id !== ignorarId &&
        outra.projectId === conta.projectId &&
        outra.bank === conta.bank &&
        outra.agency === conta.agency &&
        outra.number === conta.number,
    )
}

function contaDoProjeto(projectId: number, id: number): LinhaConta | undefined {
  const conta = db.contas.obter(id)

  return conta?.projectId === projectId ? conta : undefined
}

/** Escritas de contas (contrato 2.3). O lookup `GET /accounts` fica em `referencias.ts`. */
export const contas = [
  http.get(rota('/projects/:projectId/accounts'), async ({ params }) => {
    await delay()
    const projectId = idDaUrl(params.projectId)
    if (projectId === null) return erro(400, 'projectId must be a positive integer')

    return HttpResponse.json(
      db.contas
        .listar()
        .filter((conta) => conta.projectId === projectId)
        .map(paraAccount),
    )
  }),

  http.post(rota('/projects/:projectId/accounts'), async ({ params, request }) => {
    await delay()
    const projectId = idDaUrl(params.projectId)
    if (projectId === null) return erro(400, 'projectId must be a positive integer')

    try {
      const campos = lerCampos(await request.json().catch(() => null), true) as AccountInputDto
      const nova = { projectId, ...campos }
      if (repetida(nova)) return erro(409, 'account already exists')

      return HttpResponse.json(paraAccount(db.contas.inserir(nova)), { status: 201 })
    } catch (falha) {
      if (falha instanceof EntradaInvalida) return erro(400, falha.message)
      throw falha
    }
  }),

  http.patch(rota('/projects/:projectId/accounts/:id'), async ({ params, request }) => {
    await delay()
    const projectId = idDaUrl(params.projectId)
    if (projectId === null) return erro(400, 'projectId must be a positive integer')
    const id = idDaUrl(params.id)
    if (id === null) return erro(400, 'id must be a positive integer')

    try {
      const campos = lerCampos(await request.json().catch(() => null), false)
      const atual = contaDoProjeto(projectId, id)
      if (!atual) return erro(404, 'account not found')
      if (repetida({ ...atual, ...campos }, id)) return erro(409, 'account already exists')

      return HttpResponse.json(paraAccount(db.contas.atualizar(id, campos)!))
    } catch (falha) {
      if (falha instanceof EntradaInvalida) return erro(400, falha.message)
      throw falha
    }
  }),

  http.delete(rota('/projects/:projectId/accounts/:id'), async ({ params }) => {
    await delay()
    const projectId = idDaUrl(params.projectId)
    if (projectId === null) return erro(400, 'projectId must be a positive integer')
    const id = idDaUrl(params.id)
    if (id === null) return erro(400, 'id must be a positive integer')
    if (!contaDoProjeto(projectId, id)) return erro(404, 'account not found')
    // No banco, as chaves estrangeiras de lançamentos e orçamentos impedem a exclusão
    // (`ON DELETE RESTRICT`). Os orçamentos do mock não têm conta, então só os lançamentos contam.
    if (db.transacoes.listar().some((transacao) => transacao.accountId === id)) {
      return erro(409, 'account is in use')
    }

    db.contas.remover(id)

    return new HttpResponse(null, { status: 204 })
  }),
]
