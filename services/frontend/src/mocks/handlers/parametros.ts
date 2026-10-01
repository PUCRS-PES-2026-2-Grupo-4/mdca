// Leitura dos parâmetros de busca (query string) comuns às rotas de busca do contrato.

/** Parâmetro inválido da query: vira `400` com a mensagem. */
export class ParametroInvalido extends Error {}

/** Lista separada por vírgula (`type=entrada,saida`); sem o parâmetro, lista vazia. */
export function lista(parametros: URLSearchParams, nome: string): string[] {
  return (parametros.get(nome) ?? '')
    .split(',')
    .map((valor) => valor.trim())
    .filter(Boolean)
}

export function listaDe<T extends string>(parametros: URLSearchParams, nome: string, validos: T[]): T[] {
  const valores = lista(parametros, nome)
  const invalido = valores.find((valor) => !validos.includes(valor as T))
  if (invalido) throw new ParametroInvalido(`${nome} inválido: "${invalido}". Use ${validos.join(', ')}.`)

  return valores as T[]
}

export function ids(parametros: URLSearchParams, nome: string): number[] {
  return lista(parametros, nome).map((valor) => {
    const id = Number(valor)
    if (!Number.isInteger(id) || id <= 0) throw new ParametroInvalido(`${nome} inválido: "${valor}".`)

    return id
  })
}

export function comFormato(parametros: URLSearchParams, nome: string, formato: RegExp, exemplo: string): string | null {
  const valor = parametros.get(nome)
  if (valor !== null && !formato.test(valor)) {
    throw new ParametroInvalido(`${nome} inválido: "${valor}". Use ${exemplo}.`)
  }

  return valor
}
