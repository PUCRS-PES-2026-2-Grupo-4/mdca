import { HttpResponse } from 'msw'

const PREFIXO = '/api/financeiro'

/**
 * Caminho de uma rota do contrato (`docs/api/financeiro-rotas.md`) como o MSW casa:
 * `*` na origem serve para a URL relativa do navegador e para a absoluta dos testes.
 */
export function rota(caminho: string): string {
  return `*${PREFIXO}${caminho}`
}

/** Caminho da requisição relativo à base do financeiro, sem query string. */
export function caminhoDe(request: Request): string {
  const { pathname } = new URL(request.url)

  return pathname.slice(pathname.indexOf(PREFIXO) + PREFIXO.length) || '/'
}

/** Erro no formato do contrato: `{ "error": "mensagem" }`. */
export function erro(status: number, mensagem: string) {
  return HttpResponse.json({ error: mensagem }, { status })
}

/** Centavos inteiros para a string decimal do contrato (`"1500.50"`). */
export function dinheiro(centavos: number): string {
  return (centavos / 100).toFixed(2)
}
