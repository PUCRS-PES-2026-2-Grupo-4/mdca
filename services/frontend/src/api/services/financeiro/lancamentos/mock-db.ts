import { db } from '../../../../mocks/db.ts'
import { HOJE_PADRAO } from '../../../../mocks/relogio.ts'
import type { LinhaReferencia, LinhaTransacao } from '../../../../mocks/semente.ts'
import type { Lancamento, NovoLancamento } from './types.ts'

/** O "hoje" do mock: o protótipo se passa em 25/08/2026. Sai junto com o mock. */
export const HOJE_MOCK = HOJE_PADRAO

/**
 * TEMPORÁRIO: ponte entre os services que ainda não falam HTTP e o banco do mock
 * server (`src/mocks/db.ts`). Traduz as linhas do banco (ids, centavos) para o
 * `Lancamento` de hoje (nomes, reais) e de volta.
 *
 * As telas já migradas leem o mesmo banco pelos handlers, então as duas metades do
 * app enxergam os mesmos dados. Cada função daqui some quando o service dela migra.
 */
const PREFIXO_DO_ID = 'TXN-'

function paraIdLegado(id: number): string {
  return `${PREFIXO_DO_ID}${String(id).padStart(4, '0')}`
}

function doIdLegado(id: string): number {
  return Number(id.slice(PREFIXO_DO_ID.length))
}

function nomeDe(linhas: LinhaReferencia[], id: number): string {
  return linhas.find((linha) => linha.id === id)?.name ?? ''
}

function idDe(linhas: LinhaReferencia[], nome: string, tabela: string): number {
  const linha = linhas.find((candidata) => candidata.name === nome)
  if (!linha) throw new Error(`${tabela} "${nome}" não existe no mock.`)

  return linha.id
}

function paraLegado(linha: LinhaTransacao): Lancamento {
  const lancamento: Lancamento = {
    id: paraIdLegado(linha.id),
    descricao: linha.description,
    tipo: linha.type,
    valor: linha.amountCents / 100,
    data: linha.date,
    categoria: nomeDe(db.categorias.listar(), linha.categoryId),
    projeto: nomeDe(db.projetos.listar(), linha.projectId),
    conta: nomeDe(db.contas.listar(), linha.accountId),
    anexos: db.anexos.daTransacao(linha.id).map((anexo) => anexo.name),
    recorrente: linha.recurrence !== null,
    status: linha.status,
  }

  if (linha.partnerId !== null) {
    lancamento.parceiro = nomeDe(db.parceiros.listar(), linha.partnerId)
  }
  if (linha.recurrence) {
    lancamento.frequencia = linha.recurrence.frequency
    lancamento.fimRecorrencia = { modo: linha.recurrence.end.mode }
    if (linha.recurrence.end.value !== undefined) {
      lancamento.fimRecorrencia.valor = linha.recurrence.end.value
    }
  }
  if (linha.cancelReason !== null) lancamento.motivo = linha.cancelReason

  return lancamento
}

/** Só traduz os campos presentes, para servir tanto à criação quanto à edição parcial. */
function doLegado(dados: Partial<Lancamento>): Partial<Omit<LinhaTransacao, 'id'>> {
  const linha: Partial<Omit<LinhaTransacao, 'id'>> = {}

  if (dados.descricao !== undefined) linha.description = dados.descricao
  if (dados.tipo !== undefined) linha.type = dados.tipo
  if (dados.status !== undefined) linha.status = dados.status
  if (dados.valor !== undefined) linha.amountCents = Math.round(dados.valor * 100)
  if (dados.data !== undefined) linha.date = dados.data
  if (dados.categoria !== undefined) {
    linha.categoryId = idDe(db.categorias.listar(), dados.categoria, 'Categoria')
  }
  if (dados.projeto !== undefined) {
    linha.projectId = idDe(db.projetos.listar(), dados.projeto, 'Projeto')
  }
  if (dados.conta !== undefined) linha.accountId = idDe(db.contas.listar(), dados.conta, 'Conta')
  if ('parceiro' in dados) {
    linha.partnerId = dados.parceiro ? idDe(db.parceiros.listar(), dados.parceiro, 'Parceiro') : null
  }
  if (dados.recorrente !== undefined) {
    linha.recurrence = dados.recorrente
      ? {
          frequency: dados.frequencia ?? 'mensal',
          end: {
            mode: dados.fimRecorrencia?.modo ?? 'nunca',
            ...(dados.fimRecorrencia?.valor !== undefined && { value: dados.fimRecorrencia.valor }),
          },
        }
      : null
  }
  if ('motivo' in dados) linha.cancelReason = dados.motivo ?? null

  return linha
}

/** Os anexos de hoje são só nomes: mantém os que continuam na lista, tira e cria o resto. */
function sincronizarAnexos(transactionId: number, nomes: string[]): void {
  const atuais = db.anexos.daTransacao(transactionId)

  for (const anexo of atuais) {
    if (!nomes.includes(anexo.name)) db.anexos.remover(anexo.id)
  }
  for (const nome of nomes) {
    if (!atuais.some((anexo) => anexo.name === nome)) {
      db.anexos.inserir({ transactionId, name: nome, url: '' })
    }
  }
}

export function lerLancamentos(): Lancamento[] {
  return db.transacoes.listar().map(paraLegado)
}

export function inserirLancamento(dados: NovoLancamento): Lancamento {
  const linha = db.transacoes.inserir({
    partnerId: null,
    notes: '',
    recurrence: null,
    cancelReason: null,
    ...(doLegado(dados) as Omit<LinhaTransacao, 'id' | 'partnerId' | 'notes' | 'recurrence' | 'cancelReason'>),
  })
  sincronizarAnexos(linha.id, dados.anexos)

  return paraLegado(linha)
}

export function substituirLancamento(id: string, dados: Partial<Lancamento>): Lancamento {
  const linha = db.transacoes.atualizar(doIdLegado(id), doLegado(dados))
  if (!linha) throw new Error(`Lançamento ${id} não encontrado.`)

  if (dados.anexos) sincronizarAnexos(linha.id, dados.anexos)

  return paraLegado(linha)
}

export function removerLancamento(id: string): void {
  db.transacoes.remover(doIdLegado(id))
}

/** Simula a latência de rede, para os estados de carregamento aparecerem. */
export function simularLatencia(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
