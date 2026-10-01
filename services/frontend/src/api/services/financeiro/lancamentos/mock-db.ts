import { db } from '../../../../mocks/db.ts'
import { HOJE_PADRAO } from '../../../../mocks/relogio.ts'
import type { LinhaReferencia, LinhaTransacao } from '../../../../mocks/semente.ts'
import type { Lancamento } from './types.ts'

/** O "hoje" do mock: o protótipo se passa em 25/08/2026. Sai junto com o mock. */
export const HOJE_MOCK = HOJE_PADRAO

/**
 * TEMPORÁRIO: ponte de leitura entre o resumo da Visão Geral, que ainda é calculado
 * no cliente, e o banco do mock server (`src/mocks/db.ts`). Traduz as linhas do banco
 * (centavos, só ids) para o `Lancamento` das telas (reais, ids com os nomes resolvidos).
 *
 * As telas já migradas leem o mesmo banco pelos handlers, então as duas metades do
 * app enxergam os mesmos dados. Cada função daqui some quando o service dela migra.
 */
function nomeDe(linhas: LinhaReferencia[], id: number): string {
  return linhas.find((linha) => linha.id === id)?.name ?? ''
}

function paraLegado(linha: LinhaTransacao): Lancamento {
  const lancamento: Lancamento = {
    id: linha.id,
    descricao: linha.description,
    tipo: linha.type,
    status: linha.status,
    valor: linha.amountCents / 100,
    data: linha.date,
    categoriaId: linha.categoryId,
    categoria: nomeDe(db.categorias.listar(), linha.categoryId),
    projetoId: linha.projectId,
    projeto: nomeDe(db.projetos.listar(), linha.projectId),
    contaId: linha.accountId,
    conta: nomeDe(db.contas.listar(), linha.accountId),
    recorrente: linha.recurrence !== null,
    anexos: db.anexos.daTransacao(linha.id).map((anexo) => ({ id: anexo.id, nome: anexo.name, url: anexo.url })),
  }

  if (linha.partnerId !== null) {
    lancamento.parceiroId = linha.partnerId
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

/** Os projetos, na ordem das telas. Só para o resumo, enquanto ele é calculado aqui no cliente. */
export function lerProjetos(): { id: number; nome: string }[] {
  return db.projetos.listar().map((projeto) => ({ id: projeto.id, nome: projeto.name }))
}

export function lerLancamentos(): Lancamento[] {
  return db.transacoes.listar().map(paraLegado)
}

/** Simula a latência de rede, para os estados de carregamento aparecerem. */
export function simularLatencia(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
