/**
 * Erros forçados, para testar os estados de erro das telas sem inventar dado mágico.
 * Não faz parte do contrato: é um controle do mock server, usado por testes e pelo E2E.
 */
export type Falha = {
  /** Método HTTP, ou `*` para qualquer um. */
  metodo: string
  /** Caminho relativo à base do financeiro; aceita `:param` e `*` num segmento. Ex.: `/transactions/:id`. */
  caminho: string
  /** Status HTTP da resposta de erro; `0` simula a rede fora do ar (sem resposta). */
  status: number
  mensagem?: string
  /** Quantas vezes falhar. Sem ele, a falha vale até `limparFalhas()`. */
  vezes?: number
}

let falhas: Falha[] = []

export function armarFalha(falha: Falha): void {
  falhas.push({ ...falha })
}

export function limparFalhas(): void {
  falhas = []
}

function casa(padrao: string, caminho: string): boolean {
  const esperado = padrao.split('/')
  const recebido = caminho.split('/')
  if (esperado.length !== recebido.length) return false

  return esperado.every(
    (segmento, indice) => segmento === '*' || segmento.startsWith(':') || segmento === recebido[indice],
  )
}

/** Devolve a falha armada para a requisição, se houver, e desconta uma vez dela. */
export function consumirFalha(metodo: string, caminho: string): Falha | undefined {
  const falha = falhas.find(
    (candidata) =>
      (candidata.metodo === '*' || candidata.metodo.toUpperCase() === metodo.toUpperCase()) &&
      casa(candidata.caminho, caminho),
  )
  if (!falha) return undefined

  if (falha.vezes !== undefined) {
    falha.vezes -= 1
    if (falha.vezes <= 0) falhas = falhas.filter((candidata) => candidata !== falha)
  }

  return falha
}

/** Lê `"GET /transactions/search 500"`, o formato do parâmetro `?__falha=` da URL. */
export function lerFalha(texto: string): Falha | undefined {
  const [metodo, caminho, status] = texto.trim().split(/\s+/)
  const codigo = Number(status)
  if (!metodo || !caminho?.startsWith('/') || !Number.isInteger(codigo)) return undefined

  return { metodo, caminho, status: codigo }
}
