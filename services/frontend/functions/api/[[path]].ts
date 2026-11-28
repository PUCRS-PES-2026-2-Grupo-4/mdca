// Pages Function: em produção faz o papel do proxy do Vite (vite.config.ts), já que os
// serviços não têm CORS. O navegador só fala com /api do próprio domínio.

type VariavelApi = 'FINANCEIRO_API_URL' | 'AUTH_API_URL' | 'GESTAO_API_URL'

type Env = Partial<Record<VariavelApi, string>>

// Tipos mínimos do runtime do Pages, para não depender de @cloudflare/workers-types.
interface ContextoPages {
  request: Request
  env: Env
}

const ROTAS: Record<string, { variavel: VariavelApi; prefixo: string }> = {
  financeiro: { variavel: 'FINANCEIRO_API_URL', prefixo: '/api/v1' },
  auth: { variavel: 'AUTH_API_URL', prefixo: '/api/v1' },
  gestao: { variavel: 'GESTAO_API_URL', prefixo: '' },
}

/** `/api/<serviço>/<resto>?<query>` → variável com a URL base e caminho no serviço; null se o serviço não existe. */
export function reescreverRota(
  caminho: string,
  busca: string,
): { variavel: VariavelApi; caminho: string } | null {
  const casamento = /^\/api\/([^/]+)(\/.*)?$/.exec(caminho)
  // hasOwn: `/api/constructor` não pode casar com o protótipo de ROTAS.
  if (!casamento || !Object.hasOwn(ROTAS, casamento[1])) return null

  const { variavel, prefixo } = ROTAS[casamento[1]]
  return { variavel, caminho: (prefixo + (casamento[2] ?? '') || '/') + busca }
}

function erro(status: number, mensagem: string): Response {
  return Response.json({ error: mensagem }, { status })
}

export async function onRequest({ request, env }: ContextoPages): Promise<Response> {
  const url = new URL(request.url)
  const rota = reescreverRota(url.pathname, url.search)
  if (!rota) return erro(404, 'rota não encontrada')

  const base = env[rota.variavel]?.replace(/\/+$/, '')
  if (!base) return erro(500, `variável de ambiente ${rota.variavel} não configurada`)

  const headers = new Headers(request.headers)
  // O Host do Pages faria o Cloud Run rotear para o serviço errado.
  headers.delete('host')

  return fetch(base + rota.caminho, {
    method: request.method,
    headers,
    body: request.body,
    redirect: 'manual',
  })
}
