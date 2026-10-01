import { http, HttpResponse, type RequestHandler } from 'msw'
import { consumirFalha } from '../falhas.ts'
import { anexos } from './anexos.ts'
import { orcamentos } from './orcamentos.ts'
import { paginas } from './paginas.ts'
import { pendencias } from './pendencias.ts'
import { referencias } from './referencias.ts'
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

/**
 * Rotas do mock server, na ordem em que o MSW tenta casar.
 * Cada recurso do contrato entra com o seu arquivo, entre `falhasForcadas` e `naoImplementada`.
 */
export const handlers: RequestHandler[] = [
  falhasForcadas,
  ...referencias,
  ...paginas,
  ...pendencias,
  ...transacoes,
  ...anexos,
  ...orcamentos,
  naoImplementada,
]
