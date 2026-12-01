import {
  ANEXOS,
  AUDITORIA,
  CATEGORIAS,
  CONTAS,
  ORCAMENTOS,
  PARCEIROS,
  PROJETOS,
  PROXIMO_ID_DE_TRANSACAO,
  TRANSACOES,
  TRANSACOES_EXCLUIDAS,
  type LinhaAnexo,
  type LinhaAuditoria,
  type LinhaCategoria,
  type LinhaConta,
  type LinhaOrcamento,
  type LinhaParceiro,
  type LinhaReferencia,
  type LinhaTransacao,
} from './semente.ts'

/**
 * Banco em memória do mock server: a única fonte de dados do financeiro enquanto o
 * financial-service não existe. Os handlers (`mocks/handlers`) leem e escrevem aqui.
 *
 * Só os handlers (e os testes) leem e escrevem aqui: o app conhece o mock apenas pelo HTTP.
 *
 * O estado vive só na memória da aba: recarregar a página volta para a semente.
 */
export type Tabela<T extends { id: number }> = {
  listar(): T[]
  obter(id: number): T | undefined
  inserir(dados: Omit<T, 'id'>): T
  /** Volta uma linha que já teve id (ex.: um lançamento restaurado). */
  repor(linha: T): T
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
    repor(linha) {
      const copia = structuredClone(linha)
      if (opcoes.novosNoInicio) linhas.unshift(copia)
      else linhas.push(copia)

      return structuredClone(copia)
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
/** Lançamentos excluídos: saem de todas as leituras, mas ficam para a Auditoria restaurar. Os anexos ficam onde estão. */
const excluidas = criarTabela<LinhaTransacao>(TRANSACOES_EXCLUIDAS)

export const db = {
  categorias: criarTabela<LinhaCategoria>(CATEGORIAS),
  projetos: criarTabela<LinhaReferencia>(PROJETOS),
  contas: criarTabela<LinhaConta>(CONTAS),
  parceiros: criarTabela<LinhaParceiro>(PARCEIROS),
  transacoes: {
    ...transacoes,
    /** Apaga a transação e os anexos dela. */
    remover(id: number): boolean {
      for (const anexo of anexos.listar()) {
        if (anexo.transactionId === id) anexos.remover(anexo.id)
      }

      return transacoes.remover(id)
    },
    /** Exclusão do usuário: tira das leituras sem apagar. */
    excluir(id: number): boolean {
      const linha = transacoes.obter(id)
      if (!linha) return false

      transacoes.remover(id)
      excluidas.repor(linha)

      return true
    },
    excluida: (id: number) => excluidas.obter(id),
    /** Desfaz `excluir`: o lançamento volta como estava. */
    restaurar(id: number): LinhaTransacao | undefined {
      const linha = excluidas.obter(id)
      if (!linha) return undefined

      excluidas.remover(id)

      return transacoes.repor(linha)
    },
  },
  anexos: {
    ...anexos,
    daTransacao: (transactionId: number) =>
      anexos.listar().filter((anexo) => anexo.transactionId === transactionId),
  },
  orcamentos: criarTabela<LinhaOrcamento>(ORCAMENTOS),
  auditoria: criarTabela<LinhaAuditoria>(AUDITORIA, { novosNoInicio: true }),
}

/** Volta todas as tabelas para a semente. */
export function reiniciarDb(): void {
  db.categorias.reiniciar()
  db.projetos.reiniciar()
  db.contas.reiniciar()
  db.parceiros.reiniciar()
  transacoes.reiniciar()
  anexos.reiniciar()
  excluidas.reiniciar()
  db.orcamentos.reiniciar()
  db.auditoria.reiniciar()
}
