import {
  ANEXOS,
  CATEGORIAS,
  CONTAS,
  ORCAMENTOS,
  PARCEIROS,
  PROJETOS,
  PROXIMO_ID_DE_TRANSACAO,
  TRANSACOES,
  type LinhaAnexo,
  type LinhaCategoria,
  type LinhaOrcamento,
  type LinhaReferencia,
  type LinhaTransacao,
} from './semente.ts'

/**
 * Banco em memória do mock server: a única fonte de dados do financeiro enquanto o
 * financial-service não existe. Os handlers (`mocks/handlers`) leem e escrevem aqui.
 *
 * Este arquivo NÃO pode importar `msw`: enquanto a migração para HTTP não termina, os
 * `mock-db.ts` de `api/services` ainda o importam, e a biblioteca iria junto para o
 * bundle de produção.
 *
 * O estado vive só na memória da aba: recarregar a página volta para a semente.
 */
export type Tabela<T extends { id: number }> = {
  listar(): T[]
  obter(id: number): T | undefined
  inserir(dados: Omit<T, 'id'>): T
  atualizar(id: number, mudancas: Partial<Omit<T, 'id'>>): T | undefined
  remover(id: number): boolean
  reiniciar(): void
}

type Opcoes = { proximoId?: number; novosNoInicio?: boolean }

function criarTabela<T extends { id: number }>(semente: readonly T[], opcoes: Opcoes = {}): Tabela<T> {
  const primeiroId = opcoes.proximoId ?? Math.max(0, ...semente.map((linha) => linha.id)) + 1
  let linhas = structuredClone(semente) as T[]
  let proximoId = primeiroId

  return {
    listar: () => structuredClone(linhas),
    obter(id) {
      const linha = linhas.find((candidata) => candidata.id === id)

      return linha && structuredClone(linha)
    },
    inserir(dados) {
      const linha = { ...structuredClone(dados), id: proximoId } as unknown as T
      proximoId += 1
      if (opcoes.novosNoInicio) linhas.unshift(linha)
      else linhas.push(linha)

      return structuredClone(linha)
    },
    atualizar(id, mudancas) {
      const indice = linhas.findIndex((candidata) => candidata.id === id)
      if (indice < 0) return undefined

      linhas[indice] = { ...linhas[indice], ...structuredClone(mudancas) }

      return structuredClone(linhas[indice])
    },
    remover(id) {
      const indice = linhas.findIndex((candidata) => candidata.id === id)
      if (indice < 0) return false

      linhas.splice(indice, 1)

      return true
    },
    reiniciar() {
      linhas = structuredClone(semente) as T[]
      proximoId = primeiroId
    },
  }
}

const transacoes = criarTabela<LinhaTransacao>(TRANSACOES, {
  proximoId: PROXIMO_ID_DE_TRANSACAO,
  novosNoInicio: true,
})
const anexos = criarTabela<LinhaAnexo>(ANEXOS)

export const db = {
  categorias: criarTabela<LinhaCategoria>(CATEGORIAS),
  projetos: criarTabela<LinhaReferencia>(PROJETOS),
  contas: criarTabela<LinhaReferencia>(CONTAS),
  parceiros: criarTabela<LinhaReferencia>(PARCEIROS),
  transacoes: {
    ...transacoes,
    /** Apaga a transação e os anexos dela. */
    remover(id: number): boolean {
      for (const anexo of anexos.listar()) {
        if (anexo.transactionId === id) anexos.remover(anexo.id)
      }

      return transacoes.remover(id)
    },
  },
  anexos: {
    ...anexos,
    daTransacao: (transactionId: number) =>
      anexos.listar().filter((anexo) => anexo.transactionId === transactionId),
  },
  orcamentos: criarTabela<LinhaOrcamento>(ORCAMENTOS),
}

/** Volta todas as tabelas para a semente. */
export function reiniciarDb(): void {
  db.categorias.reiniciar()
  db.projetos.reiniciar()
  db.contas.reiniciar()
  db.parceiros.reiniciar()
  transacoes.reiniciar()
  anexos.reiniciar()
  db.orcamentos.reiniciar()
}
