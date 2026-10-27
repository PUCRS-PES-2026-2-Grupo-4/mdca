import { delay, http, HttpResponse } from 'msw'
import type { AuditActionDto, AuditSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { normalizar } from '../calculos/texto.ts'
import { db } from '../db.ts'
import type { LinhaAuditoria } from '../semente.ts'
import { comFormato, listaDe, ParametroInvalido } from './parametros.ts'
import { erro, rota } from './rota.ts'

const ACOES: AuditActionDto[] = ['criado', 'editado', 'cancelado', 'reativado', 'excluido', 'restaurado', 'pago']

/** Mais recente primeiro; no mesmo instante, o registrado por último vem antes. */
function maisRecentePrimeiro(a: LinhaAuditoria, b: LinhaAuditoria): number {
  return b.at.localeCompare(a.at) || b.id - a.id
}

export const auditoria = [
  // Contrato 1.7: os registros e, por ação, quantos os outros filtros trazem.
  http.get(rota('/audit-log/search'), async ({ request }) => {
    await delay()

    const parametros = new URL(request.url).searchParams
    let acoes: AuditActionDto[]
    let de: string | null
    let ate: string | null
    try {
      acoes = listaDe(parametros, 'action', ACOES)
      de = comFormato(parametros, 'from', /^\d{4}-\d{2}-\d{2}$/, 'yyyy-mm-dd')
      ate = comFormato(parametros, 'to', /^\d{4}-\d{2}-\d{2}$/, 'yyyy-mm-dd')
    } catch (falha) {
      if (falha instanceof ParametroInvalido) return erro(400, falha.message)
      throw falha
    }
    const busca = normalizar(parametros.get('search')?.trim() ?? '')

    const noPeriodo = db.auditoria.listar().filter((linha) => {
      const dia = linha.at.slice(0, 10)

      return (
        (de === null || dia >= de) &&
        (ate === null || dia <= ate) &&
        (!busca || normalizar(`${linha.description} ${linha.userName} ${linha.userEmail}`).includes(busca))
      )
    })
    const encontradas = noPeriodo.filter((linha) => acoes.length === 0 || acoes.includes(linha.action))

    const totals = Object.fromEntries(ACOES.map((acao) => [acao, 0])) as Record<AuditActionDto, number>
    for (const linha of noPeriodo) totals[linha.action] += 1

    const resposta: AuditSearchResponseDto = {
      entries: encontradas.sort(maisRecentePrimeiro).map((linha) => ({
        id: linha.id,
        at: linha.at,
        user: { id: linha.userId, name: linha.userName, email: linha.userEmail },
        action: linha.action,
        transaction: {
          id: linha.transactionId,
          description: linha.description,
          deleted: db.transacoes.excluida(linha.transactionId) !== undefined,
        },
        reason: linha.reason,
        changes: linha.changes,
      })),
      count: encontradas.length,
      totals,
    }

    return HttpResponse.json(resposta)
  }),
]
