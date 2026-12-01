import { http, HttpResponse, type RequestHandler } from 'msw'
import { consumirFalha } from '../falhas.ts'
import { anexos } from './anexos.ts'
import { auditoria } from './auditoria.ts'
import { auth } from './auth.ts'
import { contas } from './contas.ts'
import { exigirToken } from './exigir-token.ts'
import { orcamentos } from './orcamentos.ts'
import { paginas } from './paginas.ts'
import { parceiros } from './parceiros.ts'
import { pendencias } from './pendencias.ts'
import { referencias } from './referencias.ts'
import { relatorios } from './relatorios.ts'
import { transacoes } from './transacoes.ts'
import { caminhoDe, erro, rota } from './rota.ts'

/** Primeiro da fila: responde com a falha armada em `mocks/falhas.ts`, se houver. */
const falhasForcadas = http.all(rota('/*'), ({ request }) => {
  const falha = consumirFalha(request.method, caminhoDe(request))
  if (!falha) return undefined
  // Status 0 simula a rede fora do ar: a requisição falha sem resposta.
  if (falha.status === 0) return HttpResponse.error()

  return erro(falha.status, falha.mensagem ?? 'Falha simulada pelo mock.')
})

/** Último da fila: rota do financeiro que o mock ainda não implementa. */
const naoImplementada = http.all(rota('/*'), ({ request }) =>
  erro(501, `Rota não implementada no mock: ${request.method} ${caminhoDe(request)}`),
)

export type OpcoesDosHandlers = {
  /** Deixa `/api/auth/*` passar para o auth-service de verdade (`npm run dev:auth`). */
  authReal?: boolean
  /** O financeiro responde 401 sem um access token válido, como um backend protegido. */
  exigirToken?: boolean
}

/**
 * Rotas do mock server, na ordem em que o MSW tenta casar.
 * Cada recurso do contrato entra com o seu arquivo, entre `falhasForcadas` e `naoImplementada`.
 */
export function montarHandlers(opcoes: OpcoesDosHandlers = {}): RequestHandler[] {
  return [
    ...(opcoes.authReal ? [] : auth),
    falhasForcadas,
    ...(opcoes.exigirToken ? [exigirToken] : []),
    ...referencias,
    ...contas,
    ...paginas,
    ...parceiros,
    ...pendencias,
    ...relatorios,
    ...transacoes,
    ...anexos,
    ...orcamentos,
    ...auditoria,
    naoImplementada,
  ]
}

/** Conjunto padrão, usado nos testes: auth mockada e financeiro sem exigir token. */
export const handlers: RequestHandler[] = montarHandlers()
